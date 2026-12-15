const API_BASE = import.meta.env.VITE_API_URL || '/api';

function getAuthHeaders() {
  const token =
    localStorage.getItem('token') ||
    localStorage.getItem('accessToken') ||
    sessionStorage.getItem('token') ||
    sessionStorage.getItem('accessToken') ||
    '';

  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function getErrorMessage(payload, status) {
  const message = payload?.message ?? payload?.error;
  if (typeof message === 'string' && message.trim()) return message.trim();
  if (typeof message?.message === 'string' && message.message.trim()) {
    return message.message.trim();
  }
  return `Request failed (${status})`;
}

export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        ...getAuthHeaders(),
        ...(options.headers || {}),
      },
    });
  } catch (cause) {
    if (cause?.name === 'TypeError') {
      throw new Error(`Cannot connect to the API at ${API_BASE}. Check that the backend server is running.`);
    }
    throw cause;
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(getErrorMessage(payload, response.status));
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}
