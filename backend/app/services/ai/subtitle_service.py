import json
from pathlib import Path
from typing import List

MAX_SUBTITLE_WORDS = 5
MAX_SUBTITLE_DURATION = 2.5

class SubtitleService:
    def group_words_to_segments(self, words: List[dict]) -> List[dict]:
        """
        Group individual word timings into subtitle segment phrases.
        Each word dict has: 'word' (str), 'startTime' (float), 'endTime' (float).
        Returns:
            List of segments in standard format: [ { "start": 0.0, "end": 1.4, "text": "..." } ]
        """
        if not words:
            return []

        segments = []
        current_group = []
        group_start = None
        group_end = None

        for w in words:
            text = w.get("word", "")
            start = w.get("startTime", 0.0)
            end = w.get("endTime", 0.0)

            if group_start is None:
                group_start = start

            current_group.append(text)
            group_end = end

            # Check if group limit reached
            if len(current_group) >= MAX_SUBTITLE_WORDS or (group_end - group_start) >= MAX_SUBTITLE_DURATION:
                segments.append({
                    "start": round(group_start, 2),
                    "end": round(group_end, 2),
                    "text": " ".join(current_group)
                })
                current_group = []
                group_start = None

        # Clean up any trailing words
        if current_group:
            segments.append({
                "start": round(group_start, 2),
                "end": round(group_end, 2),
                "text": " ".join(current_group)
            })

        return segments

    def load_subtitles(self, path: Path) -> List[dict]:
        """Load segments from subtitles JSON file."""
        if not path.exists():
            return []
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return data.get("segments", [])
        except Exception:
            return []

    def save_subtitles(self, path: Path, segments: List[dict]) -> None:
        """Save segments to subtitles JSON file in consistent format."""
        path.parent.mkdir(parents=True, exist_ok=True)
        data = {"segments": segments}
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)

    def update_segment_text(self, path: Path, index: int, new_text: str) -> bool:
        """Update subtitle text of a specific segment index inside the JSON file."""
        segments = self.load_subtitles(path)
        if 0 <= index < len(segments):
            segments[index]["text"] = new_text
            self.save_subtitles(path, segments)
            return True
        return False
