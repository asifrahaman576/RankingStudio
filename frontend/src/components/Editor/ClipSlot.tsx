import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ClipSlot as SlotType } from '../../stores/projectStore';
import { useProjectStore } from '../../stores/projectStore';
import { useUiStore } from '../../stores/uiStore';
import type { AssetCache } from '../../types/project';
import { previewPlayer } from '../../services/previewPlayer';
import { pollingService } from '../../services/pollingService';
import { saveCurrentProject } from '../../services/projectService';

interface ClipSlotProps {
  slot: SlotType;
  isSelected: boolean;
  assets: AssetCache[];
  onAssignAsset: (slotId: string, asset: AssetCache | null) => void;
}

export const ClipSlot: React.FC<ClipSlotProps> = ({ slot, isSelected, assets, onAssignAsset }) => {
  const setSelectedSlotId = useUiStore((state) => state.setSelectedSlotId);
  const updateSlot = useProjectStore((state) => state.updateSlot);
  const projectUuid = useProjectStore((state) => state.uuid);
  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
  
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [coords, setCoords] = useState<{ top?: number; bottom?: number; left: number; width: number } | null>(null);

  const [activeJobs, setActiveJobs] = useState<any[]>([]);

  useEffect(() => {
    return pollingService.subscribeJobs((jobs) => {
      setActiveJobs(jobs);
    });
  }, []);

  useEffect(() => {
    let intervalId: any = null;
    if (slot.narrationStatus === 'Generating') {
      const fetchStatus = async () => {
        try {
          const res = await fetch(`${API_BASE_URL}/projects/${projectUuid}`);
          if (res.ok) {
            const data = await res.json();
            const slotsList = data.content?.slots || data.slots || [];
            const matchingSlot = slotsList.find((s: any) => s.id === slot.id);
            if (matchingSlot) {
              if (matchingSlot.narrationStatus !== 'Generating') {
                updateSlot(slot.id, {
                  narrationStatus: matchingSlot.narrationStatus,
                  narrationDuration: matchingSlot.narrationDuration,
                  narrationError: matchingSlot.narrationError,
                  // voiceUpdatedAt is written by the backend when status = Generated.
                  // Pass it through directly — no frontend version arithmetic.
                  voiceUpdatedAt: matchingSlot.voiceUpdatedAt
                });
              }
            }
          }
        } catch (e) {
          console.error(e);
        }
      };
      fetchStatus();
      intervalId = setInterval(fetchStatus, 2000);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [slot.narrationStatus, slot.id, projectUuid]);

  const activeCount = activeJobs.filter(
    (j) => j.status !== 'COMPLETED' && j.status !== 'FAILED'
  ).length;

  const getPlatformLabel = (url?: string): string => {
    if (!url) return 'Web';
    const lowercaseUrl = url.toLowerCase();
    if (lowercaseUrl.includes('youtube.com') || lowercaseUrl.includes('youtu.be')) return 'YouTube';
    if (lowercaseUrl.includes('tiktok.com')) return 'TikTok';
    if (lowercaseUrl.includes('vimeo.com')) return 'Vimeo';
    if (lowercaseUrl.includes('instagram.com')) return 'Instagram';
    return 'Web';
  };

  // ════════════════════════════════════════════════════════════════════
  // FIXED: asset matching with better fallback
  // ════════════════════════════════════════════════════════════════════
  const assetMeta = assets.find((a) => {
    if (a.id === slot.assetId) return true;
    if (a.hash === slot.assetId) return true;
    if (a.sourceUrl && slot.assetUrl && a.sourceUrl === slot.assetUrl) return true;
    return false;
  });
  // ════════════════════════════════════════════════════════════════════


  const errorParts = slot.narrationError ? slot.narrationError.split('\n') : [];
  const errorTitle = errorParts[0] || 'Service Error';
  const errorDetail = errorParts.slice(1).join('\n') || '';

  const duplicateSlot = useProjectStore((state) => state.duplicateSlot);
  const clipDuration = (slot.trim?.endTime || 6.0) - (slot.trim?.startTime || 0.0);
  const rankNum = slot.id.split('-')[1];
  const badgeUrl = slot.rankBadge ? `${API_BASE_URL}/assets/badges/${slot.rankBadge}` : '';
  
  const filename = assetMeta 
    ? assetMeta.localPath.split('/').pop() || assetMeta.localPath.split('\\').pop() || ''
    : '';
  const videoUrl = slot.assetId ? `${API_BASE_URL}/api/preview/videos/${slot.assetId}` : '';
  
  const readableTitle = filename.length > 24 
    ? filename.substring(0, 14) + '...' + filename.substring(filename.length - 8) 
    : filename;

  const handleSelectSlot = () => {
    setSelectedSlotId(slot.id);
    previewPlayer.selectSlot(slot.id);
  };

  const handleClearAsset = (e: React.MouseEvent) => {
    e.stopPropagation();
    onAssignAsset(slot.id, null);
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current && !dropdownRef.current.contains(event.target as Node) &&
        buttonRef.current && !buttonRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
        // ════════════════════════════════════════════════════════════════════
        // FIXED: clear search query when dropdown closes
        // ════════════════════════════════════════════════════════════════════
        setSearchQuery('');
        // ════════════════════════════════════════════════════════════════════
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close dropdown on scroll or resize
  useEffect(() => {
    const handleScrollOrResize = (e: Event) => {
      if (e.type === 'scroll' && dropdownRef.current && dropdownRef.current.contains(e.target as Node)) {
        return;
      }
      setDropdownOpen(false);
      // ════════════════════════════════════════════════════════════════════
      // FIXED: clear search query when dropdown closes
      // ════════════════════════════════════════════════════════════════════
      setSearchQuery('');
      // ════════════════════════════════════════════════════════════════════
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, []);

  const handleToggleDropdown = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!dropdownOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < 220;
      setCoords({
        top: openUpward ? undefined : rect.bottom,
        bottom: openUpward ? window.innerHeight - rect.top : undefined,
        left: rect.left,
        width: rect.width
      });
    }
    setDropdownOpen(!dropdownOpen);
  };

  // Filter assets by search query case-insensitively
  const filteredAssets = assets.filter((asset) => {
    const fName = asset.localPath.split('/').pop() || asset.localPath.split('\\').pop() || '';
    return fName.toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <div
      onClick={handleSelectSlot}
      className={`p-3.5 rounded-xl border flex flex-col space-y-3 cursor-pointer transition-all duration-200 select-none ${
        isSelected
          ? 'bg-gray-900/80 border-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.35)] scale-[1.01]'
          : 'bg-gray-900/35 border-gray-900 hover:border-gray-800'
      }`}
    >
      {/* Header Info */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          {/* Visual Rank Badge */}
          {badgeUrl ? (
            <img src={badgeUrl} alt="Rank Badge" className="w-8 h-8 object-contain" />
          ) : (
            <div className="w-8 h-8 rounded bg-gray-950 border border-gray-900 flex items-center justify-center font-bold text-xs text-brand-400">
              #{rankNum}
            </div>
          )}
          <span className="text-xs font-bold text-gray-200">Slot {rankNum}</span>
        </div>
        
        {slot.assetId && (
          <button
            type="button"
            onClick={handleClearAsset}
            className="text-[9px] font-mono text-red-500 hover:text-red-400 font-semibold px-2 py-0.5 rounded bg-red-955/10 border border-red-950/20 transition"
          >
            REMOVE CLIP
          </button>
        )}
      </div>

      {/* Body Info */}
      {slot.assetId && assetMeta ? (
        <div className="flex space-x-3">
          {/* Looping video thumbnail */}
          <div className="w-14 aspect-[9/16] bg-black border border-gray-950 rounded-lg overflow-hidden relative flex-shrink-0">
            <video
              src={videoUrl}
              muted
              loop
              playsInline
              autoPlay
              className="absolute w-full h-full object-cover"
            />
          </div>

          {/* Details & Controls */}
          <div className="flex-1 flex flex-col justify-between py-0.5 space-y-2 min-w-0">
            <div className="space-y-1">
              {/* Readable filename */}
              <h4 className="text-[10px] font-semibold text-gray-200 truncate font-mono" title={filename}>
                {readableTitle}
              </h4>
              
              <div className="flex items-center space-x-2 text-[9px] font-mono text-gray-550">
                <span>{assetMeta.width}x{assetMeta.height}</span>
                <span>•</span>
                <span>{assetMeta.duration?.toFixed(1)}s</span>
              </div>
            </div>
            
            {/* Inline Crop Mode Selector */}
            <div className="space-y-0.5">
              <label className="text-[8px] text-gray-500 block uppercase font-mono tracking-wider">Crop Mode</label>
              <div className="flex bg-gray-950 p-0.5 rounded border border-gray-900">
                {(['center', 'blur', 'manual'] as const).map((mode) => {
                  const active = slot.crop.mode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateSlot(slot.id, { crop: { ...slot.crop, mode } });
                      }}
                      className={`flex-1 py-1 rounded text-[8px] font-bold uppercase transition ${
                        active
                          ? 'bg-gray-900 text-brand-400'
                          : 'text-gray-550 hover:text-gray-300'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>
            
            {/* ════════════════════════════════════════════════════════════════════ */}
            {/* FIXED: Rank Title Input Textbox - now syncs rankText and subtitle properly */}
            {/* ════════════════════════════════════════════════════════════════════ */}
            <div className="space-y-0.5">
              <label className="text-[8px] text-gray-500 block uppercase font-mono tracking-wider">Rank Title / Subtitle</label>
              <input
                type="text"
                value={slot.rankText || ''}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const value = e.target.value;
                  // Update both rankText and subtitle for consistency
                  updateSlot(slot.id, { 
                    rankText: value, 
                    subtitle: value,
                    rankTitle: value // Also sync rankTitle
                  });
                }}
                placeholder="Type rank title..."
                className="w-full text-[10px] rounded bg-gray-955 border border-gray-900 px-2 py-1 text-gray-350 focus:outline-none focus:border-brand-800 transition"
              />
            </div>
            {/* AI Narration Block */}
            <div className="space-y-2.5 p-2.5 rounded-lg border border-gray-900/60 bg-gray-955/35">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider font-mono">AI Narration</span>
                
                {/* Generation Status Badge */}
                <div className="flex items-center space-x-1.5 font-mono text-[8px] font-bold">
                  {slot.narrationStatus === 'Generating' && (
                    <span className="text-amber-400 animate-pulse uppercase">Generating...</span>
                  )}
                  {slot.narrationStatus === 'Generated' && (
                    <span className="text-emerald-500 uppercase">Generated</span>
                  )}
                  {slot.narrationStatus === 'Out of Date' && (
                    <span className="text-amber-500 uppercase">Out of Date</span>
                  )}
                  {slot.narrationStatus === 'Generation Failed' && (
                    <span className="text-red-555 uppercase" title={slot.narrationError || 'Unknown Error'}>
                      Failed: {errorTitle}
                    </span>
                  )}
                  {(!slot.narrationStatus || slot.narrationStatus === 'Not Generated') && (
                    <span className="text-gray-555 uppercase">Not Generated</span>
                  )}
                </div>
              </div>

              {/* Narration Text input */}
              <div className="space-y-0.5">
                <textarea
                  value={slot.narrationText || ''}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const value = e.target.value;
                    const prevStatus = slot.narrationStatus;
                    const newStatus = prevStatus === 'Generated' ? 'Out of Date' : prevStatus;
                    updateSlot(slot.id, { 
                      narrationText: value,
                      narrationStatus: newStatus
                    });
                  }}
                  placeholder="Enter narration text script..."
                  className="w-full text-[10px] rounded bg-gray-955 border border-gray-900 px-2.5 py-1.5 text-gray-300 focus:outline-none focus:border-brand-800 transition resize-none h-14"
                />
              </div>

              {/* Warnings and duration checks */}
              {slot.narrationDuration !== undefined && slot.narrationDuration > 0 && (
                <div className="flex items-center justify-between font-mono text-[8px] text-gray-505">
                  <span>Voice Duration: {slot.narrationDuration.toFixed(1)}s</span>
                  <span>Clip Duration: {clipDuration.toFixed(1)}s</span>
                </div>
              )}
              {slot.narrationDuration !== undefined && slot.narrationDuration > clipDuration && (
                <div className="text-[8.5px] font-bold text-red-550 font-mono animate-pulse">
                  ⚠ Narration ({slot.narrationDuration.toFixed(1)}s) exceeds clip ({clipDuration.toFixed(1)}s)!
                </div>
              )}

              {/* Generate Button */}
              <button
                type="button"
                disabled={slot.narrationStatus === 'Generating' || !slot.narrationText?.trim()}
                onClick={async (e) => {
                  e.stopPropagation();
                  updateSlot(slot.id, { narrationStatus: 'Generating', narrationError: undefined });
                  try {
                    await saveCurrentProject();
                    const res = await fetch(`${API_BASE_URL}/api/projects/${projectUuid}/slots/${slot.id}/narration/generate`, {
                      method: 'POST'
                    });
                    if (!res.ok) {
                      const errData = await res.json().catch(() => ({}));
                      const detailMsg = errData.detail || 'Service Error';
                      updateSlot(slot.id, {
                        narrationStatus: 'Generation Failed',
                        narrationError: `Speech service unavailable\n${detailMsg}`
                      });
                    }
                  } catch (err) {
                    updateSlot(slot.id, {
                      narrationStatus: 'Generation Failed',
                      narrationError: 'Network connection failed\nFailed to send request. Check your internet connection.'
                    });
                  }
                }}
                className={`w-full py-1.5 rounded text-[9px] font-mono font-bold uppercase transition tracking-wider border ${
                  slot.narrationStatus === 'Generating'
                    ? 'bg-amber-955/15 border-amber-900/30 text-amber-500 cursor-not-allowed'
                    : !slot.narrationText?.trim()
                    ? 'bg-gray-950 border-gray-900 text-gray-650 cursor-not-allowed'
                    : 'bg-brand-950 border-brand-850 hover:bg-brand-900 text-brand-400 hover:text-brand-300'
                }`}
              >
                {slot.narrationStatus === 'Generating' ? 'Generating Voice...' : 'Generate Voice & Subtitles'}
              </button>

              {slot.narrationStatus === 'Generation Failed' && (
                <div className="p-2 rounded bg-red-950/20 border border-red-900/30 text-[9px] leading-normal text-red-400 font-sans space-y-0.5">
                  <div className="font-bold text-red-300">{errorTitle}</div>
                  {errorDetail && <div className="text-[8.5px] text-red-405/80 font-mono whitespace-pre-wrap">{errorDetail}</div>}
                </div>
              )}

              {/* Volumes block */}
              <div className="space-y-1.5 pt-1.5 border-t border-gray-900/30">
                <span className="text-[8px] text-gray-500 uppercase tracking-wider block font-mono">Audio Volumes</span>
                
                {/* Narration Voice volume */}
                <div className="flex items-center space-x-2 text-[8px] font-mono">
                  <span className="w-16 text-gray-450">AI Narration</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={slot.narrationVolume !== undefined ? slot.narrationVolume : 70}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      updateSlot(slot.id, { narrationVolume: parseInt(e.target.value) });
                    }}
                    className="flex-1 accent-brand-500 h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer"
                  />
                  <span className="w-6 text-right text-gray-400">{slot.narrationVolume !== undefined ? slot.narrationVolume : 70}%</span>
                </div>

                {/* Original Video volume */}
                <div className="flex items-center space-x-2 text-[8px] font-mono">
                  <span className="w-16 text-gray-450">Video Sound</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={slot.originalVideoVolume !== undefined ? slot.originalVideoVolume : 100}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      updateSlot(slot.id, { originalVideoVolume: parseInt(e.target.value) });
                    }}
                    className="flex-1 accent-brand-500 h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer"
                  />
                  <span className="w-6 text-right text-gray-400">{slot.originalVideoVolume !== undefined ? slot.originalVideoVolume : 100}%</span>
                </div>

                {/* Background Music volume */}
                <div className="flex items-center space-x-2 text-[8px] font-mono">
                  <span className="w-16 text-gray-455">Music Track</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={slot.backgroundMusicVolume !== undefined ? slot.backgroundMusicVolume : 35}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      updateSlot(slot.id, { backgroundMusicVolume: parseInt(e.target.value) });
                    }}
                    className="flex-1 accent-brand-500 h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer"
                  />
                  <span className="w-6 text-right text-gray-400">{slot.backgroundMusicVolume !== undefined ? slot.backgroundMusicVolume : 35}%</span>
                </div>
              </div>
            </div>

            {/* Duplication Dropdown */}
            <div className="flex justify-between items-center text-[9px] font-mono text-gray-500 pt-1 border-t border-gray-900/40">
              <span>Slot Operations</span>
              <div className="relative group">
                <button
                  type="button"
                  onClick={(e) => e.stopPropagation()}
                  className="px-2 py-0.5 rounded bg-gray-955 border border-gray-900 text-gray-400 hover:text-gray-200 transition"
                >
                  DUPLICATE TO...
                </button>
                <div className="hidden group-hover:block absolute bottom-full right-0 mb-1 w-24 bg-gray-955 border border-gray-900 rounded shadow-xl py-1 z-20">
                  {['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5']
                    .filter((id) => id !== slot.id)
                    .map((targetId) => (
                      <button
                        key={targetId}
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (window.confirm(`Duplicate this slot to Slot ${targetId.split('-')[1]}?`)) {
                            await duplicateSlot(slot.id, targetId);
                          }
                        }}
                        className="w-full px-2 py-1 text-left text-[9px] text-gray-300 hover:bg-gray-900 hover:text-white transition uppercase font-mono"
                      >
                        Slot {targetId.split('-')[1]}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : slot.assetId && !assetMeta ? (
        /* Media Unavailable — slot has assetId but asset is not in this session */
        <div className="space-y-2 p-3.5 rounded-lg border border-dashed border-amber-900/50 bg-amber-950/10">
          <div className="flex items-center space-x-2">
            <svg className="w-4 h-4 text-amber-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-amber-400">Media unavailable</p>
              <p className="text-[9px] text-amber-600/70 leading-tight">Re-import this video to restore the clip</p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAssignAsset(slot.id, null);
            }}
            className="w-full py-1 px-2 rounded bg-gray-950 border border-gray-900 text-[9px] font-mono text-gray-500 hover:text-gray-300 transition"
          >
            Clear slot
          </button>
        </div>
      ) : (
        /* Empty Slot bind dropdown selector with searchable dropdown and empty states */
        <div className="space-y-3 p-3.5 rounded-lg border border-dashed border-gray-800 bg-gray-950/20 text-center relative select-none" ref={dropdownRef}>
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold text-gray-400">No video selected</p>
            <p className="text-[9px] text-gray-550">Choose a downloaded asset to bind to this slot</p>
          </div>
          
          {activeCount > 0 && (
            <div className="text-[9px] font-semibold text-brand-400 animate-pulse bg-brand-950/15 border border-brand-950/30 rounded py-1 px-2 flex items-center justify-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-400" />
              <span>Downloading {activeCount} {activeCount === 1 ? 'video' : 'videos'}...</span>
            </div>
          )}

          {assets.length === 0 ? (
            <div className="space-y-2 py-1">
              <p className="text-[9px] text-gray-500 italic">No downloaded videos yet.</p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  useUiStore.getState().setActiveTab('downloader');
                }}
                className="w-full py-1.5 px-3 rounded bg-brand-950 border border-brand-850 hover:bg-brand-900 text-[9px] font-bold text-brand-400 hover:text-brand-300 transition uppercase tracking-wider font-mono"
              >
                Download Videos
              </button>
            </div>
          ) : (
            <div className="relative">
              <button
                ref={buttonRef}
                type="button"
                onClick={handleToggleDropdown}
                className="w-full py-1.5 px-3 rounded bg-gray-900 border border-gray-850 hover:border-gray-800 text-[10px] text-gray-350 hover:text-gray-200 transition font-mono flex items-center justify-between"
              >
                <span>Choose a downloaded asset...</span>
                <svg className={`w-3 h-3 text-gray-500 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {dropdownOpen && coords && createPortal(
                <div
                  ref={dropdownRef}
                  style={{
                    position: 'fixed',
                    top: coords.top !== undefined ? `${coords.top}px` : undefined,
                    bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
                    left: `${coords.left}px`,
                    width: `${coords.width}px`,
                    zIndex: 9999,
                    backgroundColor: '#0c101d',
                  }}
                  className="max-h-52 overflow-y-auto border border-gray-800 rounded-lg shadow-xl py-1.5 text-left flex flex-col"
                >
                  {/* Search Input inside Dropdown */}
                  <div className="px-2.5 pb-2 pt-0.5 border-b border-gray-900/60 sticky top-0 bg-gray-955 z-10">
                    <input
                      type="text"
                      value={searchQuery}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search videos..."
                      className="w-full text-[10px] rounded bg-gray-900 border border-gray-850 px-2.5 py-1 text-gray-300 focus:outline-none focus:border-brand-800 transition"
                    />
                  </div>

                  {filteredAssets.length === 0 ? (
                    <span className="text-[9px] text-gray-550 italic px-3 py-2.5 block text-center">
                      No matching videos.
                    </span>
                  ) : (
                    filteredAssets.map((asset) => {
                      const fName = asset.localPath.split('/').pop() || asset.localPath.split('\\').pop() || '';
                      const rTitle = fName.length > 24 
                        ? fName.substring(0, 12) + '...' + fName.substring(fName.length - 8) 
                        : fName;
                      const assetVideoUrl = `${API_BASE_URL}/api/preview/videos/${asset.id}`;
                      const platform = getPlatformLabel(asset.sourceUrl);
                      
                      return (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAssignAsset(slot.id, asset);
                            setDropdownOpen(false);
                            setSearchQuery('');
                          }}
                          className="w-full px-2.5 py-2 hover:bg-gray-900 transition flex items-center space-x-3 text-left border-b border-gray-900/40 last:border-0"
                        >
                          {/* Dropdown item looping/muted thumbnail on hover */}
                          <div className="w-6 aspect-[9/16] bg-black border border-gray-950 rounded overflow-hidden relative flex-shrink-0">
                            <video
                              src={assetVideoUrl}
                              muted
                              loop
                              playsInline
                              className="absolute w-full h-full object-cover"
                              onMouseEnter={(e) => (e.target as HTMLVideoElement).play().catch(() => {})}
                              onMouseLeave={(e) => {
                                const v = e.target as HTMLVideoElement;
                                v.pause();
                                v.currentTime = 0;
                              }}
                            />
                          </div>
                          
                          <div className="flex-1 min-w-0">
                            <span className="text-[10px] text-gray-200 font-mono font-semibold block truncate" title={fName}>
                              {rTitle}
                            </span>
                            <div className="flex items-center space-x-1.5 mt-0.5 text-[8px] font-mono text-gray-550">
                              <span className="bg-gray-950 border border-gray-900 px-1 rounded text-brand-500 font-bold uppercase tracking-wider">
                                {platform}
                              </span>
                              <span>•</span>
                              <span>{asset.width}x{asset.height}</span>
                              <span>•</span>
                              <span>{asset.duration?.toFixed(1)}s</span>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>,
                document.body
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};