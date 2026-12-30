
import { httpClient } from '../../../lib/httpClient.js';
import { normalizeMember } from '../../members/utils/memberNormalization.js';

function normalizeAttendance(record) {
  if (!record || typeof record !== 'object') return record;

  return {
    ...record,
    attendanceId: record.attendanceId ?? record.attendance_id,
    memberId: record.memberId ?? record.member_id,
    checkedInBy: record.checkedInBy ?? record.checked_in_by,
    checkedOutBy: record.checkedOutBy ?? record.checked_out_by,
    checkInAt: record.checkInAt ?? record.check_in_at,
    checkOutAt: record.checkOutAt ?? record.check_out_at,
    member: normalizeMember(record.member),
  };
}

export function createAttendanceApi(client = httpClient) {
  return {
    // GET /api/gym-attendance
    async listAttendances({
      withAccessToken,
      page = 1,
      limit = 10,
      search = '',
      memberId,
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

      if (memberId !== undefined && memberId !== null) {
        params.set('memberId', String(memberId));
      }

      if (date) {
        params.set('date', date);
      }

      const response = await withAccessToken(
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

      if (!Array.isArray(response?.data)) return response;

      return {
        ...response,
        data: response.data.map(normalizeAttendance),
      };
    },

    // The member directory uses q. Attendance history uses search.
    async getMembers({
      withAccessToken,
      search,
      page = 1,
      limit = 20,
      signal,
    } = {}) {
      const params = new URLSearchParams({
        q: search.trim(),
        page: String(page),
        limit: String(limit),
      });

      const response = await withAccessToken(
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

      if (!Array.isArray(response?.data)) return response;

      return {
        ...response,
        data: response.data.map(normalizeMember),
      };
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
