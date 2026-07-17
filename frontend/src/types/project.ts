export interface ProjectSchema {
  version: number;
}

export interface ProjectMetadata {
  uuid: string;
  name: string;
  folder: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: number;
}

export interface RenderHistory {
  id: string;
  projectId: string;
  status: 'pending' | 'rendering' | 'completed' | 'failed';
  progress: number;
  outputPath?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface AssetCache {
  id: string;
  sourceUrl: string;
  hash: string;
  localPath: string;
  fileSize?: number;
  mimeType?: string;
  createdAt: string;
  duration?: number;
  width?: number;
  height?: number;
  fps?: number;
  videoCodec?: string;
  audioCodec?: string;
}

export interface ComponentHealth {
  status: 'ok' | 'error';
  details: string;
  directories?: Record<string, 'ok' | 'missing'>;
}

export interface SystemHealthReport {
  status: 'healthy' | 'unhealthy';
  components: {
    ffmpeg: ComponentHealth;
    ytDlp: ComponentHealth;
    sqlite: ComponentHealth;
    logger: ComponentHealth;
    directories: ComponentHealth;
  };
}
