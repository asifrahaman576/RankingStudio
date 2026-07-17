import type { ClipSlot, ProjectContent } from '../stores/editorSlice';

const VALID_SLOT_IDS = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];
const DEFAULT_PLAYBACK_ORDER = ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];

/**
 * Validates whether the playback order structure is valid:
 * Must be a list of length 5 containing exactly slot-1 to slot-5 without duplicates.
 */
export function validatePlaybackOrder(playbackOrder: any): boolean {
  if (!Array.isArray(playbackOrder) || playbackOrder.length !== 5) {
    return false;
  }
  const uniqueIds = new Set(playbackOrder);
  if (uniqueIds.size !== 5) {
    return false;
  }
  return playbackOrder.every((id) => VALID_SLOT_IDS.includes(id));
}

/**
 * Validates whether the slots array structure is valid:
 * Must contain exactly 5 slots in numerical order slot-1 to slot-5.
 */
export function validateSlotsStructure(slots: any[]): boolean {
  if (!Array.isArray(slots) || slots.length !== 5) {
    return false;
  }
  return slots.every((slot, idx) => slot && slot.id === `slot-${idx + 1}`);
}

/**
 * Repairs a playbackOrder array if it is invalid, incomplete, or malformed.
 */
export function repairPlaybackOrder(playbackOrder: any): string[] {
  if (!Array.isArray(playbackOrder)) {
    return [...DEFAULT_PLAYBACK_ORDER];
  }

  // Filter only valid slot IDs and remove duplicates
  const order: string[] = [];
  for (const id of playbackOrder) {
    if (VALID_SLOT_IDS.includes(id) && !order.includes(id)) {
      order.push(id);
    }
  }

  // If we have all 5 valid slots, return it
  if (order.length === 5) {
    return order;
  }

  // Otherwise, fallback entirely to default
  return [...DEFAULT_PLAYBACK_ORDER];
}

/**
 * Normalizes slots array. Guarantees exactly 5 elements matching slot-1 to slot-5.
 */
export function normalizeSlots(slots: any[]): ClipSlot[] {
  const currentSlots = Array.isArray(slots) ? slots : [];
  const slotsMap = new Map<string, any>();
  for (const s of currentSlots) {
    if (s && s.id) {
      slotsMap.set(s.id, s);
    }
  }

  return VALID_SLOT_IDS.map((id, index) => {
    const existing = slotsMap.get(id);
    if (existing) {
      return {
        ...existing,
        id // enforce correct id
      };
    }

    // Return a default slot object if missing
    return {
      id,
      assetId: '',
      assetUrl: '',
      localPath: '',
      rankBadge: `default/${index + 1}.svg`,
      subtitle: '',
      trim: { startTime: 0, endTime: 6 },
      crop: {
        mode: 'center' as const,
        xOffset: 0,
        yOffset: 0,
        zoom: 1,
        manualCrop: {
          centerX: 0.5,
          centerY: 0.5,
          zoom: 1,
          rotation: 0,
          flipHorizontal: false,
          flipVertical: false
        }
      },
      volume: 1.0,
      rankEmoji: '',
      rankText: '',
      rankTitle: '',
      narrationText: ''
    };
  });
}

/**
 * Perform a full project validation and migration/normalization.
 * Separates concerns: Migration -> Validation -> Normalization.
 */
export function migrateAndNormalizeProject(rawContent: any): ProjectContent {
  if (!rawContent || typeof rawContent !== 'object') {
    throw new Error('Project validator: content is empty or invalid.');
  }

  // 1. Normalize/migrate slots structure
  const rawSlots = rawContent.slots || [];
  const normalizedSlots = normalizeSlots(rawSlots);

  // 2. Validate/repair playbackOrder
  const rawOrder = rawContent.playbackOrder;
  const repairedOrder = repairPlaybackOrder(rawOrder);

  // Return correctly typed, fully validated, normalized content
  return {
    ...rawContent,
    slots: normalizedSlots,
    playbackOrder: repairedOrder
  } as ProjectContent;
}
