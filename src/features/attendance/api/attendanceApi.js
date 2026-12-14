
import { httpClient } from '../../../lib/httpClient.js';

export function createAttendanceApi(client = httpClient) {
  return {
    // GET /api/gym-attendance
    async listAttendances({
      withAccessToken,
      page = 1,
      limit = 10,
      search = '',
      date,
      signal,
    } = {}) {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });

      if (search.trim()) {
        params.set('search', search.trim());
      }

      if (date) {
        params.set('date', date);
      }

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(
            `/gym-attendance?${params.toString()}`,
            {
              accessToken,
              signal: requestSignal || signal,
            }
          ),
        { signal }
      );
    },

    // GET /api/members?search=John
    async getMembers({
      withAccessToken,
      search,
      page = 1,
      limit = 20,
      signal,
    } = {}) {
      const params = new URLSearchParams({
        search: search.trim(),
        page: String(page),
        limit: String(limit),
      });

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(
            `/members?${params.toString()}`,
            {
              accessToken,
              signal: requestSignal || signal,
            }
          ),
        { signal }
      );
    },

    // POST /api/gym-attendance/check-in
    async checkIn(memberId, {
      withAccessToken,
      signal,
    } = {}) {
      if (!Number.isSafeInteger(Number(memberId)) || Number(memberId) <= 0) {
        throw new Error('Invalid member ID.');
      }

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/gym-attendance/check-in', {
            json: {
              memberId: Number(memberId),
            },
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    // PATCH /api/gym-attendance/check-out/:memberId
    async checkOut(memberId, {
      withAccessToken,
      signal,
    } = {}) {
      if (!Number.isSafeInteger(Number(memberId)) || Number(memberId) <= 0) {
        throw new Error('Invalid member ID.');
      }

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.patch(
            `/gym-attendance/check-out/${Number(memberId)}`,
            {
              accessToken,
              signal: requestSignal || signal,
            }
          ),
        { signal }
      );
    },
  };
}

export const attendanceApi = createAttendanceApi();
