import json
from pathlib import Path
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.utils.config import settings
from app.utils.logger import logger
from app.utils.files import safe_unlink
from database.db import get_db
from models.models import AssetCache, ProjectMetadata, RenderJob, DownloadJob
from app.services.hash_service import HashService

router = APIRouter(tags=["Cache Management"])
hash_service = HashService()

def get_referenced_asset_ids(db: Session) -> set:
    referenced = set()
    projects = db.query(ProjectMetadata).all()
    for p in projects:
        project_file = settings.projects_dir / p.folder / "project.json"
        if project_file.exists():
            try:
                with open(project_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    for s in data.get("slots", []):
                        aid = s.get("assetId")
                        if aid:
                            referenced.add(aid)
            except Exception:
                pass
    return referenced

def get_active_render_asset_ids(db: Session) -> set:
    active_renders = db.query(RenderJob).filter(
        RenderJob.status.in_(["QUEUED", "PREPARING", "RENDERING", "ENCODING", "FINALIZING"])
    ).all()
    referenced = set()
    for job in active_renders:
        proj = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == job.project_uuid).first()
        if proj:
            project_file = settings.projects_dir / proj.folder / "project.json"
            if project_file.exists():
                try:
                    with open(project_file, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        for s in data.get("slots", []):
                            aid = s.get("assetId")
                            if aid:
                                referenced.add(aid)
                except Exception:
                    pass
    return referenced

def get_prunable_assets_list(db: Session):
    proj_assets = get_referenced_asset_ids(db)
    render_assets = get_active_render_asset_ids(db)

    # Active downloads
    active_downloads = db.query(DownloadJob).filter(
        DownloadJob.status.in_(["QUEUED", "DOWNLOADING", "PROCESSING"])
    ).all()
    active_urls = {d.source_url for d in active_downloads if d.source_url}

    prunable_files = []
    space_to_recover = 0

    assets_dir = settings.assets_videos
    if assets_dir.exists():
        for f in assets_dir.iterdir():
            if f.is_file() and f.suffix == ".mp4":
                file_hash = f.stem

                # Query AssetCache
                cache_record = db.query(AssetCache).filter(AssetCache.hash == file_hash).first()
                if cache_record:
                    # Check if referenced in projects or active renders
                    if cache_record.id in proj_assets or cache_record.id in render_assets:
                        continue
                    # Check if active download URL
                    if cache_record.source_url in active_urls:
                        continue

                # Not active or referenced anywhere -> safe to prune
                stat = f.stat()
                prunable_files.append({
                    "filename": f.name,
                    "filepath": str(f),
                    "sizeBytes": stat.st_size,
                    "hash": file_hash
                })
                space_to_recover += stat.st_size

    return prunable_files, space_to_recover

@router.get("/cache/status")
def get_cache_status(db: Session = Depends(get_db)):
    overlay_dir = settings.cache_dir / "overlays"
    overlay_count = 0
    overlay_size = 0
    if overlay_dir.exists():
        for f in overlay_dir.iterdir():
            if f.is_file():
                overlay_count += 1
                overlay_size += f.stat().st_size

    prunable_files, prunable_size = get_prunable_assets_list(db)
    
    total_assets_size = 0
    assets_count = 0
    if settings.assets_videos.exists():
        for f in settings.assets_videos.iterdir():
            if f.is_file() and f.suffix == ".mp4":
                assets_count += 1
                total_assets_size += f.stat().st_size

    return {
        "overlays": {
            "count": overlay_count,
            "sizeBytes": overlay_size
        },
        "assets": {
            "totalCount": assets_count,
            "totalSizeBytes": total_assets_size,
            "prunableCount": len(prunable_files),
            "prunableSizeBytes": prunable_size
        }
    }

@router.get("/cache/prune-preview")
def get_prune_preview(db: Session = Depends(get_db)):
    prunable_files, space_to_recover = get_prunable_assets_list(db)
    return {
        "prunableFiles": prunable_files,
        "spaceToRecoverBytes": space_to_recover
    }

@router.post("/cache/clear/overlays")
def clear_overlay_cache():
    overlay_dir = settings.cache_dir / "overlays"
    deleted_count = 0
    deleted_size = 0
    if overlay_dir.exists():
        for f in overlay_dir.iterdir():
            if f.is_file() and f.name != ".gitkeep":
                try:
                    deleted_size += f.stat().st_size
                    safe_unlink(f)
                    deleted_count += 1
                except Exception as e:
                    logger.error(f"Cache: Failed to delete overlay {f.name}: {e}")
                    
    return {
        "status": "success",
        "message": f"Cleared overlay cache. Deleted {deleted_count} files.",
        "deletedCount": deleted_count,
        "deletedSizeBytes": deleted_size
    }

@router.post("/cache/clear/assets")
def clear_asset_cache(db: Session = Depends(get_db)):
    prunable_files, space_to_recover = get_prunable_assets_list(db)
    deleted_count = 0
    
    for item in prunable_files:
        path = Path(item["filepath"])
        if path.exists():
            try:
                safe_unlink(path)
                # Prune AssetCache database record
                db.query(AssetCache).filter(AssetCache.hash == item["hash"]).delete(synchronize_session=False)
                deleted_count += 1
            except Exception as e:
                logger.error(f"Cache: Failed to delete asset file {item['filename']}: {e}")
                
    db.commit()
    logger.info(f"Cache: Pruned {deleted_count} unused video assets.")
    return {
        "status": "success",
        "message": f"Successfully deleted {deleted_count} unused asset videos.",
        "deletedCount": deleted_count,
        "deletedSizeBytes": space_to_recover
    }
