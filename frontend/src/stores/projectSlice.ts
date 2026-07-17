import type { StateCreator } from 'zustand';

export interface ProjectSliceState {
  uuid: string;
  name: string;
  folder: string;
  schemaVersion: number;
  isDirty: boolean;
}

export interface ProjectSliceActions {
  setProject: (project: any) => void;
  updateProjectInfo: (name: string, folder: string) => void;
  setDirty: (dirty: boolean) => void;
}

export const createProjectSlice: StateCreator<
  ProjectSliceState & ProjectSliceActions,
  [],
  [],
  ProjectSliceState & ProjectSliceActions
> = (set) => ({
  uuid: '',
  name: 'New Project',
  folder: '',
  schemaVersion: 1,
  isDirty: false,

  setProject: (project) =>
    set({
      uuid: project.uuid,
      name: project.name,
      folder: project.folder,
      schemaVersion: project.schemaVersion || project.schema_version || 1,
      isDirty: false,
    }),

  updateProjectInfo: (name, folder) => set({ name, folder, isDirty: true }),
  setDirty: (dirty) => set({ isDirty: dirty }),
});
