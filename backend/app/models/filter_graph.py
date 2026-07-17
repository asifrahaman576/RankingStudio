from dataclasses import dataclass, field
from typing import List


@dataclass
class FilterGraph:
    """Structured representation of an FFmpeg complex filter graph.
    Composed from individual filter segments before serialization.
    """

    video_filters: List[str] = field(default_factory=list)
    overlay_filters: List[str] = field(default_factory=list)
    audio_filters: List[str] = field(default_factory=list)
    concat_filter: str = ""
    mix_filters: List[str] = field(default_factory=list)

    def to_filter_complex(self) -> str:
        """Serialize the structured filter graph into an FFmpeg filter_complex string."""
        parts = []
        parts.extend(self.video_filters)
        parts.extend(self.overlay_filters)
        parts.extend(self.audio_filters)
        if self.concat_filter:
            parts.append(self.concat_filter)
        parts.extend(self.mix_filters)
        return "; ".join(p for p in parts if p)

    def segment_count(self) -> int:
        """Returns number of video clip segments in this graph."""
        return len(self.video_filters)

    def __repr__(self) -> str:
        return (
            f"FilterGraph(video={len(self.video_filters)}, "
            f"overlay={len(self.overlay_filters)}, "
            f"audio={len(self.audio_filters)}, "
            f"mix={len(self.mix_filters)})"
        )
