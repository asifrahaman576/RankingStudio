from app.constants.render import FPS


class VideoGraphBuilder:
    """Builds FFmpeg crop, scale, FPS, setsar, and format filter strings per video clip segment."""

    def build(self, idx: int, video_in_label: str, clip: dict) -> str:
        """Build the video processing filter chain for a single clip segment.

        Args:
            idx: Zero-based clip index.
            video_in_label: FFmpeg input pad label, e.g. '[0:v]'.
            clip: Clip configuration dict with 'crop' sub-dict.

        Returns:
            A single FFmpeg filter step string ending in [v_cropped_{idx}].
        """
        crop_settings = clip.get("crop", {"mode": "center", "xOffset": 0, "yOffset": 0, "zoom": 1.0})
        crop_mode = crop_settings.get("mode", "center")

        if crop_mode == "center":
            crop_filter = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920"
        elif crop_mode == "blur":
            crop_filter = (
                f"split=2[vbg_{idx}][vfg_{idx}]; "
                f"[vbg_{idx}]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=40:3[vbg_blur_{idx}]; "
                f"[vfg_{idx}]scale=1080:1920:force_original_aspect_ratio=decrease[vfg_fit_{idx}]; "
                f"[vbg_blur_{idx}][vfg_fit_{idx}]overlay=(main_w-overlay_w)/2:(main_h-overlay_h)/2"
            )
        else:
            # Manual crop using normalized centerX, centerY, and zoom
            manual_crop = crop_settings.get("manualCrop", {})
            center_x = manual_crop.get("centerX", 0.5)
            center_y = manual_crop.get("centerY", 0.5)
            zoom = manual_crop.get("zoom", crop_settings.get("zoom", 1.0))
            
            # Backwards compatibility check
            x_offset = crop_settings.get("xOffset", 0)
            y_offset = crop_settings.get("yOffset", 0)
            if "centerX" not in manual_crop and (x_offset != 0 or y_offset != 0):
                crop_filter = (
                    f"scale=w='max(1080,iw*1920/ih)*{zoom}':h='max(ih*1080/iw,1920)*{zoom}',"
                    f"crop=1080:1920:x='clip((in_w-1080)/2+{x_offset},0,in_w-1080)':y='clip((in_h-1920)/2+{y_offset},0,in_h-1920)'"
                )
            else:
                crop_filter = (
                    f"scale=w='max(1080,iw*1920/ih)*{zoom}':h='max(ih*1080/iw,1920)*{zoom}',"
                    f"crop=1080:1920:x='clip(in_w*{center_x}-540,0,in_w-1080)':y='clip(in_h*{center_y}-960,0,in_h-1920)'"
                )

        return f"{video_in_label}{crop_filter},fps={FPS},setsar=1,format=yuv420p[v_cropped_{idx}]"
