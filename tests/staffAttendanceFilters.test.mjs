import assert from 'node:assert/strict';
import test from 'node:test';
import { createStaffAttendanceApi } from '../src/features/staff/api/staffAttendanceApi.js';
import { staffAttendanceQueryOptions } from '../src/features/staff-attendance/staffAttendanceQueries.js';

test('attendance history sends filters before pagination and separates the live roster cache', async () => {
  const signal = new AbortController().signal;
  const withAccessToken = (run) => run('test', signal);
  const filters = { withAccessToken, page: 2, limit: 10, search: '  May & Ko  ', date: '2026-12-24' };
  const api = createStaffAttendanceApi({
    get(path, options) {
      const url = new URL(path, 'https://example.test');
      assert.equal(url.pathname, '/staff-attendance');
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        page: '2', limit: '10', search: 'May & Ko', date: filters.date,
      });
      assert.equal(options.signal, signal);
      return { data: [], pagination: { page: 2, total: 11 } };
    },
  });
  const history = staffAttendanceQueryOptions(filters);
  assert.equal(history.select(await api.listAttendances(filters)).pagination.total, 11);
  for (const changes of [{ page: 1 }, { date: '2026-12-25' }, { search: '' }]) {
    assert.notDeepEqual(history.queryKey, staffAttendanceQueryOptions({ ...filters, ...changes }).queryKey);
  }
});

test('staff attendance removal uses the record ID and rejects invalid IDs before any request', async () => {
  const paths = [];
  const api = createStaffAttendanceApi({ delete: (path) => paths.push(path) });
  const options = { withAccessToken: (run) => run('test') };
  await assert.rejects(api.deleteAttendance(0, options));
  await api.deleteAttendance(19, options);
  assert.deepEqual(paths, ['/staff-attendance/19']);
});
