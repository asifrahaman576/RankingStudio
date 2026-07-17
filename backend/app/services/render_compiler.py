from pathlib import Path
from typing import List

from app.utils.logger import logger
from app.utils.errors import FilterValidationError
from app.models.render_plan import RenderPlan
from app.models.audio_configuration import AudioConfiguration
from app.services.ffmpeg_builder import FFmpegBuilder
from app.services.filter_validator import FilterValidator


class RenderCompiler:

    def __init__(self, ffmpeg_builder: FFmpegBuilder):
        self.ffmpeg_builder = ffmpeg_builder
        self._validator = FilterValidator()

    # ════════════════════════════════════════════════════════════════════
    # FIXED: compile - better logging and validation
    # ════════════════════════════════════════════════════════════════════
    def compile(
        self,
        project_state: dict,
        clips_overlays: List[dict],
        audio_config: AudioConfiguration,
        mp4_path: Path
    ) -> RenderPlan:
        """
        Compile inputs into a validated, immutable RenderPlan.
        
        WARNING: This compiler implicitly relies on the input active slots list
        (passed indirectly via clips_overlays and project_state) being pre-sorted
        in the timeline sequence order by the ProjectValidator. The video concat
        segments are compiled sequentially in the order of the indices, so
        pre-sorting is required to ensure correct chronological output.
        """
        
        if not clips_overlays:
            raise FilterValidationError(
                user_message="No clips to render.",
                technical_message="clips_overlays list is empty."
            )

        logger.info(f"RenderCompiler: Compiling {len(clips_overlays)} clips for rendering")
        for idx, clip in enumerate(clips_overlays):
            logger.info(f"RenderCompiler: Clip {idx+1}: {clip.get('localPath', 'unknown')}")

        plan = self.ffmpeg_builder.build_render_plan(
            project_state=project_state,
            clips_overlays=clips_overlays,
            bg_music_path=audio_config.music_path,
            music_volume=audio_config.music_volume,
            output_mp4=mp4_path
        )

        logger.info(f"RenderCompiler: Render plan created with {len(plan.input_files)} input files")
        logger.info(f"RenderCompiler: Output file: {plan.output_file}")

        # Determine expected output stream labels based on music presence
        output_mappings = ["[v_concat]", "[a_concat]"]
        if audio_config.has_music:
            output_mappings = ["[v_concat]", "[a_mixed]"]

        # Structural validation of the compiled filter graph
        self._validator.validate_all(
            filter_graph=plan.filter_graph,
            input_files_count=len(plan.input_files),
            output_mappings=output_mappings
        )

        return plan
    # ════════════════════════════════════════════════════════════════════