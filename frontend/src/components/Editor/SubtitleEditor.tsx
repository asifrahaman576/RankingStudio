import React from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useUiStore } from '../../stores/uiStore';

export const SubtitleEditor: React.FC = () => {
  const selectedSlotId = useUiStore((state) => state.selectedSlotId);
  const slots = useProjectStore((state) => state.content.slots);
  const updateSlot = useProjectStore((state) => state.updateSlot);
  const defaults = useProjectStore((state) => state.content.subtitleDefaults);
  const updateSubtitleDefaults = useProjectStore((state) => state.updateSubtitleDefaults);

  const activeSlot = slots.find((s) => s.id === selectedSlotId);

  return (
    <div className="space-y-4 p-4 rounded-xl border border-gray-900 bg-gray-955/40">
      <div>
        <h3 className="text-sm font-semibold text-gray-200">Global Subtitle Settings</h3>
        <p className="text-[11px] text-gray-500 mt-0.5">Configure subtitle overlay general preferences.</p>
      </div>

      <div className="flex items-center pt-1">
        <label className="flex items-center space-x-2.5 text-xs text-gray-450 select-none cursor-pointer">
          <input
            type="checkbox"
            checked={defaults.visible}
            onChange={(e) => updateSubtitleDefaults({ visible: e.target.checked })}
            className="rounded border-gray-800 bg-gray-900 text-brand-600 focus:ring-transparent w-4 h-4"
          />
          <span>Show Subtitles in Preview/Render</span>
        </label>
      </div>

      {activeSlot && (
        <div className="space-y-1 pt-3.5 border-t border-gray-900/60">
          <label className="text-[9px] text-gray-500 font-mono uppercase block">Active Slot Subtitle Text</label>
          <input
            type="text"
            value={activeSlot.subtitle || ''}
            onChange={(e) => updateSlot(selectedSlotId, { subtitle: e.target.value })}
            className="w-full text-xs rounded bg-gray-900 border border-gray-800 p-2.5 text-gray-200 focus:outline-none focus:border-brand-800 transition"
            placeholder="Type subtitle text..."
          />
        </div>
      )}
    </div>
  );
};
