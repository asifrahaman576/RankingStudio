import json
import sys
import time
import datetime
import platform
import re
import hashlib
from pathlib import Path
from app.utils.config import settings
from app.utils.logger import logger
from app.utils.errors import ExportError
from app.utils.files import safe_unlink

class ExportService:
    def __init__(self):
        self.exports_dir = settings.project_root / "runtime" / "exports"
        self.temp_dir = settings.project_root / "runtime" / "temp"
        
        self.exports_dir.mkdir(parents=True, exist_ok=True)
        self.temp_dir.mkdir(parents=True, exist_ok=True)

    def get_output_paths(self, project_name: str) -> tuple:
        # Filename sanitization - remove invalid filesystem characters
        sanitized = re.sub(r"[^\w\-_.]", "_", project_name)
        if not sanitized:
            sanitized = "composition"
            
        timestamp = int(time.time())
        mp4_path = self.exports_dir / f"{sanitized}_{timestamp}.mp4"
        json_path = self.exports_dir / f"{sanitized}_{timestamp}.json"
        
        # Prevent duplicates
        while mp4_path.exists() or json_path.exists():
            timestamp += 1
            mp4_path = self.exports_dir / f"{sanitized}_{timestamp}.mp4"
            json_path = self.exports_dir / f"{sanitized}_{timestamp}.json"
            
        return mp4_path, json_path

    def write_export_metadata(
        self,
        json_path: Path,
        mp4_path: Path,
        project_uuid: str,
        project_name: str,
        video_duration: float,
        render_duration_sec: float,
        template_preset: str,
        music_filepath: str,
        source_videos: list,
        ffmpeg_version: str,
        ffmpeg_command: str
    ):
        # 1. Generate checksum SHA-256 for the exported MP4 file
        if not mp4_path.exists():
            raise ExportError(
                user_message="Failed to finalize the exported video file.",
                technical_message=f"Exported MP4 video file not found at: {mp4_path.as_posix()}"
            )
            
        logger.info(f"Generating SHA-256 checksum for MP4 file: {mp4_path.name}")
        try:
            sha_hash = hashlib.sha256()
            with open(mp4_path, "rb") as f:
                for chunk in iter(lambda: f.read(8192), b""):
                    sha_hash.update(chunk)
            checksum = sha_hash.hexdigest()
            logger.info(f"Export SHA Generated: {checksum}")
        except Exception as e:
            raise ExportError(
                user_message="An error occurred while generating checksum for the exported video file.",
                technical_message=f"SHA-256 generation failed: {e}"
            )

        metadata = {
            # Core project fields (unchanged)
            "projectUuid": project_uuid,
            "projectName": project_name,
            "duration": video_duration,
            "renderTime": render_duration_sec,
            "renderDate": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "template": template_preset,
            "music": music_filepath,
            "sourceVideos": source_videos,
            "ffmpegVersion": ffmpeg_version,
            "checksumSha256": checksum,
            "ffmpegCommand": ffmpeg_command,
            "renderEngineVersion": ffmpeg_version,
            "applicationVersion": "1.0.0",
            "schemaVersion": 1,
            # Extended environment fields (additive — schemaVersion unchanged)
            "renderPreset": template_preset,
            "renderDuration": render_duration_sec,
            "pythonVersion": sys.version,
            "operatingSystem": platform.platform(),
        }
        
        try:
            with open(json_path, "w", encoding="utf-8") as f:
                json.dump(metadata, f, indent=2)
            logger.info(f"Export Metadata Generated at: {json_path}")
        except Exception as e:
            raise ExportError(
                user_message="An error occurred while writing video metadata log file.",
                technical_message=f"Failed to write metadata JSON: {e}"
            )

    def cleanup_temp_files(self, paths: list):
        logger.info("ExportService: Running temporary files cleanup...")
        for path_val in paths:
            try:
                p = Path(path_val)
                if p.exists():
                    safe_unlink(p)
                    logger.debug(f"Removed temp file: {p.name}")
            except Exception as e:
                logger.error(f"Failed to remove temp file {p}: {e}")
        logger.info("Cleanup Finished.")
