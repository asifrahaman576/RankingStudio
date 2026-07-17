import { BasePollingService } from './basePollingService';
import { getJobStatus } from './api';
import type { JobStatusResponse } from './api';
import { DOWNLOAD_POLL_INTERVAL } from '../constants/download';
import { assetsPollingService } from './assetsPolling';

export interface ActiveJob {
  id: string;
  url: string;
  status: JobStatusResponse['status'] | 'UNKNOWN';
  progress: number;
  message: string;
}

type JobsState = ActiveJob[];

export class DownloadPollingService extends BasePollingService<JobsState> {
  private activeJobs: ActiveJob[] = [];
  private onFinishedCallback?: () => void;

  /** Re-export subscribe with a narrower initial-value call. */
  subscribeJobs(listener: (jobs: ActiveJob[]) => void): () => void {
    const unsub = this.subscribe(listener);
    listener([...this.activeJobs]); // immediate call with current state
    return unsub;
  }

  startJobsPolling(jobs: ActiveJob[], onFinished?: () => void): void {
    this.activeJobs = jobs;
    this.onFinishedCallback = onFinished;
    this.emit([...this.activeJobs]);
    if (this.isPolling) return;
    this.startTimer(DOWNLOAD_POLL_INTERVAL, () => this._tick());
  }

  stopJobsPolling(): void {
    this.stopTimer();
  }

  private async _tick(): Promise<void> {
    const unfinished = this.activeJobs.some(
      (j) => j.status !== 'COMPLETED' && j.status !== 'FAILED'
    );

    if (!unfinished) {
      this.stopJobsPolling();
      if (this.onFinishedCallback) this.onFinishedCallback();
      return;
    }

    const updated = await Promise.all(
      this.activeJobs.map(async (job) => {
        if (job.status === 'COMPLETED' || job.status === 'FAILED') return job;
        try {
          const report = await getJobStatus(job.id);
          return { ...job, status: report.status, progress: report.progress, message: report.message };
        } catch (err) {
          console.error(`DownloadPolling: Error polling job ${job.id}:`, err);
          return job;
        }
      })
    );

    const anyNewlyCompleted = updated.some(
      (job, idx) => job.status === 'COMPLETED' && this.activeJobs[idx].status !== 'COMPLETED'
    );

    this.activeJobs = updated;
    this.emit([...this.activeJobs]);

    if (anyNewlyCompleted) {
      assetsPollingService.refreshNow();
    }
  }

  get currentJobs(): ActiveJob[] {
    return [...this.activeJobs];
  }
}

export const downloadPollingService = new DownloadPollingService();
