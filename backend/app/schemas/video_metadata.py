from pydantic import BaseModel, Field

class VideoMetadata(BaseModel):
    duration: float = Field(..., description="Duration of video file in seconds")
    width: int = Field(..., description="Width dimension in pixels")
    height: int = Field(..., description="Height dimension in pixels")
    fps: float = Field(..., description="Frames per second rate")
    video_codec: str = Field(..., alias="videoCodec", description="Name of the video codec format")
    audio_codec: str = Field(..., alias="audioCodec", description="Name of the audio codec format")
    file_size: int = Field(..., alias="fileSize", description="Size of file in bytes")

    class Config:
        populate_by_name = True
        alias_generator = None
