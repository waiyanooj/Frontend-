
import { httpClient } from '../../../lib/httpClient.js';

export function createMembersApi(client = httpClient) {
  return {
    async searchMembers(
      search = '',
      {
        withAccessToken,
        page = 1,
        limit = 8,
        signal,
      } = {}
    ) {
      const query = typeof search === 'string' ? search.trim() : '';

      if (query && (query.length < 2 || query.length > 100)) {
        throw new Error('Search must be between 2 and 100 characters.');
      }

      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });

      if (query) params.set('search', query);

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/members?${params.toString()}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async createMember(data, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/members', {
            json: data,
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async updateMember(id, data, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.put(`/members/${encodeURIComponent(id)}`, {
            json: data,
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async deleteMember(id, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.delete(`/members/${encodeURIComponent(id)}`, {
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },
  };
}

export const membersApi = createMembersApi();
