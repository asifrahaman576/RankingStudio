import { BaseTemplate } from './BaseTemplate';
import type { ResolvedLayout, TemplateMetadata, SubtitleLayout, BadgeLayout } from './BaseTemplate';

// ─── Classic Template ────────────────────────────────────────────────────────
// Canvas: 1080 × 1920 px  |  Rank count: 5
// ─────────────────────────────────────────────────────────────────────────────

const HEADER_HEIGHT        = 160;
const HEADER_LINE1_Y       = 108;
const HEADER_LINE2_Y       = 210;
const HEADER_FONT_SIZE     = 96;

const RANK_START_X         = 30;
const RANK_START_Y         = 454;
const RANK_SPACING         = 163;
const RANK_COUNT           = 5;

const NUMBER_FONT_SIZE     = 120;
const NUMBER_OUTLINE       = 6;
const NUMBER_SHADOW        = '4px 4px 0px rgba(0,0,0,0.9)';

const SUBTITLE_OFFSET_X    = 160;
const SUBTITLE_FONT_SIZE   = 48;

const SAFE_TOP             = 40;
const SAFE_BOTTOM          = 40;
const SAFE_LEFT            = 30;
const SAFE_RIGHT           = 30;

export class ClassicTemplate extends BaseTemplate {
  getMetadata(): TemplateMetadata {
    return {
      id: 'CLASSIC',
      displayName: 'Classic Rankings',
      description: 'Bold Anton numbers, solid black header bar, 5-rank fixed stack',
      previewThumbnail: '/templates/classic.png',
      defaultAccent: '#FFD700',
      version: '2.0',
      author: 'RankingStudio Team',
      aspectRatio: '9:16',
      supportsRankingCount: RANK_COUNT,
      supportsAnimations: true,
      minCanvasSize: { w: 1080, h: 1920 },
      maxCanvasSize: { w: 1080, h: 1920 }
    };
  }

  resolve(project: any, activeSlotId: string, scale: number): ResolvedLayout {
    const slotsMap = new Map<string, any>((project.slots || []).map((s: any) => [s.id, s]));
    const slotsOrder = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];
    const slots = slotsOrder.map(id => slotsMap.get(id)).filter(Boolean);

    const activeSlotIdx = slotsOrder.indexOf(activeSlotId);
    const activeIdx = activeSlotIdx === -1 ? 0 : activeSlotIdx;

    const playbackOrder = project.playbackOrder || ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];

    const accentColor: string = project.accentColor || '#FFD700';
    const headerData = project.header || {};
    const subtitleDefaults = project.subtitleDefaults || {};

    const titleLine1: string   = headerData.titleLine1 ?? `TOP ${RANK_COUNT}`;
    const highlightWord: string = headerData.highlightWord ?? 'SELECTIONS';
    const endingWord: string   = headerData.endingWord ?? 'VIDEOS';
    const rankAppearance = project.rankAppearance || {};

    const listVisible = true;
    // ════════════════════════════════════════════════════════════════════
    // FIXED: showShape now respects rankAppearance.visible
    // ════════════════════════════════════════════════════════════════════
    const showShape = rankAppearance.visible !== false;
    // ════════════════════════════════════════════════════════════════════
    const badgeStyle = rankAppearance.badgeStyle || 'default';

    const hasTwoLines = (highlightWord.trim().length > 0 || endingWord.trim().length > 0);
    const headerBarHeight = hasTwoLines ? HEADER_LINE2_Y + 50 : HEADER_HEIGHT;

    const subtitles: Record<string, SubtitleLayout> = {};
    const badges: Record<string, BadgeLayout> = {};

    slots.forEach((slot: any, idx: number) => {
      const isActive = slot.id === activeSlotId;

      let numberColor = '#FFFFFF';
      if (idx === 1) {
        numberColor = '#FFFF00';
      } else if (idx === 2) {
        numberColor = '#FF9000';
      }

      const numberCenterY = RANK_START_Y + idx * RANK_SPACING;

      let svgPath = '';
      let svgFill = 'none';
      let svgStroke = 'none';
      let svgStrokeWidth = 0;
      let finalNumColor = numberColor;

      // ════════════════════════════════════════════════════════════════════
      // FIXED: now properly handles showShape
      // ════════════════════════════════════════════════════════════════════
      if (showShape) {
        if (badgeStyle === 'minimal') {
          svgPath = 'M 50,50 m -43,0 a 43,43 0 1,0 86,0 a 43,43 0 1,0 -86,0';
          svgFill = 'none';
          svgStroke = isActive ? accentColor : '#FFFFFF';
          svgStrokeWidth = 5;
          finalNumColor = numberColor;
        } else if (badgeStyle === 'star') {
          svgPath = 'M 50 5 L 63 35 L 95 38 L 71 58 L 78 90 L 50 73 L 22 90 L 29 58 L 5 38 L 37 35 Z';
          svgFill = isActive ? accentColor : '#111827';
          svgStroke = '#FFFFFF';
          svgStrokeWidth = 3;
          finalNumColor = isActive ? '#000000' : '#FFFFFF';
        } else {
          svgPath = 'M 50,50 m -45,0 a 45,45 0 1,0 90,0 a 45,45 0 1,0 -90,0';
          svgFill = isActive ? accentColor : '#111827';
          svgStroke = '#FFFFFF';
          svgStrokeWidth = 3;
          finalNumColor = isActive ? '#000000' : '#FFFFFF';
        }
      }
      // ════════════════════════════════════════════════════════════════════

      badges[slot.id] = {
        visible: true,
        top:  Math.round((numberCenterY - NUMBER_FONT_SIZE / 2) * scale),
        left: Math.round(RANK_START_X * scale),
        size: Math.round(NUMBER_FONT_SIZE * scale),
        backgroundColor: 'transparent',
        opacity: 1.0,
        svgPath,
        svgFill,
        svgStroke,
        svgStrokeWidth,
        number: {
          fontSize:         Math.round(NUMBER_FONT_SIZE * scale),
          fontFamily:       'Anton',
          fontWeight:       '700',
          color:            finalNumColor,
          outlineColor:     '#000000',
          outlineThickness: Math.round(NUMBER_OUTLINE * scale),
          textShadow:       NUMBER_SHADOW
        }
      };

      const activeOrderIdx = playbackOrder.indexOf(activeSlotId);
      const slotOrderIdx = playbackOrder.indexOf(slot.id);
      const isSubtitleVisible = activeOrderIdx === -1 || slotOrderIdx === -1 || slotOrderIdx <= activeOrderIdx;

      subtitles[slot.id] = {
        visible:          isSubtitleVisible && (subtitleDefaults.visible !== false) && !!(slot.rankText || slot.subtitle),
        x:    Math.round((RANK_START_X + SUBTITLE_OFFSET_X) * scale),
        y:    Math.round(numberCenterY * scale),
        fontSize:         Math.round(SUBTITLE_FONT_SIZE * scale),
        fontFamily:       'Montserrat',
        fontWeight:       '700',
        color:            '#FFFFFF',
        textShadow:       '2px 2px 4px rgba(0, 0, 0, 0.8)',
        outlineColor:     '#000000',
        outlineThickness: Math.round(6 * scale)
      };
    });

    const items = slots.map((slot: any, idx: number) => ({
      rank: idx + 1,
      badge: badges[slot.id],
      subtitle: subtitles[slot.id]
    }));

    const rankingContainerTop  = RANK_START_Y - NUMBER_FONT_SIZE / 2;
    const rankingContainerH    = RANK_SPACING * (slots.length - 1) + NUMBER_FONT_SIZE;

    const boundingBoxes = {
      header:      { x: 0, y: 0, w: 1080, h: headerBarHeight },
      subtitle:    { x: RANK_START_X + SUBTITLE_OFFSET_X, y: RANK_START_Y + activeIdx * RANK_SPACING - SUBTITLE_FONT_SIZE / 2, w: 720, h: SUBTITLE_FONT_SIZE + 8 },
      badge:       { x: RANK_START_X, y: rankingContainerTop, w: NUMBER_FONT_SIZE, h: NUMBER_FONT_SIZE },
      rankingList: { x: RANK_START_X, y: rankingContainerTop, w: 1020, h: rankingContainerH }
    };

    return {
      header: {
        visible: true,
        bgHeight: Math.round(headerBarHeight * scale),
        bgColor: '#000000',
        line1: {
          text:       titleLine1,
          fontSize:   Math.round(HEADER_FONT_SIZE * scale),
          fontFamily: 'Anton',
          fontWeight: '700',
          color:      '#FFFFFF',
          textShadow: `${Math.round(3 * scale)}px ${Math.round(3 * scale)}px 0px #000000`,
          y:          Math.round(HEADER_LINE1_Y * scale)
        },
        line2: {
          text:       `${highlightWord} ${endingWord}`,
          fontSize:   Math.round(HEADER_FONT_SIZE * scale),
          fontFamily: 'Anton',
          fontWeight: '700',
          textShadow: `${Math.round(3 * scale)}px ${Math.round(3 * scale)}px 0px #000000`,
          y:          Math.round(HEADER_LINE2_Y * scale),
          words: [
            { text: highlightWord, color: '#00FF00' },
            { text: endingWord,    color: '#FFFFFF'   }
          ]
        }
      },
      subtitles,
      badges,
      ranking: {
        visible: listVisible,
        left:    Math.round(RANK_START_X * scale),
        top:     Math.round(rankingContainerTop * scale),
        width:   Math.round(1020 * scale),
        height:  Math.round(rankingContainerH * scale),
        opacity: 1.0,
        items
      },
      animations: {
        header:      { duration: 0.5, delay: 0,    easing: 'ease-out' },
        subtitle:    { duration: 0.3, delay: 0.1,  easing: 'ease-out' },
        badge:       { duration: 0.4, delay: 0.05, easing: 'ease-out' },
        rankingList: { duration: 0.6, delay: 0.2,  easing: 'ease-out' }
      },
      typography: {
        headerFont:   'Anton',
        subtitleFont: 'Anton',
        badgeFont:    'Anton'
      },
      colors: {
        accent:     accentColor,
        background: '#000000',
        shadow:     '#000000'
      },
      safeAreas: {
        top:    Math.round(SAFE_TOP    * scale),
        bottom: Math.round(SAFE_BOTTOM * scale),
        left:   Math.round(SAFE_LEFT   * scale),
        right:  Math.round(SAFE_RIGHT  * scale)
      },
      boundingBoxes,
      debug: {
        templateName:    'Classic Rankings v2',
        resolvedScale:   scale,
        headerBaselines: [HEADER_LINE1_Y, HEADER_LINE2_Y],
        subtitleBaseline: RANK_START_Y + activeIdx * RANK_SPACING,
        numberAnchors:   slots.map((_: any, idx: number) => ({
          x: RANK_START_X,
          y: RANK_START_Y + idx * RANK_SPACING
        })),
        badgeCenter:     { x: RANK_START_X, y: RANK_START_Y },
        cropRectangle:   { x: 0, y: 0, w: 1080, h: 1920 },
        selectionRectangles: boundingBoxes,
        safeMargins:     { left: SAFE_LEFT, right: SAFE_RIGHT, top: SAFE_TOP, bottom: SAFE_BOTTOM }
      }
    };
  }
}