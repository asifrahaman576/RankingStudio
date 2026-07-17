from sqlalchemy import Column, String, Integer, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.sql import func
from database.db import Base

class ProjectMetadata(Base):
    __tablename__ = "project_metadata"

    uuid = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    folder = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    schema_version = Column(Integer, default=1, nullable=False)


class RenderHistory(Base):
    __tablename__ = "render_history"

    id = Column(String, primary_key=True, index=True)
    project_id = Column(String, ForeignKey("project_metadata.uuid"), nullable=False)
    status = Column(String, nullable=False)  # pending, rendering, completed, failed
    progress = Column(Float, default=0.0, nullable=False)
    output_path = Column(String, nullable=True)
    error_message = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)


class AssetCache(Base):
    __tablename__ = "asset_cache"

    id = Column(String, primary_key=True, index=True)
    source_url = Column(String, nullable=False, index=True)
    hash = Column(String, nullable=False, index=True)
    local_path = Column(String, nullable=False)
    file_size = Column(Integer, nullable=True)
    mime_type = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Metadata columns added for Milestone 2
    duration = Column(Float, nullable=True)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    fps = Column(Float, nullable=True)
    video_codec = Column(String, nullable=True)
    audio_codec = Column(String, nullable=True)
    session_id = Column(String, nullable=True, index=True)  # Scopes asset to server session


class DownloadJob(Base):
    __tablename__ = "download_job"

    id = Column(String, primary_key=True, index=True)
    type = Column(String, default="download", nullable=False)
    status = Column(String, default="QUEUED", nullable=False)  # QUEUED, DOWNLOADING, PROCESSING, COMPLETED, FAILED
    progress = Column(Float, default=0.0, nullable=False)
    message = Column(String, nullable=True)
    source_url = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    error_code = Column(String, nullable=True)
    error_message = Column(String, nullable=True)


class RenderJob(Base):
    __tablename__ = "render_job"

    id = Column(String, primary_key=True, index=True)
    project_uuid = Column(String, ForeignKey("project_metadata.uuid"), nullable=False)
    status = Column(String, default="PENDING", nullable=False)  # PENDING, RENDERING, COMPLETED, FAILED
    progress = Column(Float, default=0.0, nullable=False)
    message = Column(String, nullable=True)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    output_path = Column(String, nullable=True)
    duration = Column(Float, nullable=True)
    cancel_requested = Column(Boolean, default=False, nullable=False)
    ffmpeg_command = Column(String, nullable=True)
    elapsed_seconds = Column(Float, default=0.0, nullable=False)
    remaining_seconds = Column(Float, default=0.0, nullable=False)
    fps = Column(Float, default=0.0, nullable=False)
    speed = Column(Float, default=0.0, nullable=False)
    frame = Column(Integer, default=0, nullable=False)
    bitrate = Column(String, default="0k", nullable=False)
    # Extended progress fields (nullable — FFmpeg encodes the full composition as one job)
    eta_seconds = Column(Float, nullable=True)
    current_clip_index = Column(Integer, nullable=True)
    total_clip_count = Column(Integer, nullable=True)
    current_stage_index = Column(Integer, nullable=True)
    total_stages = Column(Integer, nullable=True)

