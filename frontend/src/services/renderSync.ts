import { CANVAS_HEIGHT } from '../constants/layout';

export interface BoxStyle {
  left: string;
  top: string;
  width: string;
  height: string;
  transform?: string;
  position: 'absolute';
}

class RenderSync {
  getPreviewScale(previewHeight: number): number {
    return previewHeight / CANVAS_HEIGHT;
  }

  toPreviewCoords(x: number, y: number, previewHeight: number) {
    const scale = this.getPreviewScale(previewHeight);
    return { x: x * scale, y: y * scale };
  }

  toNormalizedCoords(x: number, y: number, previewHeight: number) {
    const scale = this.getPreviewScale(previewHeight);
    return { x: Math.round(x / scale), y: Math.round(y / scale) };
  }

  getOverlayStyle(
    type: 'header' | 'subtitle' | 'badge' | 'rankingList',
    x: number,
    y: number,
    w: number,
    h: number,
    previewHeight: number,
    rotation: number = 0,
    scaleFactor: number = 1.0
  ): BoxStyle {
    const scale = this.getPreviewScale(previewHeight);
    const px = x * scale;
    const py = y * scale;
    const pw = w * scale * scaleFactor;
    const ph = h * scale * scaleFactor;

    let left = `${px}px`;
    let top = `${py}px`;
    let transform = rotation ? `rotate(${rotation}deg)` : '';

    // Apply origin alignment rules
    if (type === 'header') {
      // Top Center origin: X is the horizontal center, Y is top boundary
      left = `calc(${px}px - ${pw / 2}px)`;
    } else if (type === 'subtitle') {
      // Bottom Center origin: X is horizontal center, Y is bottom boundary
      left = `calc(${px}px - ${pw / 2}px)`;
      top = `calc(${py}px - ${ph}px)`;
    }

    return {
      position: 'absolute',
      left,
      top,
      width: `${pw}px`,
      height: `${ph}px`,
      transform: transform || undefined,
    };
  }
}

export const renderSync = new RenderSync();
