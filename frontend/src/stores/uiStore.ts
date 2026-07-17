import { create } from 'zustand';
import { usePreviewStore } from './previewStore';
import { useProjectStore } from './projectStore';

export interface UiState {
  activeTab: 'downloader' | 'editor' | 'exports' | 'settings';
  selectedSlotId: string;
  activeProjectUuid: string;
  
  // Actions
  setActiveTab: (tab: 'downloader' | 'editor' | 'exports' | 'settings') => void;
  setSelectedSlotId: (slotId: string) => void;
  setActiveProjectUuid: (uuid: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeTab: 'downloader',
  selectedSlotId: 'slot-5',
  activeProjectUuid: '',

  setActiveTab: (activeTab) => set({ activeTab }),
  
  // ════════════════════════════════════════════════════════════════════
  // FIXED: setSelectedSlotId - now validates slot exists
  // ════════════════════════════════════════════════════════════════════
  setSelectedSlotId: (selectedSlotId) => {
    // Validate that the slot exists
    const slots = useProjectStore.getState().content?.slots || [];
    const slotExists = slots.some(s => s.id === selectedSlotId);
    
    if (!slotExists) {
      // If slot doesn't exist, fallback to first slot or slot-5
      const fallbackSlotId = slots.length > 0 ? slots[0].id : 'slot-5';
      set({ selectedSlotId: fallbackSlotId });
      usePreviewStore.setState({ activeSlotId: fallbackSlotId, currentTime: 0 });
      useProjectStore.setState({ selectedOverlayId: null });
      return;
    }
    
    set({ selectedSlotId });
    usePreviewStore.setState({ activeSlotId: selectedSlotId, currentTime: 0 });
    useProjectStore.setState({ selectedOverlayId: null });
  },
  // ════════════════════════════════════════════════════════════════════
  
  setActiveProjectUuid: (activeProjectUuid) => set({ activeProjectUuid })
}));