import React, { useState, useEffect, useRef } from 'react';

interface CacheStatus {
  overlays: { count: number; sizeBytes: number };
  assets: { totalCount: number; totalSizeBytes: number; prunableCount: number; prunableSizeBytes: number };
}

interface DiskUsage {
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
}

interface DiagnosticsInfo {
  applicationVersion: string;
  schemaVersion: number;
  ffmpegVersion: string;
  ytDlpVersion: string;
  sqliteVersion: string;
  uptimeSeconds: number;
  activeRenderJobs: number;
  pendingDownloads: number;
  overlayCacheCount: number;
  overlayCacheSize: number;
  assetCacheCount: number;
  assetCacheSize: number;
  osPlatform: string;
  pythonVersion: string;
  cpuCount: number;
  memoryRssMb: number;
  diskUsage: DiskUsage;
}

interface LogFile {
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
}

interface ExportHistoryItem {
  date: string;
  projectUuid: string;
  projectName: string;
  sizeBytes: number;
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

export function SettingsTab() {
  const [activeSection, setActiveSection] = useState<'general' | 'paths' | 'rendering' | 'cache' | 'diagnostics' | 'logs' | 'import_export'>('general');

  // Paths state
  const [ffmpegPath, setFfmpegPath] = useState('');
  const [ytDlpPath, setYtDlpPath] = useState('');
  const [cacheDirectory, setCacheDirectory] = useState('');
  const [autosaveInterval, setAutosaveInterval] = useState(300);
  const [defaultBitrate, setDefaultBitrate] = useState('12000k');

  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  // Cache state
  const [cacheStatus, setCacheStatus] = useState<CacheStatus | null>(null);
  const [cacheLoading, setCacheLoading] = useState(false);
  const [prunePreview, setPrunePreview] = useState<{ prunableFiles: any[]; spaceToRecoverBytes: number } | null>(null);
  const [prunePreviewLoading, setPrunePreviewLoading] = useState(false);

  // Diagnostics state
  const [diagnostics, setDiagnostics] = useState<DiagnosticsInfo | null>(null);
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);

  // Logs state
  const [logs, setLogs] = useState<LogFile[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [pruneDays, setPruneDays] = useState<number>(30);
  const [pruningLogs, setPruningLogs] = useState(false);

  // Import/Export state
  const [exportHistory, setExportHistory] = useState<ExportHistoryItem[]>([]);
  const [importStatus, setImportStatus] = useState<{ type: 'success' | 'error'; message: string; warnings?: string[] } | null>(null);
  const [importLoading, setImportLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load Initial Settings
  const fetchSettings = async () => {
    try {
      setSettingsLoading(true);
      const res = await fetch(`${API_BASE_URL}/settings`);
      if (res.ok) {
        const data = await res.json();
        setFfmpegPath(data.ffmpegPath);
        setYtDlpPath(data.ytDlpPath);
        setCacheDirectory(data.cacheDirectory);
        setAutosaveInterval(data.autosaveInterval);
        setDefaultBitrate(data.defaultBitrate);
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      setSettingsLoading(false);
    }
  };

  // Load Cache Status
  const fetchCacheStatus = async () => {
    try {
      setCacheLoading(true);
      const res = await fetch(`${API_BASE_URL}/cache/status`);
      if (res.ok) {
        setCacheStatus(await res.json());
      }
    } catch (err) {
      console.error('Failed to load cache status:', err);
    } finally {
      setCacheLoading(false);
    }
  };

  // Load Diagnostics
  const fetchDiagnostics = async () => {
    try {
      setDiagnosticsLoading(true);
      const res = await fetch(`${API_BASE_URL}/diagnostics`);
      if (res.ok) {
        setDiagnostics(await res.json());
      }
    } catch (err) {
      console.error('Failed to load diagnostics:', err);
    } finally {
      setDiagnosticsLoading(false);
    }
  };

  // Load Logs list
  const fetchLogsList = async () => {
    try {
      setLogsLoading(true);
      const res = await fetch(`${API_BASE_URL}/diagnostics/logs`);
      if (res.ok) {
        setLogs(await res.json());
      }
    } catch (err) {
      console.error('Failed to load logs:', err);
    } finally {
      setLogsLoading(false);
    }
  };

  // Load ZIP Export History
  const fetchExportHistory = () => {
    try {
      const stored = localStorage.getItem('rankingstudio-zip-exports-history');
      if (stored) {
        setExportHistory(JSON.parse(stored));
      }
    } catch (err) {
      console.error('Failed to parse export history:', err);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchCacheStatus();
    fetchDiagnostics();
    fetchLogsList();
    fetchExportHistory();
  }, []);

  // Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsLoading(true);
    setSettingsFeedback(null);
    setWarnings([]);

    try {
      const res = await fetch(`${API_BASE_URL}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ffmpegPath,
          ytDlpPath,
          cacheDirectory,
          autosaveInterval,
          defaultBitrate
        })
      });

      const result = await res.json();
      if (result.valid) {
        setSettingsFeedback({ type: 'success', message: 'Settings saved and live-reloaded successfully!' });
        setWarnings(result.warnings || []);
        fetchSettings(); // Refresh from disk
        fetchDiagnostics(); // Refresh versions if changed
      } else {
        setSettingsFeedback({
          type: 'error',
          message: `Validation failed: ${result.errors.join(', ')}`
        });
        setWarnings(result.warnings || []);
      }
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Failed to save settings.' });
    } finally {
      setSettingsLoading(false);
    }
  };

  // Copy diagnostics helper
  const handleCopyDiagnostics = () => {
    if (!diagnostics) return;
    navigator.clipboard.writeText(JSON.stringify(diagnostics, null, 2));
    alert('Diagnostics copied to clipboard!');
  };

  // Prune Logs
  const handlePruneLogs = async (cleanAll: boolean) => {
    if (!window.confirm(cleanAll ? 'Are you sure you want to delete ALL log files (except today\'s log)?' : `Are you sure you want to delete log files older than ${pruneDays} days?`)) {
      return;
    }
    try {
      setPruningLogs(true);
      const url = cleanAll
        ? `${API_BASE_URL}/diagnostics/logs`
        : `${API_BASE_URL}/diagnostics/logs?days=${pruneDays}`;
      const res = await fetch(url, { method: 'DELETE' });
      if (res.ok) {
        const result = await res.json();
        alert(result.message);
        fetchLogsList();
      }
    } catch (err) {
      console.error('Failed to prune logs:', err);
    } finally {
      setPruningLogs(false);
    }
  };

  // Cache Dry-run Prune Preview
  const handleCachePrunePreview = async () => {
    try {
      setPrunePreviewLoading(true);
      const res = await fetch(`${API_BASE_URL}/cache/prune-preview`);
      if (res.ok) {
        setPrunePreview(await res.json());
      }
    } catch (err) {
      console.error('Failed to fetch prune preview:', err);
    } finally {
      setPrunePreviewLoading(false);
    }
  };

  // Clear Overlays
  const handleClearOverlays = async () => {
    if (!window.confirm('Are you sure you want to delete all cached overlay PNG files? They will be regenerated on the next render.')) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/cache/clear/overlays`, { method: 'POST' });
      if (res.ok) {
        const result = await res.json();
        alert(result.message);
        fetchCacheStatus();
      }
    } catch (err) {
      console.error('Failed to clear overlays:', err);
    }
  };

  // Prune Unused Assets
  const handlePruneAssets = async () => {
    if (!window.confirm('Are you sure you want to delete all cached video assets not used in any project or active render?')) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/cache/clear/assets`, { method: 'POST' });
      if (res.ok) {
        const result = await res.json();
        alert(result.message);
        setPrunePreview(null);
        fetchCacheStatus();
      }
    } catch (err) {
      console.error('Failed to clear asset cache:', err);
    }
  };

  // ZIP Import Drag & Drop
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await handleImportZip(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await handleImportZip(e.target.files[0]);
    }
  };

  const handleImportZip = async (file: File) => {
    if (!file.name.endsWith('.zip')) {
      setImportStatus({ type: 'error', message: 'Invalid file type. Only RankingStudio ZIP archives are supported.' });
      return;
    }
    try {
      setImportLoading(true);
      setImportStatus(null);
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(`${API_BASE_URL}/projects/import`, {
        method: 'POST',
        body: formData
      });

      const result = await res.json();
      if (res.ok) {
        setImportStatus({
          type: 'success',
          message: `Successfully imported project: "${result.name}" (UUID: ${result.uuid})!`,
          warnings: result.warnings
        });
      } else {
        setImportStatus({ type: 'error', message: result.detail || 'Failed to import project ZIP.' });
      }
    } catch (err: any) {
      setImportStatus({ type: 'error', message: err.message || 'An unexpected error occurred during import.' });
    } finally {
      setImportLoading(false);
    }
  };

  // Render Section Selector menu
  const renderSidebar = () => {
    const sections = [
      { id: 'general', label: 'General Preferences' },
      { id: 'paths', label: 'Paths & Binaries' },
      { id: 'rendering', label: 'Rendering Defaults' },
      { id: 'cache', label: 'Cache & Storage' },
      { id: 'diagnostics', label: 'Diagnostics Specs' },
      { id: 'logs', label: 'Daily Logs Downloader' },
      { id: 'import_export', label: 'Project Import / Export' }
    ] as const;

    return (
      <div className="space-y-1">
        {sections.map((s) => (
          <button
            key={s.id}
            onClick={() => setActiveSection(s.id)}
            className={`w-full text-left px-4 py-2.5 rounded-xl text-xs font-mono font-bold uppercase transition border ${
              activeSection === s.id
                ? 'bg-brand-950 text-brand-400 border-brand-850'
                : 'bg-transparent text-gray-500 border-transparent hover:text-gray-300'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
    );
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const renderContent = () => {
    switch (activeSection) {
      case 'general':
        return (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-1">General Application Preferences</h3>
              <p className="text-xs text-gray-500">Configure global behavior settings for the RankingStudio workspace.</p>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-gray-400 font-mono mb-2">Autosave Interval (Seconds)</label>
                <input
                  type="number"
                  value={autosaveInterval}
                  onChange={(e) => setAutosaveInterval(parseInt(e.target.value))}
                  className="w-full rounded-xl bg-gray-950 border border-gray-900 p-3 text-xs font-mono text-gray-350 focus:outline-none focus:border-brand-800"
                  required
                  min={5}
                />
                <span className="text-[10px] text-gray-600 block mt-1">Saves project edits automatically in background. Must be at least 5s.</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={settingsLoading}
              className="px-5 py-2.5 rounded-xl bg-brand-700 hover:bg-brand-600 border border-brand-800/40 text-xs font-bold uppercase transition disabled:opacity-50"
            >
              {settingsLoading ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        );

      case 'paths':
        return (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-1">Binaries & Environment Paths</h3>
              <p className="text-xs text-gray-500">Specify absolute paths to CLI tools and custom system directories.</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs text-gray-400 font-mono mb-2">FFmpeg Executable Path</label>
                <input
                  type="text"
                  value={ffmpegPath}
                  onChange={(e) => setFfmpegPath(e.target.value)}
                  className="w-full rounded-xl bg-gray-950 border border-gray-900 p-3 text-xs font-mono text-gray-350 focus:outline-none focus:border-brand-800"
                  required
                />
                <span className="text-[10px] text-gray-600 block mt-1">E.g., "ffmpeg" or absolute path like "C:\ffmpeg\bin\ffmpeg.exe"</span>
              </div>

              <div>
                <label className="block text-xs text-gray-400 font-mono mb-2">yt-dlp Executable Path</label>
                <input
                  type="text"
                  value={ytDlpPath}
                  onChange={(e) => setYtDlpPath(e.target.value)}
                  className="w-full rounded-xl bg-gray-950 border border-gray-900 p-3 text-xs font-mono text-gray-350 focus:outline-none focus:border-brand-800"
                  required
                />
                <span className="text-[10px] text-gray-600 block mt-1">E.g., "yt-dlp" or absolute path like "C:\yt-dlp\yt-dlp.exe"</span>
              </div>

              <div>
                <label className="block text-xs text-gray-400 font-mono mb-2">Temp / Cache Directory Location</label>
                <input
                  type="text"
                  value={cacheDirectory}
                  onChange={(e) => setCacheDirectory(e.target.value)}
                  className="w-full rounded-xl bg-gray-950 border border-gray-900 p-3 text-xs font-mono text-gray-350 focus:outline-none focus:border-brand-800"
                  required
                />
                <span className="text-[10px] text-gray-600 block mt-1">Target folder where overlay PNG images are temporarily cached.</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={settingsLoading}
              className="px-5 py-2.5 rounded-xl bg-brand-700 hover:bg-brand-600 border border-brand-800/40 text-xs font-bold uppercase transition disabled:opacity-50"
            >
              {settingsLoading ? 'Saving & Validating...' : 'Save Paths'}
            </button>
          </form>
        );

      case 'rendering':
        return (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-1">Rendering Pipeline Settings</h3>
              <p className="text-xs text-gray-500">Fine-tune FFmpeg output encoding presets.</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs text-gray-400 font-mono mb-2">Default Portrait Video Bitrate</label>
                <input
                  type="text"
                  value={defaultBitrate}
                  onChange={(e) => setDefaultBitrate(e.target.value)}
                  className="w-full rounded-xl bg-gray-950 border border-gray-900 p-3 text-xs font-mono text-gray-350 focus:outline-none focus:border-brand-800"
                  required
                />
                <span className="text-[10px] text-gray-600 block mt-1">Recommended portrait bitrate is "12000k" for high-definition shorts.</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={settingsLoading}
              className="px-5 py-2.5 rounded-xl bg-brand-700 hover:bg-brand-600 border border-brand-800/40 text-xs font-bold uppercase transition disabled:opacity-50"
            >
              {settingsLoading ? 'Saving...' : 'Save Rendering Config'}
            </button>
          </form>
        );

      case 'cache':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-1">
                Cache & Storage Management {cacheLoading && <span className="text-[10px] font-mono text-brand-400 animate-pulse normal-case font-normal ml-2">(Refreshing...)</span>}
              </h3>
              <p className="text-xs text-gray-500">Monitor storage usage and trigger safe pruning operations.</p>
            </div>

            {cacheStatus ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-gray-900 bg-gray-950/40">
                  <span className="text-[10px] font-mono font-bold text-gray-600 uppercase">Overlay PNG Cache</span>
                  <div className="text-xl font-bold text-white mt-1">{cacheStatus.overlays.count} Files</div>
                  <div className="text-xs font-mono text-brand-400 mt-0.5">{formatSize(cacheStatus.overlays.sizeBytes)} Total</div>
                  <button
                    onClick={handleClearOverlays}
                    className="mt-4 px-3.5 py-2 rounded-lg bg-gray-900 hover:bg-red-950/30 hover:text-red-400 border border-gray-800 hover:border-red-900/40 text-[10px] font-mono font-bold uppercase transition"
                  >
                    Clear Overlay Cache
                  </button>
                </div>

                <div className="p-4 rounded-xl border border-gray-900 bg-gray-950/40">
                  <span className="text-[10px] font-mono font-bold text-gray-600 uppercase">Downloaded Video Assets</span>
                  <div className="text-xl font-bold text-white mt-1">{cacheStatus.assets.totalCount} Videos</div>
                  <div className="text-xs font-mono text-brand-400 mt-0.5">{formatSize(cacheStatus.assets.totalSizeBytes)} Total</div>
                  
                  <div className="mt-3 flex items-center space-x-2 text-[10px] font-mono text-gray-500">
                    <svg className="w-4 h-4 text-brand-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 8.001 8.001 0 0118 0z" />
                    </svg>
                    <span>{cacheStatus.assets.prunableCount} videos ({formatSize(cacheStatus.assets.prunableSizeBytes)}) are unused and safe to prune.</span>
                  </div>

                  <div className="mt-4 flex space-x-2">
                    <button
                      onClick={handleCachePrunePreview}
                      disabled={prunePreviewLoading}
                      className="px-3.5 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-800 text-[10px] font-mono font-bold uppercase transition"
                    >
                      {prunePreviewLoading ? 'Analyzing...' : 'Dry-Run Preview'}
                    </button>
                    <button
                      onClick={handlePruneAssets}
                      disabled={cacheStatus.assets.prunableCount === 0}
                      className="px-3.5 py-2 rounded-lg bg-brand-950 hover:bg-brand-900 border border-brand-850 text-[10px] font-mono font-bold text-brand-400 uppercase transition disabled:opacity-50"
                    >
                      Prune Unused Assets
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs font-mono text-gray-500">Loading cache analytics status...</p>
            )}

            {/* Prune Dry-run Preview Results Box */}
            {prunePreview && (
              <div className="p-4 rounded-xl border border-brand-900/30 bg-brand-950/5 space-y-3">
                <div className="flex items-center justify-between border-b border-brand-900/20 pb-2">
                  <h4 className="text-xs font-bold font-mono text-brand-400 uppercase">Prune Preview Results (Dry-Run)</h4>
                  <span className="text-[10px] font-mono text-brand-500">Recoverable Space: {formatSize(prunePreview.spaceToRecoverBytes)}</span>
                </div>
                {prunePreview.prunableFiles.length === 0 ? (
                  <p className="text-xs font-mono text-gray-500">Zero unreferenced files found. Cache is optimal.</p>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-2 font-mono text-[10px] text-gray-400">
                    {prunePreview.prunableFiles.map((file, idx) => (
                      <div key={idx} className="flex justify-between py-1 border-b border-gray-950 last:border-0">
                        <span className="truncate max-w-[70%]">{file.filename}</span>
                        <span>{formatSize(file.sizeBytes)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );

      case 'diagnostics':
        return (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-1">
                  System Diagnostics & Telemetry {diagnosticsLoading && <span className="text-[10px] font-mono text-brand-400 animate-pulse normal-case font-normal ml-2">(Refreshing...)</span>}
                </h3>
                <p className="text-xs text-gray-500">Check current resource consumption and active process statistics.</p>
              </div>
              <button
                onClick={handleCopyDiagnostics}
                className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-800 text-[10px] font-mono font-bold uppercase transition flex items-center space-x-1.5"
              >
                <svg className="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                </svg>
                <span>Copy Diagnostics JSON</span>
              </button>
            </div>

            {diagnostics ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 font-mono text-[10px]">
                  <div className="p-3 bg-gray-950/60 rounded-xl border border-gray-900">
                    <span className="text-gray-600 block">App Version</span>
                    <span className="text-white font-bold block mt-1">{diagnostics.applicationVersion}</span>
                  </div>
                  <div className="p-3 bg-gray-950/60 rounded-xl border border-gray-900">
                    <span className="text-gray-600 block">Schema Version</span>
                    <span className="text-white font-bold block mt-1">{diagnostics.schemaVersion}</span>
                  </div>
                  <div className="p-3 bg-gray-950/60 rounded-xl border border-gray-900">
                    <span className="text-gray-600 block">SQLite Database</span>
                    <span className="text-white font-bold block mt-1">{diagnostics.sqliteVersion}</span>
                  </div>
                  <div className="p-3 bg-gray-950/60 rounded-xl border border-gray-900 col-span-2 md:col-span-1">
                    <span className="text-gray-600 block">Server Uptime</span>
                    <span className="text-white font-bold block mt-1">{Math.floor(diagnostics.uptimeSeconds / 60)}m {diagnostics.uptimeSeconds % 60}s</span>
                  </div>
                  <div className="p-3 bg-gray-950/60 rounded-xl border border-gray-900">
                    <span className="text-gray-600 block">Active Renders</span>
                    <span className="text-brand-400 font-bold block mt-1">{diagnostics.activeRenderJobs} Job(s)</span>
                  </div>
                  <div className="p-3 bg-gray-950/60 rounded-xl border border-gray-900">
                    <span className="text-gray-600 block">Pending Downloads</span>
                    <span className="text-brand-400 font-bold block mt-1">{diagnostics.pendingDownloads} Job(s)</span>
                  </div>
                </div>

                <div className="p-4 bg-gray-950/60 border border-gray-900 rounded-xl space-y-3">
                  <h4 className="text-xs font-bold font-mono text-gray-400 uppercase">Hardware & Runtime Info</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 font-mono text-[10px] text-gray-500">
                    <div className="flex justify-between py-1 border-b border-gray-900/40">
                      <span>OS Platform</span>
                      <span className="text-gray-350">{diagnostics.osPlatform}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-900/40">
                      <span>Python Version</span>
                      <span className="text-gray-350 truncate max-w-[60%]">{diagnostics.pythonVersion}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-900/40">
                      <span>CPU Core Count</span>
                      <span className="text-gray-350">{diagnostics.cpuCount} Cores</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-900/40">
                      <span>Peak RSS Memory</span>
                      <span className="text-gray-350">{diagnostics.memoryRssMb} MB</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-900/40 col-span-1 md:col-span-2">
                      <span>Disk Space Utilized</span>
                      <span className="text-gray-350">
                        {formatSize(diagnostics.diskUsage.usedBytes)} / {formatSize(diagnostics.diskUsage.totalBytes)} ({((diagnostics.diskUsage.usedBytes / diagnostics.diskUsage.totalBytes) * 100).toFixed(1)}% full)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-gray-950/60 border border-gray-900 rounded-xl space-y-2">
                  <h4 className="text-xs font-bold font-mono text-gray-400 uppercase">Binaries Check</h4>
                  <div className="space-y-1.5 font-mono text-[10px] text-gray-500">
                    <div className="flex justify-between border-b border-gray-900/40 py-1">
                      <span>FFmpeg Version</span>
                      <span className="text-brand-400 max-w-[70%] truncate text-right">{diagnostics.ffmpegVersion}</span>
                    </div>
                    <div className="flex justify-between border-b border-gray-900/40 py-1">
                      <span>yt-dlp Version</span>
                      <span className="text-brand-400 max-w-[70%] truncate text-right">{diagnostics.ytDlpVersion}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs font-mono text-gray-500">Retrieving system telemetry...</p>
            )}
          </div>
        );

      case 'logs':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-1">
                Workspace Executions Log Files {logsLoading && <span className="text-[10px] font-mono text-brand-400 animate-pulse normal-case font-normal ml-2">(Refreshing...)</span>}
              </h3>
              <p className="text-xs text-gray-500">Review or download daily execution text logs. Clean up old records safely.</p>
            </div>

            <div className="flex flex-wrap gap-4 items-center p-4 bg-gray-950/60 border border-gray-900 rounded-xl">
              <div className="flex items-center space-x-2">
                <span className="text-[10px] font-mono text-gray-550">Prune logs older than:</span>
                <input
                  type="number"
                  value={pruneDays}
                  onChange={(e) => setPruneDays(parseInt(e.target.value))}
                  className="w-14 rounded-lg bg-gray-950 border border-gray-900 p-1 text-xs font-mono text-center text-gray-350 focus:outline-none focus:border-brand-800"
                  min={1}
                />
                <span className="text-[10px] font-mono text-gray-550">days</span>
              </div>
              <div className="flex space-x-2">
                <button
                  onClick={() => handlePruneLogs(false)}
                  disabled={pruningLogs}
                  className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-800 text-[10px] font-mono font-bold uppercase transition disabled:opacity-50"
                >
                  {pruningLogs ? 'Pruning...' : 'Prune Old Logs'}
                </button>
                <button
                  onClick={() => handlePruneLogs(true)}
                  disabled={pruningLogs}
                  className="px-3 py-1.5 rounded-lg bg-brand-950 hover:bg-brand-900 border border-brand-850 text-[10px] font-mono font-bold text-brand-400 uppercase transition disabled:opacity-50"
                >
                  Delete All Logs
                </button>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-gray-900 bg-gray-955/40 backdrop-blur-md">
              <div className="flex items-center justify-between pb-2 border-b border-gray-900 mb-3 text-xs font-bold font-mono text-gray-500">
                <span>Log File Name</span>
                <span>Actions</span>
              </div>
              {logs.length === 0 ? (
                <p className="text-xs font-mono text-gray-600 text-center py-6">Zero logs found in runtime/logs.</p>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-2 pr-2 font-mono text-[10px]">
                  {logs.map((log) => (
                    <div key={log.filename} className="flex justify-between items-center py-2 border-b border-gray-900/40 last:border-0">
                      <div className="flex flex-col">
                        <span className="text-gray-300 font-bold">{log.filename}</span>
                        <span className="text-gray-600 text-[9px] mt-0.5">{formatSize(log.sizeBytes)} • Mod: {new Date(log.modifiedAt).toLocaleDateString()}</span>
                      </div>
                      <a
                        href={`${API_BASE_URL}/diagnostics/logs/${log.filename}`}
                        download
                        className="px-2.5 py-1 rounded bg-gray-900 hover:bg-brand-950 hover:text-brand-400 border border-gray-800 hover:border-brand-850 transition font-bold"
                      >
                        Download
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );

      case 'import_export':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-1">Project Import / Export</h3>
              <p className="text-xs text-gray-500">Pack project structures as `.zip` containers for workspace relocation, or import them.</p>
            </div>

            {/* Drag & Drop Import File Box */}
            <div
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              className={`p-8 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center space-y-3 transition cursor-pointer ${
                dragActive ? 'border-brand-500 bg-brand-950/15' : 'border-gray-900 bg-gray-955/20 hover:border-gray-800'
              }`}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip"
                onChange={handleFileSelect}
                className="hidden"
              />
              <svg className="w-10 h-10 text-brand-500 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <div className="text-center">
                <p className="text-xs font-bold text-gray-300">Drag and drop project ZIP archive here</p>
                <p className="text-[10px] text-gray-600 mt-1 font-mono">or click to browse local files (.zip)</p>
              </div>
            </div>

            {importLoading && (
              <div className="p-3 bg-gray-950/60 rounded-xl border border-gray-900 flex items-center space-x-2 text-xs text-gray-400">
                <svg className="animate-spin h-4 w-4 text-brand-500" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Importing project and extracting assets cache...</span>
              </div>
            )}

            {/* Import Feedback Alert */}
            {importStatus && (
              <div className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                importStatus.type === 'success' ? 'bg-brand-950/10 border-brand-900/40 text-brand-400' : 'bg-red-950/10 border-red-900/40 text-red-400'
              }`}>
                <span className="font-bold block uppercase font-mono tracking-wider">Import Status Report</span>
                <p>{importStatus.message}</p>
                
                {importStatus.warnings && importStatus.warnings.length > 0 && (
                  <div className="mt-3 space-y-1 font-mono text-[9px] text-gray-500">
                    <span className="font-bold block text-yellow-600">WARNINGS DETECTED:</span>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {importStatus.warnings.map((w, idx) => <li key={idx}>{w}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* ZIP Export History Table */}
            <div className="p-4 rounded-xl border border-gray-900 bg-gray-955/40 backdrop-blur-md">
              <div className="flex items-center justify-between pb-2 border-b border-gray-900 mb-3 text-xs font-bold font-mono text-gray-500">
                <span>ZIP Export History</span>
                <button
                  onClick={() => { localStorage.removeItem('rankingstudio-zip-exports-history'); setExportHistory([]); }}
                  className="text-[9px] uppercase hover:text-red-400 transition"
                >
                  Clear History Log
                </button>
              </div>
              {exportHistory.length === 0 ? (
                <p className="text-xs font-mono text-gray-600 text-center py-6">No project exports recorded in this browser.</p>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-2 pr-2 font-mono text-[9px]">
                  {exportHistory.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center py-1.5 border-b border-gray-900/40 last:border-0 text-gray-400">
                      <div className="flex flex-col truncate max-w-[70%]">
                        <span className="text-gray-300 font-bold">{item.projectName}</span>
                        <span className="text-[8px] text-gray-600 mt-0.5">{item.projectUuid}</span>
                      </div>
                      <div className="flex flex-col text-right font-mono">
                        <span>{formatSize(item.sizeBytes)}</span>
                        <span className="text-[8px] text-gray-600">{new Date(item.date).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
      {/* Sidebar Selector navigation */}
      <div className="md:col-span-1">
        <div className="p-4 rounded-2xl border border-gray-900 bg-gray-955/40 backdrop-blur-md space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 pb-2 border-b border-gray-900">
            Control Console
          </h2>
          {renderSidebar()}
        </div>
      </div>

      {/* Main panel displays active sub-view content */}
      <div className="md:col-span-3">
        <div className="p-6 rounded-2xl border border-gray-900 bg-gray-955/40 backdrop-blur-md min-h-[400px]">
          {/* Settings Feedback Alert banner */}
          {settingsFeedback && (
            <div className={`p-4 rounded-xl border text-xs mb-6 ${
              settingsFeedback.type === 'success' ? 'bg-brand-950/10 border-brand-900/40 text-brand-400' : 'bg-red-950/10 border-red-900/40 text-red-400'
            }`}>
              {settingsFeedback.message}
            </div>
          )}

          {/* Warnings Banner */}
          {warnings.length > 0 && (
            <div className="p-4 rounded-xl border bg-yellow-950/10 border-yellow-900/40 text-yellow-500 text-xs space-y-1 mb-6 font-mono">
              <span className="font-bold block uppercase tracking-wider text-[10px]">Warnings & Notices:</span>
              <ul className="list-disc pl-4 space-y-0.5 text-[10px]">
                {warnings.map((w, idx) => <li key={idx}>{w}</li>)}
              </ul>
            </div>
          )}

          {renderContent()}
        </div>
      </div>
    </div>
  );
}
