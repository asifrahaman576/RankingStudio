import json
from pathlib import Path
from sqlalchemy.orm import Session

from app.utils.config import settings
from app.utils.logger import logger
from models.models import ProjectMetadata


class ProjectService:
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
        logger.info(f"ProjectService: Saving project JSON to {project_file.as_posix()}")

        try:
            with open(project_file, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as exc:
            logger.error(f"ProjectService: Failed to write project JSON: {exc}")
            raise

        return project_file
