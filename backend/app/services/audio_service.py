from app.utils.logger import logger

class AudioService:
    def build_clip_audio_filter(self, input_label: str, volume: float) -> str:
        """
        Generates volume adjustment and loudnorm filters for a clip's audio.
        Example output: [0:a]volume=0.8,loudnorm
        """
        logger.debug(f"Building clip audio filter for: {input_label} (volume={volume})")
        return f"{input_label}volume={volume},loudnorm"

    def build_silent_audio_filter(self, duration: float) -> str:
        """
        Generates silent audio source filter of a specific duration.
        """
        logger.debug(f"Building silent audio filter: duration={duration}s")
        return f"anullsrc=channel_layout=stereo:sample_rate=44100,atrim=end={duration}"

    def build_music_mix_filter(self, master_audio_label: str, music_audio_label: str, music_volume: float) -> str:
        """
        Generates master mixing filters overlaying background music onto master.
        """
        logger.debug(f"Building master music mixing filter (music_volume={music_volume})")
        # Apply volume to music before mixing
        return f"[{music_audio_label}]volume={music_volume}[music_adjusted]; {master_audio_label}[music_adjusted]amix=inputs=2:duration=first:dropout_transition=2"
