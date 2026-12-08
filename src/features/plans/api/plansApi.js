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

async function request(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {})
    }
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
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