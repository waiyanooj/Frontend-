import { httpClient } from '../../../lib/httpClient.js';

const BASE_URL = '/trainers';

function unwrapData(response) {
  if (!response?.data || typeof response.data !== 'object') {
    throw new Error('Invalid Trainer API response.');
  }
  return response.data;
}

export const trainersApi = {
  async getAll(params = {}, { withAccessToken, signal } = {}) {
    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.set(key, String(value));
      }
    });

    const suffix = query.toString() ? `?${query}` : '';

    return withAccessToken(
      async (accessToken, requestSignal) => {
        const data = unwrapData(await httpClient.get(
          `${BASE_URL}${suffix}`,
          { accessToken, signal: requestSignal || signal }
        ));

        if (!Array.isArray(data.trainers)) {
          throw new Error('Invalid Trainer list.');
        }

        return data;
      },
      { signal }
    );
  },

  async getById(trainerId, { withAccessToken } = {}) {
    return withAccessToken(async (accessToken, signal) => {
      const data = unwrapData(await httpClient.get(
        `${BASE_URL}/${trainerId}`,
        { accessToken, signal }
      ));
      return data.trainer;
    });
  },

  async create(payload, { withAccessToken } = {}) {
    return withAccessToken(async (accessToken, signal) => {
      const data = unwrapData(await httpClient.post(BASE_URL, {
        json: payload,
        accessToken,
        signal,
      }));
      return data.trainer;
    });
  },

  async update(trainerId, payload, { withAccessToken } = {}) {
    return withAccessToken(async (accessToken, signal) => {
      const data = unwrapData(await httpClient.put(
        `${BASE_URL}/${trainerId}`,
        { json: payload, accessToken, signal }
      ));
      return data.trainer;
    });
  },

  async delete(trainerId, { withAccessToken } = {}) {
    return withAccessToken(async (accessToken, signal) => {
      await httpClient.delete(
        `${BASE_URL}/${trainerId}`,
        { accessToken, signal }
      );
    });
  },
};