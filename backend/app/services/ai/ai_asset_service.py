import shutil
from pathlib import Path
from app.utils.config import settings
from app.utils.logger import logger

class AIAssetService:
    def get_generated_dir(self, project_folder: str) -> Path:
        """Get the root generated directory for a project."""
        return settings.projects_dir / project_folder / "generated"

    def get_slot_assets_dir(self, project_folder: str, slot_id: str) -> Path:
        """
        Get slot generated directory:
        runtime/projects/{project_folder}/generated/{slot_id}/
        """
        return self.get_generated_dir(project_folder) / slot_id

    def reset_slot(self, project_folder: str, slot_id: str) -> None:
        """Delete generated assets for a slot and write log."""
        slot_dir = self.get_slot_assets_dir(project_folder, slot_id)
        if slot_dir.exists():
            logger.info(f"AIAssetService: Asset cleanup for slot {slot_id} of project {project_folder}")
            shutil.rmtree(slot_dir)

    def duplicate_slot(self, project_folder: str, src_slot_id: str, dest_slot_id: str) -> None:
        """Duplicate generated audio and subtitles from src to dest slot."""
        src_dir = self.get_slot_assets_dir(project_folder, src_slot_id)
        dest_dir = self.get_slot_assets_dir(project_folder, dest_slot_id)
        
        # Reset destination first
        self.reset_slot(project_folder, dest_slot_id)
        
        if src_dir.exists():
            logger.info(f"AIAssetService: Duplicating generated assets from {src_slot_id} to {dest_slot_id}")
            shutil.copytree(src_dir, dest_dir)

    def cleanup_project(self, project_folder: str) -> None:
        """Remove all generated assets for a project."""
        gen_dir = self.get_generated_dir(project_folder)
        if gen_dir.exists():
            logger.info(f"AIAssetService: Cleaning up all generated assets for project {project_folder}")
            shutil.rmtree(gen_dir)
