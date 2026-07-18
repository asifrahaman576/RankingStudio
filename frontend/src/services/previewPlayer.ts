import { useProjectStore } from '../stores/projectStore';
import { usePreviewStore } from '../stores/previewStore';

const isDebug = import.meta.env.DEV;
function debugLog(...args: any[]) {
  if (isDebug) {
    console.log(...args);
  }
}

class PreviewPlayerService {
  private videoEl: HTMLVideoElement | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private timer: number | null = null;

  private getAudioEl(): HTMLAudioElement {
    if (!this.audioEl) {
      this.audioEl = new Audio();
    }
    return this.audioEl;
  }

  registerVideoElement(el: HTMLVideoElement | null) {
    this.videoEl = el;
    if (this.videoEl) {
      this.videoEl.addEventListener('timeupdate', this.handleTimeUpdate);
      this.videoEl.addEventListener('ended', this.handleVideoEnded);
      this.videoEl.addEventListener('error', this.handleVideoError);
    }
  }

  unregisterVideoElement() {
    if (this.videoEl) {
      this.videoEl.removeEventListener('timeupdate', this.handleTimeUpdate);
      this.videoEl.removeEventListener('ended', this.handleVideoEnded);
      this.videoEl.removeEventListener('error', this.handleVideoError);
    }
    this.videoEl = null;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
    }
    this.audioEl = null;
    this.stopTimer();
  }

  // ════════════════════════════════════════════════════════════════════
  // FIXED: play - ALWAYS plays in reverse order: 5→4→3→2→1
  // ════════════════════════════════════════════════════════════════════
  play() {
    if (!this.videoEl) {
      console.warn('PreviewPlayer: No video element registered');
      return;
    }

    const slots = useProjectStore.getState().content.slots;
    const playbackOrder = useProjectStore.getState().content.playbackOrder || ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];
    
    debugLog('▶️ PreviewPlayer: Playback order:', playbackOrder);
    
    // Find the first slot with an asset in playback order
    let targetSlotId: string | null = null;
    let targetSlot: any = null;
    
    for (const slotId of playbackOrder) {
      const slot = slots.find(s => s.id === slotId);
      if (slot && slot.assetId) {
        targetSlotId = slotId;
        targetSlot = slot;
        break;
      }
    }

    if (!targetSlotId) {
      const activeId = usePreviewStore.getState().activeSlotId;
      const activeSlot = slots.find(s => s.id === activeId);
      if (activeSlot && activeSlot.assetId) {
        targetSlotId = activeId;
        targetSlot = activeSlot;
      } else {
        console.warn('PreviewPlayer: No slots with assets found');
        this.pause();
        return;
      }
    }

    const rankNumber = targetSlotId.replace('slot-', '');
    debugLog(`[PreviewPlayer:play] activeSlotId=${targetSlotId}, currentPlaybackIndex=${playbackOrder.indexOf(targetSlotId)}, rank=${rankNumber}`);

    usePreviewStore.getState().setActiveSlotId(targetSlotId);

    const video = this.videoEl;
    if (video) {
      const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
      const videoSrc = `${API_BASE_URL}/api/preview/videos/${targetSlot.assetId}`;
      
      if (video.src !== videoSrc) {
        video.src = videoSrc;
        video.load();
      }
      
      video.currentTime = targetSlot.trim.startTime;
      video.volume = (targetSlot.originalVideoVolume !== undefined ? targetSlot.originalVideoVolume : 100) / 100.0;
      usePreviewStore.getState().setCurrentTime(targetSlot.trim.startTime);

      video.play()
        .then(() => {
          usePreviewStore.getState().setPlaying(true);
          this.startTimer();
          
          if (targetSlot && targetSlot.narrationStatus === 'Generated') {
            const audio = this.getAudioEl();
            const projectUuid = useProjectStore.getState().uuid;
            const version = targetSlot.voiceUpdatedAt ?? 0;
            const audioSrc = `${API_BASE_URL}/api/projects/${projectUuid}/slots/${targetSlot.id}/audio?v=${version}`;
            // Always update src and reload — voiceUpdatedAt is unique per generation
            // (voice.wav mtime from the backend) and busts both memory and disk cache.
            audio.src = audioSrc;
            audio.load();
            audio.volume = (targetSlot.narrationVolume !== undefined ? targetSlot.narrationVolume : 70) / 100.0;
            audio.currentTime = Math.max(0, video.currentTime - targetSlot.trim.startTime);
            audio.play().catch(console.error);
          }
        })
        .catch((err) => {
          console.error('PreviewPlayer: Play failed', err);
          this.next();
        });
    }
  }

  pause() {
    if (this.videoEl) {
      this.videoEl.pause();
      usePreviewStore.getState().setPlaying(false);
      this.stopTimer();
    }
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  togglePlay() {
    const isPlaying = usePreviewStore.getState().isPlaying;
    if (isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  seek(time: number) {
    if (this.videoEl) {
      this.videoEl.currentTime = time;
      usePreviewStore.getState().setCurrentTime(time);
    }
    const slots = useProjectStore.getState().content.slots;
    const activeId = usePreviewStore.getState().activeSlotId;
    const slot = slots.find(s => s.id === activeId);
    if (slot && this.audioEl) {
      this.audioEl.currentTime = Math.max(0, time - slot.trim.startTime);
    }
  }

  getCurrentTime(): number {
    return this.videoEl?.currentTime ?? 0;
  }

  // ════════════════════════════════════════════════════════════════════
  // FIXED: selectSlot - Uses reverse order
  // ════════════════════════════════════════════════════════════════════
  selectSlot(slotId: string, autoPlay: boolean = false) {
    const slots = useProjectStore.getState().content.slots;
    const playbackOrder = useProjectStore.getState().content.playbackOrder || ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];
    
    debugLog(`🎯 PreviewPlayer: selectSlot ${slotId}, autoPlay: ${autoPlay}`);
    
    let slot = slots.find(s => s.id === slotId);
    
    if (!slot || !slot.assetId) {
      for (const id of playbackOrder) {
        const nextSlot = slots.find(s => s.id === id);
        if (nextSlot && nextSlot.assetId) {
          slot = nextSlot;
          slotId = id;
          break;
        }
      }
      if (!slot || !slot.assetId) {
        console.warn('PreviewPlayer: No slots with assets found');
        if (this.videoEl) {
          this.videoEl.removeAttribute('src');
          this.videoEl.load();
        }
        if (this.audioEl) {
          this.audioEl.pause();
          this.audioEl.removeAttribute('src');
          this.audioEl.load();
        }
        usePreviewStore.getState().setCurrentTime(0);
        return;
      }
    }

    if (!autoPlay) {
      this.pause();
    }

    usePreviewStore.getState().setActiveSlotId(slotId);

    const video = this.videoEl;
    if (video) {
      const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
      const videoSrc = `${API_BASE_URL}/api/preview/videos/${slot.assetId}`;
      
      if (video.src !== videoSrc) {
        video.src = videoSrc;
        video.load();
      }
      
      video.currentTime = slot.trim.startTime;
      video.volume = (slot.originalVideoVolume !== undefined ? slot.originalVideoVolume : 100) / 100.0;
      usePreviewStore.getState().setCurrentTime(slot.trim.startTime);

      const projectUuid = useProjectStore.getState().uuid;
      const audio = this.getAudioEl();
      if (slot.narrationStatus === 'Generated') {
        const version = slot.voiceUpdatedAt ?? 0;
        const audioSrc = `${API_BASE_URL}/api/projects/${projectUuid}/slots/${slotId}/audio?v=${version}`;
        // Always update src and reload — voiceUpdatedAt is unique per generation.
        audio.src = audioSrc;
        audio.load();
        audio.volume = (slot.narrationVolume !== undefined ? slot.narrationVolume : 70) / 100.0;
        audio.currentTime = 0;
      } else {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }

      if (autoPlay) {
        video.play()
          .then(() => {
            usePreviewStore.getState().setPlaying(true);
            this.startTimer();
            if (slot.narrationStatus === 'Generated') {
              audio.play().catch(console.error);
            }
          })
          .catch(console.error);
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════
  // FIXED: next - Goes to next in reverse order: 5→4→3→2→1
  // ════════════════════════════════════════════════════════════════════
  next() {
    const slots = useProjectStore.getState().content.slots;
    const playbackOrder = useProjectStore.getState().content.playbackOrder || ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];
    const activeId = usePreviewStore.getState().activeSlotId;
    const wasPlaying = usePreviewStore.getState().isPlaying;
    
    let currentIndex = playbackOrder.indexOf(activeId);
    if (currentIndex === -1) {
      currentIndex = -1;
    }
    
    let nextIndex = currentIndex + 1;
    let nextSlotId: string | null = null;
    
    while (nextIndex < playbackOrder.length) {
      const slotId = playbackOrder[nextIndex];
      const slot = slots.find((s) => s.id === slotId);
      if (slot && slot.assetId) {
        nextSlotId = slotId;
        break;
      }
      nextIndex++;
    }
    
    if (nextSlotId) {
      debugLog(`[PreviewPlayer:next] transition activeSlotId=${activeId}, currentPlaybackIndex=${currentIndex}, nextPlaybackIndex=${nextIndex}, nextSlotId=${nextSlotId}`);
      this.selectSlot(nextSlotId, wasPlaying);
      return;
    }
    
    // Loop back to start
    for (let i = 0; i < playbackOrder.length; i++) {
      const slotId = playbackOrder[i];
      const slot = slots.find((s) => s.id === slotId);
      if (slot && slot.assetId) {
        debugLog(`[PreviewPlayer:next] loop activeSlotId=${activeId}, currentPlaybackIndex=${currentIndex}, nextPlaybackIndex=${i}, nextSlotId=${slotId}`);
        this.selectSlot(slotId, wasPlaying);
        return;
      }
    }
    
    console.warn('[PreviewPlayer:next] No slots with assets to transition to');
    this.pause();
    usePreviewStore.getState().resetPreview();
  }

  private handleTimeUpdate = () => {
    if (!this.videoEl) return;
    const slots = useProjectStore.getState().content.slots;
    const activeId = usePreviewStore.getState().activeSlotId;
    const slot = slots.find(s => s.id === activeId);
    if (!slot) return;

    const currentTime = this.videoEl.currentTime;
    usePreviewStore.getState().setCurrentTime(currentTime);

    if (currentTime >= slot.trim.endTime) {
      this.next();
    }
  };

  private handleVideoEnded = () => {
    debugLog('📹 PreviewPlayer: Video ended');
    this.next();
  };

  private handleVideoError = (event: Event) => {
    console.error('⚠️ PreviewPlayer: Video error', event);
    this.next();
  };

  private startTimer() {
    this.stopTimer();
    this.timer = window.setInterval(() => {
      this.handleTimeUpdate();
    }, 100);
  }

  private stopTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  syncWithPlaybackOrder() {
    const slots = useProjectStore.getState().content.slots;
    const activeId = usePreviewStore.getState().activeSlotId;
    const playbackOrder = useProjectStore.getState().content.playbackOrder || ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1'];
    
    const isValid = activeId && playbackOrder.includes(activeId);
    const slot = slots.find(s => s.id === activeId);
    const hasAsset = slot && slot.assetId;
    
    if (!isValid || !hasAsset) {
      for (const slotId of playbackOrder) {
        const s = slots.find(s => s.id === slotId);
        if (s && s.assetId) {
          this.selectSlot(slotId, false);
          return;
        }
      }
    }
  }
}

export const previewPlayer = new PreviewPlayerService();
