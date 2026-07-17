class ConcatGraphBuilder:
    """Builds FFmpeg concat filter string to join all clip video and audio segments."""

    def build(self, num_segments: int) -> str:
        """Build the concat filter step joining all clip segments.

        Args:
            num_segments: Number of clip segments to concatenate.

        Returns:
            A single FFmpeg filter step string that concatenates all [v_final_N][a_final_N]
            pads into [v_concat] and [a_concat].
        """
        concat_inputs = "".join(
            f"[v_final_{idx}][a_final_{idx}]" for idx in range(num_segments)
        )
        return f"{concat_inputs}concat=n={num_segments}:v=1:a=1[v_concat][a_concat]"
