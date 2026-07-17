import uuid
from typing import Optional
from sqlalchemy.orm import Session
from models.models import AssetCache
from app.utils.logger import logger
from app.schemas.video_metadata import VideoMetadata

class CacheService:
    def get_asset_by_url(self, db: Session, url: str) -> Optional[AssetCache]:
        asset = db.query(AssetCache).filter(AssetCache.source_url == url).first()
        if asset:
            logger.info(f"Cache Hit (URL): {url} matches {asset.local_path}")
        else:
            logger.info(f"Cache Miss (URL): {url}")
        return asset

    def get_asset_by_hash(self, db: Session, hash_str: str) -> Optional[AssetCache]:
        asset = db.query(AssetCache).filter(AssetCache.hash == hash_str).first()
        if asset:
            logger.info(f"Cache Hit (Hash): {hash_str} matches {asset.local_path}")
        else:
            logger.info(f"Cache Miss (Hash): {hash_str}")
        return asset

    def create_cache_entry(
        self, 
        db: Session, 
        url: str, 
        hash_str: str, 
        local_path: str, 
        file_size: int, 
        mime_type: str, 
        metadata: VideoMetadata,
        session_id: str = ""
    ) -> AssetCache:
        entry_id = str(uuid.uuid4())
        asset = AssetCache(
            id=entry_id,
            source_url=url,
            hash=hash_str,
            local_path=local_path,
            file_size=file_size,
            mime_type=mime_type,
            duration=metadata.duration,
            width=metadata.width,
            height=metadata.height,
            fps=metadata.fps,
            video_codec=metadata.video_codec,
            audio_codec=metadata.audio_codec,
            session_id=session_id
        )
        db.add(asset)
        db.commit()
        db.refresh(asset)
        logger.info(f"Database Updated: Cache record created. ID: {entry_id}, URL: {url}, Session: {session_id}")
        return asset

