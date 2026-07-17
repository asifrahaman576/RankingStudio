import React, { memo } from 'react';
import type { SubtitleLayout } from '../../templates/BaseTemplate';

interface SubtitleOverlayProps {
  layout: SubtitleLayout;
  text: string;
}

export const SubtitleOverlay: React.FC<SubtitleOverlayProps> = memo(({ layout, text }) => {
  if (!layout || !layout.visible || !text || !text.trim()) {
    return null;
  }

  // ════════════════════════════════════════════════════════════════════
  // FIXED: better null handling for layout values
  // ════════════════════════════════════════════════════════════════════
  const fontSize = layout.fontSize || 40;
  const x = layout.x || 0;
  const y = layout.y || 0;
  const color = layout.color || '#FFFFFF';
  const fontFamily = layout.fontFamily || 'Arial';
  const fontWeight = layout.fontWeight || '700';
  const textShadow = layout.textShadow || '2px 2px 4px rgba(0,0,0,0.8)';
  const outlineColor = layout.outlineColor || '#000000';
  const outlineThickness = layout.outlineThickness || 2;
  // ════════════════════════════════════════════════════════════════════

  return (
    <div
      className="absolute select-none"
      style={{
        left: `${x}px`,
        top: `${y}px`,
        fontSize: `${fontSize}px`,
        fontFamily: fontFamily,
        fontWeight: fontWeight,
        color: color,
        textShadow: textShadow,
        WebkitTextStroke: `${outlineThickness}px ${outlineColor}`,
        paintOrder: 'stroke fill',
        strokeLinejoin: 'round',
        transform: 'translate(-50%, -50%)',
        whiteSpace: 'nowrap',
        maxWidth: '80%',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        pointerEvents: 'none',
        zIndex: 20,
      }}
    >
      {text}
    </div>
  );
});

SubtitleOverlay.displayName = 'SubtitleOverlay';