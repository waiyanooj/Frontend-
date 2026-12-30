import { httpClient } from '../../../lib/httpClient.js';

export function createBookingsApi(client = httpClient) {
  return {
    async getAll({ withAccessToken, memberId, signal } = {}) {
      const query = memberId === undefined || memberId === null
        ? ''
        : `?memberId=${encodeURIComponent(memberId)}`;
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/class-bookings${query}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async getById(id, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/class-bookings/${encodeURIComponent(id)}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async create(data, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/class-bookings', {
            json: data,
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async cancel(id, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.patch(
            `/class-bookings/${encodeURIComponent(id)}/cancel`,
            {
              json: {},
              accessToken,
              csrf: true,
              signal: requestSignal || signal,
            }
          ),
        { signal }
      );
    },
  };
}

export const bookingsApi = createBookingsApi();
export default bookingsApi;
