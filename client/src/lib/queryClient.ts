import { QueryClient, QueryFunction } from '@tanstack/react-query';
import { supabase } from './supabase';
import { useAuth } from './auth';

let refreshPromise: Promise<string | null> | null = null;

async function refreshSessionToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const { data, error } = await supabase.auth.refreshSession();
        if (error || !data.session?.access_token) {
          return null;
        }
        return data.session.access_token;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

async function getActiveAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const session = data?.session;
  let token = session?.access_token ?? null;

  // If token exists and is about to expire or already expired, proactively refresh
  if (token && session?.expires_at && session.expires_at * 1000 < Date.now() + 60000) {
    const refreshedToken = await refreshSessionToken();
    if (refreshedToken) {
      token = refreshedToken;
    }
  }

  return token;
}

async function handleUnauthorizedLogout() {
  console.warn('Session has expired and could not be refreshed. Logging out.');
  try {
    await useAuth.getState().logout();
  } catch (err) {
    console.debug('Error logging out during 401 recovery:', err);
  }
  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.href = '/login?expired=1';
  }
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const token = await getActiveAccessToken();

  const makeRequest = (t?: string | null) => {
    const headers = new Headers(init.headers);
    if (t) {
      headers.set('Authorization', `Bearer ${t}`);
    }
    return fetch(input, { ...init, headers, credentials: 'include' });
  };

  let res = await makeRequest(token);

  // If server returns 401 and we sent a token, try refreshing once and retry
  if (res.status === 401 && token) {
    const refreshedToken = await refreshSessionToken();
    if (refreshedToken) {
      res = await makeRequest(refreshedToken);
    } else {
      await handleUnauthorizedLogout();
    }
  }

  return res;
}

export interface ImportProgressState {
  phase: 'uploading' | 'processing' | 'complete';
  loadedBytes?: number;
  totalBytes?: number;
  uploadPercent?: number;
  current?: number;
  total?: number;
  itemName?: string;
  stageMessage?: string;
}

function sendImportXhr<T>(
  url: string,
  formData: FormData,
  token: string | null,
  onProgress?: (state: ImportProgressState) => void,
): Promise<{ status: number; data: T | null; errorMessage?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const streamUrl = url.includes('?') ? `${url}&stream=1` : `${url}?stream=1`;
    xhr.open('POST', streamUrl);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/x-ndjson, application/json');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    let parsedLength = 0;
    let completionPayload: T | null = null;
    let streamError: string | undefined;
    let latestState: ImportProgressState = {
      phase: 'uploading',
      uploadPercent: 0,
      stageMessage: 'Uploading file...',
    };

    const emitState = (patch: Partial<ImportProgressState>) => {
      latestState = { ...latestState, ...patch };
      onProgress?.(latestState);
    };

    const processLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line) return;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(line);
      } catch {
        return;
      }

      const type = parsed.type;
      if (type === 'stage') {
        emitState({
          phase: 'processing',
          uploadPercent: 100,
          current: typeof parsed.current === 'number' ? parsed.current : latestState.current,
          total: typeof parsed.total === 'number' ? parsed.total : latestState.total,
          itemName: typeof parsed.itemName === 'string' ? parsed.itemName : latestState.itemName,
          stageMessage: typeof parsed.message === 'string' ? parsed.message : latestState.stageMessage,
        });
      } else if (type === 'start') {
        emitState({
          phase: 'processing',
          uploadPercent: 100,
          current: 0,
          total: typeof parsed.total === 'number' ? parsed.total : 0,
          stageMessage: typeof parsed.message === 'string' ? parsed.message : 'Starting import...',
        });
      } else if (type === 'progress') {
        const current = typeof parsed.current === 'number' ? parsed.current : 0;
        const total = typeof parsed.total === 'number' ? parsed.total : latestState.total ?? 0;
        const itemName = typeof parsed.itemName === 'string' ? parsed.itemName : undefined;
        emitState({
          phase: 'processing',
          uploadPercent: 100,
          current,
          total,
          itemName,
          stageMessage: itemName
            ? `Imported ${current} of ${total}: ${itemName}`
            : `Processed ${current} of ${total}`,
        });
      } else if (type === 'complete') {
        completionPayload = parsed as unknown as T;
        emitState({
          phase: 'complete',
          uploadPercent: 100,
          current: latestState.total,
          stageMessage: 'Import complete!',
        });
      } else if (type === 'error') {
        streamError =
          typeof parsed.error === 'string' ? parsed.error : 'Import failed on server';
      } else if (typeof parsed.imported === 'number' || typeof parsed.success === 'boolean') {
        // Fallback if a proxy or server returned standard JSON directly
        completionPayload = parsed as unknown as T;
      }
    };

    const drainBuffer = (flushAll: boolean) => {
      const text = xhr.responseText || '';
      const unread = text.slice(parsedLength);
      if (!unread) return;

      if (flushAll) {
        parsedLength = text.length;
        for (const line of unread.split('\n')) {
          processLine(line);
        }
        return;
      }

      const lastNewline = unread.lastIndexOf('\n');
      if (lastNewline === -1) return;
      const chunk = unread.slice(0, lastNewline + 1);
      parsedLength += lastNewline + 1;
      for (const line of chunk.split('\n')) {
        processLine(line);
      }
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const uploadPercent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        emitState({
          phase: 'uploading',
          loadedBytes: event.loaded,
          totalBytes: event.total,
          uploadPercent,
          stageMessage: `Uploading file (${uploadPercent}%)...`,
        });
      }
    };

    xhr.upload.onload = () => {
      emitState({
        phase: 'processing',
        uploadPercent: 100,
        stageMessage: 'File uploaded. Reading spreadsheet & processing rows...',
      });
    };

    xhr.onprogress = () => {
      drainBuffer(false);
    };

    xhr.onload = () => {
      drainBuffer(true);

      if (xhr.status >= 200 && xhr.status < 300) {
        if (streamError) {
          resolve({ status: 500, data: null, errorMessage: streamError });
          return;
        }
        resolve({ status: xhr.status, data: completionPayload });
        return;
      }

      let errorMessage = xhr.statusText || `HTTP ${xhr.status}`;
      try {
        const errJson = JSON.parse(xhr.responseText);
        if (errJson && typeof errJson.error === 'string') {
          errorMessage = errJson.error;
        } else if (errJson && typeof errJson.message === 'string') {
          errorMessage = errJson.message;
        }
      } catch {
        // Keep status text
      }
      resolve({ status: xhr.status, data: null, errorMessage });
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading file'));
    };

    xhr.send(formData);
  });
}

export async function uploadImportWithProgress<T>(
  url: string,
  file: File,
  onProgress?: (state: ImportProgressState) => void,
): Promise<T> {
  const buildFormData = () => {
    const fd = new FormData();
    fd.append('file', file);
    return fd;
  };

  onProgress?.({
    phase: 'uploading',
    loadedBytes: 0,
    totalBytes: file.size,
    uploadPercent: 0,
    stageMessage: 'Preparing upload...',
  });

  const token = await getActiveAccessToken();
  let result = await sendImportXhr<T>(url, buildFormData(), token, onProgress);

  if (result.status === 401 && token) {
    const refreshedToken = await refreshSessionToken();
    if (refreshedToken) {
      result = await sendImportXhr<T>(url, buildFormData(), refreshedToken, onProgress);
    } else {
      await handleUnauthorizedLogout();
    }
  }

  if (result.status < 200 || result.status >= 300 || !result.data) {
    throw new Error(result.errorMessage || 'Failed to import file');
  }

  onProgress?.({
    phase: 'complete',
    uploadPercent: 100,
    stageMessage: 'Import complete!',
  });

  return result.data;
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  url: string,
  options?: {
    method?: string;
    data?: unknown;
  },
): Promise<any> {
  const { method = 'GET', data } = options || {};

  const res = await apiFetch(url, {
    method,
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: 'include',
  });

  await throwIfResNotOk(res);

  if (method === 'DELETE') {
    return null;
  }

  return await res.json();
}

type UnauthorizedBehavior = 'returnNull' | 'throw';
export const getQueryFn: <T>(options: { on401: UnauthorizedBehavior }) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await apiFetch(queryKey[0] as string, {
      credentials: 'include',
    });

    if (unauthorizedBehavior === 'returnNull' && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: 'throw' }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
