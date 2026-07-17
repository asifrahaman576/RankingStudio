import { useEffect, useState } from 'react';
import { fetchHealthReport, fetchRootStatus, postDownloads, getExports, listRenderJobs } from './services/api';
import type { SystemHealthReport, AssetCache } from './types/project';
import { useUiStore } from './stores/uiStore';
import { EditorPage } from './pages/EditorPage';
import { SettingsTab } from './components/SettingsTab';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { pollingService } from './services/pollingService';
import type { ActiveJob } from './services/pollingService';
import { useProjectStore } from './stores/projectStore';
import { initialContent } from './stores/editorSlice';
import { usePreviewStore } from './stores/previewStore';
import { previewPlayer } from './services/previewPlayer';

function App() {
  useKeyboardShortcuts();

  // Reset transient editor session state on reload/load while preserving content
  useEffect(() => {
    // Call session reset endpoint to clear downloads and temp files on page refresh
    const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
    fetch(`${API_BASE_URL}/api/session/reset`, { method: 'POST' })
      .then(() => {
        // After reset, refresh assets list to show empty
        pollingService.refreshAssetsNow();
      })
      .catch((err) => console.error('Failed to reset session runtime cache:', err));

    localStorage.removeItem('rankingstudio-project');

    // Initialize a new clean project session on every load/reload
    const newUuid = crypto.randomUUID();
    const folderName = `project_${newUuid.substring(0, 8)}`;
    useProjectStore.setState({
      uuid: newUuid,
      name: 'My Ranking Video',
      folder: folderName,
      schemaVersion: 1,
      isDirty: false,
      content: {
        ...initialContent,
        slots: initialContent.slots.map(s => ({
          ...s,
          assetId: '',
          assetUrl: '',
          localPath: '',
          subtitle: '',
          rankText: '',
          rankTitle: '',
          narrationText: ''
        }))
      },
      past: [],
      future: [],
      selectedOverlayId: null,
      currentTime: 0.0,
      isPlaying: false
    });
    const defaultSlotId = initialContent.playbackOrder?.[0] || 'slot-5';
    useUiStore.getState().setSelectedSlotId(defaultSlotId);
    usePreviewStore.getState().setActiveSlotId(defaultSlotId);
    useUiStore.getState().setActiveProjectUuid(newUuid);
  }, []);

  const activeTab = useUiStore((state) => state.activeTab);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  const selectedSlotId = useUiStore((state) => state.selectedSlotId);
  const setSelectedSlotId = useUiStore((state) => state.setSelectedSlotId);
  const slots = useProjectStore((state) => state.content.slots);

  const handleSelectAsset = (asset: AssetCache) => {
    let targetSlotId = selectedSlotId;
    if (!targetSlotId) {
      const emptySlot = slots.find(s => !s.assetId);
      targetSlotId = emptySlot ? emptySlot.id : 'slot-5';
      setSelectedSlotId(targetSlotId);
    }
    
    useProjectStore.getState().assignAsset(targetSlotId, asset);
    setTimeout(() => {
      previewPlayer.selectSlot(targetSlotId);
    }, 100);
  };

  const [health, setHealth] = useState<SystemHealthReport | null>(null);
  const [root, setRoot] = useState<{ appName: string; status: string; milestone: number } | null>(null);
  const [assets, setAssets] = useState<AssetCache[]>([]);
  const [loading, setLoading] = useState(true);
  const [systemError, setSystemError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);

  // Downloader tab states
  const [urlsInput, setUrlsInput] = useState<string>("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [activeJobs, setActiveJobs] = useState<ActiveJob[]>([]);
  const [isPolling, setIsPolling] = useState(false);

  // Exports & History tab states
  const [completedExports, setCompletedExports] = useState<any[]>([]);
  const [renderJobs, setRenderJobs] = useState<any[]>([]);
  const [historyFilter, setHistoryFilter] = useState<string>('ALL');
  const [exportsLoading, setExportsLoading] = useState(false);

  // Completed exports filtering & sorting states
  const [exportsSearch, setExportsSearch] = useState<string>('');
  const [projectNameFilter, setProjectNameFilter] = useState<string>('ALL');
  const [exportsSort, setExportsSort] = useState<string>('newest');

  const loadSystemStatus = async () => {
    try {
      const [healthData, rootData] = await Promise.all([
        fetchHealthReport(),
        fetchRootStatus()
      ]);
      setHealth(healthData);
      setRoot(rootData);
      setSystemError(null);
      setLastChecked(new Date());
    } catch (err: any) {
      setSystemError(err.message || 'Connection lost to the RankingStudio backend server.');
    } finally {
      setLoading(false);
    }
  };

  const loadExportsData = async () => {
    setExportsLoading(true);
    try {
      const [expData, jobsData] = await Promise.all([
        getExports(),
        listRenderJobs()
      ]);
      setCompletedExports(expData);
      setRenderJobs(jobsData);
    } catch (err) {
      console.error("Failed to load exports dashboard details:", err);
    } finally {
      setExportsLoading(false);
    }
  };

  // Sync health and status
  useEffect(() => {
    loadSystemStatus();
    const interval = setInterval(loadSystemStatus, 15000);
    return () => clearInterval(interval);
  }, []);

  // Sync exports dashboard whenever tab changes
  useEffect(() => {
    if (activeTab === 'exports') {
      loadExportsData();
    }
  }, [activeTab]);

  // Subscribe to assets
  useEffect(() => {
    pollingService.startAssetsPolling();
    const unsubscribe = pollingService.subscribeAssets((data) => {
      setAssets(data.filter(a => !a.localPath.toLowerCase().includes("fake")));
    });
    return () => {
      unsubscribe();
      pollingService.stopAssetsPolling();
    };
  }, []);

  // Subscribe to download jobs
  useEffect(() => {
    const unsubscribe = pollingService.subscribeJobs((jobs) => {
      setActiveJobs(jobs);
      const activeCount = jobs.some(j => j.status !== 'COMPLETED' && j.status !== 'FAILED');
      setIsPolling(activeCount);
    });
    return () => {
      unsubscribe();
      pollingService.stopJobsPolling();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);

    const urls = urlsInput
      .split('\n')
      .map(url => url.trim())
      .filter(url => url.length > 0);

    if (urls.length !== 5) {
      setInputError(`Please provide exactly 5 URLs (you supplied ${urls.length}).`);
      return;
    }

    setSubmitLoading(true);
    try {
      const response = await postDownloads(urls);
      const newJobs = response.jobIds.map((id, index) => ({
        id,
        url: urls[index],
        status: 'QUEUED' as const,
        progress: 0.0,
        message: 'Waiting in queue...'
      }));
      
      pollingService.startJobsPolling(newJobs);
      setSubmitLoading(false);
    } catch (err: any) {
      setInputError(err.message || 'An error occurred during submission.');
      setSubmitLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'COMPLETED': return 'text-green-400 bg-green-950/20 border-green-900/40';
      case 'FAILED': return 'text-red-400 bg-red-950/20 border-red-900/40';
      case 'CANCELLED': return 'text-amber-400 bg-amber-950/25 border-amber-900/50';
      case 'PROCESSING':
      case 'RENDERING':
      case 'ENCODING':
      case 'FINALIZING':
      case 'PREPARING':
        return 'text-amber-400 bg-amber-950/20 border-amber-900/40 animate-pulse';
      case 'DOWNLOADING': return 'text-brand-400 bg-brand-950/20 border-brand-900/40';
      default: return 'text-gray-400 bg-gray-900 border-gray-800';
    }
  };

  const filteredRenderJobs = renderJobs.filter(job => {
    if (historyFilter === 'ALL') return true;
    if (historyFilter === 'COMPLETED') return job.status === 'COMPLETED';
    if (historyFilter === 'FAILED') return job.status === 'FAILED';
    if (historyFilter === 'CANCELLED') return job.status === 'CANCELLED';
    if (historyFilter === 'QUEUED') {
      return job.status === 'QUEUED' || job.status === 'PREPARING' || job.status === 'RENDERING' || job.status === 'ENCODING' || job.status === 'FINALIZING';
    }
    return true;
  });

  // Unique project names for project filtering
  const uniqueProjectNames = Array.from(
    new Set(completedExports.map((e) => e.projectName).filter(Boolean))
  );

  // Filter and sort completed exports
  const filteredCompletedExports = completedExports
    .filter(exp => {
      // 1. Text Search Filter (Project Name or UUID)
      if (exportsSearch) {
        const query = exportsSearch.toLowerCase();
        const matchesName = exp.projectName && exp.projectName.toLowerCase().includes(query);
        const matchesUuid = exp.projectUuid && exp.projectUuid.toLowerCase().includes(query);
        if (!matchesName && !matchesUuid) return false;
      }
      // 2. Project Name Dropdown Filter
      if (projectNameFilter !== 'ALL') {
        if (exp.projectName !== projectNameFilter) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (exportsSort === 'newest' || exportsSort === 'date') {
        return new Date(b.renderDate).getTime() - new Date(a.renderDate).getTime();
      }
      if (exportsSort === 'oldest') {
        return new Date(a.renderDate).getTime() - new Date(b.renderDate).getTime();
      }
      if (exportsSort === 'duration') {
        return b.duration - a.duration;
      }
      if (exportsSort === 'project_name') {
        return (a.projectName || '').localeCompare(b.projectName || '');
      }
      return 0;
    });

  const getFormatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleString();
    } catch {
      return dateStr;
    }
  };

  if (activeTab === 'editor') {
    return (
      <div className="min-h-screen bg-gray-950 flex flex-col">
        {/* Navigation tabs overlay bar */}
        <div className="bg-gray-950 border-b border-gray-900 px-6 py-2 flex items-center justify-between z-40">
          <div className="flex items-center space-x-3">
            <div className="w-6 h-6 rounded-md bg-brand-600 flex items-center justify-center">
              <span className="text-white text-[9px] font-black">RS</span>
            </div>
            <span className="text-[10px] font-mono text-gray-600 select-none uppercase tracking-widest">RankingStudio v1.0</span>
          </div>
          <div className="flex space-x-1">
            {([
              { id: 'downloader', label: 'Downloader', path: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4' },
              { id: 'editor',     label: 'Editor',     path: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
              { id: 'exports',    label: 'Exports',    path: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z' },
              { id: 'settings',   label: 'Settings',   path: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z' },
            ] as const).map(({ id, label, path }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id as any)}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider font-mono transition ${
                  activeTab === id
                    ? 'bg-brand-950 text-brand-400 border border-brand-850'
                    : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={path} />
                </svg>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
        <EditorPage />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-150 flex flex-col font-sans relative overflow-hidden">
      
      {/* Decorative Blur Backdrops */}
      <div className="absolute top-[-20%] left-[-10%] w-[60%] aspect-square rounded-full bg-brand-900/10 blur-[120px] pointer-events-none select-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] aspect-square rounded-full bg-purple-900/10 blur-[100px] pointer-events-none select-none" />

      {/* Top Header navbar with views switch */}
      <header className="border-b border-gray-900 bg-gray-955/40 backdrop-blur-md px-6 py-4 z-20">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="w-9 h-9 rounded-xl bg-brand-650 flex items-center justify-center font-bold text-white tracking-tighter shadow-md shadow-brand-950/40">
              RS
            </div>
            <div>
              <h1 className="text-sm font-black uppercase tracking-widest text-white leading-none">
                RankingStudio
              </h1>
              <span className="text-[9px] font-mono text-gray-550 uppercase tracking-widest block mt-0.5">
                {root ? `v1.0 — ${root.appName}` : 'RankingStudio v1.0'}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            {/* Extended view navigation switch */}
            <div className="flex bg-gray-955 border border-gray-900 p-0.5 rounded-lg">
              {([
                { id: 'downloader', label: 'Downloader', path: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4' },
                { id: 'editor',     label: 'Editor',     path: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
                { id: 'exports',    label: 'Exports',    path: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z' },
                { id: 'settings',   label: 'Settings',   path: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z' },
              ] as const).map(({ id, label, path }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id as any)}
                  className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md text-[10px] font-bold font-mono uppercase tracking-wider transition ${
                    activeTab === id
                      ? 'bg-brand-950 text-brand-400 border border-brand-850'
                      : 'text-gray-550 hover:text-gray-300'
                  }`}
                >
                  <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={path} />
                  </svg>
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {lastChecked && (
              <span className="text-[10px] font-mono text-gray-600 hidden sm:inline">
                Synced: {lastChecked.toLocaleTimeString()}
              </span>
            )}
            <button
              onClick={activeTab === 'exports' ? loadExportsData : loadSystemStatus}
              disabled={loading || exportsLoading}
              className="p-1.5 rounded-lg bg-gray-955 border border-gray-900 text-gray-400 hover:text-white transition disabled:opacity-50"
            >
              <svg className={`w-4 h-4 ${loading || exportsLoading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.228 9H18.01" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Conditional rendering based on Active Tab */}
      {activeTab === 'exports' ? (
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 space-y-8 z-10">
          
          {/* Main Dashboard exports grid layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* Left side: Completed Exports Library list (lg:col-span-8) */}
            <div className="lg:col-span-7 space-y-4">
              <div className="p-5 rounded-2xl border border-gray-900 bg-gray-955/40 backdrop-blur-md min-h-[400px] flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-gray-900 mb-4">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400">
                    Completed Video Exports ({filteredCompletedExports.length}/{completedExports.length})
                  </h2>
                  <span className="text-[10px] font-mono text-gray-600">runtime/exports</span>
                </div>

                {/* Search + Filter + Sort Controls */}
                <div className="flex flex-wrap gap-2 mb-4">
                  <input
                    type="text"
                    placeholder="Search by project name or UUID..."
                    value={exportsSearch}
                    onChange={e => setExportsSearch(e.target.value)}
                    id="exports-search"
                    className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg bg-gray-950 border border-gray-900 text-xs text-gray-300 placeholder-gray-600 font-mono focus:outline-none focus:border-brand-700"
                  />
                  <select
                    value={projectNameFilter}
                    onChange={e => setProjectNameFilter(e.target.value)}
                    id="exports-project-filter"
                    className="px-3 py-1.5 rounded-lg bg-gray-950 border border-gray-900 text-xs text-gray-300 font-mono focus:outline-none focus:border-brand-700 cursor-pointer"
                  >
                    <option value="ALL">All Projects</option>
                    {uniqueProjectNames.map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                  <select
                    value={exportsSort}
                    onChange={e => setExportsSort(e.target.value)}
                    id="exports-sort"
                    className="px-3 py-1.5 rounded-lg bg-gray-950 border border-gray-900 text-xs text-gray-300 font-mono focus:outline-none focus:border-brand-700 cursor-pointer"
                  >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="duration">Duration (Long first)</option>
                    <option value="project_name">Project Name A-Z</option>
                  </select>
                </div>

                {filteredCompletedExports.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-gray-500 space-y-2">
                    <svg className="w-12 h-12 text-gray-800" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    <p className="text-xs">{completedExports.length > 0 ? 'No exports match the current filters.' : 'No completed exports found in directory.'}</p>
                  </div>
                ) : (
                  <div className="space-y-6 flex-1 overflow-y-auto max-h-[600px] pr-2">
                    {filteredCompletedExports.map((exp, idx) => (
                      <div key={idx} className="p-4 rounded-xl border border-gray-900 bg-gray-955/30 flex flex-col md:flex-row gap-5 items-start">
                        
                        {/* Playable video overlay */}
                        <div className="relative w-full md:w-36 aspect-[9/16] bg-black rounded-lg overflow-hidden border border-gray-900 flex-shrink-0">
                          <video
                            src={`http://localhost:8000/api/preview/exports/${exp.mp4Filename.replace('.mp4', '')}`}
                            controls
                            className="w-full h-full object-cover"
                            poster=""
                          />
                        </div>

                        {/* Export metadata card */}
                        <div className="flex-1 space-y-3.5 text-xs">
                          <div>
                            <h3 className="font-bold text-gray-200 text-sm leading-tight">{exp.projectName}</h3>
                            <span className="text-[9px] font-mono text-gray-550 block mt-0.5">UUID: {exp.projectUuid}</span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono text-[10px] text-gray-500">
                            <div>
                              <span className="text-gray-655 block text-[8px] uppercase">Duration</span>
                              <span className="text-gray-350">{exp.duration.toFixed(1)}s</span>
                            </div>
                            <div>
                              <span className="text-gray-655 block text-[8px] uppercase">Render Time</span>
                              <span className="text-gray-350">{exp.renderTime.toFixed(1)}s</span>
                            </div>
                            <div>
                              <span className="text-gray-655 block text-[8px] uppercase">Theme</span>
                              <span className="text-gray-350">{exp.template}</span>
                            </div>
                          </div>

                          {exp.music && (
                            <div className="text-[9px] font-mono text-gray-500 truncate bg-gray-950/60 p-1.5 rounded border border-gray-900/60">
                              MUSIC: {exp.music}
                            </div>
                          )}

                          <div className="flex items-center justify-between border-t border-gray-900/60 pt-3">
                            <span className="text-[9px] font-mono text-gray-600">
                              Exported: {getFormatDate(exp.renderDate)}
                            </span>
                            <a
                              href={`http://localhost:8000/exports/${exp.mp4Filename}`}
                              download
                              className="px-3.5 py-1.5 bg-brand-700 hover:bg-brand-600 text-white rounded-lg text-[10px] font-bold font-mono transition uppercase shadow"
                            >
                              Download Video
                            </a>
                          </div>
                        </div>

                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right side: Render History table & Filters (lg:col-span-5) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-5 rounded-2xl border border-gray-900 bg-gray-955/40 backdrop-blur-md flex flex-col min-h-[400px]">
                <div className="flex items-center justify-between pb-3 border-b border-gray-900 mb-4">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400">
                    Render Jobs History
                  </h2>
                  <button
                    onClick={loadExportsData}
                    className="text-[10px] font-mono text-brand-400 hover:text-brand-350"
                  >
                    Refresh
                  </button>
                </div>

                {/* 11. Filtering options */}
                <div className="flex flex-wrap gap-1 mb-4 bg-gray-950 p-1 rounded-lg border border-gray-900">
                  {['ALL', 'COMPLETED', 'FAILED', 'CANCELLED', 'QUEUED'].map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setHistoryFilter(filter)}
                      className={`px-2.5 py-1 rounded text-[9px] font-mono font-bold uppercase transition ${
                        historyFilter === filter
                          ? 'bg-gray-900 text-brand-400 border border-gray-800'
                          : 'text-gray-500 hover:text-gray-300'
                      }`}
                    >
                      {filter === 'QUEUED' ? 'Active' : filter}
                    </button>
                  ))}
                </div>

                {filteredRenderJobs.length === 0 ? (
                  <p className="text-xs text-gray-500 italic py-6 text-center">No render logs match filter criteria.</p>
                ) : (
                  <div className="space-y-3 overflow-y-auto max-h-[450px] pr-1 flex-1">
                    {filteredRenderJobs.map((job) => (
                      <div key={job.id} className="p-3 rounded-lg border border-gray-900 bg-gray-955/20 text-xs flex flex-col space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[9px] text-gray-500">ID: {job.id.substring(0, 8)}</span>
                          <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 border rounded-full font-mono ${getStatusColor(job.status)}`}>
                            {job.status}
                          </span>
                        </div>
                        <div className="text-[10px] text-gray-350 font-mono italic">
                          {job.message || 'Queued...'}
                        </div>
                        <div className="flex items-center justify-between text-[9px] font-mono text-gray-600 pt-1 border-t border-gray-900/60">
                          <span>Duration: {job.duration ? `${job.duration.toFixed(1)}s` : 'N/A'}</span>
                          <span>Start: {getFormatDate(job.startedAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

              </div>
            </div>

          </div>
        </main>
      ) : activeTab === 'settings' ? (
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 space-y-8 z-10">
          <SettingsTab />
        </main>
      ) : (
        <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 space-y-8 z-10">
          
          {/* Connection Error Banner */}
          {systemError && (
            <div className="p-4 rounded-xl border bg-red-950/20 border-red-900/40 text-red-300 flex items-start space-x-3 text-sm">
              <svg className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div>
                <span className="font-semibold block mb-0.5">Core System Offline</span>
                <p className="text-red-400/80">{systemError}</p>
              </div>
            </div>
          )}

          {/* Grid: URL inputs and Queue monitor */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
            
            {/* Left panel: URL input form */}
            <div className="lg:col-span-2 space-y-4">
              <div className="p-5 rounded-2xl border border-gray-900 bg-gray-955/40 backdrop-blur-md">
                <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-3">
                  Batch URL Import
                </h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs text-gray-500 mb-2 font-mono">
                      Paste exactly 5 URLs (one per line):
                    </label>
                    <textarea
                      value={urlsInput}
                      onChange={(e) => setUrlsInput(e.target.value)}
                      rows={8}
                      className="w-full rounded-xl bg-gray-950 border border-gray-900 p-3 font-mono text-xs text-gray-350 focus:outline-none focus:border-brand-800 transition"
                      placeholder="Enter URLs..."
                    />
                  </div>
                  {inputError && (
                    <p className="text-xs text-red-400 font-mono bg-red-950/20 border border-red-900/30 p-2 rounded-lg">
                      {inputError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitLoading || isPolling || !!systemError}
                    className="w-full py-2.5 rounded-xl font-medium text-xs bg-brand-700 hover:bg-brand-600 disabled:bg-gray-900 disabled:text-gray-600 border border-brand-800/40 disabled:border-transparent transition flex items-center justify-center space-x-2"
                  >
                    {submitLoading ? (
                      <span>Submitting...</span>
                    ) : (
                      <>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                        </svg>
                        <span>Start Batch Download</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
              
              {/* System Status Summary */}
              {health && (
                <div className="p-4 rounded-xl border border-gray-900 bg-gray-955/20 text-xs flex items-center justify-between text-gray-400">
                  <span>System status: <strong className={health.status === 'healthy' ? 'text-emerald-400' : 'text-amber-400'}>{health.status.toUpperCase()}</strong></span>
                  <span className="font-mono text-gray-500">SQLite engine online</span>
                </div>
              )}
            </div>

            {/* Right panel: Active Jobs Monitor */}
            <div className="lg:col-span-3 space-y-4">
              <div className="p-5 rounded-2xl border border-gray-900 bg-gray-955/40 backdrop-blur-md min-h-[300px] flex flex-col">
                <div className="flex items-center justify-between mb-4 border-b border-gray-900 pb-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400">
                    Download Queue Monitor
                  </h2>
                  {isPolling && (
                    <span className="flex items-center text-[10px] bg-brand-950 text-brand-400 px-2 py-0.5 border border-brand-900/40 rounded-full font-mono">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-500 mr-1.5 animate-pulse" />
                      Polling Live
                    </span>
                  )}
                </div>

                {activeJobs.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-gray-500 space-y-2">
                    <svg className="w-10 h-10 text-gray-800" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                    <p className="text-xs">No active import batches.</p>
                  </div>
                ) : (
                  <div className="space-y-3 flex-1 overflow-y-auto max-h-[360px] pr-1">
                    {activeJobs.map((job) => (
                      <div key={job.id} className="p-3.5 rounded-xl border border-gray-900 bg-gray-955/40 flex flex-col space-y-2.5">
                        <div className="flex items-start justify-between">
                          <div className="space-y-0.5">
                            <span className="text-[10px] font-mono text-gray-400 block truncate max-w-[280px]">
                              URL: {job.url}
                            </span>
                            <span className="text-[9px] font-mono text-gray-650 block">
                              Job ID: {job.id}
                            </span>
                          </div>
                          <span className={`text-[9px] font-bold uppercase px-2 py-0.5 border rounded-full font-mono ${getStatusColor(job.status)}`}>
                            {job.status}
                          </span>
                        </div>

                        {/* Progress bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono text-gray-500">
                            <span className="truncate max-w-[240px]">{job.message || 'Waiting in queue...'}</span>
                            <span className="font-bold text-gray-300">{job.progress.toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-gray-950 rounded-full h-1 border border-gray-900/60 overflow-hidden">
                            <div
                              className="bg-brand-500 h-1 rounded-full transition-all duration-300"
                              style={{ width: `${job.progress}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>          {/* Bottom Section: Scanned Assets Cache Library */}
          <div className="p-6 rounded-2xl border border-gray-900 bg-gray-955/40 backdrop-blur-md">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-4 pb-3 border-b border-gray-900">
              Downloaded Assets Library ({assets.length})
            </h2>
            {assets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-gray-500 space-y-2">
                <svg className="w-12 h-12 text-gray-800" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
                <p className="text-sm font-semibold text-gray-400">No assets imported yet.</p>
                <p className="text-xs text-gray-600">Go to Downloader to import videos.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {assets.map((asset) => {
                  const filename = asset.localPath.split('/').pop() || asset.localPath.split('\\').pop() || '';
                  const readableTitle = filename.length > 24 
                    ? filename.substring(0, 12) + '...' + filename.substring(filename.length - 8) 
                    : filename;
                  const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
                  const videoUrl = `${apiBaseUrl}/assets/videos/${filename}`;
                  
                  return (
                    <div 
                      key={asset.id} 
                      onClick={() => handleSelectAsset(asset)}
                      className="p-3 rounded-xl border border-gray-900 bg-gray-955/30 hover:bg-gray-900/40 hover:border-blue-500/50 flex items-center space-x-4 text-xs cursor-pointer select-none transition-all duration-200 hover:scale-[1.015]"
                    >
                      {/* Looping video thumbnail */}
                      <div className="w-12 aspect-[9/16] bg-black border border-gray-950 rounded overflow-hidden relative flex-shrink-0">
                        <video
                          src={videoUrl}
                          muted
                          loop
                          playsInline
                          autoPlay
                          className="absolute w-full h-full object-cover"
                        />
                      </div>
                      
                      {/* Metadata */}
                      <div className="flex-1 space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between space-x-2">
                          <h4 className="text-gray-200 font-semibold truncate font-mono text-[11px]" title={filename}>
                            {readableTitle}
                          </h4>
                          {(() => {
                            const lowercase = (asset.sourceUrl || '').toLowerCase();
                            if (lowercase.includes('youtube.com') || lowercase.includes('youtu.be')) {
                              return <span className="text-red-500 font-black font-mono text-[8px] uppercase bg-red-950/40 px-1 py-0.5 rounded border border-red-900/30 flex-shrink-0">YT</span>;
                            }
                            if (lowercase.includes('tiktok.com')) {
                              return <span className="text-teal-400 font-black font-mono text-[8px] uppercase bg-teal-950/40 px-1 py-0.5 rounded border border-teal-900/30 flex-shrink-0">TK</span>;
                            }
                            if (lowercase.includes('vimeo.com')) {
                              return <span className="text-blue-400 font-black font-mono text-[8px] uppercase bg-blue-950/40 px-1 py-0.5 rounded border border-blue-900/30 flex-shrink-0">VM</span>;
                            }
                            return <span className="text-gray-400 font-black font-mono text-[8px] uppercase bg-gray-900 px-1 py-0.5 rounded border border-gray-850 flex-shrink-0">WEB</span>;
                          })()}
                        </div>
                        
                        <div className="grid grid-cols-3 gap-2 text-[10px] font-mono text-gray-500">
                          <div>
                            <span className="text-gray-600 block text-[7px] uppercase tracking-wider">Resolution</span>
                            <span className="text-gray-350">{asset.width && asset.height ? `${asset.width}x${asset.height}` : 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-gray-600 block text-[7px] uppercase tracking-wider">Duration</span>
                            <span className="text-gray-350">{asset.duration ? `${asset.duration.toFixed(1)}s` : 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-gray-600 block text-[7px] uppercase tracking-wider">File Size</span>
                            <span className="text-gray-350">
                              {asset.fileSize ? `${(asset.fileSize / (1024 * 1024)).toFixed(1)} MB` : 'N/A'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      )}

      {/* Footer information */}
      <footer className="border-t border-gray-900 py-6 text-center text-xs text-gray-600 z-20 mt-auto">
        <p>© 2026 RankingStudio. Built for Milestone 4 (React + Vite + FastAPI + SQLite + Zustand).</p>
      </footer>
    </div>
  );
}

export default App;
