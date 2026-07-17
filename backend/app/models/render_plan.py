from pydantic import BaseModel, Field
from typing import List

class RenderPlan(BaseModel):
    command: List[str] = Field(..., description="Full array of FFmpeg command parameters to execute")
    filter_graph: str = Field(..., description="FFmpeg complex filter graph string")
    input_files: List[str] = Field(..., description="List of input filepaths registered")
    output_file: str = Field(..., description="Final output MP4 file path")
    expected_duration: float = Field(..., description="Expected duration of the concatted master output video in seconds")
    expected_frames: int = Field(..., description="Total expected frames to encode (expected_duration * fps)")
    estimated_output_size: int = Field(..., description="Estimated size of the output MP4 file in bytes")

    class Config:
        populate_by_name = True
