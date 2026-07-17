import { BasePollingService } from './basePollingService';
import { getRenderStatus } from './api';
import type { RenderJobStatus } from './api';

const RENDER_POLL_INTERVAL = 1000;

export class RenderPollingService extends BasePollingService<RenderJobStatus | null> {
  private activeJobId: string | null = null;
  private activeStatus: RenderJobStatus | null = null;

  subscribeRender(listener: (status: RenderJobStatus | null) => void): () => void {
    const unsub = this.subscribe(listener);
    listener(this.activeStatus ? { ...this.activeStatus } : null);
    return unsub;
  }

  startRenderPolling(jobId: string, onFinished?: (finalStatus: RenderJobStatus) => void): void {
    this.activeJobId = jobId;
    this.activeStatus = {
      status: 'QUEUED',
      progress: 0.0,
      message: 'Submitting render job...',
      cancelRequested: false
    };
    this.emit({ ...this.activeStatus });

    if (this.isPolling) {
      this.stopTimer();
    }

    this.startTimer(RENDER_POLL_INTERVAL, async () => {
      if (!this.activeJobId) return;
      try {
        const report = await getRenderStatus(this.activeJobId);
        this.activeStatus = report;
        this.emit({ ...report });

        if (report.status === 'COMPLETED' || report.status === 'FAILED' || report.status === 'CANCELLED') {
          this.stopRenderPolling();
          if (onFinished) onFinished(report);
        }
      } catch (err) {
        console.error('RenderPolling: Error polling render status:', err);
      }
    });
  }

  stopRenderPolling(): void {
    this.stopTimer();
    this.activeJobId = null;
  }

  clearRenderState(): void {
    this.activeStatus = null;
    this.emit(null);
  }
}

export const renderPollingService = new RenderPollingService();
