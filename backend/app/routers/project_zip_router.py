import os
import tempfile
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, BackgroundTasks, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from database.db import get_db
from app.services.export_project_service import ExportProjectService
from app.utils.logger import logger

router = APIRouter(tags=["Project Import/Export"])
export_service = ExportProjectService()

def remove_temp_file(path: Path):
    try:
        if path.exists():
            path.unlink()
            logger.info(f"ImportExport: Cleaned up temporary file: {path.name}")
    except Exception as e:
        logger.error(f"ImportExport: Failed to delete temp file {path}: {e}")

@router.get("/projects/{uuid}/export")
def export_project(uuid: str, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    logger.info(f"ImportExport: GET export request for project {uuid}")
    try:
        zip_path = export_service.export_project_to_zip(db, uuid)
        background_tasks.add_task(remove_temp_file, zip_path)
        return FileResponse(
            path=zip_path,
            filename=f"RankingStudio_Project_{uuid[:8]}.zip",
            media_type="application/zip"
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        logger.error(f"ImportExport: Failed to export project {uuid}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to export project: {str(e)}"
        )

@router.post("/projects/import", status_code=status.HTTP_201_CREATED)
def import_project(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    logger.info(f"ImportExport: POST import request received for file: {file.filename}")
    if not file.filename.endswith(".zip"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file type. Only ZIP archives are supported."
        )

    # Save uploaded file to a temporary location
    temp_dir = Path(tempfile.gettempdir())
    temp_zip = temp_dir / f"uploaded_import_{os.urandom(8).hex()}.zip"
    
    try:
        with open(temp_zip, "wb") as f:
            f.write(file.file.read())
            
        background_tasks.add_task(remove_temp_file, temp_zip)
        
        result = export_service.import_project_from_zip(db, temp_zip)
        return result
        
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"ImportExport: Failed to import project ZIP: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to import project ZIP: {str(e)}"
        )
