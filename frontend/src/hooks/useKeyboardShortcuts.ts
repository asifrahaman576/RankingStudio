import { useEffect } from 'react';
import { useProjectStore } from '../stores/projectStore';
import { useUiStore } from '../stores/uiStore';
import { saveProjectToServer } from '../services/projectService';
import { previewPlayer } from '../services/previewPlayer';

type OverlayId = 'header' | 'subtitle' | 'badge' | 'rankingList';

const ARROW_STEP = 1;
const ARROW_STEP_SHIFT = 10;

const moveSelectedOverlay = (dx: number, dy: number) => {
  const store = useProjectStore.getState();
  const id = store.selectedOverlayId as OverlayId | null;
  if (!id) return;

  switch (id) {
    case 'header': {
      const h = store.content.header;
      if (h.locked) return;
      store.updateHeader({ x: Math.max(0, h.x + dx), y: Math.max(0, h.y + dy) });
      break;
    }
    case 'subtitle': {
      const s = store.content.subtitleDefaults;
      if (s.locked) return;
      store.updateSubtitleDefaults({ x: Math.max(0, s.x + dx), y: Math.max(0, s.y + dy) });
      break;
    }
    case 'badge': {
      const ra = store.content.rankAppearance;
      if (ra.locked) return;
      store.updateRankAppearance({ badgeX: Math.max(0, ra.badgeX + dx), badgeY: Math.max(0, ra.badgeY + dy) });
      break;
    }
    case 'rankingList': {
      const rl = store.content.rankingList;
      if (rl.locked) return;
      store.updateRankingList({ x: Math.max(0, rl.x + dx), y: Math.max(0, rl.y + dy) });
      break;
    }
  }
};

export const useKeyboardShortcuts = () => {
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      // 1. Check if user is typing in inputs or contenteditable editors
      const activeEl = document.activeElement;
      const isEditing = activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.getAttribute('contenteditable') === 'true'
      );

      // Ctrl + S (Save) - Allowed even when typing
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const state = useProjectStore.getState();
        if (state.uuid) {
          try {
            await saveProjectToServer({
              uuid: state.uuid,
              name: state.name,
              folder: state.folder,
              schemaVersion: state.schemaVersion,
              content: state.content
            });
            useProjectStore.getState().setDirty(false);
          } catch (err) {
            console.error('Manual save failed:', err);
          }
        }
        return;
      }

      // Ctrl+Z / Ctrl+Shift+Z — Undo / Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          useProjectStore.getState().redo();
        } else {
          useProjectStore.getState().undo();
        }
        return;
      }

      if (isEditing) return;

      // Space (Play / Pause toggle)
      if (e.key === ' ') {
        e.preventDefault();
        previewPlayer.togglePlay();
      }

      // Arrow keys — move selected overlay
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const selectedOverlay = useProjectStore.getState().selectedOverlayId;
        if (selectedOverlay) {
          e.preventDefault();
          const step = e.shiftKey ? ARROW_STEP_SHIFT : ARROW_STEP;
          const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
          const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
          moveSelectedOverlay(dx, dy);
        }
      }

      // ESC clears selection
      if (e.key === 'Escape') {
        e.preventDefault();
        useProjectStore.getState().setSelectedOverlayId(null);
        useUiStore.getState().setSelectedSlotId("");
        return;
      }

      // Delete / Backspace hides selected overlay or clears slot asset
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const store = useProjectStore.getState();
        const selectedOverlay = store.selectedOverlayId;
        
        if (selectedOverlay) {
          e.preventDefault();
          if (selectedOverlay === 'header') {
            store.updateHeader({ visible: false });
          } else if (selectedOverlay === 'subtitle') {
            store.updateSubtitleDefaults({ visible: false });
          } else if (selectedOverlay === 'badge') {
            store.updateRankAppearance({ visible: false });
          } else if (selectedOverlay === 'rankingList') {
            store.updateRankingList({ visible: false });
          }
          store.setSelectedOverlayId(null);
          return;
        }

        const selectedSlotId = useUiStore.getState().selectedSlotId;
        const slots = store.content.slots;
        const slot = slots.find(s => s.id === selectedSlotId);

        if (slot && slot.assetId) {
          e.preventDefault();
          store.updateSlot(selectedSlotId, {
            assetId: '',
            assetUrl: '',
            localPath: ''
          });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
};
