import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotificationsApi } from '../src/features/notifications/api/notificationsApi.js';
import { notificationListQueryOptions, unreadCountQueryOptions, announcementQueryOptions, notificationMutationOptions } from '../src/features/notifications/hooks/notificationQueries.js';

test('notification API uses authenticated endpoints and handles read actions', async () => {
  const calls = [];
  const client = Object.fromEntries(['get', 'post', 'patch'].map(method => [method, async (path, options) => {
    calls.push({ method, path, ...options });
    if (path.includes('unread-count')) return { data: { count: 2 } };
    if (method === 'get') return { data: [], pagination: { page: 1, limit: 20, total: 0 } };
    if (method === 'post') return { data: { id: '1' } };
  }]));
  const api = createNotificationsApi(client);
  const auth = { accessToken: 'test-token' };
  await api.list({ ...auth, page: 2, status: 'unread' });
  assert.equal(calls[0].path, '/notifications?page=2&limit=20&status=unread');
  assert.equal(calls[0].accessToken, 'test-token');
  assert.equal(await api.unreadCount(auth), 2);
  await api.markRead({ ...auth, id: '42' });
  await api.markAllRead(auth);
  await api.listAnnouncements({ ...auth, page: 1 });
  await api.createAnnouncement({ ...auth, title: 'Notice', message: 'Hello', targetRoles: ['Admin'] });
  await api.archiveAnnouncement({ ...auth, id: '8' });
  assert.deepEqual(calls.slice(2).map(c => [c.method, c.path]), [
    ['patch', '/notifications/42/read'], ['patch', '/notifications/read-all'],
    ['get', '/notifications/announcements?page=1&limit=20'], ['post', '/notifications/announcements'],
    ['patch', '/notifications/announcements/8/archive'],
  ]);
  assert.deepEqual(calls[5].json, { title: 'Notice', message: 'Hello', targetRoles: ['Admin'] });
});

test('queries poll and are scoped to session; announcement access is Admin-only', async () => {
  const withAccessToken = (fn, { signal } = {}) => fn('token', signal);
  const api = { list: async args => args, unreadCount: async args => args };
  const list = notificationListQueryOptions({ withAccessToken, sessionVersion: 's1', page: 2, status: 'unread', api });
  assert.equal(list.refetchInterval, 30000);
  assert.equal(list.queryKey[1], 's1');
  assert.equal((await list.queryFn({})).status, 'unread');
  assert.equal(unreadCountQueryOptions({ withAccessToken, sessionVersion: 's2' }).refetchInterval, 30000);
  assert.equal(announcementQueryOptions({ withAccessToken, role: 'Trainer' }).enabled, false);
  assert.equal(announcementQueryOptions({ withAccessToken, role: 'Admin' }).enabled, true);
});

test('read mutations invalidate session data and announcement mutations enforce Admin', async () => {
  const invalidations = [];
  const calls = [];
  const queryClient = { invalidateQueries: async args => invalidations.push(args.queryKey) };
  const withAccessToken = fn => fn('token');
  const api = { markRead: async args => calls.push(args), createAnnouncement: async args => calls.push(args) };
  const options = notificationMutationOptions({ withAccessToken, sessionVersion: 'session', queryClient, role: 'Receptionist', api });
  await options.markRead.mutationFn('7');
  await options.markRead.onSuccess();
  assert.equal(calls[0].id, '7');
  assert.deepEqual(invalidations, [['notifications', 'session']]);
  await assert.rejects(options.createAnnouncement.mutationFn({ title: 'x' }), /Admin/);
});

test('rejects invalid unread count instead of presenting a fake zero', async () => {
  const api = createNotificationsApi({ get: async () => ({ data: {} }) });
  await assert.rejects(api.unreadCount(), /invalid/i);
});
