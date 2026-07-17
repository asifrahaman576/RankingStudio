export interface TemplateMetadata {
  id: string;
  displayName: string;
  description: string;
  previewThumbnail: string;
  defaultAccent: string;
  version: string;
  author: string;
  aspectRatio: string;
  supportsRankingCount: number;
  supportsAnimations: boolean;
  minCanvasSize: { w: number; h: number };
  maxCanvasSize: { w: number; h: number };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HeaderLayout {
  visible: boolean;
  bgHeight: number;
  bgColor: string;
  line1: {
    text: string;
    fontSize: number;
    fontFamily: string;
    fontWeight: string;
    color: string;
    textShadow: string;
    y: number;
  };
  line2: {
    text: string;
    fontSize: number;
    fontFamily: string;
    fontWeight: string;
    textShadow: string;
    y: number;
    words: Array<{ text: string; color: string }>;
  };
}

export interface SubtitleLayout {
  visible: boolean;
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: string;
  color: string;
  textShadow: string;
  outlineColor: string;
  outlineThickness: number;
}

export interface BadgeLayout {
  visible: boolean;
  top: number;
  left: number;
  size: number;
  backgroundColor: string;
  opacity: number;
  svgPath: string;
  svgStroke?: string;
  svgStrokeWidth?: number;
  svgFill?: string;
  number: {
    fontSize: number;
    fontFamily: string;
    fontWeight: string;
    color: string;
    outlineColor: string;
    outlineThickness: number;
    textShadow: string;
  };
}

export interface RankingListLayout {
  visible: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
  opacity: number;
  items: Array<{
    rank: number;
    badge: BadgeLayout;
    subtitle: SubtitleLayout;
  }>;
}

export interface AnimationConfig {
  header: { duration: number; delay: number; easing: string };
  subtitle: { duration: number; delay: number; easing: string };
  badge: { duration: number; delay: number; easing: string };
  rankingList: { duration: number; delay: number; easing: string };
}

export interface TypographySpecs {
  headerFont: string;
  subtitleFont: string;
  badgeFont: string;
}

export interface ColorsMap {
  accent: string;
  background: string;
  shadow: string;
}

export interface SafeAreas {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface BoundingBoxes {
  header: Rect;
  subtitle: Rect;
  badge: Rect;
  rankingList: Rect;
}

export interface DebugInfo {
  templateName: string;
  resolvedScale: number;
  headerBaselines: number[];
  subtitleBaseline: number;
  numberAnchors: { x: number; y: number }[];
  badgeCenter: { x: number; y: number };
  cropRectangle: Rect;
  selectionRectangles: BoundingBoxes;
  safeMargins: { left: number; right: number; top: number; bottom: number };
}

export interface ResolvedLayout {
  header: HeaderLayout;
  subtitles: Record<string, SubtitleLayout>;
  badges: Record<string, BadgeLayout>;
  ranking: RankingListLayout;
  animations: AnimationConfig;
  typography: TypographySpecs;
  colors: ColorsMap;
  safeAreas: SafeAreas;
  boundingBoxes: BoundingBoxes;
  debug: DebugInfo;
}

export abstract class BaseTemplate {
  abstract getMetadata(): TemplateMetadata;
  abstract resolve(project: any, activeSlotId: string, scale: number): ResolvedLayout;
}
