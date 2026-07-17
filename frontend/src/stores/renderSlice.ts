import type { StateCreator } from 'zustand';

/**
 * RenderSlice — placeholder for Milestone 5 render state migration.
 * Currently empty. Will house active render job state and progress
 * when the render UI is expanded in future milestones.
 */
export interface RenderSliceState {
  // Reserved for Milestone 5
}

export interface RenderSliceActions {
  // Reserved for Milestone 5
}

export const createRenderSlice: StateCreator<
  RenderSliceState & RenderSliceActions,
  [],
  [],
  RenderSliceState & RenderSliceActions
> = (_set) => ({});
