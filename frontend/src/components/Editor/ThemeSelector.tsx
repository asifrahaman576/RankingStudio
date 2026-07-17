import React from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { TemplateRegistry } from '../../templates/TemplateRegistry';

export const ThemeSelector: React.FC = () => {
  const currentTemplateId = useProjectStore((state) => state.content.templateId) || 'CLASSIC';
  const accentColorState = useProjectStore((state) => state.content.accentColor);
  const rankingList = useProjectStore((state) => state.content.rankingList);
  
  const updateRankAppearance = useProjectStore((state) => state.updateRankAppearance);
  const updateRankingList = useProjectStore((state) => state.updateRankingList);
  const updateHeader = useProjectStore((state) => state.updateHeader);
  const header = useProjectStore((state) => state.content.header);

  const activeTemplate = TemplateRegistry.get(currentTemplateId);
  const meta = activeTemplate.getMetadata();
  const activeAccentColor = accentColorState || meta.defaultAccent;

  const templatesList = TemplateRegistry.getAllMetadata();

  const handleSelectTemplate = (templateId: string) => {
    const targetTemplate = TemplateRegistry.get(templateId);
    const targetMeta = targetTemplate.getMetadata();

    useProjectStore.setState((state) => ({
      content: {
        ...state.content,
        templateId: templateId,
        themePreset: templateId.toLowerCase(), // sync for legacy calls
        accentColor: targetMeta.defaultAccent
      }
    }));

    // Reset highlights color to new template default accent color
    const hWord = header.highlightWord ?? 'SELECTIONS';
    updateHeader({
      highlightWords: [{ word: hWord, color: targetMeta.defaultAccent }]
    });

    updateRankAppearance({
      color: targetMeta.defaultAccent
    });
  };

  const handleAccentColorChange = (newColor: string) => {
    useProjectStore.setState((state) => ({
      content: {
        ...state.content,
        accentColor: newColor
      }
    }));

    // Sync header highlight word color
    const hWord = header.highlightWord ?? 'SELECTIONS';
    updateHeader({
      highlightWords: [{ word: hWord, color: newColor }]
    });

    // Sync badge background color
    updateRankAppearance({
      color: newColor
    });
  };

  return (
    <div className="space-y-5 p-4 rounded-xl border border-gray-900 bg-gray-955/40">
      {/* Template Browser */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-200">Template Browser</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">Select a design template to completely own layout, geometry, and rendering.</p>
        </div>

        <div className="flex flex-col space-y-2.5">
          {templatesList.map((tpl) => {
            const active = currentTemplateId === tpl.id;
            const accent = active ? activeAccentColor : tpl.defaultAccent;

            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleSelectTemplate(tpl.id)}
                className={`p-3 rounded-lg border text-left flex items-start space-x-3 transition select-none ${
                  active
                    ? 'bg-brand-950/20 border-brand-850 text-brand-400'
                    : 'bg-gray-900/40 border-gray-900 text-gray-400 hover:border-gray-800 hover:text-gray-300'
                }`}
              >
                {/* Real-time mini CSS visual preview render */}
                <div className="w-10 h-16 rounded bg-gray-950 border border-gray-800 flex flex-col relative overflow-hidden flex-shrink-0">
                  {/* Header bar preview */}
                  <div className="h-3 w-full bg-gray-900 border-b border-gray-850 flex flex-col justify-center items-center px-0.5 space-y-[1px]">
                    <div className="h-[2px] w-2/3 bg-gray-650 rounded-full" />
                    <div className="h-[2px] w-1/2 rounded-full" style={{ backgroundColor: accent }} />
                  </div>
                  {/* Badge preview */}
                  <div 
                    className="absolute w-2.5 h-2.5 rounded-full left-1 top-4" 
                    style={{ backgroundColor: accent }} 
                  />
                  {/* Mini lines preview */}
                  <div className="flex-1 p-1 pl-4.5 flex flex-col justify-center space-y-1">
                    <div className="h-1 w-5 bg-gray-800 rounded-full" />
                    <div className="h-1 w-4 bg-gray-850 rounded-full" />
                    <div className="h-1 w-5 bg-gray-800 rounded-full" />
                  </div>
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <span className="text-xs font-bold block">{tpl.displayName}</span>
                  <span className="text-[10px] text-gray-500 mt-0.5 block truncate">{tpl.description}</span>
                  <div className="flex items-center space-x-1.5 mt-1.5">
                    <span className="text-[8px] font-mono uppercase bg-gray-900 border border-gray-850 px-1 rounded text-gray-500">v{tpl.version}</span>
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: tpl.defaultAccent }} title="Default Color" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Accent Theme Color */}
      <div className="space-y-3 pt-3 border-t border-gray-900/60">
        <div>
          <h3 className="text-xs font-bold text-gray-200 uppercase tracking-wider font-mono">Accent Theme Color</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">Modifies highlight word, badge color, and line highlights.</p>
        </div>

        <div className="flex items-center space-x-2">
          <input
            type="color"
            value={activeAccentColor}
            onChange={(e) => handleAccentColorChange(e.target.value)}
            className="w-8 h-8 rounded border border-gray-800 bg-gray-900 cursor-pointer p-0.5"
          />
          <span className="font-mono text-xs text-gray-400">{activeAccentColor.toUpperCase()}</span>
        </div>
      </div>



      {/* Ranking List Board */}
      <div className="space-y-3 pt-3 border-t border-gray-900/60">
        <div>
          <h3 className="text-xs font-bold text-gray-200 uppercase tracking-wider font-mono">Full Ranking List Board</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">Toggle full list board visibility showing all rank details simultaneously.</p>
        </div>

        <div className="flex items-center space-x-4">
          <label className="flex items-center space-x-2 text-xs text-gray-400 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={rankingList.visible}
              onChange={(e) => updateRankingList({ visible: e.target.checked })}
              className="rounded border-gray-800 bg-gray-900 text-brand-600 focus:ring-transparent w-4 h-4"
            />
            <span>Show Full Ranking List</span>
          </label>
        </div>
      </div>
    </div>
  );
};
