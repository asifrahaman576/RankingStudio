const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

export interface MusicItem {
  name: string;
  filename: string;
  url: string;
}

export interface BadgeItem {
  name: string;
  filename: string;
  url: string;
}

export interface BadgePack {
  pack: string;
  badges: BadgeItem[];
}

export interface ThemeTemplate {
  name: string;
  filename: string;
  preset: {
    name: string;
    fonts: string[];
    colors: {
      header: string;
      subtitle: string;
      shadow: string;
    };
    badgePack: string;
    headerStyle: {
      font: string;
      size: number;
      weight: string;
      shadow: boolean;
      alignment: 'left' | 'center' | 'right';
    };
    subtitleStyle: {
      font: string;
      size: number;
      color: string;
      animation: string;
    };
    safeArea: boolean;
    musicVolume: number;
  };
}

export async function fetchMusicList(): Promise<MusicItem[]> {
  const response = await fetch(`${API_BASE_URL}/music`);
  if (!response.ok) {
    throw new Error(`Failed to load music files list: ${response.statusText}`);
  }
  return response.json();
}

export async function fetchBadgesList(): Promise<BadgePack[]> {
  const response = await fetch(`${API_BASE_URL}/badges`);
  if (!response.ok) {
    throw new Error(`Failed to load badge packs list: ${response.statusText}`);
  }
  return response.json();
}

export async function fetchTemplatesList(): Promise<ThemeTemplate[]> {
  const response = await fetch(`${API_BASE_URL}/templates`);
  if (!response.ok) {
    throw new Error(`Failed to load theme templates list: ${response.statusText}`);
  }
  return response.json();
}
