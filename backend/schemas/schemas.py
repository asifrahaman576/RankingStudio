from pydantic import BaseModel, ConfigDict, field_validator
from pydantic.alias_generators import to_camel
from datetime import datetime
from typing import Optional, List

class BaseSchema(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True
    )

class ProjectSchema(BaseSchema):
    version: int = 1


class ProjectMetadataResponse(BaseSchema):
    uuid: str
    name: str
    folder: str
    created_at: datetime
    updated_at: datetime
    schema_version: int


class RenderHistoryResponse(BaseSchema):
    id: str
    project_id: str
    status: str
    progress: float
    output_path: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class AssetCacheResponse(BaseSchema):
    id: str
    source_url: str
    hash: str
    local_path: str
    file_size: Optional[int] = None
    mime_type: Optional[str] = None
    created_at: datetime
    duration: Optional[float] = None
    width: Optional[int] = None
    height: Optional[int] = None
    fps: Optional[float] = None
    video_codec: Optional[str] = None
    audio_codec: Optional[str] = None


# Milestone 2 Schemas

class DownloadRequest(BaseSchema):
    urls: List[str]

    @field_validator("urls")
    @classmethod
    def validate_urls_count(cls, v):
        if len(v) != 5:
            raise ValueError("Exactly 5 URLs must be provided.")
        for url in v:
            if not url or not url.strip():
                raise ValueError("URLs must not be empty strings.")
        return v


class DownloadResponse(BaseSchema):
    job_ids: List[str]


class JobStatusResponse(BaseSchema):
    status: str
    progress: float
    message: str


class ProjectSaveRequest(BaseSchema):
    uuid: str
    name: str
    folder: str
    schema_version: int = 1
    content: dict

