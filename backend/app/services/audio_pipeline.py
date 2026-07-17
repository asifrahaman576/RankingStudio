from pathlib import Path
from typing import Optional

from app.utils.config import settings
from app.utils.logger import logger
from app.models.audio_configuration import AudioConfiguration


class AudioPipeline:
    """Resolves audio asset paths and configuration for a render job.

    Responsibility: determine WHAT audio sources are needed.
    Does NOT generate FFmpeg filter strings — that belongs to AudioGraphBuilder.
    """

    def resolve(self, project_state: dict, active_slots: list) -> AudioConfiguration:
        """Resolve all audio configuration for a render job.

        Args:
            project_state: Parsed project.json dict.
            active_slots: List of active clip slot dicts.

        Returns:
            AudioConfiguration with resolved music path/volume and per-clip audio flags.
        """
        config = AudioConfiguration()

        # Resolve background music
        music_settings = project_state.get("music", {})
        bg_music_rel = music_settings.get("filepath", "")
        music_volume = music_settings.get("volume", 0.5)

        config.music_volume = music_volume
        config.music_rel_path = bg_music_rel

        if bg_music_rel:
            resolved = self._resolve_music_path(bg_music_rel)
            if resolved:
                config.music_path = resolved
                logger.info(f"AudioPipeline: Resolved background music: {resolved.name}")
            else:
                logger.warning(f"AudioPipeline: Music file not found: {bg_music_rel!r}. Rendering without music.")

        # Resolve per-clip audio flags (determined from AssetCache audio_codec)
        # Note: actual AssetCache lookup happens in OverlayPipeline which has DB access.
        # AudioPipeline only receives the resolved flags list populated by the caller.
        config.clip_has_audio = [True] * len(active_slots)  # default; caller updates per slot

        return config

    def resolve_with_db_flags(self, project_state: dict, active_slots: list, clip_has_audio: list) -> AudioConfiguration:
        """Resolve audio configuration with caller-provided per-clip audio flags.

        Args:
            project_state: Parsed project.json dict.
            active_slots: List of active clip slot dicts.
            clip_has_audio: List of booleans (one per active slot) indicating audio presence.

        Returns:
            Fully populated AudioConfiguration.
        """
        config = self.resolve(project_state, active_slots)
        config.clip_has_audio = clip_has_audio
        return config

    def _resolve_music_path(self, bg_music_rel: str) -> Optional[Path]:
        """Attempt to resolve a music file path from a relative reference.

        Handles two path formats:
          - '/assets/...' absolute web paths
          - Bare filenames relative to assets/music/

        Returns:
            Resolved Path if the file exists, else None.
        """
        if bg_music_rel.startswith("/assets/"):
            candidate = settings.project_root / bg_music_rel.lstrip("/")
        else:
            candidate = settings.assets_music / bg_music_rel

        return candidate if candidate.exists() else None
