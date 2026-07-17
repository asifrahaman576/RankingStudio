import { useProjectStore } from '../stores/projectStore';
import { saveProjectToServer } from './projectService';

class AutosaveService {
  private timer: number | null = null;
  private isSaving = false;

  start() {
    if (this.timer) return;
    
    // Periodically run check every 5000ms
    this.timer = window.setInterval(async () => {
      const state = useProjectStore.getState();
      
      // Save only if state is dirty, has a valid uuid, and is not currently saving
      if (state.isDirty && state.uuid && !this.isSaving) {
        this.isSaving = true;
        try {
          await saveProjectToServer({
            uuid: state.uuid,
            name: state.name,
            folder: state.folder,
            schemaVersion: state.schemaVersion,
            content: state.content
          });
          
          // Clear dirty flag upon successful persist
          useProjectStore.getState().setDirty(false);
        } catch (err) {
          console.error("Autosave task failed:", err);
        } finally {
          this.isSaving = false;
        }
      }
    }, 5000);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const autosaveService = new AutosaveService();
