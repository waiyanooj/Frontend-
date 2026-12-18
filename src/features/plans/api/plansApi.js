import { authenticatedFetch } from '../../auth/api/backendAuth';
import { serializeRegistrationFee } from '../utils/registrationFee';

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  '/api';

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

function validateMembershipSettings(settings) {
  const registrationFee = Number(settings?.registration_fee);
  if (!Number.isSafeInteger(registrationFee) || registrationFee < 0) {
    throw new Error('Membership settings returned an invalid registration fee.');
  }
  return { ...settings, registration_fee: registrationFee };
}

async function request(url, options = {}) {
  let res;
  try {
    res = await authenticatedFetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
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
  getMembershipSettings: async () =>
    validateMembershipSettings(await request('/membership-settings')),
  updateMembershipSettings: (registrationFee) => {
    let fee;
    try {
      fee = serializeRegistrationFee(registrationFee);
    } catch (error) {
      return Promise.reject(
        error
      );
    }
    return request('/membership-settings', {
      method: 'PATCH',
      body: JSON.stringify({ registration_fee: fee })
    });
  },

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
      method: 'PATCH',
      body: JSON.stringify({ announced: true })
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
      method: 'PATCH',
      body: JSON.stringify({ announced: true })
    }),
  deleteDailyPassPlan: (id) =>
    request(`/daily-pass-plans/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    })
};
