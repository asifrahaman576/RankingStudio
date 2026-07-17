import React, { useState, useEffect, useCallback } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  defaultDropAnimationSideEffects,
  MeasuringStrategy
} from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useProjectStore } from '../../stores/projectStore';
import type { ClipSlot } from '../../stores/projectStore';
import { useUiStore } from '../../stores/uiStore';
import { previewPlayer } from '../../services/previewPlayer';
import { pollingService } from '../../services/pollingService';
import type { AssetCache } from '../../types/project';

interface SortableSlotProps {
  slot: ClipSlot;
  isSelected: boolean;
  onClick: () => void;
  assets: AssetCache[];
  isDragging?: boolean;
}

// ════════════════════════════════════════════════════════════════════
// FIXED: SortableSlot - Proper drag handling with stable keys
// ════════════════════════════════════════════════════════════════════
const SortableSlot: React.FC<SortableSlotProps> = ({ 
  slot, 
  isSelected, 
  onClick, 
  assets,
  isDragging: isDraggingProp 
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ 
    id: slot.id,
    disabled: false,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? 'none' : transition,
    opacity: isDragging || isDraggingProp ? 0.4 : 1,
    zIndex: isDragging || isDraggingProp ? 999 : 'auto',
    position: 'relative' as const,
    touchAction: 'none' as const,
  };

  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
  const rankNum = slot.id.split('-')[1];
  const visualBadge = `default/${rankNum}.svg`;
  const badgeUrl = `${API_BASE_URL}/assets/badges/${visualBadge}`;

  const assetMeta = assets.find((a) => a.id === slot.assetId || a.hash === slot.assetId);
  const filename = assetMeta 
    ? assetMeta.localPath.split('/').pop() || assetMeta.localPath.split('\\').pop() || ''
    : '';
  const readableTitle = filename.length > 22
    ? filename.substring(0, 12) + '...' + filename.substring(filename.length - 8)
    : filename;

  const subtitle = slot.rankText || slot.subtitle;

  return (
    <div
      ref={setNodeRef}
      onClick={onClick}
      style={style}
      className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition select-none ${
        isSelected
          ? 'bg-brand-950/10 border-brand-850'
          : 'bg-gray-900/40 border-gray-900 hover:border-gray-800'
      } ${isDragging || isDraggingProp ? 'shadow-2xl shadow-brand-500/20 ring-2 ring-brand-500' : ''}`}
    >
      <div className="flex items-center space-x-2.5 min-w-0">
        {/* Drag Handle */}
        <div
          {...attributes}
          {...listeners}
          className="p-2 cursor-grab active:cursor-grabbing text-gray-650 hover:text-gray-300 hover:bg-gray-800/50 rounded transition-colors touch-none flex-shrink-0"
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          style={{ touchAction: 'none' }}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 8h16M4 16h16" />
          </svg>
        </div>

        {/* Badge Indicator Thumbnail */}
        <div className="w-8 h-8 rounded bg-gray-950 border border-gray-900 overflow-hidden flex items-center justify-center p-0.5 flex-shrink-0">
          {badgeUrl ? (
            <img src={badgeUrl} alt="Rank badge" className="w-full h-full object-contain" />
          ) : (
            <span className="text-[9px] text-gray-700">#</span>
          )}
        </div>

        {/* Details text */}
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center space-x-1.5">
            <span className="text-xs font-semibold text-gray-200">
              Rank #{rankNum}
            </span>
            {slot.assetId && readableTitle && (
              <span className="text-[8px] bg-brand-950/20 text-brand-400 px-1.5 py-0.5 border border-brand-900 rounded font-mono truncate max-w-[120px]" title={filename}>
                {readableTitle}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-[10px] text-gray-500 truncate max-w-[150px]">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="text-[10px] font-mono text-gray-400 flex items-center space-x-2 flex-shrink-0">
        <span>{slot.assetId ? `${(slot.trim.endTime - slot.trim.startTime).toFixed(1)}s` : 'Empty'}</span>
      </div>
    </div>
  );
};

export const PlaybackEditor: React.FC = () => {
  const selectedSlotId = useUiStore((state) => state.selectedSlotId);
  const setSelectedSlotId = useUiStore((state) => state.setSelectedSlotId);

  const slots = useProjectStore((state) => state.content.slots);
  const playbackOrder = useProjectStore((state) => state.content.playbackOrder || ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1']);
  const shuffleSlots = useProjectStore((state) => state.shuffleSlots);
  const reorderSlots = useProjectStore((state) => state.reorderSlots);

  const [assets, setAssets] = useState<AssetCache[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [localOrder, setLocalOrder] = useState<string[]>(playbackOrder);

  useEffect(() => {
    return pollingService.subscribeAssets(setAssets);
  }, []);

  // Sync local order with playbackOrder when it changes externally
  useEffect(() => {
    setLocalOrder(playbackOrder);
  }, [playbackOrder]);

  // ════════════════════════════════════════════════════════════════════
  // FIXED: Sensors with better configuration
  // ════════════════════════════════════════════════════════════════════
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    setActiveId(active.id as string);
  };

  // ════════════════════════════════════════════════════════════════════
  // FIXED: handleDragEnd - Properly reorder using arrayMove
  // ════════════════════════════════════════════════════════════════════
  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over || active.id === over.id) {
      return;
    }

    const oldIndex = localOrder.indexOf(active.id as string);
    const newIndex = localOrder.indexOf(over.id as string);

    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    // Use arrayMove for clean reordering
    const newOrder = arrayMove(localOrder, oldIndex, newIndex);

    // Update local state immediately for smooth UI
    setLocalOrder(newOrder);

    // Ensure ALL 5 slot IDs are in the order
    const allSlotIds = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];
    const completeOrder: string[] = [];
    
    for (const id of newOrder) {
      if (allSlotIds.includes(id) && !completeOrder.includes(id)) {
        completeOrder.push(id);
      }
    }
    
    for (const id of allSlotIds) {
      if (!completeOrder.includes(id)) {
        completeOrder.push(id);
      }
    }

    // Update store with complete order
    reorderSlots(completeOrder);

    // Update selected slot to the first one in the new order
    const defaultSlotId = completeOrder[0] || 'slot-5';
    setSelectedSlotId(defaultSlotId);
    
    // ════════════════════════════════════════════════════════════════════
    // FIXED: Force preview player to update with new order
    // ════════════════════════════════════════════════════════════════════
    // Find the first slot with an asset in the new order
    const updatedSlots = useProjectStore.getState().content.slots;
    let firstAssetSlotId = defaultSlotId;
    for (const id of completeOrder) {
      const slot = updatedSlots.find(s => s.id === id);
      if (slot && slot.assetId) {
        firstAssetSlotId = id;
        break;
      }
    }
    previewPlayer.selectSlot(firstAssetSlotId);
    // ════════════════════════════════════════════════════════════════════
  }, [localOrder, reorderSlots, setSelectedSlotId]);
  // ════════════════════════════════════════════════════════════════════

  const handleShuffle = () => {
    shuffleSlots();
    const currentOrder = useProjectStore.getState().content.playbackOrder || [];
    setLocalOrder(currentOrder);
    const defaultSlotId = currentOrder[0] || 'slot-5';
    setSelectedSlotId(defaultSlotId);
    
    // Force preview to update
    const updatedSlots = useProjectStore.getState().content.slots;
    let firstAssetSlotId = defaultSlotId;
    for (const id of currentOrder) {
      const slot = updatedSlots.find(s => s.id === id);
      if (slot && slot.assetId) {
        firstAssetSlotId = id;
        break;
      }
    }
    previewPlayer.selectSlot(firstAssetSlotId);
  };

  const handleSelectSlot = (id: string) => {
    setSelectedSlotId(id);
    previewPlayer.selectSlot(id);
  };

  const activeSlot = activeId ? slots.find((s) => s.id === activeId) : null;

  return (
    <div className="space-y-4 p-4 rounded-xl border border-gray-900 bg-gray-955/40">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-gray-200">Clip Playback Order</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">Drag handles to rearrange playback. Shuffle swaps clips.</p>
        </div>
        <button
          type="button"
          onClick={handleShuffle}
          className="text-[10px] font-bold uppercase tracking-wider text-brand-400 bg-brand-950/20 border border-brand-850 hover:bg-brand-950/40 px-3 py-1.5 rounded-lg transition"
        >
          Shuffle Clips
        </button>
      </div>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* FIXED: DndContext with proper measuring */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        measuring={{
          droppable: {
            strategy: MeasuringStrategy.Always,
          },
        }}
      >
        <SortableContext
          items={localOrder}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2">
            {(() => {
              const slotsMap = new Map(slots.map((s) => [s.id, s]));
              return localOrder.map((id) => {
                const slot = slotsMap.get(id);
                if (!slot) return null;
                return (
                  <SortableSlot
                    key={slot.id}
                    slot={slot}
                    isSelected={selectedSlotId === slot.id}
                    onClick={() => handleSelectSlot(slot.id)}
                    assets={assets}
                    isDragging={activeId === slot.id}
                  />
                );
              });
            })()}
          </div>
        </SortableContext>
        
        {/* DragOverlay - shows ghost while dragging */}
        <DragOverlay
          dropAnimation={{
            sideEffects: defaultDropAnimationSideEffects({
              styles: {
                active: {
                  opacity: '0.4',
                },
              },
            }),
          }}
        >
          {activeSlot ? (
            <div className="flex items-center justify-between p-2.5 rounded-xl border-2 border-brand-500 bg-gray-900/95 backdrop-blur-sm shadow-2xl shadow-brand-500/30 w-[calc(100%-32px)] min-w-[300px]">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="p-2 text-gray-300 flex-shrink-0">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 8h16M4 16h16" />
                  </svg>
                </div>
                <div className="w-8 h-8 rounded bg-gray-950 border border-gray-900 flex items-center justify-center p-0.5 flex-shrink-0">
                  <span className="text-xs font-bold text-brand-400">
                    #{activeSlot.id.split('-')[1]}
                  </span>
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center space-x-1.5">
                    <span className="text-xs font-semibold text-gray-200">
                      Rank #{activeSlot.id.split('-')[1]}
                    </span>
                    {activeSlot.assetId && (
                      <span className="text-[8px] bg-brand-950/20 text-brand-400 px-1.5 py-0.5 border border-brand-900 rounded font-mono truncate max-w-[120px]">
                        {activeSlot.assetId.substring(0, 8)}...
                      </span>
                    )}
                  </div>
                  {(activeSlot.rankText || activeSlot.subtitle) && (
                    <p className="text-[10px] text-gray-500 truncate max-w-[150px]">
                      {activeSlot.rankText || activeSlot.subtitle}
                    </p>
                  )}
                </div>
              </div>
              <div className="text-[10px] font-mono text-brand-400 flex-shrink-0 animate-pulse">
                Dragging...
              </div>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
};