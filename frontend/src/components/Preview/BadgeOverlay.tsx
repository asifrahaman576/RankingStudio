import React, { memo } from 'react';
import type { BadgeLayout } from '../../templates/BaseTemplate';

interface BadgeOverlayProps {
  layout: BadgeLayout;
  rankNum: number;
}

export const BadgeOverlay: React.FC<BadgeOverlayProps> = memo(({ layout, rankNum }) => {
  if (!layout || !layout.visible) {
    return null;
  }

  // ════════════════════════════════════════════════════════════════════
  // FIXED: better null handling for layout values
  // ════════════════════════════════════════════════════════════════════
  const top = layout.top || 0;
  const left = layout.left || 0;
  const size = layout.size || 60;
  const numberFontSize = layout.number?.fontSize || 40;
  const numberColor = layout.number?.color || '#FFFFFF';
  const numberFontFamily = layout.number?.fontFamily || 'Arial';
  const numberOutlineColor = layout.number?.outlineColor || '#000000';
  const numberOutlineThickness = layout.number?.outlineThickness || 2;
  const numberTextShadow = layout.number?.textShadow || '2px 2px 4px rgba(0,0,0,0.8)';
  // ════════════════════════════════════════════════════════════════════

  return (
    <div
      className="absolute select-none flex items-center justify-center"
      style={{
        top: `${top}px`,
        left: `${left}px`,
        width: `${size}px`,
        height: `${size}px`,
        pointerEvents: 'none',
        zIndex: 15,
      }}
    >
      {layout.svgPath && (
        <svg
          className="absolute inset-0 w-full h-full"
          viewBox="0 0 100 100"
          style={{
            fill: layout.svgFill || 'none',
            stroke: layout.svgStroke || 'transparent',
            strokeWidth: layout.svgStrokeWidth || 0,
          }}
        >
          <path d={layout.svgPath} />
        </svg>
      )}
      <span
        style={{
          fontSize: `${numberFontSize}px`,
          fontFamily: numberFontFamily,
          fontWeight: '700',
          color: numberColor,
          WebkitTextStroke: `${numberOutlineThickness}px ${numberOutlineColor}`,
          textShadow: numberTextShadow,
          lineHeight: 1,
          marginTop: '2px',
          zIndex: 5,
        }}
      >
        {rankNum}
      </span>
    </div>
  );
});

BadgeOverlay.displayName = 'BadgeOverlay';