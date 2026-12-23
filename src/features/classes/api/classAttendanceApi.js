import { httpClient } from '../../../lib/httpClient.js';
import { normalizeMember } from '../../members/utils/memberNormalization.js';

function pick(value, camelKey, snakeKey) {
  return value?.[camelKey] ?? value?.[snakeKey];
}

function normalizeGymClass(gymClass) {
  if (!gymClass || typeof gymClass !== 'object') return null;

  return {
    ...gymClass,
    classId: pick(gymClass, 'classId', 'class_id') ?? gymClass.id,
    name: gymClass.name ?? '',
    startsAt: pick(gymClass, 'startsAt', 'starts_at') ?? null,
    endsAt: pick(gymClass, 'endsAt', 'ends_at') ?? null,
    status: gymClass.status ?? '',
    location: gymClass.location ?? '',
  };
}

export function normalizeClassAttendance(record) {
  if (!record || typeof record !== 'object') return record;

  return {
    ...record,
    classAttendanceId:
      pick(record, 'classAttendanceId', 'class_attendance_id') ??
      record.id,
    attendanceDate: pick(record, 'attendanceDate', 'attendance_date') ?? '',
    classId: pick(record, 'classId', 'class_id') ?? null,
    memberId: pick(record, 'memberId', 'member_id') ?? null,
    guestName: pick(record, 'guestName', 'guest_name') ?? '',
    guestPhone: pick(record, 'guestPhone', 'guest_phone') ?? '',
    bookingId: pick(record, 'bookingId', 'booking_id') ?? null,
    checkedInAt: pick(record, 'checkedInAt', 'checked_in_at') ?? null,
    status: record.status ?? '',
    gymClass: normalizeGymClass(
      record.gymClass ?? record.gym_class ?? record.class
    ),
    member: record.member ? normalizeMember(record.member) : null,
  };
}

function normalizeResponseData(response) {
  if (
    !response ||
    typeof response !== 'object' ||
    !response.data ||
    typeof response.data !== 'object' ||
    Array.isArray(response.data)
  ) {
    return response;
  }

  return {
    ...response,
    data: normalizeClassAttendance(response.data),
  };
}

export function createClassAttendanceApi(client = httpClient) {
  return {
    // GET /api/class-attendance
    async listAttendances({
      withAccessToken,
      page = 1,
      limit = 10,
      classId,
      attendanceDate,
      status,
      signal,
    } = {}) {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });

      if (classId !== undefined && classId !== null && classId !== '' && classId !== 'all') {
        params.set('classId', String(classId));
      }

      if (attendanceDate) {
        params.set('attendanceDate', attendanceDate);
      }

      if (status && status !== 'all') {
        params.set('status', status);
      }

      const response = await withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/class-attendance?${params.toString()}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );

      if (!Array.isArray(response?.data)) return response;

      return {
        ...response,
        data: response.data.map(normalizeClassAttendance),
      };
    },

    // GET /api/class-attendance/:id
    async getById(id, { withAccessToken, signal } = {}) {
      const response = await withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/class-attendance/${encodeURIComponent(id)}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );

      return normalizeResponseData(response);
    },

    // POST /api/class-attendance/member
    async recordMemberAttendance(
      { classId, memberId, attendanceDate } = {},
      { withAccessToken, signal } = {}
    ) {
      if (!Number.isSafeInteger(Number(classId)) || Number(classId) <= 0) {
        throw new Error('Class ID is required.');
      }

      if (!Number.isSafeInteger(Number(memberId)) || Number(memberId) <= 0) {
        throw new Error('Member ID is required.');
      }

      const payload = {
        classId: Number(classId),
        memberId: Number(memberId),
      };

      if (attendanceDate) payload.attendanceDate = attendanceDate;

      const response = await withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/class-attendance/member', {
            json: payload,
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );

      return normalizeResponseData(response);
    },

    // POST /api/class-attendance/guest
    async recordGuestAttendance(
      { classId, guestName, guestPhone, attendanceDate } = {},
      { withAccessToken, signal } = {}
    ) {
      if (!Number.isSafeInteger(Number(classId)) || Number(classId) <= 0) {
        throw new Error('Class ID is required.');
      }

      const payload = {
        classId: Number(classId),
        guestName: typeof guestName === 'string' ? guestName.trim() : '',
        guestPhone: typeof guestPhone === 'string' ? guestPhone.trim() : '',
      };

      if (attendanceDate) payload.attendanceDate = attendanceDate;

      const response = await withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/class-attendance/guest', {
            json: payload,
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );

      return normalizeResponseData(response);
    },

    // PATCH /api/class-attendance/:id/status
    async updateStatus(id, status, { withAccessToken, signal } = {}) {
      const response = await withAccessToken(
        (accessToken, requestSignal) =>
          client.patch(
            `/class-attendance/${encodeURIComponent(id)}/status`,
            {
              json: { status },
              accessToken,
              csrf: true,
              signal: requestSignal || signal,
            }
          ),
        { signal }
      );

      return normalizeResponseData(response);
    },
  };
}

export const classAttendanceApi = createClassAttendanceApi();
export default classAttendanceApi;
