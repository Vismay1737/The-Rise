const IS_LOCAL_HOST = ['127.0.0.1', 'localhost'].includes(window.location.hostname);
const DEFAULT_API_BASE = IS_LOCAL_HOST ? 'http://127.0.0.1:5000' : '';

export function getApiBaseUrl() {
  return (
    window.COLD_SIGHT_CONFIG?.apiBaseUrl ||
    localStorage.getItem('cs_api_base') ||
    DEFAULT_API_BASE
  );
}

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem('cs_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message || `HTTP ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.code = payload?.error?.code;
    throw err;
  }

  return payload;
}
