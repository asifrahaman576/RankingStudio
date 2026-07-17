from app.utils.config import settings
from app.utils.logger import logger

def init_runtime_folders():
    logger.info("Initializing runtime folders from configuration...")
    folders = settings.get_runtime_directories()
    for folder in folders:
        if not folder.exists():
            try:
                # Use Path.mkdir instead of os.makedirs
                folder.mkdir(parents=True, exist_ok=True)
                logger.info(f"Created directory: {folder.relative_to(settings.project_root)}")
                
                # Create .gitkeep
                gitkeep = folder / ".gitkeep"
                if not gitkeep.exists():
                    gitkeep.touch()
            except Exception as e:
                logger.error(f"Error creating folder {folder}: {e}")
        else:
            logger.debug(f"Folder already exists: {folder.relative_to(settings.project_root)}")
