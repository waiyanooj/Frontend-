const API_BASE =
  import.meta.env?.VITE_API_URL ||
  import.meta.env?.VITE_API_BASE_URL ||
  '/api';
const CSRF_HEADERS = {
  'Content-Type': 'application/json',
  'X-CSRF-Protection': '1',
};

let accessToken = '';
let refreshRequest = null;

async function readResponse(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body?.error?.message || body?.message || `Request failed (${response.status})`);
  }
  return body?.data ?? body;
}

export async function loginToBackend(email, password) {
  const response = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: CSRF_HEADERS,
    body: JSON.stringify({ email, password }),
  });
  const result = await readResponse(response);
  accessToken = result.accessToken || '';
  return result.user;
}

async function refreshAccessToken() {
  if (!refreshRequest) {
    refreshRequest = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: CSRF_HEADERS,
    })
      .then(readResponse)
      .then((result) => {
        accessToken = result.accessToken || '';
        return accessToken;
      })
      .catch((error) => {
        accessToken = '';
        throw error;
      })
      .finally(() => {
        refreshRequest = null;
      });
  }
  return refreshRequest;
}

export async function restoreBackendSession() {
  await refreshAccessToken();
  const response = await authenticatedFetch(`${API_BASE}/auth/me`);
  const result = await readResponse(response);
  return result.user;
}

export async function authenticatedFetch(url, options = {}) {
  if (!accessToken) {
    try {
      await refreshAccessToken();
    } catch {
      // Let public endpoints and the API's own 401 response behave normally.
    }
  }

  const send = () => fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });

  let response = await send();
  if (response.status === 401) {
    try {
      await refreshAccessToken();
    } catch {
      return response;
    }
    response = await send();
  }
  return response;
}

export async function logoutFromBackend() {
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: CSRF_HEADERS,
    });
  } finally {
    accessToken = '';
  }
}

export function clearBackendAccessToken() {
  accessToken = '';
}
