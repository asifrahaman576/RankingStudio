import { BasePollingService } from './basePollingService';
import { getAssets } from './api';
import type { AssetCache } from '../types/project';

const ASSETS_POLL_INTERVAL = 5000;

export class AssetsPollingService extends BasePollingService<AssetCache[]> {
  subscribeAssets(listener: (assets: AssetCache[]) => void): () => void {
    return this.subscribe(listener);
  }

  startAssetsPolling(): void {
    this.refreshNow();
    this.startTimer(ASSETS_POLL_INTERVAL, () => this.refreshNow());
  }

  stopAssetsPolling(): void {
    this.stopTimer();
  }

  async refreshNow(): Promise<void> {
    try {
      const assets = await getAssets();
      this.emit(assets);
    } catch (err) {
      console.error('AssetsPolling: Failed to refresh assets:', err);
    }
  }
}

export const assetsPollingService = new AssetsPollingService();
