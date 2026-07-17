/**
 * PollingService facade — preserves the original public API surface.
 * Internally delegates to three focused sub-services:
 *   DownloadPollingService, AssetsPollingService, RenderPollingService.
 *
 * No component changes are required. All existing imports of 'pollingService'
 * and 'ActiveJob' from this module remain valid.
 */
import { downloadPollingService, DownloadPollingService } from './downloadPolling';
import { assetsPollingService, AssetsPollingService } from './assetsPolling';
import { renderPollingService, RenderPollingService } from './renderPolling';

// Re-export ActiveJob so existing imports stay valid
export type { ActiveJob } from './downloadPolling';
import type { ActiveJob } from './downloadPolling';
import type { AssetCache } from '../types/project';
import type { RenderJobStatus } from './api';

type JobsListener = (jobs: ActiveJob[]) => void;
type AssetsListener = (assets: AssetCache[]) => void;
type RenderListener = (status: RenderJobStatus | null) => void;

class PollingService {
  private readonly _download: DownloadPollingService;
  private readonly _assets: AssetsPollingService;
  private readonly _render: RenderPollingService;

  constructor(
    download: DownloadPollingService,
    assets: AssetsPollingService,
    render: RenderPollingService
  ) {
    this._download = download;
    this._assets = assets;
    this._render = render;
  }

  // ── Download Jobs ──────────────────────────────────────────────────────────

  subscribeJobs(listener: JobsListener): () => void {
    return this._download.subscribeJobs(listener);
  }

  startJobsPolling(jobs: ActiveJob[]): void {
    this._download.startJobsPolling(jobs, () => this.refreshAssetsNow());
  }

  stopJobsPolling(): void {
    this._download.stopJobsPolling();
  }

  // ── Assets ─────────────────────────────────────────────────────────────────

  subscribeAssets(listener: AssetsListener): () => void {
    return this._assets.subscribeAssets(listener);
  }

  startAssetsPolling(): void {
    this._assets.startAssetsPolling();
  }

  stopAssetsPolling(): void {
    this._assets.stopAssetsPolling();
  }

  async refreshAssetsNow(): Promise<void> {
    return this._assets.refreshNow();
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  subscribeRender(listener: RenderListener): () => void {
    return this._render.subscribeRender(listener);
  }

  startRenderPolling(jobId: string, onFinished?: (finalStatus: RenderJobStatus) => void): void {
    this._render.startRenderPolling(jobId, onFinished);
  }

  stopRenderPolling(): void {
    this._render.stopRenderPolling();
  }

  clearRenderState(): void {
    this._render.clearRenderState();
  }
}

export const pollingService = new PollingService(
  downloadPollingService,
  assetsPollingService,
  renderPollingService
);
