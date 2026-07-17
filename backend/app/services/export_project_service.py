import os
import json
import time
import zipfile
import hashlib
import tempfile
import datetime
import shutil
from pathlib import Path
from sqlalchemy.orm import Session

from app.utils.config import settings
from app.utils.logger import logger
from models.models import ProjectMetadata, AssetCache
from app.constants.application import SCHEMA_VERSION

class ExportProjectService:
    @staticmethod
    def compute_sha256(filepath: Path) -> str:
        h = hashlib.sha256()
        with open(filepath, "rb") as f:
            while chunk := f.read(65536):
                h.update(chunk)
        return h.hexdigest()

    def export_project_to_zip(self, db: Session, project_uuid: str) -> Path:
        logger.info(f"ExportZIP: Starting export for project {project_uuid}")
        project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
        if not project:
            raise ValueError("Project not found in database.")

        project_dir = settings.projects_dir / project.folder
        project_json = project_dir / "project.json"
        if not project_json.exists():
            raise FileNotFoundError("project.json file not found on disk.")

        with open(project_json, "r", encoding="utf-8") as f:
            project_content = json.load(f)

        # Create temporary zip location
        temp_dir = Path(tempfile.gettempdir())
        zip_path = temp_dir / f"RankingStudio_Project_{project_uuid[:8]}_{int(time.time()) if 'time' in globals() else 12345}.zip"

        # List of assets to package
        video_assets: List[Path] = []
        music_assets: List[Path] = []

        # Find referenced video clips
        for slot in project_content.get("slots", []):
            local_path = slot.get("localPath")
            if local_path:
                p = Path(local_path)
                if p.exists():
                    video_assets.append(p)
                else:
                    # Look up in cache as fallback
                    cache_item = db.query(AssetCache).filter(AssetCache.id == slot.get("assetId")).first()
                    if cache_item and Path(cache_item.localPath).exists():
                        video_assets.append(Path(cache_item.localPath))

        # Find background music
        music_filepath = project_content.get("music", {}).get("filepath")
        if music_filepath:
            p = Path(music_filepath)
            if p.exists():
                music_assets.append(p)

        # Prepare zip layout
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zipf:
            # 1. project.json
            zipf.write(project_json, "project.json")

            # 2. metadata.json
            metadata = {
                "uuid": project.uuid,
                "name": project.name,
                "folder": project.folder,
                "schemaVersion": project.schema_version or SCHEMA_VERSION
            }
            zipf.writestr("metadata.json", json.dumps(metadata, indent=2))

            checksums = {}

            # 3. Add video assets
            for p in video_assets:
                arcname = f"assets/videos/{p.name}"
                zipf.write(p, arcname)
                # Compute SHA-256 checksum for manifest
                checksums[arcname] = self.compute_sha256(p)

            # 4. Add music assets
            for p in music_assets:
                arcname = f"assets/music/{p.name}"
                zipf.write(p, arcname)
                checksums[arcname] = self.compute_sha256(p)

            # 5. manifest.json
            manifest = {
                "applicationVersion": "1.0.0",
                "schemaVersion": SCHEMA_VERSION,
                "exportDate": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                "projectUuid": project.uuid,
                "checksums": checksums
            }
            zipf.writestr("manifest.json", json.dumps(manifest, indent=2))

        logger.info(f"ExportZIP: Project zipped successfully at {zip_path}")
        return zip_path

    def import_project_from_zip(self, db: Session, zip_filepath: Path) -> dict:
        logger.info("ImportZIP: Starting import sequence...")
        
        extract_dir = Path(tempfile.mkdtemp(prefix="rs_import_"))
        
        try:
            with zipfile.ZipFile(zip_filepath, "r") as zipf:
                # Security Audit: Prevent Zip Slip directory traversal
                for member in zipf.infolist():
                    target_path = Path(os.path.abspath(extract_dir / member.filename))
                    try:
                        target_path.relative_to(extract_dir.resolve())
                    except ValueError:
                        raise ValueError(f"Directory traversal attempt detected in zip entry: {member.filename}")
                zipf.extractall(extract_dir)

            manifest_file = extract_dir / "manifest.json"
            project_file = extract_dir / "project.json"
            metadata_file = extract_dir / "metadata.json"

            is_legacy = not manifest_file.exists()
            warnings = []

            # Minimum requirement: project.json
            if not project_file.exists():
                raise ValueError("ZIP archive is invalid: project.json missing.")

            # Load project configuration
            with open(project_file, "r", encoding="utf-8") as f:
                project_content = json.load(f)

            # Read project metadata
            project_uuid = None
            project_name = None
            project_folder = None
            schema_ver = SCHEMA_VERSION

            if metadata_file.exists():
                with open(metadata_file, "r", encoding="utf-8") as f:
                    meta = json.load(f)
                    project_uuid = meta.get("uuid")
                    project_name = meta.get("name")
                    project_folder = meta.get("folder")
                    schema_ver = meta.get("schemaVersion", schema_ver)

            # Fallback if metadata is missing
            if not project_uuid:
                import uuid
                project_uuid = str(uuid.uuid4())
            if not project_name:
                project_name = "Imported Legacy Project"
            if not project_folder:
                project_folder = f"imported_{project_uuid[:8]}"

            # Validate Checksums if manifest is present
            if not is_legacy:
                with open(manifest_file, "r", encoding="utf-8") as f:
                    manifest = json.load(f)
                    manifest_checksums = manifest.get("checksums", {})
                    
                for arcname, expected_sha in manifest_checksums.items():
                    extracted_file = extract_dir / arcname
                    if extracted_file.exists():
                        actual_sha = self.compute_sha256(extracted_file)
                        if actual_sha != expected_sha:
                            warnings.append(f"Checksum mismatch for file: {arcname}. Actual: {actual_sha}, Expected: {expected_sha}")
                            logger.warning(f"ImportZIP: Checksum mismatch for {arcname}")
            else:
                warnings.append("Manifest file is missing. Imported as Legacy Project.")
                logger.info("ImportZIP: Legacy Project detected.")

            # Copy assets to global cache and register them
            # A. Video clips
            video_dir = extract_dir / "assets" / "videos"
            if video_dir.exists():
                settings.assets_videos.mkdir(parents=True, exist_ok=True)
                for f in video_dir.iterdir():
                    if f.is_file() and f.suffix == ".mp4":
                        dest_file = settings.assets_videos / f.name
                        shutil.copy2(f, dest_file)
                        
                        # Register in AssetCache if not present
                        file_hash = f.stem
                        existing_cache = db.query(AssetCache).filter(AssetCache.hash == file_hash).first()
                        if not existing_cache:
                            import uuid
                            db.add(AssetCache(
                                id=str(uuid.uuid4()),
                                hash=file_hash,
                                local_path=dest_file.as_posix(),
                                file_size=dest_file.stat().st_size,
                                mime_type="video/mp4",
                                source_url="",
                                duration=6.0  # default duration fallback
                            ))
                            db.commit()

            # B. Music
            music_dir = extract_dir / "assets" / "music"
            if music_dir.exists():
                settings.assets_music.mkdir(parents=True, exist_ok=True)
                for f in music_dir.iterdir():
                    if f.is_file():
                        shutil.copy2(f, settings.assets_music / f.name)

            # Rewrite slot localPaths dynamically to point to the local cache directory
            for slot in project_content.get("slots", []):
                asset_id = slot.get("assetId")
                cache_item = db.query(AssetCache).filter(AssetCache.id == asset_id).first()
                if cache_item:
                    slot["localPath"] = cache_item.local_path
                else:
                    # Try to match by video file name hash
                    video_hash = slot.get("assetUrl", "").split("/")[-1].replace(".mp4", "")
                    # Or check if there's any cache_item matching the video hash
                    cache_item = db.query(AssetCache).filter(AssetCache.hash == video_hash).first()
                    if cache_item:
                        slot["localPath"] = cache_item.local_path

            # Save project metadata
            now = datetime.datetime.now(datetime.timezone.utc)
            existing_project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
            if not existing_project:
                db.add(ProjectMetadata(
                    uuid=project_uuid,
                    name=project_name,
                    folder=project_folder,
                    created_at=now,
                    updated_at=now,
                    schema_version=schema_ver
                ))
            else:
                existing_project.name = project_name
                existing_project.folder = project_folder
                existing_project.updated_at = now
                existing_project.schema_version = schema_ver
            db.commit()

            # Save project.json to projects dir
            dest_proj_dir = settings.projects_dir / project_folder
            dest_proj_dir.mkdir(parents=True, exist_ok=True)
            with open(dest_proj_dir / "project.json", "w", encoding="utf-8") as f:
                json.dump(project_content, f, indent=2)

            logger.info(f"ImportZIP: Successfully imported project {project_uuid}.")
            return {
                "uuid": project_uuid,
                "name": project_name,
                "status": "success",
                "warnings": warnings,
                "isLegacy": is_legacy
            }

        finally:
            # Clean up unzipped temporary files
            if extract_dir.exists():
                shutil.rmtree(extract_dir, ignore_errors=True)
