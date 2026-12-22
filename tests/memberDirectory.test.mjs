import { test } from 'node:test';
import assert from 'node:assert/strict';

test('member directory combines paginated members with related lists and keeps both update formats', async (t) => {
  const requests = [];
  const controller = new AbortController();
  const withAccessToken = (request) => request('test-token', controller.signal);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, searchParams } = new URL(url, 'https://example.invalid');
    assert.equal(options.headers.get('authorization'), 'Bearer test-token');
    if (options.method !== 'GET') {
      requests.push([options.method, pathname, JSON.parse(options.body)]);
      return Response.json({ ok: true });
    }
    if (pathname === '/api/members') {
      const page = Number(searchParams.get('page'));
      return Response.json({ data: [{ memberId: page }], pagination: { totalPages: 2 } });
    }
    if (pathname === '/api/payments') return Response.json({}, { status: 503 });
    if (pathname === '/api/subscriptions') return Response.json({ data: { subscriptions: [{ member_id: 2 }] } });
    return Response.json([]);
  });
  const { loadMemberDirectory, saveDirectoryMember } = await import('../src/features/members/api/membersApi.js');
  const { lists, errors } = await loadMemberDirectory({ withAccessToken, signal: controller.signal });
  assert.deepEqual(lists, [[{ memberId: 1 }, { memberId: 2 }], [{ member_id: 2 }], null, [], []]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^Payments:/);
  await saveDirectoryMember(1, { memberId: 1, full_name: 'Aung', phone: '09123456789' }, { withAccessToken });
  await saveDirectoryMember(2, { member_id: 2, status: 'inactive', updated_by: 'Admin' }, { withAccessToken, statusOnly: true });
  assert.deepEqual(requests, [
    ['PUT', '/api/members/1', { fullName: 'Aung', phone: '09123456789', email: null, image: null }],
    ['PATCH', '/api/members/2/status', { status: 'inactive', updated_by: 'Admin' }],
  ]);
});
