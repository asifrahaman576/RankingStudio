import React from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { getSpecs } from '../../constants/layout';

export const HeaderEditor: React.FC = () => {
  const header = useProjectStore((state) => state.content.header);
  const updateHeader = useProjectStore((state) => state.updateHeader);
  const themePreset = useProjectStore((state) => state.content.themePreset);

  const specs = getSpecs(themePreset);
  const accentColor = useProjectStore((state) => state.content.accentColor || specs.accentColor);

  const titleLine1 = header.titleLine1 ?? 'TOP 5';
  const highlightWord = header.highlightWord ?? 'SELECTIONS';
  const endingWord = header.endingWord ?? 'VIDEOS';

  const handleUpdate = (updates: { titleLine1?: string; highlightWord?: string; endingWord?: string }) => {
    const tL1 = updates.titleLine1 !== undefined ? updates.titleLine1 : titleLine1;
    const hWord = updates.highlightWord !== undefined ? updates.highlightWord : highlightWord;
    const eWord = updates.endingWord !== undefined ? updates.endingWord : endingWord;

    const compiledText = `${tL1}\n${hWord} ${eWord}`;

    updateHeader({
      titleLine1: tL1,
      highlightWord: hWord,
      endingWord: eWord,
      text: compiledText,
      highlightWords: [{ word: hWord, color: accentColor }]
    });
  };

  return (
    <div className="space-y-4 p-4 rounded-xl border border-gray-900 bg-gray-955/40">
      <div>
        <h3 className="text-sm font-semibold text-gray-200">Header Text Designer</h3>
        <p className="text-[11px] text-gray-500 mt-0.5">Edit title header content and text highlights.</p>
      </div>

      {/* Title Line 1 Input */}
      <div className="space-y-1">
        <label className="text-[9px] text-gray-500 font-mono uppercase block">Title Line 1</label>
        <input
          type="text"
          value={titleLine1}
          onChange={(e) => handleUpdate({ titleLine1: e.target.value })}
          className="w-full text-xs rounded bg-gray-900 border border-gray-800 p-2.5 text-gray-200 focus:outline-none focus:border-brand-800 transition font-mono uppercase"
          placeholder="e.g., TOP 5"
        />
      </div>

      {/* Highlight Word Input */}
      <div className="space-y-1">
        <label className="text-[9px] text-gray-500 font-mono uppercase block">Highlight Word (Accent Colored)</label>
        <input
          type="text"
          value={highlightWord}
          onChange={(e) => handleUpdate({ highlightWord: e.target.value })}
          className="w-full text-xs rounded bg-gray-900 border border-gray-800 p-2.5 text-gray-200 focus:outline-none focus:border-brand-800 transition font-mono uppercase"
          placeholder="e.g., SELECTIONS"
        />
      </div>

      {/* Ending Word Input */}
      <div className="space-y-1">
        <label className="text-[9px] text-gray-500 font-mono uppercase block">Ending Word</label>
        <input
          type="text"
          value={endingWord}
          onChange={(e) => handleUpdate({ endingWord: e.target.value })}
          className="w-full text-xs rounded bg-gray-900 border border-gray-800 p-2.5 text-gray-200 focus:outline-none focus:border-brand-800 transition font-mono uppercase"
          placeholder="e.g., VIDEOS"
        />
      </div>
    </div>
  );
};
