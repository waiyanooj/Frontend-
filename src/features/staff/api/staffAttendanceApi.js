import { httpClient } from '../../../lib/httpClient.js';

function validateStaffId(staffId) {
  if (!Number.isSafeInteger(Number(staffId)) || Number(staffId) <= 0) {
    throw new Error('Invalid staff ID.');
  }
}

export function createStaffAttendanceApi(client = httpClient) {
  return {
    // GET /api/staff-attendance
    async listAttendances({
      withAccessToken,
      page = 1,
      limit = 10,
      date,
      search = '',
      signal,
    } = {}) {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });

      if (date) params.set('date', date);
      if (search.trim()) params.set('search', search.trim());

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/staff-attendance?${params.toString()}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    // GET /api/staff-attendance/:id
    async getAttendance(id, { withAccessToken, signal } = {}) {
      validateStaffId(id);

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/staff-attendance/${Number(id)}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    // POST /api/staff-attendance
    async createAttendance(data, { withAccessToken, signal } = {}) {
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid attendance data.');
      }

      validateStaffId(data.staffId);

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/staff-attendance', {
            json: data,
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    // POST /api/staff-attendance/check-in
    async checkIn(staffId, { withAccessToken, signal } = {}) {
      validateStaffId(staffId);

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/staff-attendance/check-in', {
            json: { staffId: Number(staffId) },
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    // POST /api/staff-attendance/check-out
    async checkOut(staffId, { withAccessToken, signal } = {}) {
      validateStaffId(staffId);

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/staff-attendance/check-out', {
            json: { staffId: Number(staffId) },
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    // DELETE /api/staff-attendance/:id
    async deleteAttendance(id, { withAccessToken, signal } = {}) {
      validateStaffId(id);

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.delete(`/staff-attendance/${Number(id)}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },
  };
}

export const staffAttendanceApi = createStaffAttendanceApi();
