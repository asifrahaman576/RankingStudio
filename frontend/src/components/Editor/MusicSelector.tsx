import React, { useEffect, useState } from 'react';
import { fetchMusicList } from '../../services/assetService';
import type { MusicItem } from '../../services/assetService';
import { useProjectStore } from '../../stores/projectStore';

export const MusicSelector: React.FC = () => {
  const [musicFiles, setMusicFiles] = useState<MusicItem[]>([]);
  const [loading, setLoading] = useState(false);

  const selectedMusic = useProjectStore((state) => state.content.music);
  const updateMusic = useProjectStore((state) => state.updateMusic);

  useEffect(() => {
    setLoading(true);
    fetchMusicList()
      .then((data) => {
        setMusicFiles(data);
      })
      .catch((err) => {
        console.error("Failed to load music files:", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleTrackChange = (filepath: string) => {
    updateMusic({ filepath });
  };

  const handleVolumeChange = (volume: number) => {
    updateMusic({ volume });
  };

  return (
    <div className="space-y-4 p-4 rounded-xl border border-gray-900 bg-gray-955/40">
      <div>
        <h3 className="text-sm font-semibold text-gray-200">Background Audio</h3>
        <p className="text-[11px] text-gray-500 mt-0.5">Select a music track (loaded from assets/music/) and manage volume.</p>
      </div>

      {loading ? (
        <div className="text-center py-2 text-xs text-gray-600 font-mono animate-pulse">Scanning assets/music/...</div>
      ) : (
        <div className="space-y-3.5">
          {/* Select dropdown */}
          <div className="space-y-1">
            <label className="text-[9px] text-gray-500 font-mono uppercase block">Active Audio Track</label>
            <select
              value={selectedMusic.filepath}
              onChange={(e) => handleTrackChange(e.target.value)}
              className="w-full text-xs rounded bg-gray-900 border border-gray-800 p-2 text-gray-300 focus:outline-none"
            >
              <option value="">No Background Music</option>
              {musicFiles.map((track) => (
                <option key={track.filename} value={track.url}>
                  {track.name} ({track.filename.split('.').pop()?.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {/* Volume slider */}
          {selectedMusic.filepath && (
            <div className="space-y-1.5 p-3 rounded-lg bg-gray-950/20 border border-gray-900/60">
              <div className="flex items-center justify-between text-[10px] font-mono text-gray-400">
                <span>PREVIEW VOLUME</span>
                <span className="text-brand-400 font-semibold">{Math.round(selectedMusic.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.0}
                max={1.0}
                step={0.05}
                value={selectedMusic.volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                className="w-full h-1 bg-gray-900 rounded-lg appearance-none cursor-pointer accent-brand-500"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
