import React, { memo } from 'react';
import { useProjectStore } from '../../stores/projectStore';

interface SafeAreaOverlayProps {
  // Optional custom safe areas
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export const SafeAreaOverlay: React.FC<SafeAreaOverlayProps> = memo(({ 
  top, 
  bottom, 
  left, 
  right 
}) => {
  const safeAreaOverlay = useProjectStore((state) => state.content.safeAreaOverlay);
  
  if (!safeAreaOverlay) return null;

  // ════════════════════════════════════════════════════════════════════
  // FIXED: default safe areas with validation
  // ════════════════════════════════════════════════════════════════════
  const safeTop = typeof top === 'number' && top >= 0 ? top : 40;
  const safeBottom = typeof bottom === 'number' && bottom >= 0 ? bottom : 40;
  const safeLeft = typeof left === 'number' && left >= 0 ? left : 30;
  const safeRight = typeof right === 'number' && right >= 0 ? right : 30;
  // ════════════════════════════════════════════════════════════════════

  return (
    <div className="absolute inset-0 pointer-events-none z-50">
      {/* Top safe area */}
      <div 
        className="absolute top-0 left-0 right-0 bg-red-500/10 border-b border-red-500/20"
        style={{ height: `${safeTop}px` }}
      />
      
      {/* Bottom safe area */}
      <div 
        className="absolute bottom-0 left-0 right-0 bg-red-500/10 border-t border-red-500/20"
        style={{ height: `${safeBottom}px` }}
      />
      
      {/* Left safe area */}
      <div 
        className="absolute top-0 bottom-0 left-0 bg-red-500/10 border-r border-red-500/20"
        style={{ width: `${safeLeft}px` }}
      />
      
      {/* Right safe area */}
      <div 
        className="absolute top-0 bottom-0 right-0 bg-red-500/10 border-l border-red-500/20"
        style={{ width: `${safeRight}px` }}
      />
      
      {/* Corner markers */}
      <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-red-500/40" />
      <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-red-500/40" />
      <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-red-500/40" />
      <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-red-500/40" />
    </div>
  );
});

SafeAreaOverlay.displayName = 'SafeAreaOverlay';