import time
from typing import Dict, Optional
from app.utils.logger import logger


class RenderTimer:
    """Tracks timing checkpoints across render pipeline phases.
    Provides structured diagnostics logging and metadata serialization.
    """

    def __init__(self, job_id: str):
        self.job_id = job_id
        self._marks: Dict[str, float] = {}
        self._start = time.perf_counter()
        self.mark("start")

    def mark(self, label: str) -> float:
        """Record a named timing checkpoint. Returns elapsed seconds since start."""
        t = time.perf_counter()
        self._marks[label] = t
        return round(t - self._start, 3)

    def elapsed(self, from_label: str, to_label: Optional[str] = None) -> float:
        """Compute elapsed seconds between two checkpoints.
        If to_label omitted, uses current time.
        """
        start = self._marks.get(from_label, self._start)
        if to_label:
            end = self._marks.get(to_label, time.perf_counter())
        else:
            end = time.perf_counter()
        return round(end - start, 3)

    def total(self) -> float:
        """Total elapsed seconds since timer was created."""
        return round(time.perf_counter() - self._start, 3)

    def log_summary(self):
        """Emit structured timing diagnostics to the application logger."""
        logger.info(f"[Timing] Job {self.job_id[:8]} diagnostics:")
        labels = list(self._marks.keys())
        for i in range(len(labels) - 1):
            elapsed = self.elapsed(labels[i], labels[i + 1])
            logger.info(f"  [Timing] {labels[i]} -> {labels[i+1]}: {elapsed}s")
        logger.info(f"  [Timing] Total Render Time: {self.total()}s")

        # Try to log memory and CPU usage if psutil is available
        try:
            import psutil
            import os
            proc = psutil.Process(os.getpid())
            mem_mb = round(proc.memory_info().rss / 1024 / 1024, 1)
            cpu_times = proc.cpu_times()
            logger.info(f"  [Timing] Peak Memory RSS: {mem_mb} MB")
            logger.info(f"  [Timing] CPU User Time: {cpu_times.user:.2f}s")
        except ImportError:
            pass
        except Exception:
            pass

    def to_dict(self) -> dict:
        """Serialize timing data to a dictionary for inclusion in export metadata."""
        result = {}
        labels = list(self._marks.keys())
        for i in range(len(labels) - 1):
            key = f"{labels[i]}_to_{labels[i+1]}_seconds"
            result[key] = self.elapsed(labels[i], labels[i + 1])
        result["total_seconds"] = self.total()
        return result
