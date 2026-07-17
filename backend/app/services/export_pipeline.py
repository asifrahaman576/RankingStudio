from pathlib import Path
from typing import List

from app.utils.logger import logger
from app.services.export_service import ExportService
from app.models.render_plan import RenderPlan


class ExportPipeline:
    """Finalizes a completed render job: writes metadata, and cleans up ALL temporary resources.

    This is the single owner of temp file cleanup. It runs on success, failure, and cancellation.
    OverlayPipeline and other services collect temp file paths but do NOT clean them up.
    """

    def __init__(self, export_service: ExportService):
        self.export_service = export_service

    def finalize(
        self,
        plan: RenderPlan,
        project_uuid: str,
        project_name: str,
        project_state: dict,
        music_rel_path: str,
        source_hashes: List[str],
        render_duration_sec: float,
        ffmpeg_version: str,
    ):
        """Write export metadata JSON after a successful render.

        Args:
            plan: The RenderPlan that was executed.
            project_uuid: UUID of the rendered project.
            project_name: Display name of the project.
            project_state: Parsed project.json dict (for template preset extraction).
            music_rel_path: Relative path of background music, or empty string.
            source_hashes: SHA-256 hashes of source video files (for metadata).
            render_duration_sec: Total render wall-clock time in seconds.
            ffmpeg_version: FFmpeg version string cached at startup.
        """
        mp4_path = Path(plan.output_file)
        json_path = mp4_path.with_suffix(".json")

        self.export_service.write_export_metadata(
            json_path=json_path,
            mp4_path=mp4_path,
            project_uuid=project_uuid,
            project_name=project_name,
            video_duration=plan.expected_duration,
            render_duration_sec=render_duration_sec,
            template_preset=project_state.get("themePreset", "default"),
            music_filepath=music_rel_path,
            source_videos=source_hashes,
            ffmpeg_version=ffmpeg_version,
            ffmpeg_command=" ".join(plan.command)
        )
        logger.info(f"ExportPipeline: Metadata written for {mp4_path.name}")

    def cleanup(self, temp_files: List):
        """Clean up ALL temporary files collected during the render pipeline.

        This method is called in the `finally` block of RenderService — it runs
        on success, failure, and cancellation alike.

        Args:
            temp_files: List of file paths (str or Path) to delete.
        """
        if temp_files:
            self.export_service.cleanup_temp_files(temp_files)
