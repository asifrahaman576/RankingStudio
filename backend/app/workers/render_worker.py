from sqlalchemy.orm import Session
from app.utils.logger import logger

class RenderWorker:
    def __init__(self, render_service):
        self.render_service = render_service

    def process_job(self, db: Session, job_id: str):
        logger.info(f"RenderWorker: Executing render job: {job_id}")
        try:
            self.render_service.execute_render(db, job_id)
        except Exception as e:
            logger.error(f"RenderWorker: Critical execution failure on job {job_id}: {e}")
            raise
