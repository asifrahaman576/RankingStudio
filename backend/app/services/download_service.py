import uuid
import subprocess
import shutil
from sqlalchemy.orm import Session
from app.utils.config import settings
from app.utils.logger import logger
from models.models import AssetCache, DownloadJob
from app.schemas.video_metadata import VideoMetadata

class DownloadService:
    def __init__(self, provider_service, hash_service, metadata_service, cache_service, cmd_builder):
        self.provider_service = provider_service
        self.hash_service = hash_service
        self.metadata_service = metadata_service
        self.cache_service = cache_service
        self.cmd_builder = cmd_builder

    def download_asset(self, db: Session, job: DownloadJob, url: str, session_id: str = "") -> AssetCache:
        logger.info(f"Cache Lookup: URL checking for URL: {url}")
        cached_asset = self.cache_service.get_asset_by_url(db, url)
        if cached_asset:
            logger.info(f"Cache Hit: URL match. Reusing cached asset. ID: {cached_asset.id}")
            job.progress = 100.0
            job.message = "Cache hit (URL). Reuse cached file."
            db.commit()
            return cached_asset

        logger.info(f"Cache Miss: URL checking missed. Initializing download: {url}")

        provider = self.provider_service.get_provider(url)
        if not provider:
            raise ValueError(f"Unsupported URL platform provider: {url}")
        
        if not provider.validate(url):
            raise ValueError(f"Invalid URL structure for provider {provider.platform_name}: {url}")

        temp_id = str(uuid.uuid4())
        temp_path = settings.cache_dir / f"temp_{temp_id}.mp4"
        
        # Build command using YtDlpCommandBuilder
        cmd = self.cmd_builder.build_command(url=url, output_path=temp_path)
        logger.info(f"Executing download command: {' '.join(cmd)}")
        
        try:
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                creationflags=subprocess.CREATE_NO_WINDOW
            )

            while True:
                line = process.stdout.readline()
                if not line:
                    break
                
                line_str = line.strip()
                if line_str:
                    logger.debug(f"[yt-dlp]: {line_str}")
                    
                    if "[download]" in line_str and "%" in line_str:
                        try:
                            parts = line_str.split("%")[0].split()
                            if parts:
                                pct_str = parts[-1]
                                pct = float(pct_str)
                                job.progress = round(pct * 0.9, 1)
                                job.message = line_str
                                db.commit()
                        except (ValueError, IndexError):
                            pass

            process.wait()
            
            if process.returncode != 0:
                raise RuntimeError(f"yt-dlp exited with non-zero exit code: {process.returncode}")

            if not temp_path.exists() or temp_path.stat().st_size == 0:
                raise RuntimeError("Downloaded media file not found or is empty.")

            logger.info("Download completed successfully. Initializing processing stage.")
            
            job.status = "PROCESSING"
            job.progress = 90.0
            job.message = "Running checksum verification..."
            db.commit()

            sha256 = self.hash_service.calculate_sha256(temp_path)
            logger.info(f"SHA-256 computed: {sha256}")

            logger.info(f"Cache Lookup: Checking hash for checksum: {sha256}")
            cached_by_hash = self.cache_service.get_asset_by_hash(db, sha256)
            
            if cached_by_hash:
                logger.info(f"Cache Hit: Hash match. Reusing file {cached_by_hash.local_path}")
                # Use Path.unlink to delete temp file
                temp_path.unlink(missing_ok=True)
                
                metadata = VideoMetadata(
                    duration=cached_by_hash.duration or 0.0,
                    width=cached_by_hash.width or 0,
                    height=cached_by_hash.height or 0,
                    fps=cached_by_hash.fps or 0.0,
                    video_codec=cached_by_hash.video_codec or "",
                    audio_codec=cached_by_hash.audio_codec or "",
                    file_size=cached_by_hash.file_size or 0
                )
                
                new_asset = self.cache_service.create_cache_entry(
                    db=db,
                    url=url,
                    hash_str=sha256,
                    local_path=cached_by_hash.local_path,
                    file_size=cached_by_hash.file_size or 0,
                    mime_type=cached_by_hash.mime_type or "video/mp4",
                    metadata=metadata,
                    session_id=session_id
                )
                return new_asset

            logger.info(f"Cache Miss: Hash checksum {sha256} missed. Saving asset...")
            
            job.progress = 95.0
            job.message = "Extracting video metadata details..."
            db.commit()

            # Ensure assets folder exists
            settings.assets_videos.mkdir(parents=True, exist_ok=True)
            target_path = settings.assets_videos / f"{sha256}.mp4"
            
            # Move temp file to final location
            shutil.move(temp_path.as_posix(), target_path.as_posix())
            logger.info(f"Asset file stored at: {target_path}")

            # Extract metadata and return strongly typed VideoMetadata model
            metadata = self.metadata_service.extract_metadata(target_path)
            logger.info(f"Metadata Extracted: {metadata}")

            # Register in cache DB
            new_asset = self.cache_service.create_cache_entry(
                db=db,
                url=url,
                hash_str=sha256,
                local_path=target_path.as_posix(),
                file_size=metadata.file_size,
                mime_type="video/mp4",
                metadata=metadata,
                session_id=session_id
            )
            return new_asset

        except Exception as e:
            if temp_path.exists():
                try:
                    temp_path.unlink()
                except Exception:
                    pass
            logger.error(f"Error occurred in download service process: {e}")
            raise
