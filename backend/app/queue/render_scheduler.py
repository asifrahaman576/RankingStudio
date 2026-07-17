import queue
from typing import Optional

from app.utils.logger import logger


class RenderScheduler:
    """Scheduling abstraction for the render job queue.

    Current implementation: FIFO ordering (first-in, first-out).
    Architecture hooks are provided for future priority, retry, and pause/resume support.
    """

    def schedule(self, job_id: str, job_queue: queue.Queue) -> None:
        """Enqueue a job for execution.

        Current behavior: FIFO. Future: priority-aware ordering.

        Args:
            job_id: The render job UUID to schedule.
            job_queue: The underlying queue.Queue instance owned by RenderQueue.
        """
        job_queue.put(job_id)
        logger.info(f"RenderScheduler: Scheduled job {job_id}")

    def cancel(self, job_id: str) -> bool:
        """Request cancellation of a pending or running job.

        Current behavior: cancellation is handled via the DB cancel_requested flag
        (set by the cancel API endpoint). This hook exists for future scheduler-level
        preemption support.

        Args:
            job_id: The render job UUID to cancel.

        Returns:
            True if a cancellation signal was accepted.
        """
        logger.info(f"RenderScheduler: Cancel requested for job {job_id} (handled via DB flag)")
        return True

    def retry(self, job_id: str, job_queue: queue.Queue) -> None:
        """Re-enqueue a previously failed job.

        Current behavior: re-enqueues as a standard FIFO job.
        Future: may apply exponential backoff or priority elevation.

        Args:
            job_id: The render job UUID to retry.
            job_queue: The underlying queue.Queue instance.
        """
        job_queue.put(job_id)
        logger.info(f"RenderScheduler: Re-enqueued job {job_id} for retry")

    def can_accept(self) -> bool:
        """Check whether the scheduler can accept a new job.

        Current behavior: always True (no capacity limits).
        Future: may check active job count, memory usage, or CPU load.

        Returns:
            True if a new job can be accepted.
        """
        return True

    def get_next(self, job_queue: queue.Queue, timeout: float = 1.0) -> Optional[str]:
        """Dequeue the next job for processing.

        Current behavior: FIFO — returns whatever is at the front of the queue.
        Future: may implement priority-aware selection.

        Args:
            job_queue: The underlying queue.Queue instance.
            timeout: Seconds to wait for a job before raising queue.Empty.

        Returns:
            Job ID string, or None if the sentinel value was received.

        Raises:
            queue.Empty: If no job is available within timeout.
        """
        return job_queue.get(timeout=timeout)
