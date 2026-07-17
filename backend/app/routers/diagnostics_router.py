import os
import sys
import time
import sqlite3
import datetime
import platform
import subprocess
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, HTTPException, Query, Depends
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.utils.config import settings
from app.utils.logger import logger
from database.db import get_db
from models.models import RenderJob, DownloadJob
from app.constants.application import SCHEMA_VERSION

router = APIRouter(tags=["Diagnostics"])

def get_dir_size_and_count(path: Path) -> tuple[int, int]:
    count = 0
    total_size = 0
    if path.exists():
        for f in path.iterdir():
            if f.is_file():
                count += 1
                total_size += f.stat().st_size
    return count, total_size

def get_executable_version(path: str, flag: str) -> str:
    try:
        creation_flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        res = subprocess.run(
            [path, flag],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            creationflags=creation_flags,
            timeout=2.0
        )
        first_line = res.stdout.strip().split("\n")[0]
        return first_line if first_line else "unknown"
    except Exception:
        return "unknown"

@router.get("/diagnostics")
def get_diagnostics(db: Session = Depends(get_db)):
    from main import STARTUP_TIME
    now = datetime.datetime.now(datetime.timezone.utc)
    uptime_seconds = int((now - STARTUP_TIME).total_seconds())

    # Get DB-based job statistics
    active_renders = db.query(RenderJob).filter(
        RenderJob.status.in_(["PREPARING", "RENDERING", "ENCODING", "FINALIZING"])
    ).count()
    
    pending_downloads = db.query(DownloadJob).filter(
        DownloadJob.status.in_(["QUEUED", "DOWNLOADING", "PROCESSING"])
    ).count()

    # Executable versions
    ffmpeg_ver = get_executable_version(settings.ffmpeg_path, "-version")
    ytdlp_ver = get_executable_version(settings.yt_dlp_path, "--version")

    # SQLite version
    sqlite_ver = sqlite3.sqlite_version

    # Disk usage
    total_disk = 0
    used_disk = 0
    free_disk = 0
    try:
        import shutil
        total_disk, used_disk, free_disk = shutil.disk_usage(settings.project_root)
    except Exception:
        pass

    # Peak RSS memory
    mem_mb = 0.0
    try:
        import psutil
        proc = psutil.Process(os.getpid())
        mem_mb = round(proc.memory_info().rss / 1024 / 1024, 1)
    except ImportError:
        pass

    # Cache Stats
    overlay_count, overlay_size = get_dir_size_and_count(settings.cache_dir / "overlays")
    asset_count, asset_size = get_dir_size_and_count(settings.assets_videos)

    return {
        "applicationVersion": "1.0.0",
        "schemaVersion": SCHEMA_VERSION,
        "ffmpegVersion": ffmpeg_ver,
        "ytDlpVersion": ytdlp_ver,
        "sqliteVersion": sqlite_ver,
        "uptimeSeconds": uptime_seconds,
        "activeRenderJobs": active_renders,
        "pendingDownloads": pending_downloads,
        "overlayCacheCount": overlay_count,
        "overlayCacheSize": overlay_size,
        "assetCacheCount": asset_count,
        "assetCacheSize": asset_size,
        "osPlatform": platform.platform(),
        "pythonVersion": sys.version,
        "cpuCount": os.cpu_count(),
        "memoryRssMb": mem_mb,
        "diskUsage": {
            "totalBytes": total_disk,
            "usedBytes": used_disk,
            "freeBytes": free_disk
        }
    }

@router.get("/diagnostics/logs")
def list_logs():
    logs_dir = settings.logs_dir
    results = []
    if logs_dir.exists():
        for f in logs_dir.iterdir():
            if f.is_file() and f.suffix == ".log":
                stat = f.stat()
                results.append({
                    "filename": f.name,
                    "sizeBytes": stat.st_size,
                    "modifiedAt": datetime.datetime.fromtimestamp(stat.st_mtime).isoformat()
                })
    results.sort(key=lambda x: x["modifiedAt"], reverse=True)
    return results

@router.get("/diagnostics/logs/{filename}")
def download_log(filename: str):
    log_file = settings.logs_dir / filename
    # Sanitize path to prevent directory traversal
    if not log_file.resolve().relative_to(settings.logs_dir.resolve()):
        raise HTTPException(status_code=400, detail="Invalid log filename.")
        
    if not log_file.exists():
        raise HTTPException(status_code=404, detail="Log file not found.")
    return FileResponse(log_file, media_type="text/plain", filename=filename)

@router.delete("/diagnostics/logs")
def prune_logs(days: Optional[int] = Query(None, description="Prune logs older than N days")):
    logs_dir = settings.logs_dir
    if not logs_dir.exists():
        return {"status": "success", "message": "No logs directory found.", "deletedCount": 0}

    now = time.time()
    deleted_count = 0
    
    # Identify today's active log file base on current date name
    today_str = datetime.date.today().strftime("%Y-%m-%d")
    
    for f in logs_dir.iterdir():
        if f.is_file() and f.suffix == ".log":
            # Never delete today's active log file, or the primary main log file if named standardly
            if today_str in f.name or f.name == "rankingstudio.log":
                continue
            
            should_delete = True
            if days is not None:
                file_age_days = (now - f.stat().st_mtime) / (24 * 3600)
                if file_age_days <= days:
                    should_delete = False
                    
            if should_delete:
                try:
                    f.unlink()
                    deleted_count += 1
                except Exception as e:
                    logger.error(f"Diagnostics: Failed to delete log file {f.name}: {e}")
                    
    return {
        "status": "success",
        "message": f"Successfully deleted {deleted_count} log files.",
        "deletedCount": deleted_count
    }
