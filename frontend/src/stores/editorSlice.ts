import type { StateCreator } from 'zustand';

export interface ManualCropSettings {
  centerX: number;
  centerY: number;
  zoom: number;
  rotation: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

export interface ClipSlot {
  id: string;
  assetId: string;
  assetUrl: string;
  localPath: string;
  rankBadge: string;
  subtitle: string;
  trim: { startTime: number; endTime: number };
  crop: {
    mode: 'center' | 'blur' | 'manual' | 'cover';
    xOffset: number;
    yOffset: number;
    zoom: number;
    manualCrop?: ManualCropSettings;
  };
  volume?: number;
  rankEmoji?: string;
  rankText?: string;
  rankTitle?: string;
  narrationText?: string;
  narrationStatus?: 'Not Generated' | 'Generating' | 'Generated' | 'Out of Date' | 'Generation Failed';
  narrationError?: string;
  narrationVolume?: number;
  originalVideoVolume?: number;
  backgroundMusicVolume?: number;
  narrationDuration?: number;
  /** Unix timestamp (seconds) of the voice.wav file at generation time.
   *  Written by the backend on every successful generation; used as a
   *  cache-busting query parameter in the audio URL.  The backend is the
   *  single source of truth — this value survives app reloads and is
   *  consistent across multiple browser tabs. */
  voiceUpdatedAt?: number;
}

export interface HeaderSettings {
  text: string;
  font: string;
  size: number;
  weight: string;
  shadow: boolean;
  alignment: 'left' | 'center' | 'right';
  highlightWords?: { word: string; color: string }[];
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  animationType: string;
  animationDuration: number;
  animationDelay: number;
  animationEasing: string;
  animationDirection: string;
  color?: string;
  titleLine1?: string;
  highlightWord?: string;
  endingWord?: string;
}

export interface SubtitleSettings {
  font: string;
  size: number;
  color: string;
  animation: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  backgroundEnabled: boolean;
  animationType: string;
  animationDuration: number;
  animationDelay: number;
  animationEasing: string;
  animationDirection: string;
}

export interface RankAppearanceSettings {
  badgeStyle: 'default' | 'minimal' | 'star';
  badgeSize: number;
  badgeX: number;
  badgeY: number;
  badgeScale: number;
  visible: boolean;
  locked: boolean;
  opacity: number;
  animationType: string;
  animationDuration: number;
  animationDelay: number;
  animationEasing: string;
  animationDirection: string;
  color?: string;
}

export interface RankingListItem {
  rank: number;
  title: string;
  emoji: string;
  color: string;
  visible: boolean;
}

export interface RankingListSettings {
  visible: boolean;
  locked: boolean;
  opacity: number;
  x: number;
  y: number;
  scale: number;
  fontSize: number;
  font: string;
  shadow: boolean;
  items: RankingListItem[];
  animationType: string;
  animationDuration: number;
  animationDelay: number;
  animationEasing: string;
  animationDirection: string;
  outlineColor?: string;
}

export interface MusicSettings {
  filepath: string;
  volume: number;
}

export interface ProjectContent {
  version: number;
  slots: ClipSlot[];
  header: HeaderSettings;
  subtitleDefaults: SubtitleSettings;
  rankAppearance: RankAppearanceSettings;
  rankingList: RankingListSettings;
  music: MusicSettings;
  themePreset: string;
  templateId: string;
  accentColor: string;
  safeAreaOverlay: boolean;
  headerOverlayVersion: number;
  subtitleOverlayVersion: number;
  badgeOverlayVersion: number;
  rankingOverlayVersion: number;
  playbackOrder: string[];
}

export const initialContent: ProjectContent = {
  version: 1,
  playbackOrder: ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'],
  slots: Array.from({ length: 5 }, (_, i) => ({
    id: `slot-${i + 1}`,
    assetId: '',
    assetUrl: '',
    localPath: '',
    rankBadge: `default/${i + 1}.svg`,
    subtitle: '',
    trim: { startTime: 0, endTime: 6 },
    crop: {
      mode: 'center' as const,
      xOffset: 0,
      yOffset: 0,
      zoom: 1,
      manualCrop: {
        centerX: 0.5,
        centerY: 0.5,
        zoom: 1,
        rotation: 0,
        flipHorizontal: false,
        flipVertical: false
      }
    },
    volume: 1.0,
    rankEmoji: '',
    rankText: '',
    rankTitle: '',
    narrationText: ''
  })),
  header: {
    text: "TOP 5\nSELECTIONS VIDEOS",
    font: 'Anton',
    size: 72,
    weight: '700',
    shadow: true,
    alignment: 'center' as const,
    highlightWords: [{ word: 'SELECTIONS', color: '#00E5FF' }],
    x: 540,
    y: 240,
    scale: 1.0,
    rotation: 0,
    opacity: 1.0,
    visible: true,
    locked: false,
    animationType: 'none',
    animationDuration: 0.5,
    animationDelay: 0.0,
    animationEasing: 'none',
    animationDirection: 'none',
    color: '#FFFFFF',
    titleLine1: 'TOP 5',
    highlightWord: 'SELECTIONS',
    endingWord: 'VIDEOS'
  },
  subtitleDefaults: {
    font: 'Inter',
    size: 40,
    color: '#FFCC00',
    animation: 'Pop + Bounce',
    x: 540,
    y: 1620,
    scale: 1.0,
    rotation: 0,
    opacity: 1.0,
    visible: true,
    locked: false,
    backgroundEnabled: true,
    animationType: 'none',
    animationDuration: 0.5,
    animationDelay: 0.0,
    animationEasing: 'none',
    animationDirection: 'none'
  },
  rankAppearance: {
    badgeStyle: 'default',
    badgeSize: 120,
    badgeX: 120,
    badgeY: 400,
    badgeScale: 1.0,
    visible: false,
    locked: false,
    opacity: 1.0,
    animationType: 'none',
    animationDuration: 0.5,
    animationDelay: 0.0,
    animationEasing: 'none',
    animationDirection: 'none',
    color: '#1d4ed8'
  },
  rankingList: {
    visible: false,
    locked: false,
    opacity: 1.0,
    x: 120,
    y: 600,
    scale: 1.0,
    fontSize: 32,
    font: 'Inter',
    shadow: true,
    items: Array.from({ length: 5 }, (_, i) => ({
      rank: i + 1,
      title: `Selection ${i + 1}`,
      emoji: '🔥',
      color: '#FFFFFF',
      visible: true
    })),
    animationType: 'none',
    animationDuration: 0.5,
    animationDelay: 0.0,
    animationEasing: 'none',
    animationDirection: 'none',
    outlineColor: '#000000'
  },
  themePreset: 'template1',
  templateId: 'CLASSIC',
  accentColor: '#00E5FF',
  music: { filepath: '', volume: 0.5 },
  safeAreaOverlay: false,
  headerOverlayVersion: 1,
  subtitleOverlayVersion: 1,
  badgeOverlayVersion: 1,
  rankingOverlayVersion: 1
};

export interface EditorSliceState {
  content: ProjectContent;
}

export interface EditorSliceActions {
  updateSlot: (slotId: string, updates: Partial<ClipSlot>) => void;
  updateHeader: (updates: Partial<HeaderSettings>) => void;
  updateSubtitleDefaults: (updates: Partial<SubtitleSettings>) => void;
  updateRankAppearance: (updates: Partial<RankAppearanceSettings>) => void;
  updateRankingList: (updates: Partial<RankingListSettings>) => void;
  updateMusic: (updates: Partial<MusicSettings>) => void;
  setThemePreset: (theme: string) => void;
  setSafeAreaOverlay: (enabled: boolean) => void;
  reorderSlots: (slotIds: string[]) => void;
  shuffleSlots: () => void;
  assignAsset: (slotId: string, asset: any) => void;
  clearAsset: (slotId: string) => void;
  setContent: (content: ProjectContent) => void;
}

export const createEditorSlice: StateCreator<
  EditorSliceState & EditorSliceActions,
  [],
  [],
  EditorSliceState & EditorSliceActions
> = (set) => ({
  content: initialContent,

  setContent: (content) => set({ content }),

  updateSlot: (slotId, updates) =>
    set((state) => {
      const isSubChange = updates.subtitle !== undefined;
      const isBadgeChange = updates.rankBadge !== undefined;
      return {
        content: {
          ...state.content,
          slots: state.content.slots.map((slot) =>
            slot.id === slotId ? { ...slot, ...updates } : slot
          ),
          subtitleOverlayVersion: isSubChange
            ? state.content.subtitleOverlayVersion + 1
            : state.content.subtitleOverlayVersion,
          badgeOverlayVersion: isBadgeChange
            ? state.content.badgeOverlayVersion + 1
            : state.content.badgeOverlayVersion
        }
      };
    }),

  updateHeader: (updates) =>
    set((state) => ({
      content: {
        ...state.content,
        header: { ...state.content.header, ...updates },
        headerOverlayVersion: state.content.headerOverlayVersion + 1
      },
    })),

  updateSubtitleDefaults: (updates) =>
    set((state) => ({
      content: {
        ...state.content,
        subtitleDefaults: { ...state.content.subtitleDefaults, ...updates },
        subtitleOverlayVersion: state.content.subtitleOverlayVersion + 1
      },
    })),

  updateRankAppearance: (updates) =>
    set((state) => ({
      content: {
        ...state.content,
        rankAppearance: { ...state.content.rankAppearance, ...updates },
        badgeOverlayVersion: state.content.badgeOverlayVersion + 1
      }
    })),

  updateRankingList: (updates) =>
    set((state) => ({
      content: {
        ...state.content,
        rankingList: { ...state.content.rankingList, ...updates },
        rankingOverlayVersion: state.content.rankingOverlayVersion + 1
      }
    })),

  updateMusic: (updates) =>
    set((state) => ({
      content: { ...state.content, music: { ...state.content.music, ...updates } },
    })),

  setThemePreset: (theme) =>
    set((state) => {
      let templateId = 'CLASSIC';
      let accentColor = '#00E5FF';
      const themeLower = theme.toLowerCase();
      if (themeLower === 'template2' || themeLower === 'modern') {
        templateId = 'MODERN';
        accentColor = '#2563eb';
      } else if (themeLower === 'template3' || themeLower === 'cartoon') {
        templateId = 'CARTOON';
        accentColor = '#06b6d4';
      }

      const hWord = state.content.header.highlightWord ?? 'SELECTIONS';
      const updatedHeader = {
        ...state.content.header,
        templateId,
        accentColor,
        highlightWords: [{ word: hWord, color: accentColor }]
      };

      const updatedSubtitle = {
        ...state.content.subtitleDefaults,
        templateId,
        accentColor,
        rankingListVisible: state.content.rankingList.visible
      };

      const updatedRank = {
        ...state.content.rankAppearance,
        templateId,
        accentColor,
        color: accentColor
      };

      const updatedList = {
        ...state.content.rankingList,
        templateId,
        accentColor
      };

      return {
        content: {
          ...state.content,
          themePreset: theme,
          templateId,
          accentColor,
          header: updatedHeader,
          subtitleDefaults: updatedSubtitle,
          rankAppearance: updatedRank,
          rankingList: updatedList
        }
      };
    }),

  setSafeAreaOverlay: (enabled) =>
    set((state) => ({
      content: { ...state.content, safeAreaOverlay: enabled },
    })),

  // ════════════════════════════════════════════════════════════════════
  // FIXED: reorderSlots - modifies ONLY playbackOrder, slots array is untouched
  // ════════════════════════════════════════════════════════════════════
  reorderSlots: (slotIds) =>
    set((state) => {
      const allSlotIds = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];
      
      // Ensure all 5 slots are in the order
      const completeOrder: string[] = [];
      for (const id of allSlotIds) {
        if (slotIds.includes(id) && !completeOrder.includes(id)) {
          completeOrder.push(id);
        }
      }
      for (const id of allSlotIds) {
        if (!completeOrder.includes(id)) {
          completeOrder.push(id);
        }
      }
      
      return {
        content: {
          ...state.content,
          playbackOrder: completeOrder,
          subtitleOverlayVersion: state.content.subtitleOverlayVersion + 1,
          badgeOverlayVersion: state.content.badgeOverlayVersion + 1
        },
        isDirty: true
      };
    }),
  // ════════════════════════════════════════════════════════════════════

  // ════════════════════════════════════════════════════════════════════
  // FIXED: shuffleSlots - modifies ONLY playbackOrder, slots array is untouched
  // ════════════════════════════════════════════════════════════════════
  shuffleSlots: () =>
    set((state) => {
      const allSlotIds = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];
      const order = [...allSlotIds];
      
      // Shuffle the order
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      
      return {
        content: {
          ...state.content,
          playbackOrder: order,
          subtitleOverlayVersion: state.content.subtitleOverlayVersion + 1,
          badgeOverlayVersion: state.content.badgeOverlayVersion + 1
        },
        isDirty: true
      };
    }),
  // ════════════════════════════════════════════════════════════════════

  assignAsset: (slotId, asset) =>
    set((state) => ({
      content: {
        ...state.content,
        slots: state.content.slots.map((slot) =>
          slot.id === slotId
            ? {
                ...slot,
                assetId: asset.id,
                assetUrl: asset.sourceUrl,
                localPath: asset.localPath,
                trim: { startTime: 0, endTime: Math.min(6.0, asset.duration || 6.0) },
              }
            : slot
        ),
      },
    })),

  clearAsset: (slotId) =>
    set((state) => ({
      content: {
        ...state.content,
        slots: state.content.slots.map((slot) =>
          slot.id === slotId
            ? {
                ...slot,
                assetId: '',
                assetUrl: '',
                localPath: '',
                subtitle: '',
                trim: { startTime: 0, endTime: 6.0 },
                crop: { mode: 'center', xOffset: 0, yOffset: 0, zoom: 1.0 }
              }
            : slot
        ),
      },
      selectedOverlayId: null
    })),
});