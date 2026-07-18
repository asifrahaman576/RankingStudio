import React, { useEffect, useRef } from 'react';
import { usePreviewStore } from '../../stores/previewStore';
import { useProjectStore } from '../../stores/projectStore';
import { previewPlayer } from '../../services/previewPlayer';
import { OverlayCanvas } from './OverlayCanvas';
import { MusicPreview } from './MusicPreview';

interface PreviewPlayerProps {
  width?: number;
  height?: number;
}

// ════════════════════════════════════════════════════════════════════
// FIXED: Added 'export' keyword before function
// ════════════════════════════════════════════════════════════════════
export const PreviewPlayer: React.FC<PreviewPlayerProps> = ({ 
  width = 360, 
  height = 640 
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeSlotId = usePreviewStore((state) => state.activeSlotId);
  const isPlaying = usePreviewStore((state) => state.isPlaying);
  const slots = useProjectStore((state) => state.content.slots);

  // Register video element with service
  useEffect(() => {
    if (videoRef.current) {
      previewPlayer.registerVideoElement(videoRef.current);
      
      // Auto-select first slot with asset in reverse order (slot-5 first)
      const reverseOrder = ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];
      let firstAssetSlotId = 'slot-5';
      for (const slotId of reverseOrder) {
        const slot = slots.find(s => s.id === slotId);
        if (slot && slot.assetId) {
          firstAssetSlotId = slotId;
          break;
        }
      }
      previewPlayer.selectSlot(firstAssetSlotId, false);
      
      return () => {
        previewPlayer.unregisterVideoElement();
      };
    }
  }, [slots]);

  // Sync when slots change - always use reverse order
  useEffect(() => {
    const reverseOrder = ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];
    const currentSlot = slots.find(s => s.id === activeSlotId);
    
    if (!currentSlot || !currentSlot.assetId) {
      for (const slotId of reverseOrder) {
        const slot = slots.find(s => s.id === slotId);
        if (slot && slot.assetId) {
          previewPlayer.selectSlot(slotId, false);
          break;
        }
      }
    }
  }, [slots, activeSlotId]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target && (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement ||
          target.isContentEditable
        )
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        previewPlayer.togglePlay();
      }
      if (e.code === 'ArrowRight') {
        e.preventDefault();
        previewPlayer.next();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Sync volumes during playback; also reload audio src when a new generation completes.
  const activeSlot = slots.find(s => s.id === activeSlotId);
  const projectUuid = useProjectStore((state) => state.uuid);
  useEffect(() => {
    if (videoRef.current && activeSlot) {
      videoRef.current.volume = (activeSlot.originalVideoVolume !== undefined ? activeSlot.originalVideoVolume : 100) / 100.0;
    }
    const audio = (previewPlayer as any).audioEl as HTMLAudioElement | null;
    if (audio && activeSlot && activeSlot.narrationStatus === 'Generated') {
      const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
      const version = activeSlot.voiceUpdatedAt ?? 0;
      const freshSrc = `${API_BASE_URL}/api/projects/${projectUuid}/slots/${activeSlotId}/audio?v=${version}`;
      if (audio.src !== freshSrc) {
        audio.src = freshSrc;
        audio.load();
      }
      audio.volume = (activeSlot.narrationVolume !== undefined ? activeSlot.narrationVolume : 70) / 100.0;
    }
  }, [activeSlot?.originalVideoVolume, activeSlot?.narrationVolume, activeSlot?.narrationStatus, activeSlot?.voiceUpdatedAt, activeSlotId, projectUuid]);

  // Get active slot data
  const hasVideo = activeSlot && activeSlot.assetId;

  return (
    <div 
      ref={containerRef}
      className="relative rounded-xl overflow-hidden bg-black border border-gray-800"
      style={{ 
        width: `${width}px`, 
        height: `${height}px`,
        maxWidth: '100%',
        maxHeight: '100%',
        aspectRatio: '9/16'
      }}
    >
      {/* Video element */}
      <video
        ref={videoRef}
        className="absolute inset-0 w-full h-full object-cover"
        playsInline
        muted={false}
        preload="auto"
        style={{ backgroundColor: '#000' }}
      />

      <MusicPreview />

      {/* Overlay canvas for subtitles, badges, header, ranking list */}
      <OverlayCanvas previewHeight={height} />

      {/* Play indicator overlay */}
      {!hasVideo && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 z-20">
          <div className="text-center">
            <div className="text-4xl mb-2">🎬</div>
            <p className="text-gray-400 text-sm font-medium">No video assigned</p>
            <p className="text-gray-500 text-xs mt-1">Add a video clip to preview</p>
          </div>
        </div>
      )}

      {!isPlaying && hasVideo && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className="w-14 h-14 rounded-full bg-black/60 backdrop-blur-sm border border-white/20 flex items-center justify-center">
            <svg className="w-6 h-6 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
      )}

      {/* Rank indicator — the slot number equals the rank number */}
      {hasVideo && (
        <div className="absolute top-2 right-2 z-10 bg-black/70 backdrop-blur-sm rounded-full px-2.5 py-1 text-[10px] font-mono text-gray-400 border border-gray-800">
          Rank {activeSlotId.split('-')[1]}
        </div>
      )}

    </div>
  );
};

// ════════════════════════════════════════════════════════════════════
// FIXED: Added default export for compatibility
// ════════════════════════════════════════════════════════════════════
export default PreviewPlayer;
// ════════════════════════════════════════════════════════════════════