const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export function resolveFileUrl(fileKey?: string | null): string {
  if (!fileKey) return '';
  if (
    fileKey.startsWith('data:') ||
    fileKey.startsWith('blob:') ||
    fileKey.startsWith('http://') ||
    fileKey.startsWith('https://')
  ) {
    return fileKey;
  }
  if (API_BASE.startsWith('http://') || API_BASE.startsWith('https://')) {
    const origin = API_BASE.replace(/\/api\/v1\/?$/, '');
    if (fileKey.startsWith('/')) return `${origin}${fileKey}`;
    return `${origin}/api/v1/uploads/${fileKey}`;
  }
  return fileKey;
}

// In-flight GET request deduplication to prevent duplicate simultaneous API calls
const inFlightGets = new Map<string, Promise<any>>();

// Short-lived GET response cache (automatically cleared on any mutation or company switch)
const GET_CACHE_TTL_MS = 12_000;
const getResponseCache = new Map<string, { data: any; expiresAt: number }>();

const REQUEST_TIMEOUT_MS = 25_000;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

export function clearApiCache() {
  getResponseCache.clear();
}

function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, {
    ...init,
    signal: init.signal || controller.signal,
  }).finally(() => {
    window.clearTimeout(timer);
  });
}

function isTransientNetworkError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof TypeError) return true;
  return false;
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('buildrich_token');
  const activeCompanyId = localStorage.getItem('buildrich_company_id');
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (activeCompanyId) {
    headers['x-company-id'] = activeCompanyId;
  }

  const cacheKey = isGet ? `${activeCompanyId || ''}:${endpoint}` : '';

  // Serve fresh cached GET response immediately to cut duplicate API calls on navigation
  // Never serve stale cached data for auth or notification polling endpoints
  const bypassCache =
    endpoint.startsWith('/auth/') ||
    endpoint.startsWith('/dashboard/notifications');

  if (isGet && !bypassCache) {
    const cached = getResponseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    if (inFlightGets.has(cacheKey)) {
      return inFlightGets.get(cacheKey) as Promise<T>;
    }
  } else if (isGet && inFlightGets.has(cacheKey)) {
    return inFlightGets.get(cacheKey) as Promise<T>;
  }

  const runFetch = async (): Promise<T> => {
    const url = `${API_BASE}${endpoint}`;
    const maxAttempts = isGet ? 2 : 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await fetchWithTimeout(url, {
          ...options,
          headers,
        });

        // Retry once on transient gateway errors for idempotent GET requests
        if (isGet && attempt < maxAttempts && RETRYABLE_STATUSES.has(response.status)) {
          await sleep(450);
          continue;
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          // If the token is invalid or expired (401 Unauthorized), clear stored auth and redirect to login
          if (response.status === 401 && !endpoint.includes('/auth/login')) {
            localStorage.removeItem('buildrich_token');
            localStorage.removeItem('buildrich_company_id');
            clearApiCache();
            if (
              typeof window !== 'undefined' &&
              !window.location.pathname.startsWith('/login') &&
              !window.location.pathname.startsWith('/home') &&
              window.location.pathname !== '/'
            ) {
              window.location.href = '/login?expired=1';
            }
          }

          let errorMsg = data.message || `Request failed with status ${response.status}`;
          if (data.errors && Array.isArray(data.errors) && data.errors.length > 0) {
            const details = data.errors
              .map((e: any) => `${e.field ? `${e.field}: ` : ''}${e.message}`)
              .join(', ');
            errorMsg = `${errorMsg}: ${details}`;
          }
          throw new Error(errorMsg);
        }

        if (isGet && !bypassCache) {
          getResponseCache.set(cacheKey, {
            data,
            expiresAt: Date.now() + GET_CACHE_TTL_MS,
          });
        } else if (!isGet) {
          // Any mutation invalidates cached GETs so views immediately reflect changes
          clearApiCache();
        }

        return data as T;
      } catch (err) {
        lastError = err;
        if (isGet && attempt < maxAttempts && isTransientNetworkError(err) && navigator.onLine) {
          await sleep(450);
          continue;
        }
        break;
      }
    }

    // If offline and we have a slightly stale cached GET response, serve it gracefully
    if (isGet && !bypassCache && typeof navigator !== 'undefined' && !navigator.onLine) {
      const stale = getResponseCache.get(cacheKey);
      if (stale) {
        return stale.data as T;
      }
      throw new Error('No internet connection. Please check your network and try again.');
    }

    if (lastError instanceof DOMException && lastError.name === 'AbortError') {
      throw new Error('Request timed out due to slow network. Please try again.');
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('Network error. Please check your connection and try again.');
  };

  const requestPromise = runFetch();

  if (cacheKey) {
    inFlightGets.set(cacheKey, requestPromise);
    requestPromise.finally(() => {
      inFlightGets.delete(cacheKey);
    });
  }

  return requestPromise;
}

export const api = {
  get: <T = any>(endpoint: string) => apiRequest<T>(endpoint, { method: 'GET' }),
  post: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    }),
  patch: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    }),
  put: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    }),
  delete: <T = any>(endpoint: string) => apiRequest<T>(endpoint, { method: 'DELETE' }),
};
