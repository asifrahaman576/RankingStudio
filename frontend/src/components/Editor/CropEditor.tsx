import React from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useUiStore } from '../../stores/uiStore';

export const CropEditor: React.FC = () => {
  const selectedSlotId = useUiStore((state) => state.selectedSlotId);
  const slots = useProjectStore((state) => state.content.slots);
  const updateSlot = useProjectStore((state) => state.updateSlot);

  const activeSlot = slots.find((s) => s.id === selectedSlotId);

  if (!activeSlot || !activeSlot.assetId) {
    return (
      <div className="p-4 rounded-xl border border-gray-900 bg-gray-955/40 text-center text-xs text-gray-500 italic">
        Select a video to edit crop settings.
      </div>
    );
  }

  const crop = activeSlot.crop || { mode: 'center', xOffset: 0, yOffset: 0, zoom: 1 };

  const handleModeChange = (mode: 'center' | 'blur' | 'manual') => {
    updateSlot(selectedSlotId, {
      crop: { ...crop, mode }
    });
  };

  const handleOffsetChange = (field: 'xOffset' | 'yOffset' | 'zoom', value: number) => {
    updateSlot(selectedSlotId, {
      crop: { ...crop, [field]: value }
    });
  };

  return (
    <div className="space-y-4 p-4 rounded-xl border border-gray-900 bg-gray-955/40">
      <div>
        <h3 className="text-sm font-semibold text-gray-200">Crop Controls (Slot {activeSlot.id.split('-')[1]})</h3>
        <p className="text-[11px] text-gray-500 mt-0.5">Adjust video centering, zoom scale, and blurred backdrop fills.</p>
      </div>

      {/* Mode Selectors */}
      <div className="grid grid-cols-3 gap-2">
        {(['center', 'blur', 'manual'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => handleModeChange(m)}
            className={`py-1.5 rounded-lg text-[10px] font-bold uppercase border tracking-wider transition ${
              crop.mode === m
                ? 'bg-brand-950 text-brand-400 border-brand-850'
                : 'bg-gray-900 text-gray-400 border-transparent hover:bg-gray-850'
            }`}
          >
            {m === 'center' ? 'Center Crop' : m === 'blur' ? 'Blur bg' : 'Manual'}
          </button>
        ))}
      </div>

      {/* Manual Sliders */}
      {crop.mode === 'manual' ? (
        <div className="space-y-3 pt-2">
          {/* Zoom Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-gray-400">
              <span>ZOOM SCALE</span>
              <span className="text-brand-400 font-semibold">{crop.zoom.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={3.0}
              step={0.1}
              value={crop.zoom}
              onChange={(e) => handleOffsetChange('zoom', parseFloat(e.target.value))}
              className="w-full h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-brand-500"
            />
          </div>

          {/* X Offset Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-gray-400">
              <span>X OFFSET</span>
              <span className="text-brand-400 font-semibold">{crop.xOffset}px</span>
            </div>
            <input
              type="range"
              min={-150}
              max={150}
              step={1}
              value={crop.xOffset}
              onChange={(e) => handleOffsetChange('xOffset', parseInt(e.target.value))}
              className="w-full h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-brand-500"
            />
          </div>

          {/* Y Offset Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-gray-400">
              <span>Y OFFSET</span>
              <span className="text-brand-400 font-semibold">{crop.yOffset}px</span>
            </div>
            <input
              type="range"
              min={-150}
              max={150}
              step={1}
              value={crop.yOffset}
              onChange={(e) => handleOffsetChange('yOffset', parseInt(e.target.value))}
              className="w-full h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-brand-500"
            />
          </div>
        </div>
      ) : (
        <div className="p-4 bg-gray-900/30 rounded-lg border border-gray-900/60 text-center text-xs text-gray-500">
          {crop.mode === 'center'
            ? 'Center Crop automatically stretches aspect-ratio dimensions.'
            : 'Blur Background plays aspect-ratio correct foreground centered.'}
        </div>
      )}
    </div>
  );
};
