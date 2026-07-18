import datetime
import uuid
import subprocess
import os
import traceback
from pathlib import Path
from sqlalchemy.orm import Session

from app.utils.logger import logger
from app.utils.timing import RenderTimer
from app.services.project_validator import ProjectValidator
from app.services.overlay_pipeline import OverlayPipeline
from app.services.audio_pipeline import AudioPipeline
from app.services.render_compiler import RenderCompiler
from app.services.export_pipeline import ExportPipeline
from app.services.ffmpeg_executor import FFmpegExecutor
from models.models import RenderJob, ProjectMetadata
from app.utils.errors import ProjectValidationError
from app.utils.config import settings


class RenderService:
    """Coordinates the render pipeline. Pure orchestration — no business logic.

    Phase sequence:
      PREPARING  → ProjectValidator + OverlayPipeline + AudioPipeline
      RENDERING  → RenderCompiler
      ENCODING   → FFmpegExecutor
      FINALIZING → ExportPipeline
      COMPLETED
    """

    def __init__(self, overlay_service, audio_service, export_service, ffmpeg_builder, executor: FFmpegExecutor):
        # Build sub-service graph
        self._validator = ProjectValidator()
        self._overlay_pipeline = OverlayPipeline(overlay_service)
        self._audio_pipeline = AudioPipeline()
        self._compiler = RenderCompiler(ffmpeg_builder)
        self._export_pipeline = ExportPipeline(export_service)
        self._executor = executor
        self._export_service = export_service
        self._ffmpeg_path = ffmpeg_builder.ffmpeg_path

        # Cache FFmpeg version once at startup
        self.ffmpeg_version = self._resolve_ffmpeg_version()
        logger.info(f"RenderService: FFmpeg version cached: {self.ffmpeg_version}")

    def submit_render_job(self, db: Session, project_uuid: str) -> str:
        """Create and enqueue a new render job record. Returns the job ID."""
        logger.info(f"RenderService: Submitting job for project {project_uuid}")
        self._validator.validate_project_exists(db, project_uuid)

        # Narration generation status checks before rendering
        project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
        if project and project.folder:
            project_file = settings.projects_dir / project.folder / "project.json"
            if project_file.exists():
                try:
                    import json
                    with open(project_file, "r", encoding="utf-8") as f:
                        data = json.load(f)
                    
                    content_data = data.get("content", data) if isinstance(data.get("content"), dict) else data
                    for slot in content_data.get("slots", []):
                        status = slot.get("narrationStatus")
                        if status in ["Generating", "Generation Failed"]:
                            raise ProjectValidationError(
                                "Export is blocked because AI narration generation is active or has failed on one or more slots.",
                                f"Slot {slot.get('id')} has invalid narration status: {status}"
                            )
                except ProjectValidationError:
                    raise
                except Exception as e:
                    logger.error(f"RenderService: Failed to read project narration status: {e}")

        job_id = str(uuid.uuid4())
        db.add(RenderJob(
            id=job_id, project_uuid=project_uuid, status="QUEUED",
            progress=0.0, message="Queued in render queue...",
            started_at=datetime.datetime.now(datetime.timezone.utc),
            cancel_requested=False, ffmpeg_command=""
        ))
        db.commit()
        return job_id

    def execute_render(self, db: Session, job_id: str):
        """Alias for compatibility with RenderWorker."""
        return self.execute_render_job(db, job_id)

    # ════════════════════════════════════════════════════════════════════
    # FIXED: execute_render_job - better error handling with proper logs
    # ════════════════════════════════════════════════════════════════════
    def execute_render_job(self, db: Session, job_id: str):
        """Execute a single render job through all pipeline phases."""
        logger.info(f"RenderService: Executing job {job_id}")
        timer = RenderTimer(job_id)
        temp_files = []

        job = db.query(RenderJob).filter(RenderJob.id == job_id).first()
        if not job:
            logger.error(f"RenderService: Job {job_id} not found.")
            return

        try:
            # PHASE 1: PREPARING
            self._update_job(db, job, "PREPARING", 5.0, "Loading project configuration...")
            project, project_state, active_slots = self._validator.validate_all(db, job.project_uuid)

            # project_state is the content sub-dict extracted from project.json.
            # ffmpeg_builder resolves AI narration paths via project_state.get("folder"),
            # but "folder" lives at the top level of project.json, not inside "content".
            # Inject it here so the builder can locate voice.wav files correctly.
            if "folder" not in project_state:
                project_state["folder"] = project.folder
            
            logger.info(f"RenderService: Found {len(active_slots)} active slots")
            for idx, slot in enumerate(active_slots):
                logger.info(f"RenderService: Slot {idx+1}: {slot.get('id')} -> {slot.get('localPath')}")
            
            self._update_job(db, job, "PREPARING", 8.0, "Generating overlay images...")
            clips_overlays, source_hashes, clip_has_audio = self._overlay_pipeline.prepare(db, project_state, active_slots)
            audio_config = self._audio_pipeline.resolve_with_db_flags(project_state, active_slots, clip_has_audio)
            
            timer.mark("overlays_done")

            # PHASE 2: RENDERING — compile
            self._update_job(db, job, "RENDERING", 15.0, "Preparing audio mixing tracks...")
            mp4_path, _ = self._export_service.get_output_paths(project.name)
            plan = self._compiler.compile(project_state, clips_overlays, audio_config, mp4_path)
            job.ffmpeg_command = " ".join(plan.command)
            self._update_job(db, job, "RENDERING", 20.0, "Starting FFmpeg encoder process...")
            timer.mark("compile_done")

            # PHASE 3: ENCODING
            self._update_job(db, job, "ENCODING", 20.0, "Encoding frames...")
            
            def on_progress(info: dict):
                try:
                    fresh = db.query(RenderJob).filter(RenderJob.id == job_id).first()
                    if fresh:
                        if info.get("progress", 0) > fresh.progress:
                            fresh.progress = info.get("progress", 0)
                        fresh.elapsed_seconds = info.get("elapsed", 0)
                        fresh.remaining_seconds = info.get("remaining", 0)
                        fresh.fps = info.get("fps", 0)
                        fresh.speed = info.get("speed", 0)
                        fresh.frame = info.get("frame", 0)
                        fresh.bitrate = info.get("bitrate", "0k")
                        fresh.message = f"Encoding frames... ({fresh.elapsed_seconds:.1f}s)"
                        db.commit()
                except Exception as e:
                    logger.error(f"RenderService: Progress update error: {e}")

            def check_cancelled() -> bool:
                try:
                    fresh = db.query(RenderJob).filter(RenderJob.id == job_id).first()
                    return fresh is not None and fresh.cancel_requested
                except:
                    return False

            # ════════════════════════════════════════════════════════════════════
            # FIXED: REMOVED timeout_seconds parameter (not supported in this version)
            # ════════════════════════════════════════════════════════════════════
            logger.info(f"RenderService: Starting FFmpeg execution with {len(plan.input_files)} input files")
            self._executor.execute(plan=plan, on_progress=on_progress, check_cancelled=check_cancelled)
            # ════════════════════════════════════════════════════════════════════
            timer.mark("encoding_done")

            # PHASE 4: FINALIZING
            self._update_job(db, job, "FINALIZING", 90.0, "Writing export metadata...")
            render_duration = round(timer.total(), 2)
            self._export_pipeline.finalize(
                plan=plan, project_uuid=project.uuid, project_name=project.name,
                project_state=project_state, music_rel_path=audio_config.music_rel_path,
                source_hashes=source_hashes, render_duration_sec=render_duration,
                ffmpeg_version=self.ffmpeg_version
            )
            timer.mark("export_done")

            # PHASE 5: COMPLETED
            job.status = "COMPLETED"
            job.progress = 100.0
            job.message = "Rendering completed successfully."
            job.completed_at = datetime.datetime.now(datetime.timezone.utc)
            job.output_path = mp4_path.name
            job.duration = plan.expected_duration
            db.commit()

            timer.log_summary()
            logger.info(f"RenderService: Job {job_id} completed — {mp4_path.name}")

        except subprocess.TimeoutExpired as e:
            logger.error(f"RenderService: Job {job_id} timed out: {e}")
            self._handle_failure(db, job_id, f"Rendering timed out: {str(e)}")
            if 'plan' in locals() and plan:
                self._cleanup_output_files(plan)
            raise

        except FileNotFoundError as e:
            # ── Full traceback so the EXACT missing path is visible in logs ────
            logger.error(f"RenderService: Job {job_id} — FileNotFoundError: {e}")
            logger.error(traceback.format_exc())
            if 'plan' in locals() and plan:
                logger.error("RenderService: Input files registered in RenderPlan at time of failure:")
                for i, f_path in enumerate(plan.input_files):
                    exists = Path(f_path).exists()
                    logger.error(f"  [{i}] {'OK    ' if exists else 'MISSING'} -> {f_path}")
                logger.error(f"  OUTPUT -> {plan.output_file}")
                self._cleanup_output_files(plan)
            self._handle_failure(db, job_id, f"File not found: {str(e)}")
            raise

        except Exception as e:
            logger.error(f"RenderService: Job {job_id} failed with error: {str(e)}")
            logger.error(traceback.format_exc())
            
            error_msg = str(e)
            if hasattr(e, 'user_message'):
                error_msg = e.user_message
            elif hasattr(e, 'message'):
                error_msg = e.message
            
            self._handle_failure(db, job_id, f"Rendering failed: {error_msg}")
            if 'plan' in locals() and plan:
                self._cleanup_output_files(plan)
            raise

        finally:
            self._export_pipeline.cleanup(temp_files)
    # ════════════════════════════════════════════════════════════════════

    def _handle_failure(self, db: Session, job_id: str, message: str):
        """Handle job failure with proper error reporting."""
        try:
            fresh = db.query(RenderJob).filter(RenderJob.id == job_id).first()
            if fresh:
                if fresh.cancel_requested:
                    fresh.status = "CANCELLED"
                    fresh.message = "Rendering cancelled by user request."
                else:
                    fresh.status = "FAILED"
                    fresh.message = message
                fresh.completed_at = datetime.datetime.now(datetime.timezone.utc)
                db.commit()
                logger.info(f"RenderService: Job {job_id} marked as FAILED: {message}")
        except Exception as e:
            logger.error(f"RenderService: Failed to update job status: {e}")

    def _cleanup_output_files(self, plan):
        """Clean up failed output files."""
        try:
            out_mp4 = Path(plan.output_file)
            out_json = out_mp4.with_suffix(".json")
            if out_mp4.exists():
                out_mp4.unlink()
                logger.info(f"RenderService: Deleted failed output file: {out_mp4}")
            if out_json.exists():
                out_json.unlink()
        except Exception as ex:
            logger.error(f"Failed to delete failed output files: {ex}")

    @staticmethod
    def _update_job(db: Session, job: RenderJob, status: str, progress: float, message: str):
        job.status = status
        job.progress = progress
        job.message = message
        db.commit()

    def cancel_render_job(self, db: Session, job_id: str):
        """Mark a job's cancel_requested flag as True in the database."""
        job = db.query(RenderJob).filter(RenderJob.id == job_id).first()
        if not job:
            raise ValueError(f"Render job {job_id} not found.")
        job.cancel_requested = True
        db.commit()
        logger.info(f"RenderService: Marked job {job_id} for cancellation.")

    def _resolve_ffmpeg_version(self) -> str:
        try:
            res = subprocess.run(
                [self._ffmpeg_path, "-version"],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0,
                timeout=10
            )
            return res.stdout.split("\n")[0]
        except Exception:
            return "unknown"