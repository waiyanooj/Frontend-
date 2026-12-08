const API_BASE = import.meta.env.VITE_API_URL || '/api';

function getAuthHeaders() {
  const token =
    localStorage.getItem('token') || sessionStorage.getItem('token') || '';
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

function unwrapPayload(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return data;
  if (data.data !== undefined) return data.data;
  if (data.plan !== undefined) return data.plan;
  if (data.dailyPass !== undefined) return data.dailyPass;
  return data;
}

function getErrorMessage(data, fallback) {
  const candidates = [data?.message, data?.error, data?.details];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
    if (Array.isArray(candidate)) {
      const messages = candidate
        .map((item) => typeof item === 'string' ? item : item?.message)
        .filter((item) => typeof item === 'string' && item.trim());
      if (messages.length) return messages.join(', ');
    }
    if (candidate && typeof candidate === 'object') {
      const message = candidate.message || candidate.error || candidate.detail;
      if (typeof message === 'string' && message.trim()) return message;
    }
  }
  return fallback;
}

async function request(url, options = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        ...getAuthHeaders(),
        ...(options.headers || {})
      }
    });
  } catch (cause) {
    if (cause?.name === 'TypeError') {
      throw new Error(`Cannot connect to the API at ${API_BASE}. Start the backend server and check the VITE_API_URL setting (Vite proxy defaults to http://127.0.0.1:3000).`);
    }
    throw cause;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(getErrorMessage(data, `Request failed (${res.status})`));
  }
  return unwrapPayload(data);
}

export const plansApi = {
  // Membership Plans
  getMembershipPlans: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/membership-plans${query ? `?${query}` : ''}`);
  },
  createMembershipPlan: (payload) =>
    request('/membership-plans', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateMembershipPlan: (id, payload) => {
    if (id === undefined || id === null || id === '') {
      return Promise.reject(new Error('Missing membership plan id for update.'));
    }
    return request(`/membership-plans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  announceMembershipPlan: (id) =>
    request(`/membership-plans/${encodeURIComponent(id)}/announce`, {
      method: 'PATCH'
    }),
  deleteMembershipPlan: (id) =>
    request(`/membership-plans/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  // Daily Pass Plans
  getDailyPassPlans: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/daily-pass-plans${query ? `?${query}` : ''}`);
  },
  createDailyPassPlan: (payload) =>
    request('/daily-pass-plans', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateDailyPassPlan: (id, payload) => {
    if (id === undefined || id === null || id === '') {
      return Promise.reject(new Error('Missing daily pass id for update.'));
    }
    return request(`/daily-pass-plans/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },
  announceDailyPassPlan: (id) =>
    request(`/daily-pass-plans/${encodeURIComponent(id)}/announce`, {
      method: 'PATCH'
    }),
  deleteDailyPassPlan: (id) =>
    request(`/daily-pass-plans/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    })
};
