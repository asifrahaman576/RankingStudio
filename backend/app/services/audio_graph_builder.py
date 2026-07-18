class AudioGraphBuilder:
    """Builds FFmpeg audio filter strings per clip segment and music mix.
    Delegates primitive filter fragment construction to AudioService.
    """

    def build(self, idx: int, audio_in_label: str, has_audio: bool, duration: float,
              original_video_volume: float, narration_input_label: str, narration_volume: float,
              music_input_idx: int, music_volume: float, music_start_time: float) -> str:
        """Build the audio mixing filter chain for a single slot segment.
        
        This mixes original video audio (or silence), AI narration audio (if present),
        and background music segment (if present), applying their respective volumes.
        """
        # 1. Resolve original video audio (scaled by original_video_volume)
        if has_audio:
            orig_step = f"{audio_in_label}volume={original_video_volume}[orig_vol_{idx}]"
        else:
            orig_step = f"anullsrc=channel_layout=stereo:sample_rate=48000,atrim=end={duration:.3f}[orig_vol_{idx}]"
            
        steps = [orig_step]
        mix_inputs = [f"[orig_vol_{idx}]"]
        
        # 2. Resolve AI narration (scaled by narration_volume, trimmed to clip duration)
        if narration_input_label:
            narr_step = f"{narration_input_label}volume={narration_volume},atrim=end={duration:.3f}[narr_vol_{idx}]"
            steps.append(narr_step)
            mix_inputs.append(f"[narr_vol_{idx}]")
            
        # 3. Resolve background music segment (trimmed and scaled by backgroundMusicVolume)
        if music_input_idx >= 0:
            music_end_time = music_start_time + duration
            music_step = (
                f"[{music_input_idx}:a]atrim=start={music_start_time:.3f}:end={music_end_time:.3f},"
                f"volume={music_volume}[music_seg_{idx}]"
            )
            steps.append(music_step)
            mix_inputs.append(f"[music_seg_{idx}]")
            
        # 4. Mix using amix
        if len(mix_inputs) > 1:
            inputs_str = "".join(mix_inputs)
            mix_step = f"{inputs_str}amix=inputs={len(mix_inputs)}:duration=first[a_mixed_{idx}]"
            steps.append(mix_step)
            final_mix_label = f"[a_mixed_{idx}]"
        else:
            final_mix_label = f"[orig_vol_{idx}]"
            
        # 5. Format and resample to standard output requirements
        format_step = (
            f"{final_mix_label}aresample=48000,"
            f"aformat=sample_rates=48000:channel_layouts=stereo[a_final_{idx}]"
        )
        steps.append(format_step)
        
        return ";".join(steps)

