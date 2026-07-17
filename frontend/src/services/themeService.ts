import { useProjectStore } from '../stores/projectStore';
import type { ThemeTemplate } from './assetService';

class ThemeService {
  applyTheme(theme: ThemeTemplate) {
    const preset = theme.preset;
    
    useProjectStore.setState((state) => ({
      content: {
        ...state.content,
        themePreset: theme.name,
        header: {
          ...state.content.header,
          font: preset.headerStyle.font,
          size: preset.headerStyle.size,
          weight: preset.headerStyle.weight,
          shadow: preset.headerStyle.shadow,
          alignment: preset.headerStyle.alignment
        },
        subtitleDefaults: {
          ...state.content.subtitleDefaults,
          font: preset.subtitleStyle.font,
          size: preset.subtitleStyle.size,
          color: preset.subtitleStyle.color,
          animation: preset.subtitleStyle.animation
        },
        safeAreaOverlay: preset.safeArea !== undefined ? preset.safeArea : state.content.safeAreaOverlay,
        music: {
          ...state.content.music,
          volume: preset.musicVolume !== undefined ? preset.musicVolume : state.content.music.volume
        }
      },
      isDirty: true
    }));
  }
}

export const themeService = new ThemeService();
