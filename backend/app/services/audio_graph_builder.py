from typing import List
from app.services.audio_service import AudioService


class AudioGraphBuilder:
    """Builds FFmpeg audio filter strings per clip segment and music mix.
    Delegates primitive filter fragment construction to AudioService.
    """

    def __init__(self):
        self._audio_service = AudioService()

    def build(self, idx: int, audio_in_label: str, has_audio: bool, duration: float) -> str:
        """Build the audio processing filter chain for a single clip segment.

        Args:
            idx: Zero-based clip index.
            audio_in_label: FFmpeg input pad label, e.g. '[0:a]'.
            has_audio: True if the source clip has a real audio track.
            duration: Clip duration in seconds (used for silent track length).

        Returns:
            A single FFmpeg filter step string ending in [a_final_{idx}].
        """
        if has_audio:
            # volume + loudnorm + resample normalization for concat compatibility
            return (
                f"{audio_in_label}volume=1.0,loudnorm,"
                f"aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo[a_final_{idx}]"
            )
        else:
            # Generate silent audio of matching duration so concat succeeds
            return (
                f"anullsrc=channel_layout=stereo:sample_rate=48000,"
                f"atrim=end={duration:.3f},"
                f"aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo[a_final_{idx}]"
            )

    def build_music_mix(
        self,
        music_input_idx: int,
        music_volume: float,
        concat_audio_label: str = "[a_concat]"
    ) -> List[str]:
        """Build background music volume + amix filter steps.

        Args:
            music_input_idx: FFmpeg input index for the music file.
            music_volume: Volume multiplier for the background music (0.0-1.0).
            concat_audio_label: Label of the concatenated clip audio stream.

        Returns:
            List of FFmpeg filter step strings: [volume step, amix step].
        """
        return [
            f"[{music_input_idx}:a]volume={music_volume}[music_vol]",
            f"{concat_audio_label}[music_vol]amix=inputs=2:duration=first:dropout_transition=2[a_mixed]"
        ]
