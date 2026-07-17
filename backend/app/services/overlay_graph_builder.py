from typing import List


class OverlayGraphBuilder:
    """Builds FFmpeg overlay filter chains per clip segment.

    Standardized layer order (bottom to top):
      1. video (cropped)
      2. ranking list overlay (optional, only when present)
      3. badge overlay
      4. header overlay
      5. subtitle overlay

    This must match the HTML Preview layer order in OverlayCanvas.tsx.
    """

    def build(self, idx: int, overlay_start_idx: int, has_ranking_list: bool = False) -> List[str]:
        """Build overlay filter steps for a single clip segment.

        Args:
            idx: Zero-based clip index.
            overlay_start_idx: The FFmpeg input index of the first overlay PNG for this clip.
            has_ranking_list: Whether a ranking list overlay PNG is present (adds 1 extra input).

        Returns:
            List of FFmpeg filter step strings ending with [v_final_{idx}].
        """
        overlays_per_clip = 4 if has_ranking_list else 3
        base = overlay_start_idx + idx * overlays_per_clip

        if has_ranking_list:
            ranking_idx = base
            badge_idx = base + 1
            header_idx = base + 2
            subtitle_idx = base + 3
            return [
                f"[v_cropped_{idx}][{ranking_idx}:v]overlay=0:0[v_ranking_{idx}]",
                f"[v_ranking_{idx}][{badge_idx}:v]overlay=0:0[v_badge_{idx}]",
                f"[v_badge_{idx}][{header_idx}:v]overlay=0:0[v_header_{idx}]",
                f"[v_header_{idx}][{subtitle_idx}:v]overlay=0:0:enable='between(t,0,3)'[v_final_{idx}]",
            ]
        else:
            badge_idx = base
            header_idx = base + 1
            subtitle_idx = base + 2
            return [
                f"[v_cropped_{idx}][{badge_idx}:v]overlay=0:0[v_badge_{idx}]",
                f"[v_badge_{idx}][{header_idx}:v]overlay=0:0[v_header_{idx}]",
                f"[v_header_{idx}][{subtitle_idx}:v]overlay=0:0:enable='between(t,0,3)'[v_final_{idx}]",
            ]

