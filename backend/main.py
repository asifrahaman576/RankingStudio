import os
import json
import shutil
from pathlib import Path
import uuid
import datetime
import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Depends, Request, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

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
from app.services.ai import AzureSpeechService, SubtitleService, AIAssetService, AzureSpeechError
from database.db import get_db, engine, SessionLocal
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

# Log details before initializing AzureSpeechService
key_exists = bool(settings.azure_speech_key)
key_length = len(settings.azure_speech_key)
from app.utils.config import ENV_FILE
logger.info(
    "AzureSpeechService Startup Diagnostics:\n"
    f"  Current working directory: {os.getcwd()}\n"
    f"  Resolved .env path: {ENV_FILE.as_posix()}\n"
    f"  Key exists: {key_exists}\n"
    f"  Key length: {key_length}\n"
    f"  Region: {settings.azure_speech_region}"
)

# Initialize AI Services
azure_speech_service = AzureSpeechService(
    subscription_key=settings.azure_speech_key,
    region=settings.azure_speech_region
)
subtitle_service = SubtitleService()
ai_asset_service = AIAssetService()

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


@app.get("/projects")
async def list_projects(db: Session = Depends(get_db)):
    """List all projects."""
    projects = db.query(ProjectMetadata).all()
    return [
        {
            "uuid": p.uuid,
            "name": p.name,
            "folder": p.folder,
            "createdAt": p.created_at.isoformat() if p.created_at else None,
            "updatedAt": p.updated_at.isoformat() if p.updated_at else None,
            "schemaVersion": p.schema_version
        }
        for p in projects
    ]

@app.get("/projects/{project_uuid}")
async def get_project(project_uuid: str, db: Session = Depends(get_db)):
    """Load a project's state by UUID."""
    project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found in database")
        
    project_file = settings.projects_dir / project.folder / "project.json"
    if not project_file.exists():
        raise HTTPException(status_code=404, detail="project.json not found on disk")
        
    try:
        with open(project_file, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data
    except Exception as e:
        logger.error(f"Failed to read project JSON: {e}")
        raise HTTPException(status_code=500, detail="Failed to read project file")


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


# ── AI Narration and Subtitles Endpoints ─────────────────────────────────────

class SubtitleEditRequest(BaseModel):
    type: str  # "ai" or "video"
    index: int
    text: str

class SlotDuplicationRequest(BaseModel):
    src_slot_id: str
    dest_slot_id: str

def _update_slot_status(project_folder: str, slot_id: str, status: str, duration: float = 0.0, error_message: str = None):
    project_file = settings.projects_dir / project_folder / "project.json"
    if project_file.exists():
        try:
            with open(project_file, "r", encoding="utf-8") as f:
                proj_data = json.load(f)
            content_data = proj_data.get("content", proj_data) if isinstance(proj_data.get("content"), dict) else proj_data
            for s in content_data.get("slots", []):
                if s.get("id") == slot_id:
                    s["narrationStatus"] = status
                    s["narrationDuration"] = duration
                    if error_message:
                        s["narrationError"] = error_message
                    else:
                        s.pop("narrationError", None)
                    # When generation succeeds, stamp the voice.wav mtime so the
                    # frontend can build a unique audio URL for cache-busting.
                    if status == "Generated":
                        voice_path = ai_asset_service.get_slot_assets_dir(project_folder, slot_id) / "voice.wav"
                        if voice_path.exists():
                            # Use nanosecond mtime for sub-second precision.
                            # Guarantees a unique cache-busting value even if two
                            # generations complete within the same wall-clock second.
                            s["voiceUpdatedAt"] = voice_path.stat().st_mtime_ns
                        else:
                            s.pop("voiceUpdatedAt", None)
                    break
            with open(project_file, "w", encoding="utf-8") as f:
                json.dump(proj_data, f, indent=2)
        except Exception as e:
            logger.error(f"Failed to update slot status: {e}")

def generate_ai_narration_task(project_uuid: str, project_folder: str, slot_id: str, narration_text: str, local_video_path: str, trim_start: float, trim_duration: float):
    """Background task to run TTS generation and video audio transcription via Azure Speech."""
    logger.info(f"Narration request started for slot {slot_id} of project {project_uuid}")
    db = SessionLocal()
    try:
        # Resolve target slot folder: runtime/projects/{project_folder}/generated/{slot_id}/
        slot_dir = ai_asset_service.get_slot_assets_dir(project_folder, slot_id)
        slot_dir.mkdir(parents=True, exist_ok=True)
        
        voice_path = slot_dir / "voice.wav"
        ai_sub_path = slot_dir / "ai_subtitles.json"
        video_sub_path = slot_dir / "video_subtitles.json"
        
        # 1. TTS for narration
        duration_wav = 0.0
        ai_segments = []
        if narration_text.strip():
            logger.info("Starting Azure TTS...")
            duration_wav, word_timings = azure_speech_service.text_to_speech(narration_text, voice_path)
            logger.info("TTS finished.")
            logger.info("voice.wav saved.")
            
            ai_segments = subtitle_service.group_words_to_segments(word_timings)
            
            logger.info("Verify subtitle_service.save_subtitles() is executed.")
            subtitle_service.save_subtitles(ai_sub_path, ai_segments)
            logger.info(f"Subtitle JSON saved. Path: {ai_sub_path.as_posix()}")
            logger.info("Subtitle generation complete")
        
        # 2. Extract and transcribe video original speech
        video_sub_segments = []
        if local_video_path and Path(local_video_path).exists():
            temp_audio = settings.temp_dir / f"stt_temp_{project_uuid}_{slot_id}.wav"
            temp_audio.parent.mkdir(parents=True, exist_ok=True)
            if temp_audio.exists():
                temp_audio.unlink()
                
            # Extract mono WAV 16kHz audio using FFmpeg
            import subprocess
            ffmpeg_cmd = [
                settings.ffmpeg_path, "-y",
                "-ss", f"{trim_start:.3f}",
                "-t", f"{trim_duration:.3f}",
                "-i", local_video_path,
                "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1",
                temp_audio.as_posix()
            ]
            res = subprocess.run(ffmpeg_cmd, capture_output=True, text=True)
            if res.returncode == 0 and temp_audio.exists():
                logger.info("STT started.")
                words_stt = azure_speech_service.speech_to_text(temp_audio)
                logger.info("STT finished.")
                video_sub_segments = subtitle_service.group_words_to_segments(words_stt)
                subtitle_service.save_subtitles(video_sub_path, video_sub_segments)
                logger.info(f"STT Subtitle JSON saved. Path: {video_sub_path.as_posix()}")
                temp_audio.unlink()
            else:
                logger.error(f"generate_ai_narration_task: Failed to extract audio. FFmpeg stderr: {res.stderr}")
                
        # 3. Mark job as complete
        logger.info(f"generate_ai_narration_task: AI voice generation complete for slot {slot_id}.")
        _update_slot_status(project_folder, slot_id, "Generated", duration=round(duration_wav, 2))
        logger.info("Status updated to Generated")
        
    except AzureSpeechError as ase:
        logger.error(f"generate_ai_narration_task: AzureSpeechError state: {ase.state}, details: {ase.args[0]}")
        _update_slot_status(project_folder, slot_id, "Generation Failed", error_message=f"{ase.state}\n{ase.args[0]}")
    except Exception as e:
        logger.error(f"generate_ai_narration_task failed unexpectedly: {e}")
        import traceback
        tb = traceback.format_exc()
        logger.error(f"Unexpected exception traceback:\n{tb}")
        _update_slot_status(project_folder, slot_id, "Generation Failed", error_message=f"Speech service unavailable\n{str(e)}")
    finally:
        db.close()

@app.post("/api/projects/{project_uuid}/slots/{slot_id}/narration/generate")
async def generate_narration(project_uuid: str, slot_id: str, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Trigger background generation of narration and original video subtitles."""
    logger.info("Narration request received")
    logger.info(f"Project UUID: {project_uuid}")
    logger.info(f"Slot ID: {slot_id}")
    
    project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
        
    project_file = settings.projects_dir / project.folder / "project.json"
    if not project_file.exists():
        raise HTTPException(status_code=404, detail="project.json not found on disk")
        
    try:
        with open(project_file, "r", encoding="utf-8") as f:
            proj_data = json.load(f)
            
        content_data = proj_data.get("content", proj_data) if isinstance(proj_data.get("content"), dict) else proj_data
        slot_ids = [s.get("id") for s in content_data.get("slots", []) if s.get("id")]

        # Add logging/printing before narration generation
        logger.info(f"Project UUID: {project_uuid}")
        logger.info(f"Loaded project UUID: {proj_data.get('uuid')}")
        logger.info(f"Requested Slot ID: {slot_id}")
        logger.info(f"Available Slot IDs: {slot_ids}")

        slot = None
        for s in content_data.get("slots", []):
            if s.get("id") == slot_id:
                slot = s
                break
                
        if not slot:
            raise HTTPException(status_code=404, detail=f"Slot {slot_id} not found in project")
            
        narration_text = slot.get("narrationText", "")
        local_video_path = slot.get("localPath", "")
        
        # Set status to Generating immediately
        slot["narrationStatus"] = "Generating"
        slot.pop("narrationError", None)
        with open(project_file, "w", encoding="utf-8") as f:
            json.dump(proj_data, f, indent=2)
            
        trim = slot.get("trim", {"startTime": 0, "endTime": 6})
        trim_start = float(trim.get("startTime", 0))
        trim_end = float(trim.get("endTime", 6))
        trim_duration = max(0.5, trim_end - trim_start)
        
        logger.info("Narration request started")
        background_tasks.add_task(
            generate_ai_narration_task,
            project_uuid,
            project.folder,
            slot_id,
            narration_text,
            local_video_path,
            trim_start,
            trim_duration
        )
        
        return {"status": "started"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to start narration generation: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/projects/{project_uuid}/slots/{slot_id}/subtitles")
async def get_subtitles(project_uuid: str, slot_id: str, db: Session = Depends(get_db)):
    """Fetch AI and original video speech subtitles for a slot."""
    logger.info(f"Polling request received for subtitles. Project: {project_uuid}, Slot: {slot_id}")
    
    project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
    if not project:
        logger.warning(f"get_subtitles: Project metadata missing in DB for UUID: {project_uuid}")
        raise HTTPException(status_code=404, detail="Project not found in database")
        
    project_file = settings.projects_dir / project.folder / "project.json"
    if not project_file.exists():
        logger.warning(f"get_subtitles: project.json missing on disk at {project_file.as_posix()}")
        raise HTTPException(status_code=404, detail="project.json missing on disk")
        
    try:
        with open(project_file, "r", encoding="utf-8") as f:
            proj_data = json.load(f)
    except Exception as e:
        logger.error(f"get_subtitles: Failed to read project.json: {e}")
        raise HTTPException(status_code=500, detail="Failed to read project JSON")
        
    content_data = proj_data.get("content", proj_data) if isinstance(proj_data.get("content"), dict) else proj_data
    slot = None
    for s in content_data.get("slots", []):
        if s.get("id") == slot_id:
            slot = s
            break
            
    if not slot:
        logger.warning(f"get_subtitles: Slot {slot_id} not found in project.json")
        raise HTTPException(status_code=404, detail="Slot not found in project")
        
    narration_status = slot.get("narrationStatus", "Not Generated")
    slot_dir = ai_asset_service.get_slot_assets_dir(project.folder, slot_id)
    ai_sub_path = slot_dir / "ai_subtitles.json"
    video_sub_path = slot_dir / "video_subtitles.json"
    
    ai_exists = ai_sub_path.exists()
    video_exists = video_sub_path.exists()
    logger.info(f"get_subtitles: ai_subtitles.json exists: {ai_exists}, video_subtitles.json exists: {video_exists}, narrationStatus: {narration_status}")
    
    if narration_status == "Generating":
        logger.info(f"get_subtitles: Narration generation is still active for slot {slot_id}. Returning 202.")
        from fastapi.responses import JSONResponse
        return JSONResponse(
            status_code=202,
            content={
                "status": "Generating",
                "aiSegments": [],
                "videoSegments": []
            }
        )
        
    if not ai_exists and not video_exists:
        logger.warning(f"get_subtitles: Both subtitle files missing for slot {slot_id} of project {project_uuid}")
        raise HTTPException(status_code=404, detail="Subtitle files do not exist")
        
    ai_segments = subtitle_service.load_subtitles(ai_sub_path) if ai_exists else []
    video_segments = subtitle_service.load_subtitles(video_sub_path) if video_exists else []
    
    return {
        "status": "Generated" if narration_status == "Generated" else narration_status,
        "aiSegments": ai_segments,
        "videoSegments": video_segments
    }

@app.get("/api/projects/{project_uuid}/slots/{slot_id}/audio")
async def get_slot_audio(project_uuid: str, slot_id: str, db: Session = Depends(get_db)):
    """Stream generated narration audio (voice.wav) for a slot."""
    project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
        
    slot_dir = ai_asset_service.get_slot_assets_dir(project.folder, slot_id)
    voice_wav = slot_dir / "voice.wav"
    if not voice_wav.exists():
        raise HTTPException(status_code=404, detail="Narration audio not generated yet")
        
    return FileResponse(
        voice_wav,
        media_type="audio/wav",
        filename="voice.wav",
        headers={"Cache-Control": "no-cache, no-store, must-revalidate"}
    )

@app.put("/api/projects/{project_uuid}/slots/{slot_id}/subtitles")
async def edit_subtitles(project_uuid: str, slot_id: str, request: SubtitleEditRequest, db: Session = Depends(get_db)):
    """Modify subtitle text for a specific segment index inside the JSON generated asset."""
    project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
        
    slot_dir = ai_asset_service.get_slot_assets_dir(project.folder, slot_id)
    filename = "ai_subtitles.json" if request.type == "ai" else "video_subtitles.json"
    sub_path = slot_dir / filename
    
    if not sub_path.exists():
        raise HTTPException(status_code=404, detail="Subtitle file does not exist")
        
    success = subtitle_service.update_segment_text(sub_path, request.index, request.text)
    if not success:
        raise HTTPException(status_code=400, detail="Invalid segment index")
        
    return {"status": "ok"}

@app.post("/api/projects/{project_uuid}/slots/duplicate")
async def duplicate_slot_assets(project_uuid: str, request: SlotDuplicationRequest, db: Session = Depends(get_db)):
    """Duplicate generated AI narration and subtitle assets from one slot to another."""
    project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
        
    try:
        ai_asset_service.duplicate_slot(project.folder, request.src_slot_id, request.dest_slot_id)
        return {"status": "ok"}
    except Exception as e:
        logger.error(f"Failed to duplicate slot assets: {e}")
        raise HTTPException(status_code=500, detail=str(e))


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