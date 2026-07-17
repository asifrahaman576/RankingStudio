import { create } from 'zustand';
import { useUiStore } from './uiStore';
import { useProjectStore } from './projectStore';

export interface PreviewState {
  isPlaying: boolean;
  activeSlotId: string;
  currentTime: number;
  playbackState: 'idle' | 'playing' | 'paused' | 'ended';
  
  setPlaying: (playing: boolean) => void;
  setActiveSlotId: (slotId: string) => void;
  setCurrentTime: (time: number) => void;
  setPlaybackState: (state: PreviewState['playbackState']) => void;
  resetPreview: () => void;
}

export const usePreviewStore = create<PreviewState>((set) => ({
  isPlaying: false,
  activeSlotId: 'slot-5',
  currentTime: 0,
  playbackState: 'idle',

  setPlaying: (playing) => set({
    isPlaying: playing,
    playbackState: playing ? 'playing' : 'paused'
  }),

  setActiveSlotId: (slotId) => {
    set({ activeSlotId: slotId, currentTime: 0 });
    useUiStore.setState({ selectedSlotId: slotId });
  },
  setCurrentTime: (time) => set({ currentTime: time }),
  setPlaybackState: (playbackState) => set({
    playbackState,
    isPlaying: playbackState === 'playing'
  }),

  // ════════════════════════════════════════════════════════════════════
  // FIXED: resetPreview - ALWAYS starts from slot-5 (first in reverse order)
  // ════════════════════════════════════════════════════════════════════
  resetPreview: () => {
    const playbackOrder = useProjectStore.getState().content?.playbackOrder || ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];
    const slots = useProjectStore.getState().content?.slots || [];
    
    let defaultSlotId = playbackOrder[0] || 'slot-5';
    for (const slotId of playbackOrder) {
      const slot = slots.find(s => s.id === slotId);
      if (slot && slot.assetId) {
        defaultSlotId = slotId;
        break;
      }
    }
    
    set({
      isPlaying: false,
      activeSlotId: defaultSlotId,
      currentTime: 0,
      playbackState: 'idle'
    });
  }
}));