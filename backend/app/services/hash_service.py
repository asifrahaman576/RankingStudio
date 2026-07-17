import hashlib
from pathlib import Path
from app.utils.logger import logger

class HashService:
    def calculate_sha256(self, filepath: Path) -> str:
        sha256_hash = hashlib.sha256()
        try:
            with open(filepath, "rb") as f:
                for byte_block in iter(lambda: f.read(65536), b""):
                    sha256_hash.update(byte_block)
            hash_str = sha256_hash.hexdigest()
            logger.debug(f"SHA-256 for {filepath.name}: {hash_str}")
            return hash_str
        except Exception as e:
            logger.error(f"Failed to calculate SHA-256 checksum for {filepath}: {e}")
            raise
