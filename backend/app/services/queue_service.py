import queue
import threading
from app.utils.logger import logger
from database.db import SessionLocal
from workers.download_worker import DownloadWorker
from app.constants.download import DOWNLOAD_WORKERS

class QueueService:
    def __init__(self):
        self.job_queue = queue.Queue()
        self.workers = []
        self.running = False
        self.download_service = None

    def configure(self, download_service, session_id: str = ""):
        self.download_service = download_service
        self.session_id = session_id
        logger.info("QueueService: Injected DownloadService dependency.")

    def start_workers(self):
        return self.start()

    def stop_workers(self):
        return self.stop()

    def start(self):
        if self.running:
            return
        if not self.download_service:
            raise RuntimeError("QueueService: cannot start, DownloadService is not configured/injected.")

        self.running = True
        logger.info(f"QueueService: Starting {DOWNLOAD_WORKERS} workers...")
        
        for i in range(DOWNLOAD_WORKERS):
            t = threading.Thread(
                target=self._worker_loop,
                name=f"DownloadWorkerThread-{i}",
                daemon=True
            )
            t.start()
            self.workers.append(t)
            logger.info(f"Worker Started: DownloadWorkerThread-{i}")

    def stop(self):
        self.running = False
        for _ in range(len(self.workers)):
            self.job_queue.put(None)
            
        for t in self.workers:
            t.join(timeout=3)
        self.workers = []
        logger.info("QueueService: Stopped all workers.")

    def add_job(self, job_id: str):
        self.job_queue.put(job_id)
        logger.info(f"Queue Created: Job {job_id} queued.")

    def _worker_loop(self):
        if not self.download_service:
            logger.error("QueueService Worker Thread: DownloadService dependency is not set!")
            return

        worker = DownloadWorker(download_service=self.download_service, session_id=getattr(self, 'session_id', ''))
        
        while self.running:
            try:
                job_id = self.job_queue.get(timeout=1.0)
                if job_id is None:
                    break
                    
                logger.info(f"Worker processing job {job_id}")
                
                db = SessionLocal()
                try:
                    worker.process_job(db, job_id)
                finally:
                    db.close()
                    
                logger.info(f"Worker Finished processing job {job_id}")
                self.job_queue.task_done()
            except queue.Empty:
                continue
            except Exception as e:
                logger.error(f"Error in queue loop: {e}")

# Global singleton queue service
queue_service = QueueService()

def get_queue_service() -> QueueService:
    return queue_service
