import type { StateCreator } from 'zustand';

/**
 * SettingsSlice — placeholder for user preferences state.
 * Currently empty. Will house theme, language, and display preferences
 * in future milestones.
 */
export interface SettingsSliceState {
  // Reserved for future preferences
}

export interface SettingsSliceActions {
  // Reserved for future preferences
}

export const createSettingsSlice: StateCreator<
  SettingsSliceState & SettingsSliceActions,
  [],
  [],
  SettingsSliceState & SettingsSliceActions
> = (_set) => ({});
