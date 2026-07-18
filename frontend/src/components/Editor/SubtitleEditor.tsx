import React, { useEffect, useState } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useUiStore } from '../../stores/uiStore';

export const SubtitleEditor: React.FC = () => {
  const selectedSlotId = useUiStore((state) => state.selectedSlotId);
  const slots = useProjectStore((state) => state.content.slots);
  const projectUuid = useProjectStore((state) => state.uuid);
  const defaults = useProjectStore((state) => state.content.subtitleDefaults);
  const updateSubtitleDefaults = useProjectStore((state) => state.updateSubtitleDefaults);

  const activeSlot = slots.find((s) => s.id === selectedSlotId);
  const [subtitles, setSubtitles] = useState<{ aiSegments: any[]; videoSegments: any[] }>({ aiSegments: [], videoSegments: [] });

  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

  const loadSubs = async () => {
    if (selectedSlotId) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/projects/${projectUuid}/slots/${selectedSlotId}/subtitles`);
        if (res.ok) {
          const data = await res.json();
          setSubtitles(data);
        }
      } catch (e) {
        console.error(e);
      }
    }
  };

  useEffect(() => {
    loadSubs();
  }, [selectedSlotId, projectUuid, activeSlot?.narrationStatus]);

  const isAIGenerated = activeSlot?.narrationStatus === 'Generated';
  const activeSegments = isAIGenerated ? (subtitles.aiSegments || []) : (subtitles.videoSegments || []);
  const subtitleType = isAIGenerated ? 'ai' : 'video';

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
        <div className="space-y-3 pt-3.5 border-t border-gray-900/60">
          <div>
            <span className="text-[9px] text-gray-500 font-mono uppercase block">
              {isAIGenerated ? 'AI Narration Subtitles' : 'Original Video Subtitles'}
            </span>
            <p className="text-[10px] text-gray-550 mt-0.5">
              {isAIGenerated 
                ? 'These subtitles were generated from the AI narration script. Editing text updates overlay in real-time.' 
                : 'These subtitles were transcribed from the original video clip audio.'}
            </p>
          </div>

          {activeSegments.length === 0 ? (
            <p className="text-[10px] text-gray-500 italic py-1">
              No subtitles generated for this slot yet. Generate AI voice or transcribe clip.
            </p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {activeSegments.map((seg: any, idx: number) => (
                <div key={idx} className="flex items-center space-x-2.5 bg-gray-950/60 p-2 rounded border border-gray-900">
                  <span className="text-[9px] font-mono text-gray-600 w-16 flex-shrink-0 text-center">
                    {seg.start.toFixed(1)}s - {seg.end.toFixed(1)}s
                  </span>
                  <input
                    type="text"
                    value={seg.text}
                    onChange={async (e) => {
                      const newText = e.target.value;
                      const updatedSegs = [...activeSegments];
                      updatedSegs[idx] = { ...updatedSegs[idx], text: newText };
                      setSubtitles((prev) => ({
                        ...prev,
                        [subtitleType === 'ai' ? 'aiSegments' : 'videoSegments']: updatedSegs,
                      }));

                      try {
                        await fetch(`${API_BASE_URL}/api/projects/${projectUuid}/slots/${selectedSlotId}/subtitles`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            type: subtitleType,
                            index: idx,
                            text: newText,
                          }),
                        });
                      } catch (err) {
                        console.error('Failed to update subtitle segment on backend', err);
                      }
                    }}
                    className="flex-1 text-xs rounded bg-gray-900 border border-gray-850 px-2 py-1 text-gray-300 focus:outline-none focus:border-brand-800 transition"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

