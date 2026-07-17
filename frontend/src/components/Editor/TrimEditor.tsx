import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useUiStore } from '../../stores/uiStore';
import { getAssets } from '../../services/api';
import { previewPlayer } from '../../services/previewPlayer';

export const TrimEditor: React.FC = () => {
  const selectedSlotId = useUiStore((state) => state.selectedSlotId);
  const slots = useProjectStore((state) => state.content.slots);
  const updateSlot = useProjectStore((state) => state.updateSlot);

  const activeSlot = slots.find((s) => s.id === selectedSlotId);
  const [duration, setDuration] = useState<number>(60.0);
  const [loading, setLoading] = useState(false);
  const [playheadTime, setPlayheadTime] = useState(0);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const isDraggingRef = useRef<'start' | 'end' | null>(null);

  // Fetch asset duration when slot changes
  useEffect(() => {
    if (!activeSlot?.assetId) {
      setDuration(6.0);
      return;
    }
    // Set immediate estimate to avoid stale layout
    setDuration(activeSlot.trim?.endTime || 6.0);
    setLoading(true);
    getAssets()
      .then((list) => {
        const match = list.find((a) => a.id === activeSlot.assetId || a.hash === activeSlot.assetId);
        setDuration(match?.duration ?? activeSlot.trim?.endTime ?? 6.0);
      })
      .catch(() => setDuration(6.0))
      .finally(() => setLoading(false));
  }, [activeSlot?.assetId, selectedSlotId, activeSlot?.trim?.endTime]);

  // Poll playhead from previewPlayer
  useEffect(() => {
    const id = window.setInterval(() => {
      setPlayheadTime(previewPlayer.getCurrentTime());
    }, 80);
    return () => clearInterval(id);
  }, []);

  const getTrackPct = (e: MouseEvent | React.MouseEvent): number => {
    if (!trackRef.current) return 0;
    const rect = trackRef.current.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  };

  const handleRulerClick = (e: React.MouseEvent) => {
    if (isDraggingRef.current) return;
    const pct = getTrackPct(e);
    const t = pct * duration;
    previewPlayer.seek(t);
    setPlayheadTime(t);
  };

  const startDrag = useCallback((handle: 'start' | 'end') => {
    isDraggingRef.current = handle;

    const onMove = (e: MouseEvent) => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const pct = getTrackPct(e);
        const t = pct * duration;
        const current = useProjectStore.getState().content.slots.find(s => s.id === selectedSlotId);
        if (!current) return;
        const trim = current.trim;

        if (handle === 'start') {
          const clean = Math.max(0, Math.min(t, trim.endTime - 0.5));
          updateSlot(selectedSlotId, { trim: { startTime: parseFloat(clean.toFixed(2)), endTime: trim.endTime } });
        } else {
          const clean = Math.max(trim.startTime + 0.5, Math.min(t, duration));
          updateSlot(selectedSlotId, { trim: { startTime: trim.startTime, endTime: parseFloat(clean.toFixed(2)) } });
        }
      });
    };

    const onUp = () => {
      isDraggingRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [duration, selectedSlotId, updateSlot]);

  if (!activeSlot?.assetId) {
    return (
      <div className="p-4 rounded-xl border border-gray-900 bg-gray-955/40 text-center text-xs text-gray-500 italic">
        Select a clip slot containing a downloaded video to use trim timeline.
      </div>
    );
  }

  const { startTime, endTime } = activeSlot.trim || { startTime: 0, endTime: 6 };

  // Ruler tick calculation
  const tickInterval = duration < 30 ? 1 : duration < 120 ? 5 : 10;

  const startPct = (startTime / duration) * 100;
  const endPct = (endTime / duration) * 100;
  const playheadPct = Math.max(0, Math.min(100, (playheadTime / duration) * 100));
  const trimDuration = endTime - startTime;

  // Build ruler ticks
  const ticks: number[] = [];
  for (let t = 0; t <= duration; t += tickInterval) ticks.push(t);
  // Add half-interval sub-ticks only for short clips
  const halfTicks: number[] = [];
  if (duration < 30) {
    for (let t = tickInterval / 2; t < duration; t += tickInterval) halfTicks.push(t);
  }

  return (
    <div className="space-y-3 p-4 rounded-xl border border-gray-900 bg-gray-955/40 select-none">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-gray-200">
            Timeline — Slot {activeSlot.id.split('-')[1]}
          </h3>
          <p className="text-[10px] text-gray-500 mt-0.5">Drag handles to set trim range · Click ruler to seek</p>
        </div>
        {loading && <span className="text-[10px] text-brand-500 font-mono animate-pulse">Syncing...</span>}
      </div>

      {/* Ruler */}
      <div
        className="relative h-6 cursor-pointer mb-1"
        style={{ userSelect: 'none' }}
        onClick={handleRulerClick}
      >
        {/* Half-second ticks */}
        {halfTicks.map((t) => (
          <div
            key={`h${t}`}
            className="absolute bottom-0 w-px bg-gray-800"
            style={{ left: `${(t / duration) * 100}%`, height: 4 }}
          />
        ))}
        {/* Second ticks + labels */}
        {ticks.map((t) => (
          <div key={t} className="absolute bottom-0 flex flex-col items-center" style={{ left: `${(t / duration) * 100}%`, transform: 'translateX(-50%)' }}>
            <span className="text-[7px] font-mono text-gray-600 mb-0.5 leading-none">
              {t === 0 ? '0s' : `${t}s`}
            </span>
            <div className="w-px bg-gray-700" style={{ height: 8 }} />
          </div>
        ))}
        {/* Ruler baseline */}
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gray-800" />
      </div>

      {/* Track */}
      <div
        ref={trackRef}
        className="relative h-6 bg-gray-950 border border-gray-850 rounded-lg cursor-crosshair"
        onClick={handleRulerClick}
      >
        {/* Inactive left region */}
        <div
          className="absolute top-0 bottom-0 left-0 rounded-l-lg bg-gray-900/60"
          style={{ width: `${startPct}%` }}
        />

        {/* Active region */}
        <div
          className="absolute top-0 bottom-0 bg-brand-500/35 border-x-2 border-brand-400"
          style={{ left: `${startPct}%`, width: `${endPct - startPct}%` }}
        />

        {/* Inactive right region */}
        <div
          className="absolute top-0 bottom-0 right-0 rounded-r-lg bg-gray-900/60"
          style={{ width: `${100 - endPct}%` }}
        />

        {/* Playhead needle */}
        <div
          className="absolute top-[-6px] bottom-[-6px] w-px bg-amber-400/90 pointer-events-none z-20"
          style={{ left: `${playheadPct}%` }}
        >
          {/* Diamond head */}
          <div
            className="absolute top-[-4px] left-[-3.5px] w-[8px] h-[8px] bg-amber-400 rotate-45"
          />
        </div>

        <div
          onMouseDown={(e) => { e.stopPropagation(); startDrag('start'); }}
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 group"
          style={{ left: `${startPct}%`, cursor: 'ew-resize' }}
        >
          <div className="w-5 h-10 rounded-full bg-brand-600 group-hover:bg-brand-500 border border-brand-400 shadow-[0_0_10px_rgba(59,130,246,0.5)] flex flex-col items-center justify-center gap-0.5 transition-colors">
            <div className="w-1.5 h-0.5 bg-white/70 rounded-full" />
            <div className="w-1.5 h-0.5 bg-white/70 rounded-full" />
            <div className="w-1.5 h-0.5 bg-white/70 rounded-full" />
          </div>
        </div>

        <div
          onMouseDown={(e) => { e.stopPropagation(); startDrag('end'); }}
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 group"
          style={{ left: `${endPct}%`, cursor: 'ew-resize' }}
        >
          <div className="w-5 h-10 rounded-full bg-brand-600 group-hover:bg-brand-500 border border-brand-400 shadow-[0_0_10px_rgba(59,130,246,0.5)] flex flex-col items-center justify-center gap-0.5 transition-colors">
            <div className="w-1.5 h-0.5 bg-white/70 rounded-full" />
            <div className="w-1.5 h-0.5 bg-white/70 rounded-full" />
            <div className="w-1.5 h-0.5 bg-white/70 rounded-full" />
          </div>
        </div>
      </div>

      {/* Timings info row */}
      <div className="grid grid-cols-3 gap-2 text-[10px] font-mono bg-gray-950 p-2.5 rounded-lg border border-gray-900">
        <div className="space-y-0.5">
          <span className="text-gray-600 block text-[8px] uppercase tracking-wider">Start</span>
          <span className="text-white font-semibold">{startTime.toFixed(2)}s</span>
        </div>
        <div className="space-y-0.5 text-center">
          <span className="text-gray-600 block text-[8px] uppercase tracking-wider">Duration</span>
          <span className="text-brand-400 font-semibold">{trimDuration.toFixed(2)}s</span>
        </div>
        <div className="space-y-0.5 text-right">
          <span className="text-gray-600 block text-[8px] uppercase tracking-wider">End / Total</span>
          <span className="text-white font-semibold">{endTime.toFixed(2)}s / {duration.toFixed(1)}s</span>
        </div>
      </div>

      {/* Playhead time indicator */}
      <div className="flex items-center justify-between text-[9px] font-mono text-gray-600 px-0.5">
        <span>Trim: [{startTime.toFixed(2)}s → {endTime.toFixed(2)}s]</span>
        <span className="text-amber-500/80">▶ {playheadTime.toFixed(2)}s</span>
      </div>
    </div>
  );
};
