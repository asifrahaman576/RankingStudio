import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createProjectSlice } from './projectSlice';
import { createEditorSlice, initialContent } from './editorSlice';
import { createRenderSlice } from './renderSlice';
import { createSettingsSlice } from './settingsSlice';
import { migrateAndNormalizeProject } from '../utils/projectValidator';

// ── Re-export all types for backwards compatibility ──────────────────────────
export type {
  ClipSlot,
  HeaderSettings,
  SubtitleSettings,
  RankAppearanceSettings,
  RankingListItem,
  RankingListSettings,
  MusicSettings,
  ProjectContent,
  ManualCropSettings
} from './editorSlice';

import type {
  ClipSlot,
  HeaderSettings,
  SubtitleSettings,
  RankAppearanceSettings,
  RankingListSettings,
  MusicSettings,
  ProjectContent
} from './editorSlice';

export interface ProjectState {
  uuid: string;
  name: string;
  folder: string;
  schemaVersion: number;
  content: ProjectContent;
  isDirty: boolean;

  // ── Centralized Timeline & Selection State (Non-persisted) ───────────────────
  currentTime: number;
  isPlaying: boolean;
  playbackSpeed: number;
  activeClipIndex: number;
  selectedOverlayId: string | null;

  // ── History stacks (Non-persisted) ──────────────────────────────────────────
  past: ProjectContent[];
  future: ProjectContent[];
}

export interface ProjectStoreActions {
  setProject: (project: any) => void;
  updateProjectInfo: (name: string, folder: string) => void;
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
  setDirty: (dirty: boolean) => void;
  assignAsset: (slotId: string, asset: any) => void;
  clearAsset: (slotId: string) => void;
  duplicateSlot: (srcSlotId: string, destSlotId: string) => Promise<void>;

  // ── Centralized Actions (Non-persisted) ──────────────────────────────────────
  saveHistoryStep: () => void;
  undo: () => void;
  redo: () => void;
  updateTimeline: (updates: Partial<{ currentTime: number; isPlaying: boolean; playbackSpeed: number; activeClipIndex: number }>) => void;
  setSelectedOverlayId: (id: string | null) => void;
}

type FullStore = ProjectState & ProjectStoreActions;




// ════════════════════════════════════════════════════════════════════

export const useProjectStore = create<FullStore>()(
  persist(
    (set, get, api) => ({
      // Compose slices
      ...createProjectSlice(set as any, get as any, api as any),
      ...createEditorSlice(set as any, get as any, api as any),
      ...createRenderSlice(set as any, get as any, api as any),
      ...createSettingsSlice(set as any, get as any, api as any),

      // ── Centralized Timeline & Selection Defaults ─────────────────────────────
      currentTime: 0.0,
      isPlaying: false,
      playbackSpeed: 1.0,
      activeClipIndex: 0,
      selectedOverlayId: null,

      // ── History Defaults ──────────────────────────────────────────────────────
      past: [],
      future: [],

      // ── setProject (injects defaults to support backward compatibility) ───────
      setProject: (project) => {
        const rawContent = project.content || {};
        
        // 1. Run migration and normalization
        const normalizedContent = migrateAndNormalizeProject(rawContent);

        // 2. Ensure backward compatibility fields (like manualCrop) exist on the slots
        normalizedContent.slots = normalizedContent.slots.map((s: any) => {
          const crop = s.crop || {};
          const manualCrop = crop.manualCrop || {
            centerX: 0.5,
            centerY: 0.5,
            zoom: crop.zoom || 1.0,
            rotation: 0,
            flipHorizontal: false,
            flipVertical: false
          };
          return {
            ...s,
            subtitle: '',
            rankText: '',
            rankTitle: '',
            narrationText: '',
            volume: s.volume !== undefined ? s.volume : 1.0,
            rankEmoji: s.rankEmoji || '',
            crop: {
              mode: crop.mode || 'center',
              xOffset: crop.xOffset || 0,
              yOffset: crop.yOffset || 0,
              zoom: crop.zoom || 1.0,
              manualCrop
            }
          };
        });

        const mergedContent: ProjectContent = {
          ...initialContent,
          ...normalizedContent,
          header: {
            ...initialContent.header,
            ...(normalizedContent.header || {})
          },
          subtitleDefaults: {
            ...initialContent.subtitleDefaults,
            ...(normalizedContent.subtitleDefaults || {})
          },
          rankAppearance: {
            ...initialContent.rankAppearance,
            ...(normalizedContent.rankAppearance || {})
          },
          rankingList: {
            ...initialContent.rankingList,
            ...(normalizedContent.rankingList || {})
          }
        };

        set({
          uuid: project.uuid,
          name: project.name,
          folder: project.folder,
          schemaVersion: project.schemaVersion || project.schema_version || 1,
          content: mergedContent,
          isDirty: false,
          past: [],
          future: [],
          currentTime: 0.0,
          isPlaying: false
        });
      },

      // ── Slices Action wrappers with dirtiness ─────────────────────────────────
      updateSlot: (slotId, updates) => {
        const state = get();
        const isSubChange = updates.subtitle !== undefined;
        const isBadgeChange = updates.rankBadge !== undefined;
        
        set({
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
          },
          isDirty: true
        });
      },

      updateHeader: (updates) => {
        const state = get();
        set({
          content: {
            ...state.content,
            header: { ...state.content.header, ...updates },
            headerOverlayVersion: state.content.headerOverlayVersion + 1
          },
          isDirty: true
        });
      },

      updateSubtitleDefaults: (updates) => {
        const state = get();
        set({
          content: {
            ...state.content,
            subtitleDefaults: { ...state.content.subtitleDefaults, ...updates },
            subtitleOverlayVersion: state.content.subtitleOverlayVersion + 1
          },
          isDirty: true
        });
      },

      updateRankAppearance: (updates) => {
        const state = get();
        set({
          content: {
            ...state.content,
            rankAppearance: { ...state.content.rankAppearance, ...updates },
            badgeOverlayVersion: state.content.badgeOverlayVersion + 1
          },
          isDirty: true
        });
      },

      updateRankingList: (updates) => {
        const state = get();
        set({
          content: {
            ...state.content,
            rankingList: { ...state.content.rankingList, ...updates },
            rankingOverlayVersion: state.content.rankingOverlayVersion + 1
          },
          isDirty: true
        });
      },

      updateMusic: (updates) => {
        const state = get();
        set({
          content: {
            ...state.content,
            music: { ...state.content.music, ...updates }
          },
          isDirty: true
        });
      },

      setThemePreset: (theme) => {
        const state = get();
        set({
          content: { ...state.content, themePreset: theme },
          isDirty: true
        });
      },

      setSafeAreaOverlay: (enabled) => {
        const state = get();
        set({
          content: { ...state.content, safeAreaOverlay: enabled },
          isDirty: true
        });
      },

      // ════════════════════════════════════════════════════════════════════
      // FIXED: reorderSlots - Properly reorders playbackOrder and keeps slots sorted by ID
      // ════════════════════════════════════════════════════════════════════
      reorderSlots: (slotIds) => {
        const state = get();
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
        
        // Keep state.content.slots strictly sorted by ID
        const sortedSlots = [...state.content.slots].sort((a, b) => {
          const ra = parseInt(a.id.replace('slot-', ''));
          const rb = parseInt(b.id.replace('slot-', ''));
          return ra - rb;
        });
        
        console.log('🔄 projectStore: Updating playbackOrder to:', completeOrder);
        
        set({
          content: { 
            ...state.content, 
            slots: sortedSlots,
            playbackOrder: completeOrder,
            subtitleOverlayVersion: state.content.subtitleOverlayVersion + 1,
            badgeOverlayVersion: state.content.badgeOverlayVersion + 1
          },
          isDirty: true
        });
      },
      // ════════════════════════════════════════════════════════════════════

      // ════════════════════════════════════════════════════════════════════
      // FIXED: shuffleSlots - Properly shuffles playbackOrder while keeping slots sorted by ID
      // ════════════════════════════════════════════════════════════════════
      shuffleSlots: () => {
        const state = get();
        const allSlotIds = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];
        const order = [...allSlotIds];
        
        // Shuffle the order
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        // Keep state.content.slots strictly sorted by ID
        const sortedSlots = [...state.content.slots].sort((a, b) => {
          const ra = parseInt(a.id.replace('slot-', ''));
          const rb = parseInt(b.id.replace('slot-', ''));
          return ra - rb;
        });
        
        console.log('🔄 projectStore: Shuffling playbackOrder to:', order);
        
        set({
          content: {
            ...state.content,
            slots: sortedSlots,
            playbackOrder: order,
            subtitleOverlayVersion: state.content.subtitleOverlayVersion + 1,
            badgeOverlayVersion: state.content.badgeOverlayVersion + 1
          },
          isDirty: true
        });
      },
      // ════════════════════════════════════════════════════════════════════

      assignAsset: (slotId, asset) => {
        const state = get();
        set({
          content: {
            ...state.content,
            slots: state.content.slots.map((slot) =>
              slot.id === slotId
                ? {
                    ...slot,
                    assetId: asset.id,
                    assetUrl: asset.sourceUrl,
                    localPath: asset.localPath,
                    trim: { startTime: 0, endTime: Math.min(6.0, asset.duration || 6.0) }
                  }
                : slot
            )
          },
          isDirty: true
        });
      },

      clearAsset: (slotId) => {
        const state = get();
        set({
          content: {
            ...state.content,
            slots: state.content.slots.map((slot) =>
              slot.id === slotId ? { ...slot, assetId: '', assetUrl: '', localPath: '' } : slot
            )
          },
          isDirty: true
        });
      },

      duplicateSlot: async (srcSlotId, destSlotId) => {
        const state = get();
        const srcSlot = state.content.slots.find((s) => s.id === srcSlotId);
        if (!srcSlot) return;
        
        set({
          content: {
            ...state.content,
            slots: state.content.slots.map((slot) =>
              slot.id === destSlotId
                ? {
                    ...slot,
                    assetId: srcSlot.assetId,
                    assetUrl: srcSlot.assetUrl,
                    localPath: srcSlot.localPath,
                    rankBadge: srcSlot.rankBadge,
                    subtitle: srcSlot.subtitle,
                    trim: { ...srcSlot.trim },
                    crop: { ...srcSlot.crop },
                    volume: srcSlot.volume,
                    rankEmoji: srcSlot.rankEmoji,
                    rankText: srcSlot.rankText,
                    rankTitle: srcSlot.rankTitle,
                    narrationText: srcSlot.narrationText,
                    narrationStatus: srcSlot.narrationStatus,
                    narrationError: srcSlot.narrationError,
                    narrationVolume: srcSlot.narrationVolume,
                    originalVideoVolume: srcSlot.originalVideoVolume,
                    backgroundMusicVolume: srcSlot.backgroundMusicVolume,
                    narrationDuration: srcSlot.narrationDuration
                  }
                : slot
            )
          },
          isDirty: true
        });

        try {
          const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
          const res = await fetch(`${API_BASE_URL}/api/projects/${state.uuid}/slots/duplicate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ src_slot_id: srcSlotId, dest_slot_id: destSlotId })
          });
          if (!res.ok) {
            console.error('Failed to duplicate AI assets on backend');
          }
        } catch (e) {
          console.error('Error duplicating AI assets on backend', e);
        }
      },

      // ── Centralized History Actions ──────────────────────────────────────────
      saveHistoryStep: () => {
        const content = get().content;
        set((state) => {
          const clone = JSON.parse(JSON.stringify(content));
          // Exclude consecutive duplicate states
          if (state.past.length > 0) {
            const last = state.past[state.past.length - 1];
            if (JSON.stringify(last) === JSON.stringify(clone)) {
              return {}; // no change
            }
          }
          return {
            past: [...state.past, clone].slice(-30),
            future: []
          };
        });
      },

      undo: () => {
        const state = get();
        if (state.past.length === 0) return;
        
        const previous = state.past[state.past.length - 1];
        const current = JSON.parse(JSON.stringify(state.content));
        
        set({
          past: state.past.slice(0, state.past.length - 1),
          future: [current, ...state.future],
          content: previous,
          isDirty: true
        });
      },

      redo: () => {
        const state = get();
        if (state.future.length === 0) return;
        
        const next = state.future[0];
        const current = JSON.parse(JSON.stringify(state.content));
        
        set({
          past: [...state.past, current],
          future: state.future.slice(1),
          content: next,
          isDirty: true
        });
      },

      // ── Centralized Playback Action ──────────────────────────────────────────
      updateTimeline: (updates) => {
        set(updates);
      },

      // ── Selection Action ─────────────────────────────────────────────────────
      setSelectedOverlayId: (id) => {
        set({ selectedOverlayId: id });
      }
    }),
    {
      name: 'rankingstudio-project',
      partialize: (state) => ({
        uuid: state.uuid,
        name: state.name,
        folder: state.folder,
        schemaVersion: state.schemaVersion,
        content: state.content,
      }),
      onRehydrateStorage: () => (state) => {
        if (state && state.content) {
          try {
            state.content = migrateAndNormalizeProject(state.content);
          } catch (e) {
            console.error("Failed to migrate project content during rehydration:", e);
          }
          if (state.content.slots) {
            state.content.slots = state.content.slots.map((s: any) => ({
              ...s,
              subtitle: '',
              rankText: '',
              rankTitle: '',
              narrationText: ''
            }));
          }
        }
      }
    }
  )
);