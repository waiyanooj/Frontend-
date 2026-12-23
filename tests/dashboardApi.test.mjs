import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashboardApi } from '../src/features/dashboard/api/dashboardApi.js';

test('dashboard API forwards authentication and preserves authorized sections', async () => {
  const body = { data: { asOf: '2026-12-23T00:00:00.000Z', timeZone: 'Asia/Yangon', members: { active: 0, registered: 5 }, finance: { status: 'unavailable', total: null, monthly: null, currency: 'MMK' } } };
  const signal = new AbortController().signal;
  const api = createDashboardApi({ get: async (path, options) => { assert.equal(path, '/dashboard'); assert.equal(options.accessToken, 'token'); assert.equal(options.signal, signal); return body; } });
  assert.deepEqual(await api.getDashboard({ accessToken: 'token', signal }), body.data);
});

test('dashboard API rejects an invalid envelope instead of showing zeros', async () => {
  const api = createDashboardApi({ get: async () => ({ data: null }) });
  await assert.rejects(api.getDashboard(), { code: 'DASHBOARD_RESPONSE_INVALID' });
});

test('dashboard query is scoped to the authenticated session and forwards cancellation', async () => {
  const { dashboardQueryOptions } = await import('../src/features/dashboard/hooks/dashboardQueries.js');
  const signal = new AbortController().signal;
  const options = dashboardQueryOptions({ sessionVersion: 12, withAccessToken: (operation, options) => { assert.equal(options.signal, signal); return operation('session-token', signal); }, api: { getDashboard: async args => args } });
  assert.deepEqual(options.queryKey, ['dashboard', 12]);
  assert.deepEqual(await options.queryFn({ signal }), { accessToken: 'session-token', signal });
  assert.notDeepEqual(options.queryKey, dashboardQueryOptions({ sessionVersion: 13 }).queryKey);
});
