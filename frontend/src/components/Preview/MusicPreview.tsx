import React, { useEffect, useRef } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { usePreviewStore } from '../../stores/previewStore';

export const MusicPreview: React.FC = () => {
  const music = useProjectStore((state) => state.content.music);
  const isPlaying = usePreviewStore((state) => state.isPlaying);
  const activeSlotId = usePreviewStore((state) => state.activeSlotId);
  const slots = useProjectStore((state) => state.content.slots);
  const activeSlot = slots.find((s) => s.id === activeSlotId);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Sync volume changes
  useEffect(() => {
    if (audioRef.current) {
      const slotBgmVolume = activeSlot?.backgroundMusicVolume !== undefined ? activeSlot.backgroundMusicVolume : 35;
      audioRef.current.volume = music.volume * (slotBgmVolume / 100.0);
    }
  }, [music.volume, activeSlot?.backgroundMusicVolume]);

  // Sync music source changes
  useEffect(() => {
    if (!audioRef.current) return;
    
    if (music.filepath) {
      const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
      audioRef.current.src = `${API_BASE_URL}${music.filepath}`;
      audioRef.current.loop = true;
      if (isPlaying) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    } else {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
  }, [music.filepath, isPlaying]);

  // Sync play/pause commands
  useEffect(() => {
    if (!audioRef.current || !music.filepath) return;
    
    if (isPlaying) {
      audioRef.current.play().catch(() => {});
    } else {
      audioRef.current.pause();
    }
  }, [isPlaying, music.filepath]);

  return <audio ref={audioRef} className="hidden" />;
};
