import os
import json
import shutil
from pathlib import Path
import uuid
import datetime
import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.utils.config import settings
from app.utils.logger import logger
from app.utils.errors import RankingStudioError
from app.services.download_service import DownloadService
from app.services.metadata_service import MetadataService
from app.services.cache_service import CacheService
from app.services.queue_service import QueueService
from app.services.overlay_service import OverlayService
from app.services.audio_service import AudioService
from app.services.export_service import ExportService
from app.services.render_service import RenderService
from app.services.provider_service import ProviderService
from app.services.hash_service import HashService
from app.services.ytdlp_command_builder import YtDlpCommandBuilder
from app.queue.render_queue import render_queue
from app.services.ffmpeg_builder import FFmpegBuilder
from app.services.ffmpeg_executor import FFmpegExecutor
from app.services.project_service import ProjectService
from database.db import get_db, engine
from models.models import Base, AssetCache, RenderJob, ProjectMetadata, DownloadJob
from sqlalchemy.orm import Session

# ── Initialize services ──────────────────────────────────────────────────────

# Initialize database
Base.metadata.create_all(bind=engine)

# Initialize services
provider_service = ProviderService()
hash_service = HashService()
metadata_service = MetadataService()
cache_service = CacheService()
overlay_service = OverlayService()
audio_service = AudioService()
export_service = ExportService()
cmd_builder = YtDlpCommandBuilder(settings.yt_dlp_path)
download_service = DownloadService(provider_service, hash_service, metadata_service, cache_service, cmd_builder)
project_service = ProjectService()

# ════════════════════════════════════════════════════════════════════
# FIXED: Initialize FFmpeg services with proper path
# ════════════════════════════════════════════════════════════════════
FFMPEG_PATH = settings.ffmpeg_path
logger.info(f"Main: Using FFmpeg path: {FFMPEG_PATH}")

ffmpeg_builder = FFmpegBuilder(FFMPEG_PATH)
ffmpeg_executor = FFmpegExecutor(FFMPEG_PATH)
# ════════════════════════════════════════════════════════════════════

render_service = RenderService(
    overlay_service=overlay_service,
    audio_service=audio_service,
    export_service=export_service,
    ffmpeg_builder=ffmpeg_builder,
    executor=ffmpeg_executor
)
render_queue.configure(render_service)

# ── Queue Service ────────────────────────────────────────────────────────────
queue_service = QueueService()
queue_service.configure(download_service)

# ── Lifespan Context ────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager."""
    logger.info("RankingStudio Startup sequence initialized.")
    
    # Initialize runtime folders
    from app.utils.init_folders import init_runtime_folders
    init_runtime_folders()
    
    # Verify database schema
    logger.info("Verifying database schema version and running migrations...")
    try:
        Base.metadata.create_all(bind=engine)
        logger.info("SQLite database tables synchronized successfully.")
    except Exception as e:
        logger.error(f"Database migration failed: {e}")
    
    # Clear runtime cache on startup
    logger.info("Clearing runtime database tables and temporary storage cache...")
    try:
        _clear_runtime_cache()
        logger.info("Runtime database tables cleared successfully.")
    except Exception as e:
        logger.error(f"Failed to clear runtime cache: {e}")
    
    # Run health check
    logger.info("Executing startup health check verification...")
    health_status = await _run_health_check()
    logger.info(f"Startup health check report: Status = {health_status}")
    
    # Start background threads
    logger.info("Starting background queue threads...")
    queue_service.start_workers()
    render_queue.start()
    
    # Start overlay cache cleanup in background
    overlay_service.run_cache_cleanup()
    
    yield
    
    # Shutdown
    logger.info("Stopping background queue threads...")
    queue_service.stop_workers()
    render_queue.stop_worker()
    logger.info("Application shutdown complete.")


# ── FastAPI App ──────────────────────────────────────────────────────────────

app = FastAPI(
    title="RankingStudio API",
    version="1.0.0",
    lifespan=lifespan
)

# ── CORS ──────────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Helpers ──────────────────────────────────────────────────────────────────

def _clear_runtime_cache():
    """Clear runtime cache folders."""
    folders = ["videos", "cache", "temp", "imports", "exports"]
    for folder_name in folders:
        folder_path = settings.runtime_dir / folder_name
        if folder_path.exists():
            logger.info(f"Clearing files in: {folder_name}")
            for file in folder_path.iterdir():
                try:
                    if file.is_file():
                        file.unlink()
                    elif file.is_dir():
                        shutil.rmtree(file)
                except Exception as e:
                    logger.error(f"Failed to delete {file}: {e}")
        else:
            folder_path.mkdir(parents=True, exist_ok=True)


def _check_ffmpeg_sync() -> bool:
    try:
        import subprocess
        res = subprocess.run(
            [FFMPEG_PATH, "-version"],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0,
            timeout=5
        )
        return res.returncode == 0
    except Exception as e:
        logger.warning(f"FFmpeg check error: {e}")
        return False


async def _run_health_check() -> str:
    """Run startup health check."""
    try:
        # Check FFmpeg
        ffmpeg_ok = await asyncio.to_thread(_check_ffmpeg_sync)
        if not ffmpeg_ok:
            logger.warning("FFmpeg health check failed")
            return "degraded"
        
        # Check database
        db = next(get_db())
        try:
            from sqlalchemy import text
            db.execute(text("SELECT 1"))
        except Exception as e:
            logger.warning(f"Database health check failed: {e}")
            return "degraded"
        
        return "healthy"
    except Exception as e:
        logger.warning(f"Health check error: {e}")
        return "unhealthy"


# ── API Endpoints ────────────────────────────────────────────────────────────

@app.get("/")
async def root():
    return {"status": "ok", "service": "RankingStudio API"}


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    try:
        # Check FFmpeg
        ffmpeg_ok = await asyncio.to_thread(_check_ffmpeg_sync)
        
        # Check database
        db = next(get_db())
        try:
            from sqlalchemy import text
            db.execute(text("SELECT 1"))
            db_ok = True
        except:
            db_ok = False
        
        status = "healthy" if ffmpeg_ok and db_ok else "degraded"
        return {
            "status": status,
            "ffmpeg": ffmpeg_ok,
            "database": db_ok,
            "timestamp": datetime.datetime.now().isoformat()
        }
    except Exception as e:
        return {"status": "unhealthy", "error": str(e)}


@app.get("/assets")
async def list_assets(db: Session = Depends(get_db)):
    """List all cached assets."""
    assets = db.query(AssetCache).all()
    return [
        {
            "id": asset.id,
            "hash": asset.hash,
            "sourceUrl": asset.source_url,
            "localPath": asset.local_path,
            "duration": asset.duration,
            "width": asset.width,
            "height": asset.height,
            "fps": asset.fps,
            "videoCodec": asset.video_codec,
            "audioCodec": asset.audio_codec,
            "fileSize": asset.file_size,
            "createdAt": asset.created_at.isoformat() if asset.created_at else None,
            "sessionId": asset.session_id
        }
        for asset in assets
    ]


@app.get("/assets/videos/{asset_id}")
async def get_asset_video(asset_id: str, db: Session = Depends(get_db)):
    """Stream video asset for preview. Accepts both UUID (id) and SHA-256 hash."""
    # Try by UUID first, then fall back to hash (for backward compat with old sessions)
    asset = db.query(AssetCache).filter(AssetCache.id == asset_id).first()
    if not asset:
        asset = db.query(AssetCache).filter(AssetCache.hash == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    video_path = Path(asset.local_path)
    if not video_path.exists():
        raise HTTPException(status_code=404, detail="Video file not found on disk")

    return FileResponse(
        video_path,
        media_type="video/mp4",
        filename=video_path.name
    )


@app.get("/assets/badges/{badge_path}")
async def get_badge(badge_path: str):
    """Get badge SVG."""
    badge_file = settings.assets_dir / "badges" / badge_path
    if not badge_file.exists():
        raise HTTPException(status_code=404, detail="Badge not found")
    
    return FileResponse(badge_file, media_type="image/svg+xml")


@app.post("/api/session/reset")
async def reset_session(db: Session = Depends(get_db)):
    """Reset session and clear runtime data."""
    try:
        # Clear runtime cache
        _clear_runtime_cache()
        
        # Clear render jobs
        db.query(RenderJob).delete()
        db.commit()
        
        return {"status": "ok", "message": "Session reset successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/downloads")
async def import_urls(request: Request, db: Session = Depends(get_db)):
    """Import videos from URLs."""
    data = await request.json()
    urls = data.get("urls", [])
    
    if not urls:
        raise HTTPException(status_code=400, detail="No URLs provided")
    
    logger.info(f"Batch URL import request received. URLs: {urls}")
    
    job_ids = []
    for url in urls:
        job_id = str(uuid.uuid4())
        job_ids.append(job_id)
        
        # Create DownloadJob row in database
        job = DownloadJob(
            id=job_id,
            source_url=url,
            status="QUEUED",
            progress=0.0,
            message="Queued for download..."
        )
        db.add(job)
        db.commit()
        
        # Queue the download
        queue_service.add_job(job_id)
    
    return {"jobIds": job_ids, "count": len(job_ids)}


@app.get("/downloads/{job_id}")
async def get_download_status(job_id: str, db: Session = Depends(get_db)):
    """Get download job status."""
    job = db.query(DownloadJob).filter(DownloadJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    return {
        "status": job.status,
        "progress": job.progress,
        "message": job.message
    }


@app.post("/projects/save")
async def save_project(request: Request, db: Session = Depends(get_db)):
    """Save project state."""
    data = await request.json()
    project_uuid = data.get("uuid")
    
    if not project_uuid:
        raise HTTPException(status_code=400, detail="Project UUID required")
    
    logger.info(f"Save project request received for UUID: {project_uuid}")
    
    try:
        # Save project to disk
        project_service.save_project(db, project_uuid, data)
        
        # Update metadata in database
        project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
        if not project:
            project = ProjectMetadata(
                uuid=project_uuid,
                name=data.get("name", "Untitled Project"),
                folder=f"project_{project_uuid}",
                schema_version=data.get("schemaVersion", 1)
            )
            db.add(project)
        else:
            project.name = data.get("name", project.name)
            project.schema_version = data.get("schemaVersion", project.schema_version)
            project.updated_at = datetime.datetime.now(datetime.timezone.utc)
        
        db.commit()
        
        return {"status": "ok", "message": "Project saved successfully"}
    except Exception as e:
        logger.error(f"Failed to save project: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/render")
async def start_render(request: Request, db: Session = Depends(get_db)):
    """Start rendering a project."""
    data = await request.json()
    project_uuid = data.get("uuid")
    
    if not project_uuid:
        raise HTTPException(status_code=400, detail="Project UUID required")
    
    logger.info(f"Render API request received for UUID: {project_uuid}")
    
    try:
        # Submit render job
        job_id = render_service.submit_render_job(db, project_uuid)
        
        # Schedule for processing
        render_queue.add_job(job_id)
        
        return {"jobId": job_id, "status": "queued"}
    except RankingStudioError as e:
        raise HTTPException(status_code=400, detail=e.user_message)
    except Exception as e:
        logger.error(f"Render submission failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/render/{job_id}")
async def get_render_status(job_id: str, db: Session = Depends(get_db)):
    """Get render job status."""
    job = db.query(RenderJob).filter(RenderJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    return {
        "id": job.id,
        "status": job.status,
        "progress": job.progress,
        "message": job.message,
        "elapsedSeconds": job.elapsed_seconds,
        "remainingSeconds": job.remaining_seconds,
        "fps": job.fps,
        "speed": job.speed,
        "frame": job.frame,
        "bitrate": job.bitrate,
        "outputPath": job.output_path,
        "duration": job.duration,
        "startedAt": job.started_at.isoformat() if job.started_at else None,
        "completedAt": job.completed_at.isoformat() if job.completed_at else None
    }


@app.post("/render/{job_id}/cancel")
async def cancel_render(job_id: str, db: Session = Depends(get_db)):
    """Cancel a render job."""
    try:
        render_service.cancel_render_job(db, job_id)
        return {"status": "ok", "message": "Cancel requested"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/render")
async def list_render_jobs(db: Session = Depends(get_db)):
    """List all render jobs."""
    jobs = db.query(RenderJob).order_by(RenderJob.started_at.desc()).all()
    return [
        {
            "id": job.id,
            "projectUuid": job.project_uuid,
            "status": job.status,
            "progress": job.progress,
            "message": job.message,
            "outputPath": job.output_path,
            "startedAt": job.started_at.isoformat() if job.started_at else None,
            "completedAt": job.completed_at.isoformat() if job.completed_at else None
        }
        for job in jobs
    ]


@app.get("/api/preview/videos/{asset_id}")
async def preview_video_asset(asset_id: str, db: Session = Depends(get_db)):
    """Alias route for frontend preview playback of cached video assets."""
    asset = db.query(AssetCache).filter(AssetCache.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    video_path = Path(asset.local_path)
    if not video_path.exists():
        raise HTTPException(status_code=404, detail="Video file not found")

    return FileResponse(
        video_path,
        media_type="video/mp4",
        filename=video_path.name
    )


@app.get("/api/preview/exports/{filename}")
async def preview_export_video(filename: str):
    """Alias route for frontend preview playback of exported videos."""
    file_path = settings.exports_dir / f"{filename}.mp4"
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Export file not found")

    return FileResponse(
        file_path,
        media_type="video/mp4",
        filename=file_path.name
    )


@app.get("/exports")
async def list_exports():
    """List exported videos."""
    exports_dir = settings.exports_dir
    if not exports_dir.exists():
        return []
    
    exports = []
    for file in exports_dir.iterdir():
        if file.is_file() and file.suffix.lower() == '.mp4':
            metadata = {}
            json_path = file.with_suffix('.json')
            if json_path.exists():
                try:
                    with open(json_path, 'r', encoding='utf-8') as f:
                        metadata = json.load(f)
                except Exception:
                    metadata = {}

            exports.append({
                "mp4Filename": file.name,
                "projectName": metadata.get("projectName", file.stem),
                "projectUuid": metadata.get("projectUuid", ""),
                "duration": float(metadata.get("duration", 0.0)),
                "renderTime": float(metadata.get("renderTime", 0.0)),
                "template": metadata.get("template", metadata.get("renderPreset", "")),
                "music": metadata.get("music", ""),
                "renderDate": metadata.get("renderDate", datetime.datetime.fromtimestamp(file.stat().st_mtime).isoformat()),
                "size": file.stat().st_size,
                "modified": file.stat().st_mtime,
            })
    
    return sorted(exports, key=lambda x: x["modified"], reverse=True)


@app.get("/exports/{filename}")
async def download_export(filename: str):
    """Download exported video."""
    file_path = settings.exports_dir / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(
        file_path,
        media_type="video/mp4",
        filename=filename
    )


# ── Error Handlers ──────────────────────────────────────────────────────────

@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc):
    logger.error(f"HTTP Error {exc.status_code}: {exc.detail}")
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail}
    )


@app.exception_handler(Exception)
async def general_exception_handler(request, exc):
    logger.error(f"Unhandled exception: {exc}")
    import traceback
    logger.error(traceback.format_exc())
    return JSONResponse(
        status_code=500,
        content={"error": "An unexpected error occurred"}
    )


# ── Startup Init ────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="127.0.0.1",
        port=8000,
        reload=True
    )