import json
from pathlib import Path
from sqlalchemy.orm import Session

from app.utils.config import settings
from app.utils.logger import logger
from app.utils.errors import ProjectValidationError
from models.models import ProjectMetadata, AssetCache


class ProjectValidator:

    def validate_project_exists(self, db: Session, project_uuid: str) -> ProjectMetadata:
        project = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
        if not project:
            raise ProjectValidationError(
                user_message="Project metadata is missing.",
                technical_message=f"Project UUID {project_uuid} was not found in the SQLite database."
            )
        return project

    def validate_project_file(self, project: ProjectMetadata) -> dict:
        project_file = settings.projects_dir / project.folder / "project.json"
        if not project_file.exists():
            raise ProjectValidationError(
                user_message="Project JSON configuration file is missing.",
                technical_message=f"JSON file not found at: {project_file.as_posix()}"
            )

        try:
            with open(project_file, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            raise ProjectValidationError(
                user_message="Project configuration file could not be read.",
                technical_message=f"Failed to parse project.json at {project_file.as_posix()}: {e}"
            )

    def validate_active_slots(self, project_state: dict) -> list:
        """Extract and validate that at least one clip slot has an assigned asset."""
        # Resolve content key if wrapped, otherwise use project_state directly
        content = project_state.get("content")
        if not isinstance(content, dict):
            content = project_state

        playback_order = content.get("playbackOrder")
        if not playback_order:
            playback_order = content.get("playback_order")

        # Validate and repair playback_order structure
        valid_ids = {'slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'}
        if (
            not playback_order
            or not isinstance(playback_order, list)
            or len(playback_order) != 5
            or set(playback_order) != valid_ids
            or len(set(playback_order)) != 5
        ):
            logger.warning(f"ProjectValidator: Invalid or malformed playbackOrder '{playback_order}'. Repairing to fallback.")
            playback_order = ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1']

        logger.info(f"ProjectValidator: Validated playback order: {playback_order}")

        slots = content.get("slots", [])
        slots_map = {s.get("id"): s for s in slots if s.get("id")}

        active_slots = []
        for slot_id in playback_order:
            slot = slots_map.get(slot_id)
            if slot and slot.get("assetId") and slot.get("localPath"):
                active_slots.append(slot)
                logger.info(f"ProjectValidator: Slot {slot_id} has asset: {slot.get('assetId')}")

        if not active_slots:
            raise ProjectValidationError(
                user_message="Please assign at least one clip slot before generating video.",
                technical_message="Composition has no clips assigned to render."
            )

        # Pre-sort active_slots to match playback_order for backend compilers
        return active_slots

    def validate_asset_files(self, active_slots: list):
        for slot in active_slots:
            p = Path(slot["localPath"])
            if not p.exists():
                raise ProjectValidationError(
                    user_message=f"Missing clip source file: {p.name}",
                    technical_message=f"Source video file not found at: {p.as_posix()}"
                )
            logger.info(f"ProjectValidator: Verified asset: {p.as_posix()}")

    def validate_all(self, db: Session, project_uuid: str) -> tuple:
        project = self.validate_project_exists(db, project_uuid)
        raw_state = self.validate_project_file(project)
        active_slots = self.validate_active_slots(raw_state)
        self.validate_asset_files(active_slots)
        self.validate_trims(db, active_slots)
        
        # Ensure we return the content sub-dictionary for pipeline compatibility
        resolved_state = raw_state.get("content", raw_state)
        logger.info(f"ProjectValidator: Validated {len(active_slots)} active clip slots.")
        return project, resolved_state, active_slots


    def validate_trims(self, db: Session, active_slots: list):
        for slot in active_slots:
            trim = slot.get("trim", {})
            trim_start = trim.get("startTime", 0.0)
            trim_end = trim.get("endTime", 0.0)
            
            asset_id = slot.get("assetId")
            cache_item = db.query(AssetCache).filter(AssetCache.id == asset_id).first()
            source_duration = cache_item.duration if cache_item else None
            
            if source_duration is None:
                source_duration = 36000.0

            if trim_start < 0:
                raise ProjectValidationError(
                    user_message=f"Invalid trim start: {trim_start}s. Must be >= 0.",
                    technical_message=f"Slot {slot.get('id')} trim start is negative: {trim_start}"
                )
            if trim_end > source_duration + 0.01:
                raise ProjectValidationError(
                    user_message=f"Trim end {trim_end}s exceeds clip duration {source_duration}s.",
                    technical_message=f"Slot {slot.get('id')} trim end {trim_end} exceeds duration {source_duration}"
                )
            if trim_end <= trim_start:
                raise ProjectValidationError(
                    user_message=f"Trim end {trim_end}s must be greater than trim start {trim_start}s.",
                    technical_message=f"Slot {slot.get('id')} trim start {trim_start} >= trim end {trim_end}"
                )