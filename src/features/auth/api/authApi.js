import { httpClient } from '../../../lib/httpClient.js';

function unwrapData(response) {
  return response?.data;
}

export function createAuthApi(client = httpClient) {
  return {
    async login({ email, password }, { signal } = {}) {
      return unwrapData(await client.post('/auth/login', {
        json: { email, password },
        credentials: 'include',
        csrf: true,
        signal,
      }));
    },

    async refresh({ signal } = {}) {
      return unwrapData(await client.post('/auth/refresh', {
        credentials: 'include',
        csrf: true,
        signal,
      }));
    },

    async getCurrentUser(accessToken, { signal } = {}) {
      const data = unwrapData(await client.get('/auth/me', { accessToken, signal }));
      return data?.user;
    },

    async logout({ signal } = {}) {
      return client.post('/auth/logout', {
        credentials: 'include',
        csrf: true,
        signal,
      });
    },

    async logoutAll(accessToken, { signal } = {}) {
      return client.post('/auth/logout-all', {
        accessToken,
        credentials: 'include',
        signal,
      });
    },
  };
}

export const authApi = createAuthApi();
