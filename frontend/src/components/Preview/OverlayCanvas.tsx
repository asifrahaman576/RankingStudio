import React, { useCallback, useState, useEffect } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { usePreviewStore } from '../../stores/previewStore';
import { HeaderOverlay } from './HeaderOverlay';
import { SubtitleOverlay } from './SubtitleOverlay';
import { BadgeOverlay } from './BadgeOverlay';
import { RankingListOverlay } from './RankingListOverlay';
import { SafeAreaOverlay } from './SafeAreaOverlay';
import { TemplateRegistry } from '../../templates/TemplateRegistry';

interface OverlayCanvasProps {
  previewWidth?: number;
  previewHeight: number;
}

type OverlayId = 'header' | 'subtitle' | 'badge' | 'rankingList';

export const OverlayCanvas: React.FC<OverlayCanvasProps> = ({ previewHeight }) => {
  const selectedOverlayId = useProjectStore((state) => state.selectedOverlayId) as OverlayId | null;
  const setSelectedOverlayId = useProjectStore((state) => state.setSelectedOverlayId);
  
  const content = useProjectStore((state) => state.content);
  const activeSlotId = usePreviewStore((state) => state.activeSlotId);
  const currentTime = usePreviewStore((state) => state.currentTime);
  const slots = useProjectStore((state) => state.content.slots);
  const projectUuid = useProjectStore((state) => state.uuid);

  const [hoveredId, setHoveredId] = useState<OverlayId | null>(null);
  const [subtitles, setSubtitles] = useState<{ aiSegments: any[]; videoSegments: any[] }>({ aiSegments: [], videoSegments: [] });

  const activeSlot = slots.find((s) => s.id === activeSlotId);
  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

  useEffect(() => {
    setHoveredId(null);
    if (activeSlotId) {
      const loadSubs = async () => {
        try {
          const res = await fetch(`${API_BASE_URL}/api/projects/${projectUuid}/slots/${activeSlotId}/subtitles`);
          if (res.ok) {
            const data = await res.json();
            setSubtitles(data);
          }
        } catch (e) {
          console.error(e);
        }
      };
      loadSubs();
    }
  }, [activeSlotId, projectUuid, activeSlot?.narrationStatus]);

  const scale = previewHeight / 1920;
  
  const activeTemplate = TemplateRegistry.get(content.templateId);
  const layout = activeTemplate.resolve(content, activeSlotId, scale);

  const rankNum = activeSlot ? parseInt(activeSlot.id.split('-')[1]) : 5;

  const handleMouseDown = useCallback((e: React.MouseEvent, id: OverlayId) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedOverlayId(id);
  }, [setSelectedOverlayId]);

  const handleContainerMouseDown = () => {
    setSelectedOverlayId(null);
  };

  const getOverlayBox = (id: OverlayId) => {
    return layout?.boundingBoxes?.[id];
  };

  const overlayExists = (id: OverlayId): boolean => {
    switch (id) {
      case 'header':      return !!content.header && layout.header.visible;
      case 'subtitle':    return !!content.subtitleDefaults && !!layout.subtitles[activeSlotId]?.visible;
      case 'badge':       return !!content.rankAppearance && !!layout.badges[activeSlotId]?.visible && !layout.ranking.visible;
      case 'rankingList': return !!content.rankingList && layout.ranking.visible;
    }
  };

  const renderHoverGlow = (id: OverlayId) => {
    if (hoveredId !== id || selectedOverlayId === id || !overlayExists(id)) return null;
    const box = getOverlayBox(id);
    if (!box) return null;

    const pLeft   = Math.round((box.x ?? 0) * scale);
    const pTop    = Math.round((box.y ?? 0) * scale);
    const pWidth  = Math.round((box.w ?? 0) * scale);
    const pHeight = Math.round((box.h ?? 0) * scale);

    return (
      <div
        className="absolute pointer-events-none"
        style={{
          left:      pLeft,
          top:       pTop,
          width:     pWidth,
          height:    pHeight,
          zIndex:    55,
          border:    '1px solid rgba(99,179,237,0.35)',
          boxShadow: '0 0 10px 2px rgba(99,179,237,0.12)',
          borderRadius: 2,
        }}
      />
    );
  };

  const renderSelectionOutline = () => {
    if (!selectedOverlayId || !overlayExists(selectedOverlayId)) return null;
    const box = getOverlayBox(selectedOverlayId);
    if (!box) return null;

    const pLeft   = Math.round((box.x ?? 0) * scale);
    const pTop    = Math.round((box.y ?? 0) * scale);
    const pWidth  = Math.round((box.w ?? 0) * scale);
    const pHeight = Math.round((box.h ?? 0) * scale);

    return (
      <div
        className="absolute pointer-events-none"
        style={{
          left:   pLeft,
          top:    pTop,
          width:  pWidth,
          height: pHeight,
          zIndex: 60,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            border: '1.5px dashed rgba(99,230,237,0.9)',
            boxShadow: '0 0 0 1px rgba(0,0,0,0.4), inset 0 0 0 1px rgba(0,0,0,0.2)',
            borderRadius: 2,
          }}
        />
      </div>
    );
  };

  const wrapDraggable = (id: OverlayId, children: React.ReactNode) => {
    if (!overlayExists(id)) {
      if (id === 'subtitle' || id === 'rankingList') return children;
      return null;
    }
    const box = getOverlayBox(id);
    if (!box) return children;

    const pLeft   = Math.round((box.x ?? 0) * scale);
    const pTop    = Math.round((box.y ?? 0) * scale);
    const pWidth  = Math.round((box.w ?? 0) * scale);
    const pHeight = Math.round((box.h ?? 0) * scale);

    return (
      <div
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        {children}
        <div
          data-overlay={id}
          style={{
            position: 'absolute',
            left: pLeft,
            top: pTop,
            width: pWidth,
            height: pHeight,
            cursor: 'pointer',
            pointerEvents: 'auto',
            zIndex: selectedOverlayId === id ? 100 : 10,
          }}
          onMouseDown={(e) => handleMouseDown(e, id)}
          onMouseEnter={() => setHoveredId(id)}
          onMouseLeave={() => setHoveredId(null)}
        />
        {renderHoverGlow(id)}
      </div>
    );
  };

  return (
    <div
      className="absolute inset-0 z-10 select-none"
      onMouseDown={handleContainerMouseDown}
    >
      {wrapDraggable(
        'rankingList',
        <RankingListOverlay
          layout={layout.ranking}
          slots={slots}
        />
      )}
      
      {wrapDraggable(
        'badge',
        <BadgeOverlay
          layout={layout.badges[activeSlotId]}
          rankNum={rankNum}
        />
      )}
      
      {wrapDraggable(
        'header',
        <HeaderOverlay
          layout={layout.header}
        />
      )}
      
      {!layout.ranking.visible && wrapDraggable(
        'subtitle',
        (() => {
          let matchedText = '';
          const isAIGenerated = activeSlot?.narrationStatus === 'Generated';
          const narrationDuration = activeSlot?.narrationDuration || 0.0;

          if (isAIGenerated && currentTime <= narrationDuration) {
            const match = subtitles.aiSegments?.find(
              (seg: any) => currentTime >= seg.start && currentTime <= seg.end
            );
            if (match) {
              matchedText = match.text;
            }
          } else {
            const match = subtitles.videoSegments?.find(
              (seg: any) => currentTime >= seg.start && currentTime <= seg.end
            );
            if (match) {
              matchedText = match.text;
            }
          }

          return (
            <SubtitleOverlay
              layout={layout.subtitles[activeSlotId]}
              text={matchedText}
            />
          );
        })()
      )}

      <div className="absolute inset-0 pointer-events-none z-40">
        <SafeAreaOverlay />
      </div>

      {renderSelectionOutline()}
    </div>
  );
};