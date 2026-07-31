import { getAccessToken, getRefreshToken, saveTokens, clearSession } from './session.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

let refreshing = null;

async function doRefresh() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error('no refresh token');
  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) throw new Error('refresh failed');
  const data = await res.json();
  saveTokens(data);
  return data.accessToken;
}

/**
 * Transport only. Feature modules never call this with a hardcoded path —
 * each one owns its endpoints in its own `services/*-api.js`.
 *
 * On 401 it retries once behind a shared refresh promise, so ten parallel
 * requests trigger one refresh, not ten.
 */
export async function apiFetch(path, { method = 'GET', body, auth = true } = {}) {
  const makeRequest = () =>
    fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(auth && getAccessToken() ? { authorization: `Bearer ${getAccessToken()}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

  let res = await makeRequest();

  if (res.status === 401 && auth && getRefreshToken()) {
    try {
      refreshing = refreshing || doRefresh().finally(() => (refreshing = null));
      await refreshing;
      res = await makeRequest();
    } catch {
      clearSession();
      window.location.href = '/login?revoked=1';
    }
  }

  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

/** Same transport, but carrying a single-purpose token instead of a session. */
export async function purposeTokenFetch(path, token, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
