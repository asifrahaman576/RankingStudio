import React, { memo } from 'react';
import type { HeaderLayout } from '../../templates/BaseTemplate';

interface HeaderOverlayProps {
  layout: HeaderLayout;
}

export const HeaderOverlay: React.FC<HeaderOverlayProps> = memo(({ layout }) => {
  if (!layout || !layout.visible) {
    return null;
  }

  // ════════════════════════════════════════════════════════════════════
  // FIXED: better null handling for layout values
  // ════════════════════════════════════════════════════════════════════
  const bgHeight = layout.bgHeight || 0;
  const bgColor = layout.bgColor || '#000000';
  
  const line1Text = layout.line1?.text || '';
  const line1FontSize = layout.line1?.fontSize || 60;
  const line1FontFamily = layout.line1?.fontFamily || 'Arial';
  const line1Color = layout.line1?.color || '#FFFFFF';
  const line1TextShadow = layout.line1?.textShadow || '2px 2px 4px rgba(0,0,0,0.8)';
  const line1Y = layout.line1?.y || 100;
  
  const line2Text = layout.line2?.text || '';
  const line2FontSize = layout.line2?.fontSize || 60;
  const line2FontFamily = layout.line2?.fontFamily || 'Arial';
  const line2TextShadow = layout.line2?.textShadow || '2px 2px 4px rgba(0,0,0,0.8)';
  const line2Y = layout.line2?.y || 180;
  const line2Words = layout.line2?.words || [];
  // ════════════════════════════════════════════════════════════════════

  return (
    <div
      className="absolute left-0 right-0 select-none"
      style={{
        top: 0,
        height: `${bgHeight}px`,
        backgroundColor: bgColor,
        pointerEvents: 'none',
        zIndex: 10,
      }}
    >
      {/* Line 1 - centered */}
      {line1Text && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: `${line1Y}px`,
            transform: 'translate(-50%, -50%)',
            fontSize: `${line1FontSize}px`,
            fontFamily: line1FontFamily,
            fontWeight: '700',
            color: line1Color,
            textShadow: line1TextShadow,
            whiteSpace: 'nowrap',
            width: '90%',
            textAlign: 'center',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {line1Text}
        </div>
      )}

      {/* Line 2 - with highlight words */}
      {line2Text && line2Words.length > 0 && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: `${line2Y}px`,
            transform: 'translate(-50%, -50%)',
            fontSize: `${line2FontSize}px`,
            fontFamily: line2FontFamily,
            fontWeight: '700',
            textShadow: line2TextShadow,
            whiteSpace: 'nowrap',
            width: '90%',
            textAlign: 'center',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {line2Words.map((word, index) => (
            <span
              key={index}
              style={{
                color: word.color || '#FFFFFF',
                marginRight: index < line2Words.length - 1 ? '0.1em' : '0',
              }}
            >
              {word.text}
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

HeaderOverlay.displayName = 'HeaderOverlay';