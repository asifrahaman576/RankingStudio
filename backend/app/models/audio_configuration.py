from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional, List


@dataclass
class AudioConfiguration:
    """Resolved audio configuration for a render job.
    Contains asset paths and flags only.
    FFmpeg filter generation is handled by AudioGraphBuilder.
    """

    # Background music
    music_path: Optional[Path] = None
    music_volume: float = 0.5
    music_rel_path: str = ""

    # Per-clip audio flags (index matches clips_overlays list)
    clip_has_audio: List[bool] = field(default_factory=list)

    @property
    def has_music(self) -> bool:
        return self.music_path is not None and self.music_path.exists()
