import os
import sys
from pathlib import Path
from typing import Any, Dict, List
from pydantic_settings import BaseSettings
from pydantic import Field


from dotenv import load_dotenv

# Resolve project root and environment file path
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent.parent
ENV_FILE = PROJECT_ROOT / ".env"

# Load environment variables from .env explicitly
load_dotenv(ENV_FILE)


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # ── Paths ──────────────────────────────────────────────────────────────────
    project_root: Path = Field(
        default=Path(__file__).resolve().parent.parent.parent.parent,
        description="Root directory of the project"
    )

    yt_dlp_path: str = Field(default="yt-dlp", description="Path or command for yt-dlp executable")
    cache_directory: Path = Field(default=Path("runtime/cache"), description="Cache directory path relative to project root or absolute")
    autosave_interval: int = Field(default=300, description="Autosave interval in seconds")
    default_bitrate: str = Field(default="12000k", description="Default rendering bitrate")
    azure_speech_key: str = Field(default="", description="Azure AI Speech subscription key")
    azure_speech_region: str = Field(default="", description="Azure AI Speech region")

    @property
    def runtime_dir(self) -> Path:
        """Runtime directory for cache, temp, and database files."""
        return self.project_root / "runtime"

    @property
    def assets_dir(self) -> Path:
        """Assets directory for videos, fonts, and badges."""
        return self.project_root / "assets"

    @property
    def projects_dir(self) -> Path:
        """Projects directory for saved project files."""
        return self.runtime_dir / "projects"

    @property
    def exports_dir(self) -> Path:
        """Exports directory for rendered videos."""
        return self.runtime_dir / "exports"

    @property
    def cache_dir(self) -> Path:
        """Cache directory for temporary files."""
        if isinstance(self.cache_directory, Path):
            return self.cache_directory if self.cache_directory.is_absolute() else self.project_root / self.cache_directory
        return self.project_root / Path(str(self.cache_directory))

    @property
    def temp_dir(self) -> Path:
        """Temp directory for temporary files."""
        return self.runtime_dir / "temp"

    @property
    def videos_dir(self) -> Path:
        """Videos directory for downloaded video assets."""
        return self.assets_dir / "videos"

    @property
    def fonts_dir(self) -> Path:
        """Fonts directory for custom fonts."""
        return self.assets_dir / "fonts"

    @property
    def assets_videos(self) -> Path:
        """Videos directory for downloaded asset videos."""
        return self.assets_dir / "videos"

    @property
    def badges_dir(self) -> Path:
        """Badges directory for rank badge SVGs."""
        return self.assets_dir / "badges"

    @property
    def logs_dir(self) -> Path:
        """Logs directory for log files."""
        return self.runtime_dir / "logs"

    # ════════════════════════════════════════════════════════════════════
    # FIXED: db_file now returns a Path object (not a string)
    # ════════════════════════════════════════════════════════════════════
    @property
    def db_file(self) -> Path:
        """Database file path as a Path object."""
        return self.runtime_dir / "database.db"
    # ════════════════════════════════════════════════════════════════════

    # ── FFmpeg ────────────────────────────────────────────────────────────────
    @property
    def ffmpeg_path(self) -> str:
        """Get FFmpeg path from environment or use default."""
        import shutil
        
        # Check environment variable first
        path = os.getenv("FFMPEG_PATH", "")
        if path and os.path.exists(path):
            return path
        
        # Check common installation paths (Windows)
        if sys.platform == "win32":
            common_paths = [
                "C:\\ffmpeg\\bin\\ffmpeg.exe",
                "C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe",
                "C:\\ffmpeg\\ffmpeg.exe",
                "C:\\ffmpeg\\bin\\ffmpeg.exe",
                "C:\\ffmpeg\\ffmpeg.exe",
            ]
            for p in common_paths:
                if os.path.exists(p):
                    return p
        
        # Linux/Mac paths
        common_paths = [
            "/usr/bin/ffmpeg",
            "/usr/local/bin/ffmpeg",
            "/opt/ffmpeg/bin/ffmpeg",
        ]
        for p in common_paths:
            if os.path.exists(p):
                return p
        
        # Try to find in PATH
        which_ffmpeg = shutil.which("ffmpeg")
        if which_ffmpeg:
            return which_ffmpeg
        
        # Default fallback
        return "ffmpeg"

    @property
    def ffprobe_path(self) -> str:
        """Get FFprobe path from environment or use default."""
        import shutil
        
        # Check environment variable first
        path = os.getenv("FFPROBE_PATH", "")
        if path and os.path.exists(path):
            return path
        
        # Check common installation paths (Windows)
        if sys.platform == "win32":
            common_paths = [
                "C:\\ffmpeg\\bin\\ffprobe.exe",
                "C:\\Program Files\\ffmpeg\\bin\\ffprobe.exe",
                "C:\\ffmpeg\\ffprobe.exe",
            ]
            for p in common_paths:
                if os.path.exists(p):
                    return p
        
        # Linux/Mac paths
        common_paths = [
            "/usr/bin/ffprobe",
            "/usr/local/bin/ffprobe",
            "/opt/ffmpeg/bin/ffprobe",
        ]
        for p in common_paths:
            if os.path.exists(p):
                return p
        
        # Try to find in PATH
        which_ffprobe = shutil.which("ffprobe")
        if which_ffprobe:
            return which_ffprobe
        
        # Default fallback
        return "ffprobe"

    # ── Database ──────────────────────────────────────────────────────────────
    @property
    def database_url(self) -> str:
        """Get database URL."""
        return f"sqlite:///{self.runtime_dir}/database.db"

    def get_runtime_directories(self) -> List[Path]:
        """Get all directories required for runtime operations."""
        return [
            self.runtime_dir,
            self.projects_dir,
            self.exports_dir,
            self.cache_dir,
            self.temp_dir,
            self.logs_dir,
            self.assets_videos,
        ]

    def resolve_paths(self):
        """Resolve configured relative paths to absolute paths."""
        self.cache_directory = Path(self.cache_directory)
        if not self.cache_directory.is_absolute():
            self.cache_directory = self.project_root / self.cache_directory

    def to_dict(self) -> Dict[str, Any]:
        return {
            "ffmpegPath": self.ffmpeg_path,
            "ytDlpPath": self.yt_dlp_path,
            "cacheDirectory": str(self.cache_directory),
            "autosaveInterval": self.autosave_interval,
            "defaultBitrate": self.default_bitrate,
            "projectRoot": str(self.project_root),
            "runtimeDir": str(self.runtime_dir),
        }

    # ── API ───────────────────────────────────────────────────────────────────
    api_host: str = Field(default="127.0.0.1", description="API host")
    api_port: int = Field(default=8000, description="API port")

    # ── Download ──────────────────────────────────────────────────────────────
    max_download_workers: int = Field(default=2, description="Maximum download workers")
    max_render_workers: int = Field(default=1, description="Maximum render workers")
    download_timeout: int = Field(default=300, description="Download timeout in seconds")
    render_timeout: int = Field(default=3600, description="Render timeout in seconds")

    # ── Cache ─────────────────────────────────────────────────────────────────
    cache_max_age_days: int = Field(default=30, description="Cache max age in days")
    cache_max_size_mb: int = Field(default=500, description="Cache max size in MB")

    class Config:
        env_file = ENV_FILE.as_posix()
        env_file_encoding = "utf-8"
        extra = "ignore"


# ── Singleton ────────────────────────────────────────────────────────────────

settings = Settings()