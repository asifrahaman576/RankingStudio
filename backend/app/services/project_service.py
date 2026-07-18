import json
from pathlib import Path
from sqlalchemy.orm import Session

from app.utils.config import settings
from app.utils.logger import logger
from models.models import ProjectMetadata
from app.services.ai.ai_asset_service import AIAssetService


class ProjectService:
    def __init__(self):
        self.ai_asset_service = AIAssetService()

    def save_project(self, db: Session, project_uuid: str, data: dict) -> Path:
        """Save the project JSON file to disk using the existing project folder if available."""
        project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
        if project and project.folder:
            project_folder = project.folder
        else:
            project_folder = data.get("folder", f"project_{project_uuid}")

        target_dir = settings.projects_dir / project_folder
        target_dir.mkdir(parents=True, exist_ok=True)

        project_file = target_dir / "project.json"
        
        # Load existing project.json to detect replaced/cleared slot assets
        if project_file.exists():
            try:
                with open(project_file, "r", encoding="utf-8") as f:
                    old_data = json.load(f)
                
                old_content = old_data.get("content", old_data) if isinstance(old_data.get("content"), dict) else old_data
                new_content = data.get("content", data) if isinstance(data.get("content"), dict) else data
                old_slots = {s.get("id"): s for s in old_content.get("slots", []) if s.get("id")}
                new_slots = {s.get("id"): s for s in new_content.get("slots", []) if s.get("id")}
                
                for slot_id, new_slot in new_slots.items():
                    old_slot = old_slots.get(slot_id)
                    if old_slot:
                        old_asset = old_slot.get("assetId")
                        new_asset = new_slot.get("assetId")
                        # If asset was changed or cleared, reset the generated slot assets
                        if old_asset and old_asset != new_asset:
                            logger.info(f"ProjectService: Replaced asset on slot {slot_id} detected. Resetting AI assets.")
                            self.ai_asset_service.reset_slot(project_folder, slot_id)
            except Exception as e:
                logger.error(f"ProjectService: Error checking slot differences: {e}")

        logger.info(f"ProjectService: Saving project JSON to {project_file.as_posix()}")

        try:
            with open(project_file, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as exc:
            logger.error(f"ProjectService: Failed to write project JSON: {exc}")
            raise

        return project_file
