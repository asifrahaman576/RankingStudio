import React, { useEffect, useState } from 'react';
import { useProjectStore } from '../stores/projectStore';
import { useUiStore } from '../stores/uiStore';
import { usePreviewStore } from '../stores/previewStore';
import type { AssetCache } from '../types/project';
import { autosaveService } from '../services/autosaveService';
import { saveCurrentProject, initializeNewProject } from '../services/projectService';
import { previewPlayer } from '../services/previewPlayer';
import { ClipSlot } from '../components/Editor/ClipSlot';
import { HeaderEditor } from '../components/Editor/HeaderEditor';
import { SubtitleEditor } from '../components/Editor/SubtitleEditor';
import { CropEditor } from '../components/Editor/CropEditor';
import { TrimEditor } from '../components/Editor/TrimEditor';
import { PlaybackEditor } from '../components/Editor/PlaybackEditor';
import { ThemeSelector } from '../components/Editor/ThemeSelector';
import { MusicSelector } from '../components/Editor/MusicSelector';
// ════════════════════════════════════════════════════════════════════
// FIXED: Import PreviewPlayer with correct export
// ════════════════════════════════════════════════════════════════════
import { PreviewPlayer } from '../components/Preview/PreviewPlayer';
// ════════════════════════════════════════════════════════════════════
import { pollingService } from '../services/pollingService';
import { postRender, cancelRender } from '../services/api';
import type { RenderJobStatus } from '../services/api';

export const EditorPage: React.FC = () => {
  const project = useProjectStore();
  const updateProjectInfo = useProjectStore((state) => state.updateProjectInfo);
  const assignAsset = useProjectStore((state) => state.assignAsset);
  const clearAsset = useProjectStore((state) => state.clearAsset);
  const selectedSlotId = useUiStore((state) => state.selectedSlotId);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  
  const isPlaying = usePreviewStore((state) => state.isPlaying);
  const currentTime = usePreviewStore((state) => state.currentTime);

  // Reactive undo/redo stacks
  const past = useProjectStore((state) => state.past);
  const future = useProjectStore((state) => state.future);

  // Reactive selected overlay
  const selectedOverlayId = useProjectStore((state) => state.selectedOverlayId);

  const [assets, setAssets] = useState<AssetCache[]>([]);
  const [activeSubPanel, setActiveSubPanel] = useState<'clips' | 'theme' | 'text' | 'crop' | 'audio'>('clips');

  // Auto focus subpanels on overlay select
  useEffect(() => {
    if (selectedOverlayId === 'header' || selectedOverlayId === 'subtitle') {
      setActiveSubPanel('text');
    } else if (selectedOverlayId === 'badge' || selectedOverlayId === 'rankingList') {
      setActiveSubPanel('theme');
    }
  }, [selectedOverlayId]);

  // Render Engine UI States
  const [activeRender, setActiveRender] = useState<RenderJobStatus | null>(null);
  const [renderJobId, setRenderJobId] = useState<string | null>(null);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [isRenderLoading, setIsRenderLoading] = useState(false);

  // Auto-generate project UUID on startup if none exists
  useEffect(() => {
    if (!project.uuid) {
      initializeNewProject();
    }
  }, [project.uuid]);

  // Subscribe to PollingService for assets updates
  useEffect(() => {
    const unsubscribe = pollingService.subscribeAssets((data) => {
      setAssets(data);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to PollingService for Render Job updates
  useEffect(() => {
    const unsubscribe = pollingService.subscribeRender((renderStatus) => {
      setActiveRender(renderStatus);
      if (!renderStatus) {
        setRenderJobId(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Timer mapping for elapsed render execution seconds
  useEffect(() => {
    let timer: number | null = null;
    const isRunning = activeRender && 
                      activeRender.status !== 'COMPLETED' && 
                      activeRender.status !== 'FAILED' && 
                      activeRender.status !== 'CANCELLED';
                      
    if (renderJobId && isRunning) {
      timer = window.setInterval(() => {
        setElapsedTime((prev) => prev + 1);
      }, 1000);
    } else {
      if (!isRunning) {
        // Keep elapsed frozen or reset when inactive
      }
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [renderJobId, activeRender]);

  // Start background autosaving observer service
  useEffect(() => {
    autosaveService.start();
    return () => autosaveService.stop();
  }, []);

  const handleAssignAsset = (slotId: string, asset: AssetCache | null) => {
    if (asset) {
      assignAsset(slotId, asset);
      
      // Ensure the slot is in playbackOrder
      const currentOrder = useProjectStore.getState().content.playbackOrder || [];
      const allSlotIds = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];
      let completeOrder = [...currentOrder];
      
      // Add slot if missing
      if (!completeOrder.includes(slotId)) {
        const missingSlots = allSlotIds.filter(id => !completeOrder.includes(id));
        const idx = missingSlots.indexOf(slotId);
        if (idx !== -1) {
          missingSlots.splice(idx, 1);
          completeOrder = [...completeOrder, slotId, ...missingSlots];
        } else {
          completeOrder = [...completeOrder, ...missingSlots];
        }
      }
      
      // Ensure all slots are present
      const finalOrder: string[] = [];
      for (const id of allSlotIds) {
        if (completeOrder.includes(id) && !finalOrder.includes(id)) {
          finalOrder.push(id);
        }
      }
      for (const id of allSlotIds) {
        if (!finalOrder.includes(id)) {
          finalOrder.push(id);
        }
      }
      
      // Update playbackOrder if needed
      const currentPlaybackOrder = useProjectStore.getState().content.playbackOrder || [];
      if (JSON.stringify(currentPlaybackOrder) !== JSON.stringify(finalOrder)) {
        useProjectStore.getState().reorderSlots(finalOrder);
      }
      
      setTimeout(() => {
        previewPlayer.selectSlot(slotId);
      }, 100);
    } else {
      clearAsset(slotId);
    }
  };

  const handleManualSave = async () => {
    try {
      await saveCurrentProject();
    } catch (err) {
      alert(`Save failed: ${err}`);
    }
  };

  const handleGenerateVideo = async () => {
    if (!project.uuid) return;
    
    // First save the current configuration
    try {
      await saveCurrentProject();
    } catch (err) {
      console.error('Auto-save before rendering failed:', err);
      alert(`Auto-save before rendering failed: ${err}`);
      return;
    }

    setIsRenderLoading(true);
    setElapsedTime(0);
    
    try {
      const response = await postRender(project.uuid);
      if (response && response.jobId) {
        setRenderJobId(response.jobId);
        pollingService.startRenderPolling(response.jobId);
      } else {
        throw new Error('No job ID returned from render request');
      }
    } catch (err: any) {
      console.error('Render submission failed:', err);
      const errorMessage = err.message || 'Unknown error occurred';
      const networkError = err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET';
      if (networkError) {
        alert('Cannot connect to render server. Please check if the backend is running.');
      } else {
        alert(`Failed to submit render job: ${errorMessage}`);
      }
      setIsRenderLoading(false);
    } finally {
      setIsRenderLoading(false);
    }
  };

  const handleExportZip = async () => {
    if (!project.uuid) return;
    try {
      await saveCurrentProject();
    } catch (err) {
      alert(`Save failed before export: ${err}`);
      return;
    }
    const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
    const downloadUrl = `${apiBaseUrl}/projects/${project.uuid}/export`;
    const exportHistoryItem = {
      date: new Date().toISOString(),
      projectUuid: project.uuid,
      projectName: project.name || 'Untitled Project',
      sizeBytes: 0
    };
    const stored = localStorage.getItem('rankingstudio-zip-exports-history');
    const list = stored ? JSON.parse(stored) : [];
    list.unshift(exportHistoryItem);
    localStorage.setItem('rankingstudio-zip-exports-history', JSON.stringify(list));
    window.location.href = downloadUrl;
  };

  const handleCancelRender = async () => {
    if (!renderJobId) return;
    try {
      await cancelRender(renderJobId);
    } catch (err: any) {
      alert(`Cancel request failed: ${err.message}`);
    }
  };

  const handleCloseRenderModal = () => {
    pollingService.clearRenderState();
    setRenderJobId(null);
  };

  // Check if a render is active to disable button
  const isRenderActive = activeRender !== null && 
                         activeRender.status !== 'COMPLETED' && 
                         activeRender.status !== 'FAILED' && 
                         activeRender.status !== 'CANCELLED';

  return (
    <div className="flex flex-col min-h-screen text-gray-150 bg-gray-950 font-sans relative">
      
      {/* Render Progress Dialog Modal */}
      {activeRender && (
        <div className="fixed inset-0 bg-gray-990/90 backdrop-blur-md z-50 flex items-center justify-center p-6 animate-fade-in">
          <div className="w-full max-w-md p-6 rounded-2xl bg-gray-955 border border-gray-850 shadow-2xl space-y-5 text-center">
            
            <div className="flex items-center justify-between border-b border-gray-900 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400 font-mono">Render Status Monitor</span>
              <span className="text-[10px] font-mono text-gray-550">Job: {renderJobId?.substring(0, 8)}</span>
            </div>

            <div className="space-y-1.5 py-4">
              <span className="text-[10px] font-mono font-bold text-brand-400 uppercase tracking-widest block">
                STAGE: {activeRender.status}
              </span>
              <h3 className="text-xl font-black text-gray-100 font-mono tracking-tight">
                {activeRender.progress.toFixed(1)}%
              </h3>
              <p className="text-xs text-gray-400 font-mono italic max-w-xs mx-auto truncate">
                {activeRender.message}
              </p>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-gray-950 rounded-full h-2.5 border border-gray-900 overflow-hidden">
              <div
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  activeRender.status === 'FAILED' ? 'bg-red-500' :
                  activeRender.status === 'CANCELLED' ? 'bg-amber-500' :
                  'bg-brand-500'
                }`}
                style={{ width: `${activeRender.progress}%` }}
              />
            </div>

            {/* Rich progress statistics grid */}
            <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-gray-950/60 border border-gray-900 text-left font-mono text-[10px] text-gray-500">
              <div>
                <span className="text-[8px] text-gray-600 block uppercase">Elapsed</span>
                <span className="text-gray-300 font-bold">{activeRender.elapsedSeconds !== undefined ? `${activeRender.elapsedSeconds.toFixed(1)}s` : `${elapsedTime}s`}</span>
              </div>
              <div>
                <span className="text-[8px] text-gray-600 block uppercase">Remaining</span>
                <span className="text-gray-300 font-bold">{activeRender.remainingSeconds !== undefined ? `${activeRender.remainingSeconds.toFixed(1)}s` : 'Estimating...'}</span>
              </div>
              <div>
                <span className="text-[8px] text-gray-600 block uppercase">Speed</span>
                <span className="text-gray-300 font-bold">{activeRender.speed !== undefined ? `${activeRender.speed.toFixed(2)}x` : '0.00x'}</span>
              </div>
              <div>
                <span className="text-[8px] text-gray-600 block uppercase">FPS</span>
                <span className="text-gray-300 font-bold">{activeRender.fps !== undefined ? activeRender.fps : '0.0'}</span>
              </div>
              <div>
                <span className="text-[8px] text-gray-600 block uppercase">Bitrate</span>
                <span className="text-gray-300 font-bold">{activeRender.bitrate !== undefined ? activeRender.bitrate : '0k'}</span>
              </div>
              <div>
                <span className="text-[8px] text-gray-600 block uppercase">Frame</span>
                <span className="text-gray-300 font-bold">{activeRender.frame !== undefined ? activeRender.frame : '0'}</span>
              </div>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-gray-900">
              {isRenderActive ? (
                <button
                  type="button"
                  onClick={handleCancelRender}
                  className="px-4 py-2 bg-red-950 border border-red-800 text-red-400 hover:bg-red-900 hover:text-white rounded-lg text-xs font-bold transition uppercase tracking-wider"
                >
                  Cancel Render
                </button>
              ) : (
                <div className="flex space-x-3 w-full">
                  {activeRender.status === 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseRenderModal();
                        setActiveTab('exports');
                      }}
                      className="flex-1 px-4 py-2 bg-green-950 border border-green-800 text-green-400 hover:bg-green-900 hover:text-white rounded-lg text-xs font-bold transition uppercase tracking-wider"
                    >
                      View Export
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCloseRenderModal}
                    className="flex-1 px-4 py-2 bg-gray-900 border border-gray-800 text-gray-400 hover:text-white rounded-lg text-xs font-bold transition uppercase tracking-wider"
                  >
                    Close Dialog
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Top Header bar */}
      <header className="flex items-center justify-between border-b border-gray-900 bg-gray-955/20 px-6 py-4">
        <div className="flex items-center space-x-3.5">
          <div className="bg-brand-600 text-white rounded-lg p-1.5 flex items-center justify-center">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </div>
          <div>
            <input
              type="text"
              value={project.name}
              onChange={(e) => updateProjectInfo(e.target.value, project.folder)}
              className="bg-transparent border-b border-transparent hover:border-gray-800 focus:border-brand-600 text-sm font-bold text-gray-200 outline-none transition px-0.5 py-0"
            />
            <div className="text-[10px] font-mono text-gray-550 mt-0.5">
              FOLDER: <span className="text-gray-400">{project.folder}</span> | UUID: <span className="text-gray-400">{project.uuid.substring(0, 8)}</span>
            </div>
          </div>
        </div>

        {/* Action controls */}
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 bg-gray-900 border border-gray-850 px-3 py-1.5 rounded-lg text-[10px] font-mono">
            <div className={`w-2 h-2 rounded-full ${project.isDirty ? 'bg-amber-500 animate-pulse' : 'bg-green-500'}`} />
            <span className="text-gray-400 uppercase">{project.isDirty ? 'Unsaved Changes' : 'Synced'}</span>
          </div>

          <button
            type="button"
            onClick={handleManualSave}
            disabled={isRenderActive}
            className="px-4 py-2 bg-gray-900 hover:bg-gray-850 text-gray-300 hover:text-white border border-gray-800 rounded-lg text-xs font-bold uppercase tracking-wider transition disabled:opacity-50"
          >
            Save State
          </button>

          <button
            type="button"
            onClick={handleExportZip}
            disabled={isRenderActive}
            className="px-4 py-2 bg-gray-905 hover:bg-brand-950 hover:text-brand-400 text-gray-400 border border-gray-800 rounded-lg text-xs font-bold uppercase tracking-wider transition disabled:opacity-50"
          >
            Export ZIP
          </button>

          {/* Undo button */}
          <button
            type="button"
            onClick={() => useProjectStore.getState().undo()}
            disabled={past.length === 0}
            title="Undo (Ctrl+Z)"
            className="p-2 bg-gray-900 hover:bg-gray-850 text-gray-400 hover:text-white border border-gray-800 rounded-lg transition disabled:opacity-30"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
            </svg>
          </button>

          {/* Redo button */}
          <button
            type="button"
            onClick={() => useProjectStore.getState().redo()}
            disabled={future.length === 0}
            title="Redo (Ctrl+Shift+Z)"
            className="p-2 bg-gray-900 hover:bg-gray-850 text-gray-400 hover:text-white border border-gray-800 rounded-lg transition disabled:opacity-30"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 10H11a8 8 0 00-8 8v2m18-10l-6 6m6-6l-6-6" />
            </svg>
          </button>

          {/* Render triggering button */}
          <button
            type="button"
            onClick={handleGenerateVideo}
            disabled={isRenderActive || isRenderLoading || (project.content?.slots || []).some((s: any) => s.narrationStatus === 'Generating' || s.narrationStatus === 'Generation Failed')}
            className="px-4 py-2 bg-brand-700 hover:bg-brand-600 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-brand-950/20"
          >
            {isRenderLoading 
              ? "Submitting..." 
              : isRenderActive 
              ? "Rendering Active" 
              : (project.content?.slots || []).some((s: any) => s.narrationStatus === 'Generating' || s.narrationStatus === 'Generation Failed')
              ? "Narration Generating/Failed" 
              : "Generate Video"}
          </button>
        </div>
      </header>

      {/* Main Workspace layout */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 min-h-0">
        
        {/* Left Side: Exactly 5 Clip slots (lg:col-span-3) */}
        <section className="lg:col-span-3 flex flex-col space-y-4 min-h-0 overflow-y-auto pr-1">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-gray-200 uppercase tracking-wider font-mono">Composition Slots (5)</h2>
              <p className="text-[10px] text-gray-500 mt-0.5">Select and assign media assets mapping to ranks.</p>
            </div>
            <button className="p-1 rounded text-gray-600 hover:text-gray-400 transition" title="Collapse panel">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          </div>
          <div className="space-y-3">
            {/* Always display Rank 1 → 5 top-to-bottom for the visual panel.
                Playback still runs 5→4→3→2→1; this is purely UI ordering. */}
            {[...project.content.slots]
              .sort((a, b) => {
                const ra = parseInt(a.id.split('-')[1]);
                const rb = parseInt(b.id.split('-')[1]);
                return ra - rb;
              })
              .map((slot) => (
                <ClipSlot
                  key={slot.id}
                  slot={slot}
                  isSelected={selectedSlotId === slot.id}
                  assets={assets}
                  onAssignAsset={handleAssignAsset}
                />
              ))}
          </div>
        </section>

        {/* Middle Panel: Live Canvas Player Preview (lg:col-span-5) */}
        <section className="lg:col-span-5 flex flex-col items-center justify-center bg-gradient-to-b from-gray-950/60 to-gray-955/40 backdrop-blur-sm border border-gray-900 rounded-2xl p-6 relative">
          <div className="absolute top-4 left-6 flex items-center space-x-4 z-10">
            <span className="text-xs font-bold text-gray-400 font-mono uppercase tracking-wider">Live Preview</span>
            {selectedOverlayId && (
              <span className="bg-brand-950 text-brand-400 border border-brand-800 rounded-full px-2 py-0.5 text-[10px] font-mono">
                ●{' '}
                {selectedOverlayId === 'header' ? 'Header'
                  : selectedOverlayId === 'subtitle' ? 'Subtitle'
                  : selectedOverlayId === 'badge' ? 'Badge'
                  : selectedOverlayId === 'rankingList' ? 'Ranking List'
                  : selectedOverlayId}
              </span>
            )}
            <label className="flex items-center space-x-2 text-[10px] text-gray-500 font-mono select-none cursor-pointer uppercase">
              <input
                type="checkbox"
                checked={project.content.safeAreaOverlay}
                onChange={(e) => useProjectStore.getState().setSafeAreaOverlay(e.target.checked)}
                className="rounded border-gray-800 bg-gray-900 text-brand-600 focus:ring-transparent w-3.5 h-3.5"
              />
              <span>Safe Area Overlay</span>
            </label>
          </div>

          <PreviewPlayer />

          {/* Controls Bar */}
          {(() => {
            const activeSlot = project.content.slots.find(s => s.id === selectedSlotId);
            const activeSlotHasVideo = !!activeSlot?.assetId;
            if (!activeSlotHasVideo) return null;
            const activeDuration = activeSlot?.trim ? (activeSlot.trim.endTime - activeSlot.trim.startTime) : 0;
            
            return (
              <div className="flex items-center justify-between w-full max-w-[360px] bg-gray-900/60 border border-gray-850 px-4 py-2 rounded-xl mt-4 space-x-4">
                <div className="flex items-center space-x-2.5">
                  <button
                    onClick={() => previewPlayer.togglePlay()}
                    className="p-2.5 bg-gray-950 border border-gray-800 hover:border-gray-700 text-brand-400 hover:text-brand-300 rounded-full transition shadow"
                    title="Play / Pause (Space)"
                  >
                    {isPlaying ? (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <rect x="6" y="5" width="4" height="14" rx="1" />
                        <rect x="14" y="5" width="4" height="14" rx="1" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    )}
                  </button>
                  
                  <button
                    onClick={() => previewPlayer.next()}
                    className="p-2.5 bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-400 hover:text-gray-300 rounded-full transition shadow"
                    title="Next Clip"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>

                {/* Time display */}
                <div className="text-[10px] font-mono text-gray-400 font-bold select-none">
                  <span>
                    {currentTime.toFixed(2)}s / {activeDuration.toFixed(2)}s
                  </span>
                </div>
              </div>
            );
          })()}
        </section>

        {/* Right Side: Tabbed editor settings panels (lg:col-span-4) */}
        <section className="lg:col-span-4 flex flex-col space-y-4 min-h-0 overflow-y-auto pr-1">
          {/* Tabs bar */}
          <div className="flex items-center border-b border-gray-900 pb-0.5">
            <button className="p-1 mr-1 rounded text-gray-600 hover:text-gray-400 transition" title="Collapse panel">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          <div className="flex flex-1 p-0.5 space-x-1 bg-gray-950">
            {(['clips', 'theme', 'text', 'crop', 'audio'] as const).map((panel) => (
              <button
                key={panel}
                type="button"
                onClick={() => setActiveSubPanel(panel)}
                className={`flex-1 py-2 rounded-lg text-[9px] font-bold uppercase border tracking-wider transition ${
                  activeSubPanel === panel
                    ? 'bg-gray-900 text-brand-400 border-gray-850'
                    : 'bg-transparent text-gray-500 border-transparent hover:text-gray-400'
                }`}
              >
                {panel}
              </button>
            ))}
          </div>
          </div>

          {/* Subpanel Switch */}
          <div className="flex-1 min-h-0">
            {activeSubPanel === 'clips' && (
              <div className="space-y-4">
                <PlaybackEditor />
                <TrimEditor />
              </div>
            )}
            
            {activeSubPanel === 'theme' && (
              <ThemeSelector />
            )}

            {activeSubPanel === 'text' && (
              <div className="space-y-4">
                <HeaderEditor />
                <SubtitleEditor />
              </div>
            )}

            {activeSubPanel === 'crop' && (
              <CropEditor />
            )}

            {activeSubPanel === 'audio' && (
              <MusicSelector />
            )}
          </div>
        </section>
      </main>
    </div>
  );
};