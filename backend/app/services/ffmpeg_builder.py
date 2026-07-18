from pathlib import Path
from typing import List, Dict, Optional

from app.utils.logger import logger
from app.constants.render import FPS, BITRATE, VIDEO_CODEC_DEFAULT, AUDIO_CODEC_DEFAULT
from app.models.render_plan import RenderPlan
from app.models.filter_graph import FilterGraph
from app.services.video_graph_builder import VideoGraphBuilder
from app.services.audio_graph_builder import AudioGraphBuilder
from app.services.overlay_graph_builder import OverlayGraphBuilder
from app.services.concat_graph_builder import ConcatGraphBuilder


class FFmpegBuilder:
    """Coordinates four specialized graph builders to compile an immutable RenderPlan.

    The public build_render_plan() API is unchanged. Internally, the filter graph
    is first assembled as a structured FilterGraph object before serialization.
    """

    def __init__(self, ffmpeg_path: str):
        self.ffmpeg_path = ffmpeg_path
        self._video_builder = VideoGraphBuilder()
        self._audio_builder = AudioGraphBuilder()
        self._overlay_builder = OverlayGraphBuilder()
        self._concat_builder = ConcatGraphBuilder()

    def build_render_plan(
        self,
        project_state: Dict,
        clips_overlays: List[Dict],
        bg_music_path: Optional[Path],
        music_volume: float,
        output_mp4: Path
    ) -> RenderPlan:
        """Build the complex filter graph and compile inputs/parameters into a RenderPlan.
        This operation is completely immutable and does not modify project_state.
        """
        logger.info("FFmpegBuilder: Compiling immutable RenderPlan...")

        inputs_args = []
        input_files = []

        # 1. Map video clip inputs (seeking/trimming at input level for accuracy)
        for clip in clips_overlays:
            video_path = Path(clip["localPath"])
            trim_start = clip["trim"]["startTime"]
            trim_duration = clip["trim"]["endTime"] - trim_start
            logger.info(
                f"FFmpegBuilder: VIDEO INPUT -> '{video_path.as_posix()}' "
                f"(exists={video_path.exists()}, trim={trim_start:.3f}s+{trim_duration:.3f}s)"
            )
            inputs_args.extend([
                "-ss", f"{trim_start:.3f}",
                "-t", f"{trim_duration:.3f}",
                "-i", video_path.as_posix()
            ])
            input_files.append(video_path.as_posix())

        # 2. Map background music input if provided
        has_music = bg_music_path is not None and bg_music_path.exists()
        music_input_idx = -1
        if has_music:
            music_input_idx = len(clips_overlays)
            logger.debug(f"FFmpegBuilder: MUSIC INPUT -> '{bg_music_path.as_posix()}' (exists={bg_music_path.exists()})")
            inputs_args.extend(["-i", bg_music_path.as_posix()])
            input_files.append(bg_music_path.as_posix())

        # Resolve AI narration inputs
        project_folder = project_state.get("folder", f"project_{project_state.get('uuid')}")
        from app.utils.config import settings
        logger.info(f"FFmpegBuilder: Resolving narration — project_folder='{project_folder}'")
        
        narration_inputs = []  # list of (slot_id, Path)
        narration_input_indices = {}  # map slot_id -> input_idx
        
        for clip in clips_overlays:
            slot_id = clip.get("id")
            if slot_id:
                voice_wav = settings.projects_dir / project_folder / "generated" / slot_id / "voice.wav"
                slots = project_state.get("slots", [])
                slot = next((s for s in slots if s.get("id") == slot_id), {})
                narration_text = slot.get("narrationText", "")
                has_voice = voice_wav.exists()
                logger.info(
                    f"FFmpegBuilder: Slot '{slot_id}' — narrationText={bool(narration_text.strip())}, "
                    f"voice_wav_exists={has_voice}, path='{voice_wav.as_posix()}'"
                )
                if narration_text.strip() and has_voice:
                    narration_inputs.append((slot_id, voice_wav))
                    
        # Append AI narration audio tracks to input arguments
        for slot_id, voice_wav in narration_inputs:
            input_idx = len(clips_overlays) + (1 if has_music else 0) + len(narration_input_indices)
            narration_input_indices[slot_id] = input_idx
            logger.debug(f"FFmpegBuilder: NARRATION INPUT -> '{voice_wav.as_posix()}' (input_idx={input_idx})")
            inputs_args.extend(["-i", voice_wav.as_posix()])
            input_files.append(voice_wav.as_posix())

        # 3. Map overlay PNG inputs (3 or 4 per clip: ranking list (optional), badge, header, subtitle)
        has_ranking_list = any(clip.get("ranking_list_overlay_path") for clip in clips_overlays)
        overlay_start_idx = len(clips_overlays) + (1 if has_music else 0) + len(narration_input_indices)
        for clip in clips_overlays:
            if has_ranking_list:
                ranking_path = clip.get("ranking_list_overlay_path") or clip["badge_overlay_path"]
                p = Path(ranking_path)
                logger.debug(f"FFmpegBuilder: OVERLAY ranking_list -> '{p.as_posix()}' (exists={p.exists()})")
                inputs_args.extend(["-i", p.as_posix()])
                input_files.append(p.as_posix())
            for key in ["badge_overlay_path", "header_overlay_path", "subtitle_overlay_path"]:
                p = Path(clip[key])
                logger.debug(f"FFmpegBuilder: OVERLAY {key}        -> '{p.as_posix()}' (exists={p.exists()})")
                inputs_args.extend(["-i", p.as_posix()])
                input_files.append(p.as_posix())

        # 4. Compose structured FilterGraph via specialized builders
        fg = FilterGraph()
        total_video_duration = 0.0
        music_start_time = 0.0

        for idx, clip in enumerate(clips_overlays):
            video_in_label = f"[{idx}:v]"
            audio_in_label = f"[{idx}:a]"
            duration = clip["trim"]["endTime"] - clip["trim"]["startTime"]
            has_audio = clip.get("hasAudio", True)
            slot_id = clip.get("id")

            # Resolve slot volume presets (backwards-compatible)
            original_video_volume = 1.0
            narration_volume = 0.70
            background_music_volume = 0.35
            narration_input_label = None
            
            if slot_id:
                slots = project_state.get("slots", [])
                slot = next((s for s in slots if s.get("id") == slot_id), {})
                
                original_video_volume = (
                    slot.get("originalVideoVolume", 100) / 100.0 
                    if "originalVideoVolume" in slot 
                    else slot.get("volume", 1.0)
                )
                narration_volume = slot.get("narrationVolume", 70) / 100.0
                background_music_volume = slot.get("backgroundMusicVolume", 35) / 100.0
                
                if slot_id in narration_input_indices:
                    narr_idx = narration_input_indices[slot_id]
                    narration_input_label = f"[{narr_idx}:a]"

            # Each builder appends its filter step(s) to the FilterGraph object
            fg.video_filters.append(
                self._video_builder.build(idx, video_in_label, clip)
            )
            fg.overlay_filters.extend(
                self._overlay_builder.build(idx, overlay_start_idx, has_ranking_list=has_ranking_list)
            )
            
            # Map slot audio mixing
            m_input_idx = music_input_idx if has_music else -1
            fg.audio_filters.append(
                self._audio_builder.build(
                    idx=idx,
                    audio_in_label=audio_in_label,
                    has_audio=has_audio,
                    duration=duration,
                    original_video_volume=original_video_volume,
                    narration_input_label=narration_input_label,
                    narration_volume=narration_volume,
                    music_input_idx=m_input_idx,
                    music_volume=background_music_volume,
                    music_start_time=music_start_time
                )
            )
            
            total_video_duration += duration
            music_start_time += duration

        fg.concat_filter = self._concat_builder.build(len(clips_overlays))

        # 5. Music mixing (bypassed for slot-level mixing)
        final_video_label = "[v_concat]"
        final_audio_label = "[a_concat]"

        logger.debug(f"FFmpegBuilder: FilterGraph composed: {fg!r}")

        # 6. Serialize FilterGraph to filter_complex string
        filter_graph_str = fg.to_filter_complex()

        # 7. Compile final command
        cmd = [self.ffmpeg_path, "-y"]
        cmd.extend(inputs_args)
        cmd.extend(["-filter_complex", filter_graph_str])
        cmd = self._build_output_mappings(cmd, final_video_label, final_audio_label, output_mp4)

        # Metrics
        expected_frames = int(round(total_video_duration * FPS))
        # 12000k video + 128k audio = 12128 kbit/s → 1516000 bytes/s
        estimated_output_size = int(total_video_duration * 1516000)

        logger.info("RenderPlan Generated.")
        return RenderPlan(
            command=cmd,
            filter_graph=filter_graph_str,
            input_files=input_files,
            output_file=output_mp4.as_posix(),
            expected_duration=total_video_duration,
            expected_frames=expected_frames,
            estimated_output_size=estimated_output_size
        )

    def _build_output_mappings(
        self,
        cmd: List[str],
        final_video_label: str,
        final_audio_label: str,
        output_mp4: Path
    ) -> List[str]:
        """Append output stream mappings and codec settings to the command list."""
        cmd.extend([
            "-map", final_video_label,
            "-map", final_audio_label,
            "-c:v", VIDEO_CODEC_DEFAULT,
            "-b:v", BITRATE,
            "-c:a", AUDIO_CODEC_DEFAULT,
            "-pix_fmt", "yuv420p",
            output_mp4.as_posix()
        ])
        return cmd
