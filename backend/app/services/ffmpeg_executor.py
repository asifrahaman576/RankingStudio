import subprocess
import os
import threading
import re
from pathlib import Path
from typing import Callable, Optional

from app.utils.logger import logger
from app.models.render_plan import RenderPlan


class FFmpegExecutor:
    """Executes FFmpeg render plans with progress monitoring."""

    def __init__(self, ffmpeg_path: str):
        self.ffmpeg_path = ffmpeg_path
        self._process: Optional[subprocess.Popen] = None
        self._stop_monitoring = False
        self._validate_ffmpeg()

    def _validate_ffmpeg(self):
        """Validate that FFmpeg exists and is executable."""
        if not os.path.exists(self.ffmpeg_path):
            # Try to find ffmpeg in PATH
            import shutil
            path_ffmpeg = shutil.which("ffmpeg")
            if path_ffmpeg:
                self.ffmpeg_path = path_ffmpeg
                logger.info(f"FFmpegExecutor: Found ffmpeg in PATH: {self.ffmpeg_path}")
            else:
                raise FileNotFoundError(f"FFmpeg not found at: {self.ffmpeg_path}")

    # ════════════════════════════════════════════════════════════════════
    # FIXED: execute - removed timeout_seconds (not supported in this version)
    # ════════════════════════════════════════════════════════════════════
    def execute(
        self,
        plan: RenderPlan,
        on_progress: Optional[Callable[[dict], None]] = None,
        check_cancelled: Optional[Callable[[], bool]] = None
    ):
        """Execute the FFmpeg command with progress monitoring."""
        cmd = plan.command
        logger.info(f"FFmpegExecutor: Executing FFmpeg command")
        logger.info(f"FFmpegExecutor: FFmpeg path: {self.ffmpeg_path}")

        # ── PRE-FLIGHT: verify every input file exists before launching FFmpeg ──
        logger.debug(f"FFmpegExecutor: Pre-flight check — {len(plan.input_files)} input file(s):")
        missing_inputs = []
        for idx, fpath in enumerate(plan.input_files):
            exists = Path(fpath).exists()
            logger.debug(f"  INPUT[{idx}] {'OK    ' if exists else 'MISSING'} -> {fpath}")
            if not exists:
                missing_inputs.append(fpath)

        output_parent = Path(plan.output_file).parent
        logger.debug(f"  OUTPUT          -> {plan.output_file}")
        logger.debug(f"  OUTPUT_DIR_OK   -> {output_parent.exists()} ({output_parent})")


        if missing_inputs:
            # Raise now — no point starting FFmpeg with missing inputs
            paths_str = "\n  ".join(missing_inputs)
            raise FileNotFoundError(
                f"Pre-flight failed: {len(missing_inputs)} input file(s) not found:\n  {paths_str}"
            )
        # ── END PRE-FLIGHT ────────────────────────────────────────────────────────────────────────────

        # Create output directory if it doesn't exist
        output_dir = Path(plan.output_file).parent
        output_dir.mkdir(parents=True, exist_ok=True)
        logger.info(f"FFmpegExecutor: Output directory: {output_dir}")

        # Check if FFmpeg exists
        if not os.path.exists(self.ffmpeg_path):
            raise FileNotFoundError(f"FFmpeg not found at: {self.ffmpeg_path}")

        # Start the FFmpeg process
        creationflags = subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0

        try:
            logger.info(f"FFmpegExecutor: Starting FFmpeg process...")
            self._process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
                creationflags=creationflags,
                universal_newlines=True
            )
            logger.info(f"FFmpegExecutor: FFmpeg process started with PID: {self._process.pid}")
        except FileNotFoundError:
            raise FileNotFoundError(f"FFmpeg not found at: {self.ffmpeg_path}. Please ensure FFmpeg is installed.")
        except Exception as e:
            raise Exception(f"Failed to start FFmpeg: {str(e)}")

        # Monitor progress in a separate thread
        self._stop_monitoring = False
        monitor_thread = threading.Thread(
            target=self._monitor_progress,
            args=(plan, on_progress, check_cancelled),
            daemon=True
        )
        monitor_thread.start()

        try:
            # Wait for the process
            stdout, stderr = self._process.communicate()
            
            if self._process.returncode != 0:
                error_msg = stderr or stdout or "Unknown FFmpeg error"
                logger.error(f"FFmpegExecutor: FFmpeg failed with code {self._process.returncode}")
                logger.error(f"FFmpegExecutor: FFmpeg stderr (full):\n{stderr}")

                if "No such file or directory" in error_msg:
                    # ── Extract the EXACT path FFmpeg tried to open ─────────────────────
                    import re as _re
                    # FFmpeg prints: filename: No such file or directory
                    enoent_matches = _re.findall(
                        r"^(.*?):\s*No such file or directory",
                        error_msg,
                        _re.MULTILINE
                    )
                    if enoent_matches:
                        for missing_path in enoent_matches:
                            missing_path = missing_path.strip()
                            logger.error(f"FFmpegExecutor: MISSING PATH identified by FFmpeg: '{missing_path}'")
                            logger.error(f"FFmpegExecutor: Path exists on disk: {Path(missing_path).exists()}")
                    raise FileNotFoundError(
                        f"FFmpeg could not open file: {enoent_matches[0].strip() if enoent_matches else 'see stderr above'}\n"
                        f"Full FFmpeg stderr:\n{error_msg}"
                    )
                elif "Invalid argument" in error_msg:
                    raise ValueError(f"FFmpeg invalid argument: {error_msg}")
                else:
                    raise RuntimeError(f"FFmpeg failed: {error_msg}")
            
            logger.info("FFmpegExecutor: FFmpeg completed successfully")
            
        except Exception as e:
            logger.error(f"FFmpegExecutor: Error during execution: {e}")
            if self._process:
                self._process.kill()
                self._process.wait()
            raise
        finally:
            self._stop_monitoring = True
            if monitor_thread.is_alive():
                monitor_thread.join(timeout=2)
            self._process = None
    # ════════════════════════════════════════════════════════════════════

    def _monitor_progress(
        self,
        plan: RenderPlan,
        on_progress: Optional[Callable[[dict], None]],
        check_cancelled: Optional[Callable[[], bool]]
    ):
        """Monitor FFmpeg progress from stderr output."""
        if not self._process:
            return

        total_duration = plan.expected_duration
        logger.info(f"FFmpegExecutor: Expected duration: {total_duration}s")

        # FFmpeg progress patterns
        time_pattern = r"time=(\d+):(\d+):(\d+\.\d+)"
        frame_pattern = r"frame=\s*(\d+)"
        fps_pattern = r"fps=\s*(\d+\.?\d*)"
        speed_pattern = r"speed=\s*(\d+\.?\d*)x"
        bitrate_pattern = r"bitrate=\s*(\d+\.?\d*)kbits/s"

        while not self._stop_monitoring and self._process:
            try:
                line = self._process.stderr.readline()
                if not line:
                    break

                line = line.strip()
                
                if not any(x in line for x in ['frame=', 'time=', 'fps=', 'speed=']):
                    continue

                progress_data = {}
                
                time_match = re.search(time_pattern, line)
                if time_match:
                    hours = int(time_match.group(1))
                    minutes = int(time_match.group(2))
                    seconds = float(time_match.group(3))
                    current_time = hours * 3600 + minutes * 60 + seconds
                    progress_data['current_time'] = current_time
                    if total_duration > 0:
                        progress_data['progress'] = min(100, (current_time / total_duration) * 100)
                        progress_data['elapsed'] = current_time
                
                frame_match = re.search(frame_pattern, line)
                if frame_match:
                    progress_data['frame'] = int(frame_match.group(1))
                
                fps_match = re.search(fps_pattern, line)
                if fps_match:
                    progress_data['fps'] = float(fps_match.group(1))
                
                speed_match = re.search(speed_pattern, line)
                if speed_match:
                    progress_data['speed'] = float(speed_match.group(1))
                    if 'current_time' in progress_data and progress_data['speed'] > 0:
                        remaining = (total_duration - progress_data['current_time']) / progress_data['speed']
                        progress_data['remaining'] = max(0, remaining)
                
                bitrate_match = re.search(bitrate_pattern, line)
                if bitrate_match:
                    progress_data['bitrate'] = bitrate_match.group(1) + 'k'

                if on_progress and progress_data:
                    try:
                        on_progress(progress_data)
                    except Exception as e:
                        logger.error(f"FFmpegExecutor: Progress callback error: {e}")

                if check_cancelled and check_cancelled():
                    logger.info("FFmpegExecutor: Cancellation requested")
                    self._process.terminate()
                    break

            except Exception as e:
                logger.error(f"FFmpegExecutor: Progress monitoring error: {e}")
                break

    def cancel(self):
        """Cancel the currently running FFmpeg process."""
        if self._process:
            logger.info("FFmpegExecutor: Cancelling FFmpeg process")
            self._process.terminate()
            try:
                self._process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._process.kill()
                self._process.wait()
            self._process = None