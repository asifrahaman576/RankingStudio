import os
import json
import subprocess
import shutil
from pathlib import Path
from app.utils.config import settings
from app.utils.logger import logger
from app.schemas.video_metadata import VideoMetadata
from app.constants.download import FFPROBE_TIMEOUT

class MetadataService:
    def __init__(self):
        ffmpeg_bin = settings.ffmpeg_path
        
        # Resolve ffprobe binary adjacent to ffmpeg or from PATH
        if ffmpeg_bin.endswith("ffmpeg"):
            ffprobe_bin = ffmpeg_bin[:-6] + "ffprobe"
        elif ffmpeg_bin.endswith("ffmpeg.exe"):
            ffprobe_bin = ffmpeg_bin[:-10] + "ffprobe.exe"
        else:
            ffprobe_bin = "ffprobe"
            
        self.ffprobe_path = shutil.which(ffprobe_bin) or ffprobe_bin
        logger.info(f"MetadataService: Resolved ffprobe executable path once: {self.ffprobe_path}")

    def extract_metadata(self, filepath: Path) -> VideoMetadata:
        cmd = [
            self.ffprobe_path,
            "-v", "error",
            "-show_format",
            "-show_streams",
            "-of", "json",
            filepath.as_posix()
        ]
        
        logger.info(f"Extracting metadata using ffprobe for: {filepath.name}")
        try:
            res = subprocess.run(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                timeout=FFPROBE_TIMEOUT,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0
            )
            if res.returncode != 0:
                logger.error(f"ffprobe failed: {res.stderr}")
                raise RuntimeError(f"ffprobe extraction failed: {res.stderr}")
                
            data = json.loads(res.stdout)
            streams = data.get("streams", [])
            format_info = data.get("format", {})
            
            duration = float(format_info.get("duration", 0.0))
            file_size = int(format_info.get("size", 0))
            
            width = 0
            height = 0
            fps = 0.0
            video_codec = ""
            audio_codec = ""
            
            for stream in streams:
                codec_type = stream.get("codec_type")
                if codec_type == "video":
                    width = int(stream.get("width", 0))
                    height = int(stream.get("height", 0))
                    video_codec = stream.get("codec_name", "")
                    
                    r_frame_rate = stream.get("r_frame_rate", "0/0")
                    if "/" in r_frame_rate:
                        parts = r_frame_rate.split("/")
                        try:
                            num = float(parts[0])
                            den = float(parts[1])
                            if den != 0:
                                fps = round(num / den, 2)
                        except ValueError:
                            pass
                elif codec_type == "audio":
                    audio_codec = stream.get("codec_name", "")
            
            if duration == 0.0:
                for stream in streams:
                    if stream.get("codec_type") == "video" and "duration" in stream:
                        try:
                            duration = float(stream["duration"])
                            break
                        except ValueError:
                            pass
                            
            logger.info("Metadata extracted.")
            return VideoMetadata(
                duration=duration,
                width=width,
                height=height,
                fps=fps,
                videoCodec=video_codec,
                audioCodec=audio_codec,
                fileSize=file_size
            )
            
        except Exception as e:
            logger.error(f"Metadata extraction failed for {filepath.name}: {e}")
            raise
