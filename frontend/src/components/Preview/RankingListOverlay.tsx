import React, { memo } from 'react';
import type { RankingListLayout } from '../../templates/BaseTemplate';
import { usePreviewStore } from '../../stores/previewStore';
import { useProjectStore } from '../../stores/projectStore';

interface RankingListOverlayProps {
  layout: RankingListLayout;
  slots: any[];
}

export const RankingListOverlay: React.FC<RankingListOverlayProps> = memo(({ layout, slots }) => {
  const activeSlotId = usePreviewStore((state) => state.activeSlotId);
  const playbackOrder = useProjectStore((state) => state.content.playbackOrder);

  // ═══════════════════════════════════════════════════════════════════
  // LEADERBOARD RULES:
  //   • Visual layout is ALWAYS fixed: Rank 1 at top → Rank 5 at bottom
  //   • Playback runs BOTTOM-UP countdown: slot-5 video first, slot-1 video last
  //   • Subtitle text REVEALS CUMULATIVELY: once a rank's video plays, its
  //     title stays visible for all subsequent clips (building up from bottom)
  // ═══════════════════════════════════════════════════════════════════
  // playbackOrder is stored as ['slot-5','slot-4','slot-3','slot-2','slot-1']
  const countdownOrder = (playbackOrder && playbackOrder.length === 5)
    ? playbackOrder
    : ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];

  const slotsMap = new Map<string, any>(slots.map((s) => [s.id, s]));

  if (!layout || !layout.visible) return null;

  return (
    <div
      className="absolute z-10 select-none text-left"
      style={{
        left: `${layout.left}px`,
        top: `${layout.top}px`,
        width: `${layout.width}px`,
        height: `${layout.height}px`,
        opacity: layout.opacity ?? 1.0,
      }}
    >
      {/* Always render ranks 1-5 top-to-bottom (idx 0 = Rank 1, idx 4 = Rank 5) */}
      {Array.from({ length: 5 }).map((_, idx) => {
        // idx 0 = slot-1 (Rank 1) at top, idx 4 = slot-5 (Rank 5) at bottom
        const slotId = `slot-${idx + 1}`;
        const slot = slotsMap.get(slotId);
        if (!slot) return null;

        const itemLayout = layout.items[idx];
        if (!itemLayout) return null;
        const badgeLayout = itemLayout.badge;
        const rankNumber = idx + 1;

        // SVG for badge
        const svgContent = (
          <svg className="w-full h-full" viewBox="0 0 100 100">
            <path
              d={badgeLayout.svgPath}
              fill={badgeLayout.svgFill || 'none'}
              stroke={badgeLayout.svgStroke || 'transparent'}
              strokeWidth={badgeLayout.svgStrokeWidth || 0}
            />
          </svg>
        );

        const badgeLeftOffset = badgeLayout.left - layout.left;
        const badgeTopOffset = badgeLayout.top - layout.top;

        // ═══════════════════════════════════════════════════════════════════
        // CUMULATIVE REVEAL LOGIC:
        //   countdownOrder = ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1']
        //   When slot-5 is active (position 0 in countdown), only slot-5 text shows.
        //   When slot-4 is active (position 1 in countdown), slot-5 + slot-4 show.
        //   …and so on until slot-1 (position 4) is active — all 5 texts show.
        // ═══════════════════════════════════════════════════════════════════
        const subtitleText = slot.rankText || slot.subtitle;
        let isVisible = false;

        if (subtitleText && subtitleText.trim()) {
          if (!activeSlotId) {
            // No active slot → show all subtitles (e.g. preview/static mode)
            isVisible = true;
          } else {
            const slotPositionInCountdown  = countdownOrder.indexOf(slotId);
            const activePositionInCountdown = countdownOrder.indexOf(activeSlotId);

            // A slot's subtitle is visible if it has already been "revealed"
            // i.e. its position in the countdown is ≤ the current active slot's position
            if (slotPositionInCountdown !== -1 && activePositionInCountdown !== -1) {
              isVisible = slotPositionInCountdown <= activePositionInCountdown;
            }
          }
        }
        // ═══════════════════════════════════════════════════════════════════

        return (
          <div
            key={slot.id}
            className="absolute left-0 right-0 flex items-center"
            style={{
              top: `${badgeTopOffset}px`,
              height: `${badgeLayout.size}px`
            }}
          >
            {/* Badge — ALWAYS shows the rank number (1,2,3,4,5) */}
            <div
              className="absolute flex items-center justify-center"
              style={{
                left: `${badgeLeftOffset}px`,
                top: 0,
                width: `${badgeLayout.size}px`,
                height: `${badgeLayout.size}px`
              }}
            >
              <div className="absolute inset-0">{svgContent}</div>
              <span
                className="absolute z-10 font-bold text-center uppercase"
                style={{
                  fontFamily: badgeLayout.number.fontFamily,
                  fontSize: `${badgeLayout.number.fontSize}px`,
                  color: badgeLayout.number.color,
                  WebkitTextStroke: `${badgeLayout.number.outlineThickness}px ${badgeLayout.number.outlineColor}`,
                  textShadow: badgeLayout.number.textShadow,
                  lineHeight: 1.0,
                  marginTop: '2px'
                }}
              >
                {rankNumber}
              </span>
            </div>

            {/* Subtitle — appears when this rank's video plays and stays visible */}
            {isVisible && (
              <div
                className="absolute font-bold text-left truncate flex items-center"
                style={{
                  left: `${itemLayout.subtitle.x - layout.left - 16}px`,
                  top: 0,
                  bottom: 0,
                  paddingLeft: '16px',
                  paddingRight: '16px',
                  fontFamily: itemLayout.subtitle.fontFamily,
                  fontSize: `${itemLayout.subtitle.fontSize}px`,
                  color: itemLayout.subtitle.color,
                  WebkitTextStroke: `${itemLayout.subtitle.outlineThickness * 2}px ${itemLayout.subtitle.outlineColor}`,
                  paintOrder: 'stroke fill',
                  strokeLinejoin: 'round',
                  textShadow: itemLayout.subtitle.textShadow,
                  maxWidth: '752px',
                  opacity: 1.0,
                  lineHeight: 1.0,
                  whiteSpace: 'nowrap'
                }}
              >
                {subtitleText}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});

RankingListOverlay.displayName = 'RankingListOverlay';