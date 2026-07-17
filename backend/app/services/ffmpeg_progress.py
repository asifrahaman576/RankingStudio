import re
from typing import Optional, Dict, Any

class FFmpegProgressParser:
    def __init__(self, total_duration: float):
        self.total_duration = total_duration
        self.time_pattern = re.compile(r"time=(\d+):(\d+):(\d+\.\d+)")
        self.frame_pattern = re.compile(r"frame=\s*(\d+)")
        self.fps_pattern = re.compile(r"fps=\s*([\d\.]+)")
        self.speed_pattern = re.compile(r"speed=\s*([\d\.]+)(?:x)?")
        self.bitrate_pattern = re.compile(r"bitrate=\s*([\d\.\w/]+)")

    def parse_line(self, line: str) -> Optional[Dict[str, Any]]:
        """
        Parses FFmpeg stdout/stderr output line for encoding progress metrics.
        Returns a dictionary containing elapsed, remaining, progress, fps, speed, frame, and bitrate.
        """
        time_match = self.time_pattern.search(line)
        if time_match:
            hours, minutes, seconds = time_match.groups()
            elapsed_sec = float(hours) * 3600 + float(minutes) * 60 + float(seconds)
            
            # Map encoding phase progress: 20% to 85% range
            pct = 20.0
            if self.total_duration > 0:
                pct = 20.0 + min((elapsed_sec / self.total_duration) * 65.0, 65.0)

            # Check other optional parameters
            frame_match = self.frame_pattern.search(line)
            fps_match = self.fps_pattern.search(line)
            speed_match = self.speed_pattern.search(line)
            bitrate_match = self.bitrate_pattern.search(line)

            frame = int(frame_match.group(1)) if frame_match else 0
            fps = float(fps_match.group(1)) if fps_match else 0.0
            speed = float(speed_match.group(1)) if speed_match else 0.0
            bitrate = bitrate_match.group(1) if bitrate_match else "0k"

            # Calculate remaining seconds based on processing speed or simple subtract
            # Speed is in "x" (multiplier of real-time). If speed is 2.0x, encoding 1 second takes 0.5s.
            remaining_sec = max(0.0, self.total_duration - elapsed_sec)

            return {
                "elapsed": round(elapsed_sec, 2),
                "remaining": round(remaining_sec, 2),
                "progress": round(pct, 1),
                "frame": frame,
                "fps": fps,
                "speed": speed,
                "bitrate": bitrate
            }
        return None
