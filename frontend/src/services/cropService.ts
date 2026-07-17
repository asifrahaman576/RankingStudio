
export interface CropStyle {
  videoTransform: string;
  backgroundBlurStyle?: Record<string, string | number>;
  foregroundStyle?: Record<string, string | number>;
}

class CropService {
  /**
   * Calculate CSS styles to display a video with a given crop mode inside a preview container.
   *
   * For manual mode, centerX and centerY are normalized (0.0–1.0) relative to the video dimensions,
   * matching the FFmpeg crop formula: clip(in_w * centerX - 540, 0, in_w - 1080).
   */
  calculateCrop(
    mode: 'center' | 'blur' | 'manual' | 'cover',
    centerXOrOffsetX: number,   // For manual: normalized 0-1 center. For others: unused.
    centerYOrOffsetY: number,
    zoom: number,
    videoWidth: number,
    videoHeight: number,
    containerWidth: number,
    containerHeight: number
  ): CropStyle {
    if (!videoWidth || !videoHeight || !containerWidth || !containerHeight) {
      return { videoTransform: 'translate(-50%, -50%) scale(1)' };
    }

    const containerAspect = containerWidth / containerHeight;
    const videoAspect = videoWidth / videoHeight;

    if (mode === 'center' || mode === 'cover') {
      // Scale to fill the container (cover semantics — crop excess)
      let scale: number;
      if (videoAspect > containerAspect) {
        scale = containerHeight / videoHeight;
      } else {
        scale = containerWidth / videoWidth;
      }
      return {
        videoTransform: `translate(-50%, -50%) scale(${scale})`,
        foregroundStyle: {
          width: videoWidth,
          height: videoHeight,
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: `translate(-50%, -50%) scale(${scale})`,
          objectFit: 'cover',
          maxWidth: 'none',
          maxHeight: 'none',
        },
      };
    }

    if (mode === 'blur') {
      // Foreground: scale to fit (letterbox). Background: blurred cover fill.
      let scale: number;
      if (videoAspect > containerAspect) {
        scale = containerWidth / videoWidth;
      } else {
        scale = containerHeight / videoHeight;
      }
      return {
        videoTransform: `translate(-50%, -50%) scale(${scale})`,
        backgroundBlurStyle: {
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          filter: 'blur(20px) brightness(0.5)',
          transform: 'scale(1.2)',
          maxWidth: 'none',
          maxHeight: 'none',
        },
        foregroundStyle: {
          width: videoWidth,
          height: videoHeight,
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: `translate(-50%, -50%) scale(${scale})`,
          objectFit: 'contain',
          maxWidth: 'none',
          maxHeight: 'none',
        },
      };
    }

    if (mode === 'manual') {
      // Match FFmpeg formula: scale by zoom then offset center to (centerX, centerY) of the video.
      // The 9:16 export canvas is 1080×1920. The container is 9:16.
      // FFmpeg: scale=max(1080, ih*1080/iw)*zoom : max(1920, iw*1920/ih)*zoom,
      //         crop=1080:1920:x=clip(in_w*centerX-540, 0, in_w-1080):y=clip(in_h*centerY-960, 0, in_h-1920)
      //
      // Preview equivalent: scale the video to fill the 9:16 container * zoom, then offset
      // so that the point (centerX, centerY) of the video aligns with the container center.
      let baseScale: number;
      if (videoAspect > containerAspect) {
        baseScale = containerHeight / videoHeight;
      } else {
        baseScale = containerWidth / videoWidth;
      }
      const finalScale = baseScale * zoom;

      // Offset: shift so that video pixel (centerX * videoWidth, centerY * videoHeight) sits at container center
      // In CSS: the default translate(-50%,-50%) centers the video's own center.
      // To shift the visible region, we offset by (0.5 - centerX) * videoWidth * finalScale etc.
      const offsetXPx = (0.5 - centerXOrOffsetX) * videoWidth * finalScale;
      const offsetYPx = (0.5 - centerYOrOffsetY) * videoHeight * finalScale;

      return {
        videoTransform: `translate(calc(-50% + ${offsetXPx}px), calc(-50% + ${offsetYPx}px)) scale(${finalScale})`,
        foregroundStyle: {
          width: videoWidth,
          height: videoHeight,
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: `translate(calc(-50% + ${offsetXPx}px), calc(-50% + ${offsetYPx}px)) scale(${finalScale})`,
          objectFit: 'cover',
          maxWidth: 'none',
          maxHeight: 'none',
        },
      };
    }

    return { videoTransform: 'translate(-50%, -50%) scale(1)' };
  }
}

export const cropService = new CropService();
