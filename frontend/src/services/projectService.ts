import { useProjectStore } from '../stores/projectStore';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

export interface ProjectMetadata {
  uuid: string;
  name: string;
  folder: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: number;
}

export interface SaveProjectPayload {
  uuid: string;
  name: string;
  folder: string;
  schemaVersion: number;
  content: import('../stores/editorSlice').ProjectContent;
}

export async function saveProjectToServer(project: SaveProjectPayload): Promise<{ status: string; uuid: string }> {
  const payload = {
    uuid: project.uuid,
    name: project.name,
    folder: project.folder,
    schemaVersion: project.schemaVersion || 1,
    content: project.content
  };
  const response = await fetch(`${API_BASE_URL}/projects/save`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to save project: ${response.statusText}`);
  }
  return response.json();
}

export async function loadProjectFromServer(uuid: string): Promise<any> {
  const response = await fetch(`${API_BASE_URL}/projects/${uuid}`);
  if (!response.ok) {
    throw new Error(`Failed to load project ${uuid}: ${response.statusText}`);
  }
  return response.json();
}

export async function fetchProjectsList(): Promise<ProjectMetadata[]> {
  const response = await fetch(`${API_BASE_URL}/projects`);
  if (!response.ok) {
    throw new Error(`Failed to fetch project listings: ${response.statusText}`);
  }
  return response.json();
}

export async function saveCurrentProject(): Promise<void> {
  const state = useProjectStore.getState();
  if (!state.uuid) return;
  
  await saveProjectToServer({
    uuid: state.uuid,
    name: state.name,
    folder: state.folder,
    schemaVersion: state.schemaVersion,
    content: state.content
  });
  
  useProjectStore.getState().setDirty(false);
}

export function initializeNewProject(): string {
  const newUuid = crypto.randomUUID();
  const folderName = `project_${newUuid.substring(0, 8)}`;
  useProjectStore.setState({
    uuid: newUuid,
    name: 'My Ranking Video',
    folder: folderName,
    isDirty: true
  });
  return newUuid;
}
