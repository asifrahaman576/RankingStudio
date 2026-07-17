import os
import json
import datetime
import shutil
import subprocess
from pathlib import Path
from typing import List
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.utils.config import settings, Settings
from app.utils.logger import logger

router = APIRouter(tags=["Settings"])

class SettingsUpdateRequest(BaseModel):
    ffmpegPath: str = Field(..., description="Path or command for FFmpeg executable")
    ytDlpPath: str = Field(..., description="Path or command for yt-dlp executable")
    cacheDirectory: str = Field(..., description="Path to cache directory")
    autosaveInterval: int = Field(..., description="Interval in seconds for autosaving")
    defaultBitrate: str = Field(..., description="Default rendering bitrate")

def check_executable(path: str, version_arg: str) -> bool:
    resolved_path = shutil.which(path) or path
    try:
        # Use CREATE_NO_WINDOW on Windows to prevent console popup
        creation_flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        subprocess.run(
            [resolved_path, version_arg],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            creationflags=creation_flags,
            timeout=8.0
        )
        return True
    except Exception as e:
        logger.error(f"check_executable failed for '{path}' (resolved: '{resolved_path}'): {type(e).__name__}: {str(e)}")
        return False

def check_directory_writable(path: Path) -> bool:
    try:
        path.mkdir(parents=True, exist_ok=True)
        test_file = path / f".write_test_{os.urandom(8).hex()}"
        test_file.write_text("test", encoding="utf-8")
        test_file.unlink()
        return True
    except Exception:
        return False

@router.get("/settings")
def get_settings():
    return settings.to_dict()

@router.put("/settings")
def update_settings(req: SettingsUpdateRequest):
    logger.info("Settings: Received request to update settings.")
    errors: List[str] = []
    warnings: List[str] = []

    # ─── 1. Validation BEFORE Writing ───
    # A. Check Executables
    if not check_executable(req.ffmpegPath, "-version"):
        errors.append(f"FFmpeg executable not found or failed to execute at path: '{req.ffmpegPath}'")
    if not check_executable(req.ytDlpPath, "--version"):
        errors.append(f"yt-dlp executable not found or failed to execute at path: '{req.ytDlpPath}'")

    # Resolve paths temporary to validate directories
    temp_settings = Settings()
    # Mock update to check directories
    temp_settings.cache_directory = req.cacheDirectory
    temp_settings.resolve_paths()

    # B. Check Directories
    if not check_directory_writable(temp_settings.cache_dir):
        errors.append(f"Cache directory is not writable: '{temp_settings.cache_dir}'")
    if not check_directory_writable(temp_settings.exports_dir):
        errors.append(f"Export directory is not writable: '{temp_settings.exports_dir}'")
    
    # Check assets directory writability
    if not check_directory_writable(temp_settings.assets_videos):
        errors.append(f"Assets directory (videos) is not writable: '{temp_settings.assets_videos}'")

    # C. Check Autosave Interval & Bitrate
    if req.autosaveInterval < 5:
        errors.append("Autosave interval must be at least 5 seconds.")
    if req.autosaveInterval > 3600:
        warnings.append("Autosave interval is very long (> 1 hour). Changes may not be saved frequently.")

    # Return errors immediately if validation fails (No partial writes/backups)
    if errors:
        logger.error(f"Settings: Validation failed with {len(errors)} errors: {errors}")
        return {
            "valid": False,
            "errors": errors,
            "warnings": warnings
        }

    # ─── 2. Create Backup before write ───
    backup_dir = settings.project_root / "config" / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_path = backup_dir / f"settings-{timestamp}.json"

    settings_file = settings.project_root / "config" / "settings.json"
    if settings_file.exists():
        try:
            shutil.copy2(settings_file, backup_path)
            logger.info(f"Settings: Backup created successfully at: {backup_path.name}")
        except Exception as e:
            warnings.append(f"Failed to create settings backup: {str(e)}")

    # ─── 3. Write Settings ───
    try:
        new_data = {
            "ffmpegPath": req.ffmpegPath,
            "ytDlpPath": req.ytDlpPath,
            "cacheDirectory": req.cacheDirectory,
            "autosaveInterval": req.autosaveInterval,
            "defaultBitrate": req.defaultBitrate
        }
        with open(settings_file, "w", encoding="utf-8") as f:
            json.dump(new_data, f, indent=2)
        
        # ─── 4. Live config reload ───
        settings.ffmpeg_path = req.ffmpegPath
        settings.yt_dlp_path = req.ytDlpPath
        settings.cache_directory = req.cacheDirectory
        settings.autosave_interval = req.autosaveInterval
        settings.default_bitrate = req.defaultBitrate
        settings.resolve_paths()
        logger.info("Settings: Saved successfully and paths resolved.")

    except Exception as e:
        logger.error(f"Settings: Failed to write settings.json: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to write settings file: {str(e)}"
        )

    return {
        "valid": True,
        "errors": [],
        "warnings": warnings
    }
