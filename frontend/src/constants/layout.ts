// Shared editor layout constants for RankingStudio
export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;

export const SAFE_AREA_TOP = 160;     // y limit for top headers
export const SAFE_AREA_BOTTOM = 300;  // y limit for subtitles/descriptions

export const DEFAULT_HEADER_X = 540;   // Centered (Top Center origin)
export const DEFAULT_HEADER_Y = 240;
export const DEFAULT_HEADER_SIZE = 48;

export const DEFAULT_BADGE_X = 120;   // Top Left origin
export const DEFAULT_BADGE_Y = 400;
export const DEFAULT_BADGE_SIZE = 120;

export const DEFAULT_SUBTITLE_X = 540; // Centered (Bottom Center origin)
export const DEFAULT_SUBTITLE_Y = 1620; // Lower third
export const DEFAULT_SUBTITLE_SIZE = 40;

export const DEFAULT_RANKING_LIST_X = 120; // Top Left origin
export const DEFAULT_RANKING_LIST_Y = 600;

export interface TemplateSpecs {
  headerHeight: number;
  headerFont: string;
  headerLine1Size: number;
  headerLine1Baseline: number;
  headerLine2Size: number;
  headerLine2Baseline: number;
  
  rankingStartX: number;
  rankingStartY: number;
  rankingItemHeight: number;
  rankingNumSize: number;
  rankingNumColor: string;
  rankingNumOutline: number;
  rankingNumShadow: number;
  
  subtitleOffsetX: number;
  subtitleOffsetY: number;
  subtitleSize: number;
  subtitleOutline: number;
  subtitleShadow: number;
  
  badgeTop: number;
  badgeLeft: number;
  badgeSize: number;
  
  accentColor: string;
}

export const TEMPLATE_SPECS: Record<string, TemplateSpecs> = {
  template1: {
    headerHeight: 225,
    headerFont: 'Anton',
    headerLine1Size: 72,
    headerLine1Baseline: 65,
    headerLine2Size: 72,
    headerLine2Baseline: 145,
    
    rankingStartX: 58,
    rankingStartY: 320,
    rankingItemHeight: 140,
    rankingNumSize: 82,
    rankingNumColor: '#FFE600',
    rankingNumOutline: 4,
    rankingNumShadow: 3,
    
    subtitleOffsetX: 150,
    subtitleOffsetY: 18,
    subtitleSize: 52,
    subtitleOutline: 2,
    subtitleShadow: 2,
    
    badgeTop: 255,
    badgeLeft: 40,
    badgeSize: 118,
    
    accentColor: '#00E5FF'
  },
  template2: {
    headerHeight: 210,
    headerFont: 'Anton',
    headerLine1Size: 66,
    headerLine1Baseline: 60,
    headerLine2Size: 66,
    headerLine2Baseline: 135,
    
    rankingStartX: 58,
    rankingStartY: 320,
    rankingItemHeight: 140,
    rankingNumSize: 74,
    rankingNumColor: '#FFE600',
    rankingNumOutline: 3,
    rankingNumShadow: 2,
    
    subtitleOffsetX: 150,
    subtitleOffsetY: 18,
    subtitleSize: 46,
    subtitleOutline: 2,
    subtitleShadow: 1.5,
    
    badgeTop: 245,
    badgeLeft: 40,
    badgeSize: 100,
    
    accentColor: '#2563eb'
  },
  template3: {
    headerHeight: 235,
    headerFont: 'Anton',
    headerLine1Size: 72,
    headerLine1Baseline: 68,
    headerLine2Size: 72,
    headerLine2Baseline: 155,
    
    rankingStartX: 58,
    rankingStartY: 320,
    rankingItemHeight: 140,
    rankingNumSize: 90,
    rankingNumColor: '#FFE600',
    rankingNumOutline: 5,
    rankingNumShadow: 4,
    
    subtitleOffsetX: 150,
    subtitleOffsetY: 18,
    subtitleSize: 58,
    subtitleOutline: 3,
    subtitleShadow: 3,
    
    badgeTop: 260,
    badgeLeft: 40,
    badgeSize: 125,
    
    accentColor: '#06b6d4'
  }
};

export const getSpecs = (themePreset: string): TemplateSpecs => {
  const normalized = (themePreset || '').toLowerCase();
  if (normalized.includes('template2') || normalized.includes('modern')) {
    return TEMPLATE_SPECS.template2;
  }
  if (normalized.includes('template3') || normalized.includes('cartoon')) {
    return TEMPLATE_SPECS.template3;
  }
  return TEMPLATE_SPECS.template1;
};
