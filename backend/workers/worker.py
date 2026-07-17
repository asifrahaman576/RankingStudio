import threading
import queue
import time
from app.utils.logger import logger

class BackgroundWorker:
    def __init__(self):
        self.task_queue = queue.Queue()
        self.worker_thread = None
        self.running = False

    def start(self):
        if self.running:
            return
        self.running = True
        self.worker_thread = threading.Thread(target=self._run_loop, name="BackgroundWorkerThread", daemon=True)
        self.worker_thread.start()
        logger.info("Background worker thread started.")

    def stop(self):
        self.running = False
        self.task_queue.put(None)
        if self.worker_thread:
            self.worker_thread.join(timeout=3)
        logger.info("Background worker thread stopped.")

    def add_task(self, task_name: str, payload: dict):
        self.task_queue.put((task_name, payload))
        logger.info(f"Task '{task_name}' queued.")

    def _run_loop(self):
        while self.running:
            try:
                task = self.task_queue.get(timeout=1.0)
                if task is None:
                    break
                task_name, payload = task
                logger.info(f"Executing background job: {task_name}")
                # Placeholder execution
                time.sleep(0.1)
                logger.info(f"Finished background job: {task_name}")
                self.task_queue.task_done()
            except queue.Empty:
                continue
            except Exception as e:
                logger.error(f"Error in worker thread: {e}")

background_worker = BackgroundWorker()

def get_background_worker() -> BackgroundWorker:
    return background_worker
