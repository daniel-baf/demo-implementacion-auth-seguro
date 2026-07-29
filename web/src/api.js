const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export function getAccessToken() {
  return localStorage.getItem('accessToken');
}
export function getRefreshToken() {
  return localStorage.getItem('refreshToken');
}
export function saveTokens({ accessToken, refreshToken }) {
  localStorage.setItem('accessToken', accessToken);
  localStorage.setItem('refreshToken', refreshToken);
}
export function saveUser(user) {
  localStorage.setItem('user', JSON.stringify(user));
}
export function getUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}
export function clearSession() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
}

export async function logout() {
  const refreshToken = getRefreshToken();
  if (refreshToken) {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
  }
  clearSession();
}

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

// On 401: try one refresh (deduplicated). If refresh also fails — e.g. the
// admin revoked the session — the user is kicked to /login?revoked=1, which
// is exactly the live "you just lost access" moment of the demo.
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

export async function fetchMe() {
  const { status, data } = await apiFetch('/auth/me');
  if (status === 200) saveUser(data.user);
  return status === 200 ? data.user : null;
}
