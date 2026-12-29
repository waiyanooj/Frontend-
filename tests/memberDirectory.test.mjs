import { test } from 'node:test';
import assert from 'node:assert/strict';

test('OTM directory reads total/limit and sends only the editable fields on each route', async (t) => {
  const requests = [];
  const controller = new AbortController();
  const withAccessToken = (request) => request('test-token', controller.signal);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, searchParams } = new URL(url, 'https://example.invalid');
    assert.equal(options.headers.get('authorization'), 'Bearer test-token');
    if (options.method !== 'GET') {
      requests.push([options.method, pathname, JSON.parse(options.body)]);
      return Response.json({ member: { member_id: pathname.split('/')[3] } });
    }
    if (pathname === '/api/members') {
      const page = Number(searchParams.get('page'));
      return Response.json({ data: [{ member_id: page }], total: 101, page, limit: 100 });
    }
    if (pathname === '/api/payments') return Response.json({}, { status: 503 });
    if (pathname === '/api/subscriptions') return Response.json({ data: { subscriptions: [{ member_id: 2 }] } });
    return Response.json([]);
  });
  const { loadMemberDirectory, saveDirectoryMember } = await import('../src/features/members/api/membersApi.js');
  const { lists, errors } = await loadMemberDirectory({ withAccessToken, signal: controller.signal });
  assert.deepEqual(lists, [[{ member_id: 1 }, { member_id: 2 }], [{ member_id: 2 }], null, [], []]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^Payments:/);
  await saveDirectoryMember(1, { member_id: 1, full_name: 'Aung', phone: '09123456789', image: 'old.webp', status: 'blocked' }, { withAccessToken });
  await saveDirectoryMember(2, { member_id: 2, status: 'inactive', updated_by: 'Admin' }, { withAccessToken, statusOnly: true });
  assert.deepEqual(requests, [
    ['PATCH', '/api/members/1', { full_name: 'Aung', phone: '09123456789', email: null }],
    ['PATCH', '/api/members/2/status', { status: 'inactive' }],
  ]);
});
