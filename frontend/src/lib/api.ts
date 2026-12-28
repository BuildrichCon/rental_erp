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

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('buildrich_token');
  const activeCompanyId = localStorage.getItem('buildrich_company_id');
  const method = (options.method || 'GET').toUpperCase();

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

  const dedupeKey = method === 'GET' ? `${activeCompanyId || ''}:${endpoint}` : '';
  if (dedupeKey && inFlightGets.has(dedupeKey)) {
    return inFlightGets.get(dedupeKey) as Promise<T>;
  }

  const requestPromise = (async () => {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      // If the token is invalid or expired (401 Unauthorized), clear stored auth and redirect to login
      if (response.status === 401 && !endpoint.includes('/auth/login')) {
        localStorage.removeItem('buildrich_token');
        localStorage.removeItem('buildrich_company_id');
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/home') && window.location.pathname !== '/') {
          window.location.href = '/login?expired=1';
        }
      }

      let errorMsg = data.message || `Request failed with status ${response.status}`;
      if (data.errors && Array.isArray(data.errors) && data.errors.length > 0) {
        const details = data.errors.map((e: any) => `${e.field ? `${e.field}: ` : ''}${e.message}`).join(', ');
        errorMsg = `${errorMsg}: ${details}`;
      }
      throw new Error(errorMsg);
    }

    return data as T;
  })();

  if (dedupeKey) {
    inFlightGets.set(dedupeKey, requestPromise);
    requestPromise.finally(() => {
      inFlightGets.delete(dedupeKey);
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

