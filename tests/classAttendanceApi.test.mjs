import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createClassAttendanceApi,
  normalizeClassAttendance,
} from '../src/features/classes/api/classAttendanceApi.js';
import {
  ACCESS_LEVELS,
  canAccess,
  canCreate,
  canUpdate,
  getAccessLevel,
} from '../src/config/permissions.js';
import { getVisibleNavigation } from '../src/config/navigation.js';

function fakeClient(responses = {}) {
  const calls = [];
  const handler = (method) => async (path, options) => {
    calls.push({ method, path, options });
    return responses[method];
  };

  return {
    calls,
    get: handler('get'),
    post: handler('post'),
    patch: handler('patch'),
  };
}

const controller = new AbortController();
const withAccessToken = (request) => request('test-token', controller.signal);

test('class attendance client lists records with filters and normalizes both field styles', async () => {
  const client = fakeClient({
    get: {
      success: true,
      data: [
        {
          class_attendance_id: 9,
          attendance_date: '2026-12-23',
          class_id: 3,
          member_id: 2,
          checked_in_at: '2026-12-23T04:00:00.000Z',
          status: 'attended',
          gym_class: {
            class_id: 3,
            name: 'Morning Yoga',
            starts_at: '2026-12-23T03:30:00.000Z',
            ends_at: '2026-12-23T04:30:00.000Z',
            status: 'scheduled',
            location: 'Studio A',
          },
          member: {
            member_id: 2,
            member_code: 'M-002',
            full_name: 'Aung Aung',
            status: 'active',
          },
        },
      ],
      pagination: { page: 2, limit: 10, total: 11, totalPages: 2, hasNextPage: false },
    },
  });
  const api = createClassAttendanceApi(client);

  const result = await api.listAttendances({
    withAccessToken,
    page: 2,
    limit: 10,
    classId: 3,
    attendanceDate: '2026-12-23',
    status: 'attended',
    signal: controller.signal,
  });

  assert.equal(
    client.calls[0].path,
    '/class-attendance?page=2&limit=10&classId=3&attendanceDate=2026-12-23&status=attended'
  );
  assert.equal(client.calls[0].options.accessToken, 'test-token');
  assert.equal(client.calls[0].options.signal, controller.signal);

  const record = result.data[0];
  assert.equal(record.classAttendanceId, 9);
  assert.equal(record.attendanceDate, '2026-12-23');
  assert.equal(record.classId, 3);
  assert.equal(record.memberId, 2);
  assert.equal(record.status, 'attended');
  assert.equal(record.gymClass.name, 'Morning Yoga');
  assert.equal(record.gymClass.location, 'Studio A');
  assert.equal(record.member.fullName, 'Aung Aung');
  assert.equal(record.member.memberCode, 'M-002');

  await api.listAttendances({
    withAccessToken,
    classId: 'all',
    attendanceDate: '',
    status: 'all',
  });
  assert.equal(
    client.calls[1].path,
    '/class-attendance?page=1&limit=10'
  );
});

test('class attendance client posts member and guest attendance and updates status', async () => {
  const record = {
    class_attendance_id: 11,
    attendance_date: '2026-12-23',
    class_id: 3,
    guest_name: 'Guest User',
    checked_in_at: '2026-12-23T04:00:00.000Z',
    status: 'attended',
  };
  const client = fakeClient({
    get: { success: true, data: record },
    post: { success: true, message: 'Recorded successfully', data: record },
    patch: { success: true, message: 'Updated', data: { ...record, status: 'missed' } },
  });
  const api = createClassAttendanceApi(client);

  const memberResult = await api.recordMemberAttendance(
    { classId: '3', memberId: '2', attendanceDate: '2026-12-23' },
    { withAccessToken, signal: controller.signal }
  );
  assert.equal(client.calls[0].method, 'post');
  assert.equal(client.calls[0].path, '/class-attendance/member');
  assert.deepEqual(client.calls[0].options.json, {
    classId: 3,
    memberId: 2,
    attendanceDate: '2026-12-23',
  });
  assert.equal(client.calls[0].options.csrf, true);
  assert.equal(memberResult.data.classAttendanceId, 11);

  const guestResult = await api.recordGuestAttendance(
    {
      classId: 3,
      guestName: '  Guest User  ',
      guestPhone: ' 09123456789 ',
      attendanceDate: '2026-12-23',
    },
    { withAccessToken }
  );
  assert.equal(client.calls[1].method, 'post');
  assert.equal(client.calls[1].path, '/class-attendance/guest');
  assert.deepEqual(client.calls[1].options.json, {
    classId: 3,
    guestName: 'Guest User',
    guestPhone: '09123456789',
    attendanceDate: '2026-12-23',
  });
  assert.equal(guestResult.message, 'Recorded successfully');

  const statusResult = await api.updateStatus(
    11,
    'missed',
    { withAccessToken }
  );
  assert.equal(client.calls[2].method, 'patch');
  assert.equal(client.calls[2].path, '/class-attendance/11/status');
  assert.deepEqual(client.calls[2].options.json, { status: 'missed' });
  assert.equal(statusResult.data.status, 'missed');

  const detailResult = await api.getById(11, { withAccessToken });
  assert.equal(client.calls[3].method, 'get');
  assert.equal(client.calls[3].path, '/class-attendance/11');
  assert.equal(detailResult.data.classAttendanceId, 11);

  await assert.rejects(
    () => api.recordMemberAttendance({ classId: 3, memberId: 0 }, { withAccessToken }),
    /Member ID is required/
  );
});

test('class attendance normalization handles missing nested data safely', () => {
  assert.equal(normalizeClassAttendance(null), null);
  assert.deepEqual(normalizeClassAttendance({ id: 5, status: 'attended' }), {
    id: 5,
    status: 'attended',
    classAttendanceId: 5,
    attendanceDate: '',
    classId: null,
    memberId: null,
    guestName: '',
    guestPhone: '',
    bookingId: null,
    checkedInAt: null,
    gymClass: null,
    member: null,
  });
});

test('class attendance permissions match the backend role matrix', () => {
  for (const role of ['Admin', 'Receptionist', 'Trainer']) {
    assert.equal(canAccess(role, 'class-attendance'), true, `${role} read`);
  }

  assert.equal(canAccess('Accountant', 'class-attendance'), false);
  assert.equal(canCreate('Admin', 'class-attendance'), true);
  assert.equal(canCreate('Receptionist', 'class-attendance'), true);
  assert.equal(canUpdate('Receptionist', 'class-attendance'), true);
  assert.equal(canCreate('Trainer', 'class-attendance'), false);
  assert.equal(canUpdate('Trainer', 'class-attendance'), false);
  assert.equal(
    getAccessLevel('Trainer', 'class-attendance'),
    ACCESS_LEVELS.LIMITED
  );

  const visible = (role) =>
    getVisibleNavigation(role).flatMap((group) =>
      group.items.map(([id]) => id)
    );
  assert.equal(visible('Admin').includes('class-attendance'), true);
  assert.equal(visible('Receptionist').includes('class-attendance'), true);
  assert.equal(visible('Trainer').includes('class-attendance'), true);
  assert.equal(visible('Accountant').includes('class-attendance'), false);
});
