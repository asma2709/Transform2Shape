import axios from 'axios';

const rawBaseUrl =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? '' : 'http://localhost:8000');
const cleanedBaseUrl = rawBaseUrl.replace(/\/+$/, '');
// All endpoint paths already start with /api, so normalize '/api' to '' for same-origin calls
export const API_BASE_URL = cleanedBaseUrl === '/api' ? '' : cleanedBaseUrl;

let currentAuthToken = null;

export function setAuthToken(token) {
  currentAuthToken = token || null;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

apiClient.interceptors.request.use((config) => {
  if (currentAuthToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${currentAuthToken}`;
  }
  return config;
});

/**
 * Normalize Axios errors into clear user-facing messages, distinguishing
 * unreachable FastAPI backend errors from API validation/processing errors.
 */
export function normalizeApiError(error, fallbackMessage = 'An unexpected error occurred.') {
  if (axios.isCancel(error)) {
    return 'Request was cancelled.';
  }

  if (!error.response) {
    const target = API_BASE_URL || '/api';
    return `Cannot reach the AI backend server at ${target}. Please ensure the FastAPI backend is running and accessible.`;
  }

  const { status, data } = error.response;
  if (typeof data === 'string' && data.toLowerCase().includes('<!doctype html')) {
    return 'Frontend is not connected to the FastAPI backend. Set VITE_API_BASE_URL in Vercel to your Render backend URL and redeploy.';
  }
  const detail =
    (typeof data === 'string' && data) ||
    data?.detail ||
    data?.message ||
    data?.error;

  if (detail) {
    return typeof detail === 'string' ? detail : JSON.stringify(detail);
  }

  if (status === 401) {
    return 'Your session is invalid or expired. Please log in again.';
  }
  if (status === 404) {
    return 'Requested resource or job was not found on the backend.';
  }
  if (status === 413) {
    return 'Uploaded image exceeds the maximum size allowed by the server.';
  }
  if (status >= 500) {
    return `Backend server error (${status}). Check the FastAPI logs for details.`;
  }

  return `${fallbackMessage} (HTTP ${status})`;
}

export async function getHealth() {
  try {
    const response = await apiClient.get('/api/health');
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to check backend health'));
  }
}

export async function localSignup({ fullName, email, password }) {
  try {
    const response = await apiClient.post('/api/auth/signup', {
      full_name: fullName,
      email,
      password,
    });
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to create account'));
  }
}

export async function localLogin({ email, password }) {
  try {
    const response = await apiClient.post('/api/auth/login', {
      email,
      password,
    });
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to sign in'));
  }
}

export async function localGetMe() {
  try {
    const response = await apiClient.get('/api/auth/me');
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Session expired'));
  }
}

export async function localUpdateProfile(fullName) {
  try {
    const response = await apiClient.patch('/api/auth/profile', {
      full_name: fullName,
    });
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to update profile'));
  }
}

export async function uploadImage(file) {
  const formData = new FormData();
  formData.append('file', file);

  try {
    const response = await apiClient.post('/api/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 60000,
    });
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to upload image'));
  }
}

export async function generateModel(payload) {
  try {
    const response = await apiClient.post('/api/generate', payload, {
      timeout: 60000,
    });
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to start 3D model generation'));
  }
}

export async function getGenerationStatus(jobId) {
  try {
    const response = await apiClient.get(`/api/status/${encodeURIComponent(jobId)}`);
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to fetch generation status'));
  }
}

export function getModelUrl(jobId) {
  if (!jobId) return null;
  return `${API_BASE_URL}/api/model/${encodeURIComponent(jobId)}`;
}

export function getDownloadUrl(jobId, format = 'glb') {
  if (!jobId) return null;
  return `${API_BASE_URL}/api/download/${encodeURIComponent(jobId)}?format=${encodeURIComponent(format)}`;
}

/**
 * Fetch a protected backend binary asset (GLB model or uploaded image) with
 * Authorization header and return a local Blob URL for Three.js or <img>.
 */
export async function fetchAuthenticatedBlobUrl(pathOrUrl) {
  try {
    const url = pathOrUrl.startsWith('http')
      ? pathOrUrl
      : `${API_BASE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
    const response = await apiClient.get(url, {
      responseType: 'blob',
      timeout: 120000,
    });
    return window.URL.createObjectURL(response.data);
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to load protected asset'));
  }
}

export async function downloadModelFile(
  jobId,
  suggestedFilename = 'transform2shape-model.glb',
  format = 'glb'
) {
  try {
    const response = await apiClient.get(
      `/api/download/${encodeURIComponent(jobId)}?format=${encodeURIComponent(format)}`,
      {
        responseType: 'blob',
        timeout: 120000,
      }
    );

    const contentDisposition = response.headers?.['content-disposition'];
    let filename = suggestedFilename;
    if (contentDisposition) {
      const match = contentDisposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      if (match?.[1]) {
        filename = decodeURIComponent(match[1]);
      }
    }

    const blobUrl = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);

    return filename;
  } catch (error) {
    throw new Error(normalizeApiError(error, `Failed to download ${format.toUpperCase()} model`));
  }
}

export async function listProjects(page = 1, pageSize = 20) {
  try {
    const response = await apiClient.get('/api/projects', {
      params: { page, page_size: pageSize },
    });
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to load projects'));
  }
}

export async function getProject(projectId) {
  try {
    const response = await apiClient.get(`/api/projects/${encodeURIComponent(projectId)}`);
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to load project details'));
  }
}

export async function deleteProject(projectId) {
  try {
    await apiClient.delete(`/api/projects/${encodeURIComponent(projectId)}`);
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to delete project'));
  }
}

export async function getProjectAnalysis(projectId) {
  try {
    const response = await apiClient.get(
      `/api/projects/${encodeURIComponent(projectId)}/analysis`
    );
    return response.data;
  } catch (error) {
    throw new Error(normalizeApiError(error, 'Failed to load image analysis'));
  }
}
