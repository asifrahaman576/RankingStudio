import datetime
from sqlalchemy.orm import Session
from models.models import DownloadJob
from app.utils.logger import logger
from app.constants.download import DOWNLOAD_PROGRESS_MAX

class DownloadWorker:
    def __init__(self, download_service, session_id: str = ""):
        self.download_service = download_service
        self.session_id = session_id

    def process_job(self, db: Session, job_id: str):
        job = db.query(DownloadJob).filter(DownloadJob.id == job_id).first()
        if not job:
            logger.error(f"DownloadJob {job_id} not found.")
            return

        url = job.source_url  # Read URL from dedicated column instead of overloading message
        logger.info(f"Download Started: Job={job_id}, URL={url}")

        job.status = "DOWNLOADING"
        job.started_at = datetime.datetime.now(datetime.timezone.utc)
        job.progress = 0.0
        job.message = "Initializing download..."
        db.commit()

        try:
            asset = self.download_service.download_asset(db, job, url, session_id=self.session_id)
            
            job.status = "COMPLETED"
            job.progress = DOWNLOAD_PROGRESS_MAX
            job.message = "Download completed successfully."
            job.completed_at = datetime.datetime.now(datetime.timezone.utc)
            db.commit()
            logger.info(f"Download Completed: Job={job_id}, Cache Hash={asset.hash}")
            
        except Exception as e:
            db.rollback()
            job = db.query(DownloadJob).filter(DownloadJob.id == job_id).first()
            if job:
                job.status = "FAILED"
                job.completed_at = datetime.datetime.now(datetime.timezone.utc)
                job.error_code = e.__class__.__name__
                job.error_message = str(e)
                job.message = f"Error: {str(e)}"
                db.commit()
            logger.error(f"Download Failed: Job={job_id}, Error={str(e)}")
