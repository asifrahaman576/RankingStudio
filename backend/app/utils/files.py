import os
import shutil
import tempfile
from pathlib import Path
from typing import Union
import hashlib


def safe_unlink(path: Union[str, Path]) -> bool:
    """
    Safely delete a file. Returns True if successful or file doesn't exist.
    Returns False if deletion fails.
    """
    try:
        p = Path(path)
        if p.exists():
            p.unlink()
        return True
    except Exception as e:
        print(f"Failed to delete {path}: {e}")
        return False


def get_file_size_mb(path: Union[str, Path]) -> float:
    """
    Get file size in megabytes (MB).
    
    Args:
        path: Path to the file
        
    Returns:
        File size in MB, or 0.0 if file doesn't exist
    """
    try:
        p = Path(path)
        if p.exists():
            size_bytes = p.stat().st_size
            return size_bytes / (1024 * 1024)
        return 0.0
    except Exception:
        return 0.0


def get_file_size_bytes(path: Union[str, Path]) -> int:
    """
    Get file size in bytes.
    
    Args:
        path: Path to the file
        
    Returns:
        File size in bytes, or 0 if file doesn't exist
    """
    try:
        p = Path(path)
        if p.exists():
            return p.stat().st_size
        return 0
    except Exception:
        return 0


def ensure_dir(path: Union[str, Path]) -> Path:
    """
    Ensure a directory exists. Creates it if it doesn't.
    
    Args:
        path: Path to the directory
        
    Returns:
        The Path object
    """
    p = Path(path)
    p.mkdir(parents=True, exist_ok=True)
    return p


def get_temp_file(suffix: str = "") -> Path:
    """
    Get a temporary file path with optional suffix.
    
    Args:
        suffix: File suffix (e.g., ".mp4", ".png")
        
    Returns:
        Path to a temporary file
    """
    fd, path = tempfile.mkstemp(suffix=suffix)
    os.close(fd)
    return Path(path)


def compute_file_hash(path: Union[str, Path], algorithm: str = "sha256") -> str:
    """
    Compute the hash of a file.
    
    Args:
        path: Path to the file
        algorithm: Hash algorithm (default: "sha256")
        
    Returns:
        Hexadecimal hash string, or empty string on error
    """
    try:
        p = Path(path)
        if not p.exists():
            return ""
        
        hash_func = hashlib.new(algorithm)
        with open(p, "rb") as f:
            for chunk in iter(lambda: f.read(8192), b""):
                hash_func.update(chunk)
        return hash_func.hexdigest()
    except Exception:
        return ""


def safe_remove_dir(path: Union[str, Path]) -> bool:
    """
    Safely remove a directory and all its contents.
    
    Args:
        path: Path to the directory
        
    Returns:
        True if successful, False otherwise
    """
    try:
        p = Path(path)
        if p.exists():
            shutil.rmtree(p)
        return True
    except Exception as e:
        print(f"Failed to remove directory {path}: {e}")
        return False


def is_file_older_than(path: Union[str, Path], days: int) -> bool:
    """
    Check if a file is older than a certain number of days.
    
    Args:
        path: Path to the file
        days: Number of days
        
    Returns:
        True if file is older than days, False otherwise
    """
    try:
        p = Path(path)
        if not p.exists():
            return True
        
        import time
        file_age = time.time() - p.stat().st_mtime
        return file_age > (days * 86400)
    except Exception:
        return True


def get_file_extension(path: Union[str, Path]) -> str:
    """
    Get the file extension (lowercase, with dot).
    
    Args:
        path: Path to the file
        
    Returns:
        File extension (e.g., ".mp4", ".png")
    """
    return Path(path).suffix.lower()


def is_video_file(path: Union[str, Path]) -> bool:
    """
    Check if a file is a video file based on extension.
    
    Args:
        path: Path to the file
        
    Returns:
        True if the file has a video extension
    """
    video_extensions = {'.mp4', '.mov', '.avi', '.mkv', '.webm', '.flv', '.wmv', '.m4v', '.mpeg', '.mpg'}
    return get_file_extension(path) in video_extensions


def is_image_file(path: Union[str, Path]) -> bool:
    """
    Check if a file is an image file based on extension.
    
    Args:
        path: Path to the file
        
    Returns:
        True if the file has an image extension
    """
    image_extensions = {'.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.tiff', '.tif'}
    return get_file_extension(path) in image_extensions