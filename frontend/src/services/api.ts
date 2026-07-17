import type { SystemHealthReport, AssetCache } from '../types/project';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

export async function fetchHealthReport(): Promise<SystemHealthReport> {
  const response = await fetch(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(`Failed to fetch health report: ${response.statusText}`);
  }
  return response.json();
}

export async function fetchRootStatus(): Promise<{ appName: string; status: string; milestone: number }> {
  const response = await fetch(`${API_BASE_URL}/`);
  if (!response.ok) {
    throw new Error(`Failed to fetch root status: ${response.statusText}`);
  }
  return response.json();
}


// Milestone 2 API integrations

export interface StartDownloadsResponse {
  jobIds: string[];
}

export interface JobStatusResponse {
  status: 'QUEUED' | 'DOWNLOADING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  progress: number;
  message: string;
}

export async function postDownloads(urls: string[]): Promise<StartDownloadsResponse> {
  const response = await fetch(`${API_BASE_URL}/downloads`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ urls }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to submit downloads: ${response.statusText}`);
  }
  return response.json();
}

export async function getJobStatus(jobId: string): Promise<JobStatusResponse> {
  const response = await fetch(`${API_BASE_URL}/downloads/${jobId}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch job status: ${response.statusText}`);
  }
  return response.json();
}

export async function getAssets(): Promise<AssetCache[]> {
  const response = await fetch(`${API_BASE_URL}/assets`);
  if (!response.ok) {
    throw new Error(`Failed to fetch assets: ${response.statusText}`);
  }
  return response.json();
}


// Milestone 4 Render API integrations

export interface RenderJobStatus {
  status: 'QUEUED' | 'PREPARING' | 'RENDERING' | 'ENCODING' | 'FINALIZING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  progress: number;
  message: string;
  cancelRequested: boolean;
  elapsedSeconds?: number;
  remainingSeconds?: number;
  fps?: number;
  speed?: number;
  frame?: number;
  bitrate?: string;
  etaSeconds?: number;
  currentClipIndex?: number;
  totalClipCount?: number;
  currentStageIndex?: number;
  totalStages?: number;
}

export async function postRender(projectUuid: string): Promise<{ jobId: string }> {
  const response = await fetch(`${API_BASE_URL}/render`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uuid: projectUuid }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to start rendering: ${response.statusText}`);
  }
  return response.json();
}

export async function getRenderStatus(jobId: string): Promise<RenderJobStatus> {
  const response = await fetch(`${API_BASE_URL}/render/${jobId}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch render status: ${response.statusText}`);
  }
  return response.json();
}

export async function cancelRender(jobId: string): Promise<{ status: string; message: string }> {
  const response = await fetch(`${API_BASE_URL}/render/${jobId}/cancel`, {
    method: 'POST',
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to cancel render: ${response.statusText}`);
  }
  return response.json();
}

export async function getExports(): Promise<any[]> {
  const response = await fetch(`${API_BASE_URL}/exports`);
  if (!response.ok) {
    throw new Error(`Failed to fetch completed exports: ${response.statusText}`);
  }
  return response.json();
}

export async function listRenderJobs(): Promise<any[]> {
  const response = await fetch(`${API_BASE_URL}/render`);
  if (!response.ok) {
    throw new Error(`Failed to fetch render jobs history: ${response.statusText}`);
  }
  return response.json();
}
