import { fetchMembershipSettings } from '../../members/api/memberRegisterApi.js';
import { serializeRegistrationFee } from '../utils/registrationFee.js';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import {
  buildDailyPassPlanPayload,
  buildMembershipPlanPayload
} from '../../../lib/planInput.js';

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

export function createPlansApi(authenticatedRequest = authenticatedApiRequest) {
  async function request(path, { method = 'GET', json } = {}) {
    try {
      const data = await authenticatedRequest(method.toLowerCase(), path, { json });
      return unwrapPayload(data);
    } catch (error) {
      if (error?.status && error?.data) {
        throw new Error(getErrorMessage(error.data, error.message), { cause: error });
      }
      throw error;
    }
  }

  return {
    getMembershipSettings: () => fetchMembershipSettings(authenticatedRequest),
    updateMembershipSettings: async (fee) =>
      request('/membership-settings', {
        method: 'PATCH',
        json: { registration_fee: serializeRegistrationFee(fee) }
      }),

    // Membership Plans
    getMembershipPlans: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return request(`/membership-plans${query ? `?${query}` : ''}`);
    },
    createMembershipPlan: (payload) =>
      request('/membership-plans', {
        method: 'POST',
        json: buildMembershipPlanPayload(payload)
      }),
    updateMembershipPlan: (id, payload) => {
      if (id === undefined || id === null || id === '') {
        return Promise.reject(new Error('Missing membership plan id for update.'));
      }
      return request(`/membership-plans/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        json: buildMembershipPlanPayload(payload)
      });
    },
    announceMembershipPlan: (id) =>
      request(`/membership-plans/${encodeURIComponent(id)}/announce`, {
        method: 'PATCH',
        json: { announced: true }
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
        json: buildDailyPassPlanPayload(payload)
      }),
    updateDailyPassPlan: (id, payload) => {
      if (id === undefined || id === null || id === '') {
        return Promise.reject(new Error('Missing daily pass id for update.'));
      }
      return request(`/daily-pass-plans/${encodeURIComponent(id)}`, {
        method: 'PUT',
        json: buildDailyPassPlanPayload(payload)
      });
    },
    announceDailyPassPlan: (id) =>
      request(`/daily-pass-plans/${encodeURIComponent(id)}/announce`, {
        method: 'PATCH',
        json: { announced: true }
      }),
    deleteDailyPassPlan: (id) =>
      request(`/daily-pass-plans/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      })
  };
}

export const plansApi = createPlansApi();
