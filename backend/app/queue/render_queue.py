import queue
import threading
from app.utils.logger import logger
from app.queue.render_scheduler import RenderScheduler


class RenderQueue:
    """Single-threaded background queue for sequential render job processing.

    Delegates all scheduling decisions to RenderScheduler.
    Preserves current FIFO behavior and boot restoration semantics.
    """

    def __init__(self):
        self.job_queue = queue.Queue()
        self.worker_thread = None
        self.running = False
        self.render_service = None
        self.scheduler = RenderScheduler()

    def configure(self, render_service):
        self.render_service = render_service
        logger.info("RenderQueue: Injected RenderService dependency.")

    def start(self):
        if self.running:
            return
        if not self.render_service:
            raise RuntimeError("RenderQueue: cannot start — RenderService is not configured.")

        self.running = True
        self.worker_thread = threading.Thread(
            target=self._worker_loop,
            name="RenderWorkerThread",
            daemon=True
        )
        self.worker_thread.start()
        logger.info("RenderQueue: Started single background RenderWorkerThread (Max 1 Render at a time).")

    def stop(self):
        self.running = False
        self.job_queue.put(None)  # sentinel to unblock the worker
        if self.worker_thread:
            self.worker_thread.join(timeout=3)
            self.worker_thread = None
        logger.info("RenderQueue: Stopped RenderWorkerThread.")

    def add_job(self, job_id: str):
        """Enqueue a job via the RenderScheduler."""
        self.scheduler.schedule(job_id, self.job_queue)

    def restore_queued_jobs(self, db):
        """On boot, restore any interrupted jobs and re-enqueue them."""
        logger.info("Queue Restoration Started...")
        from models.models import RenderJob

        restorable_statuses = ["QUEUED", "PREPARING", "RENDERING", "ENCODING"]
        interrupted = (
            db.query(RenderJob)
            .filter(RenderJob.status.in_(restorable_statuses))
            .order_by(RenderJob.started_at.asc())
            .all()
        )

        restored_count = 0
        for job in interrupted:
            job.status = "QUEUED"
            job.progress = 0.0
            job.message = "Queued (Restored after unexpected shutdown)..."
            job.elapsed_seconds = 0.0
            job.remaining_seconds = 0.0
            job.fps = 0.0
            job.speed = 0.0
            job.frame = 0
            job.bitrate = "0k"
            db.add(job)
            db.commit()
            self.add_job(job.id)
            restored_count += 1

        logger.info(f"Queue Restoration Finished. Restored {restored_count} jobs.")

    def _worker_loop(self):
        from app.workers.render_worker import RenderWorker
        from database.db import SessionLocal

        worker = RenderWorker(render_service=self.render_service)

        while self.running:
            try:
                job_id = self.scheduler.get_next(self.job_queue, timeout=1.0)
                if job_id is None:
                    break

                logger.info(f"RenderQueue Worker: Processing job {job_id}")
                db = SessionLocal()
                try:
                    worker.process_job(db, job_id)
                except Exception as ex:
                    logger.error(f"RenderQueue Worker: Unhandled exception in job {job_id}: {ex}")
                finally:
                    db.close()

                logger.info(f"RenderQueue Worker: Finished job {job_id}")
                self.job_queue.task_done()

            except queue.Empty:
                continue
            except Exception as e:
                logger.error(f"RenderQueue: Error in worker loop: {e}")


# Global singleton
render_queue = RenderQueue()


def get_render_queue() -> RenderQueue:
    return render_queue
