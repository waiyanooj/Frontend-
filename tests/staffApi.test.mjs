import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiHttpError } from '../src/lib/httpClient.js';
import { createStaffApi } from '../src/features/staff/api/staffApi.js';

function createClient() {
  const calls = [];
  const client = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((method) => [method, async (path, options) => {
    calls.push({ method: method.toUpperCase(), path, options });
    if (options?.responseType === 'blob') return new Blob(['image']);
    if (path === '/roles') return { data: { roles: [{ roleId: 3, name: 'Trainer' }] } };
    if (path.startsWith('/users/unlinked')) return { data: { users: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } } };
    if (method === 'get' && (path === '/staff' || path.startsWith('/staff?'))) return { data: { staff: [], pagination: { page: 2, limit: 25, total: 0, totalPages: 0 } } };
    return { data: { staff: { staffId: 7 } } };
  }]));
  return { client, calls };
}

test('staff adapter serializes list search, filters, and pagination with bearer credentials', async () => {
  const { client, calls } = createClient();
  const api = createStaffApi(client);
  const signal = new AbortController().signal;

  const result = await api.listStaff({ search: 'Aye Aye', status: 'Inactive', page: 2, limit: 25, accessToken: 'token', signal });

  assert.deepEqual(result, { staff: [], pagination: { page: 2, limit: 25, total: 0, totalPages: 0 } });
  assert.deepEqual(calls, [{
    method: 'GET', path: '/staff?search=Aye+Aye&status=Inactive&page=2&limit=25', options: { accessToken: 'token', signal },
  }]);
});

test('staff adapter includes account linkage in paginated staff searches', async () => {
  const { client, calls } = createClient();
  const api = createStaffApi(client);
  await api.listStaff({ search: 'Aye', status: 'Active', account: 'unlinked', page: 1, limit: 10 });
  assert.equal(calls[0].path, '/staff?search=Aye&status=Active&account=unlinked&page=1&limit=10');
});

test('staff adapter omits blank optional list filters required by the backend validator', async () => {
  const { client, calls } = createClient();
  const api = createStaffApi(client);

  await api.listStaff({ search: '', status: '', page: 1, limit: 10, accessToken: 'token' });

  assert.equal(calls[0].path, '/staff?page=1&limit=10');
});

test('staff adapter sends exact create, replacement, role, status, and account contracts', async () => {
  const { client, calls } = createClient();
  const api = createStaffApi(client);
  const staff = { fullName: 'Aye Aye', phone: null, contactEmail: null, position: 'Trainer', hireDate: '2026-01-15', salaryType: 'monthly', baseSalary: '125000.00', account: { mode: 'none' } };
  const replacement = { fullName: 'Aye Aye Updated', phone: null, contactEmail: null, position: null, hireDate: null, salaryType: null, baseSalary: null };

  await api.createStaff(staff, { accessToken: 'token' });
  await api.updateStaff(7, replacement, { accessToken: 'token' });
  await api.changeStaffRole(7, 'Accountant', { accessToken: 'token' });
  await api.changeStaffStatus(7, 'Inactive', { accessToken: 'token' });
  await api.assignStaffAccount(7, { mode: 'new', email: 'account@example.test', password: 'password123', role: 'Trainer' }, { accessToken: 'token' });
  await api.assignStaffAccount(8, { mode: 'existing', userId: 12 }, { accessToken: 'token' });

  assert.deepEqual(calls, [
    { method: 'POST', path: '/staff', options: { json: staff, accessToken: 'token', signal: undefined } },
    { method: 'PUT', path: '/staff/7', options: { json: replacement, accessToken: 'token', signal: undefined } },
    { method: 'PATCH', path: '/staff/7/role', options: { json: { role: 'Accountant' }, accessToken: 'token', signal: undefined } },
    { method: 'PATCH', path: '/staff/7/status', options: { json: { status: 'Inactive' }, accessToken: 'token', signal: undefined } },
    { method: 'POST', path: '/staff/7/account', options: { json: { mode: 'new', email: 'account@example.test', password: 'password123', role: 'Trainer' }, accessToken: 'token', signal: undefined } },
    { method: 'POST', path: '/staff/8/account', options: { json: { mode: 'existing', userId: 12 }, accessToken: 'token', signal: undefined } },
  ]);
});

test('staff adapter retrieves roles and eligible unlinked accounts with pagination', async () => {
  const { client, calls } = createClient();
  const api = createStaffApi(client);

  assert.deepEqual(await api.listSystemRoles({ accessToken: 'token' }), [{ roleId: 3, name: 'Trainer' }]);
  assert.deepEqual(await api.listEligibleUnlinkedUsers({ page: 3, limit: 20, accessToken: 'token' }), { users: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });
  assert.deepEqual(calls, [
    { method: 'GET', path: '/roles', options: { accessToken: 'token', signal: undefined } },
    { method: 'GET', path: '/users/unlinked?page=3&limit=20', options: { accessToken: 'token', signal: undefined } },
  ]);
});

test('staff image operations use authenticated blobs and multipart FormData without manual headers', async () => {
  const { client, calls } = createClient();
  const api = createStaffApi(client);
  const signal = new AbortController().signal;

  const image = await api.getStaffImage(7, { accessToken: 'token', signal });
  await api.uploadStaffImage(7, new Blob(['image'], { type: 'image/png' }), { accessToken: 'token', signal });
  await api.deleteStaffImage(7, { accessToken: 'token', signal });

  assert.equal(await image.text(), 'image');
  assert.deepEqual(calls[0], { method: 'GET', path: '/staff/7/image', options: { accessToken: 'token', signal, responseType: 'blob' } });
  assert.equal(calls[1].method, 'POST');
  assert.equal(calls[1].path, '/staff/7/image');
  assert.equal(calls[1].options.accessToken, 'token');
  assert.equal(calls[1].options.signal, signal);
  assert.equal(calls[1].options.body instanceof FormData, true);
  assert.equal(calls[1].options.body.get('image') instanceof Blob, true);
  assert.equal(calls[1].options.headers, undefined);
  assert.deepEqual(calls[2], { method: 'DELETE', path: '/staff/7/image', options: { accessToken: 'token', signal } });
});

test('staff adapter preserves normalized HTTP errors', async () => {
  const error = new ApiHttpError({ status: 403, code: 'FORBIDDEN', message: 'Forbidden' });
  const api = createStaffApi({ get: async () => { throw error; } });

  await assert.rejects(() => api.getStaff(7, { accessToken: 'token' }), (received) => received === error);
});

test('staff adapter rejects a missing or malformed response data envelope', async () => {
  for (const response of [{}, { data: null }, { data: [] }]) {
    const api = createStaffApi({ get: async () => response });
    await assert.rejects(() => api.listStaff({ accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });
  }
});

test('staff adapter rejects missing or invalid collection arrays', async () => {
  for (const response of [
    { data: {} },
    { data: { staff: {}, pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } } },
    { data: { users: null, pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } } },
  ]) {
    const api = createStaffApi({ get: async () => response });
    await assert.rejects(() => api.listStaff({ accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });
  }
});

test('staff adapter rejects invalid pagination metadata and Staff identifiers', async () => {
  const invalidPagination = createStaffApi({ get: async () => ({
    data: { staff: [], pagination: { page: '1', limit: 10, total: 0, totalPages: 0 } },
  }) });
  const invalidListStaffId = createStaffApi({ get: async () => ({
    data: { staff: [{ staffId: 0 }], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } },
  }) });
  const invalidDetailStaffId = createStaffApi({ get: async () => ({ data: { staff: { staffId: null } } }) });

  await assert.rejects(() => invalidPagination.listStaff({ accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });
  await assert.rejects(() => invalidListStaffId.listStaff({ accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });
  await assert.rejects(() => invalidDetailStaffId.getStaff(1, { accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });
});

test('staff adapter requires positive page and limit while allowing zero totals', async () => {
  const zeroPage = createStaffApi({ get: async () => ({
    data: { staff: [], pagination: { page: 0, limit: 10, total: 0, totalPages: 0 } },
  }) });
  const zeroLimit = createStaffApi({ get: async () => ({
    data: { staff: [], pagination: { page: 1, limit: 0, total: 0, totalPages: 0 } },
  }) });
  const validEmpty = createStaffApi({ get: async () => ({
    data: { staff: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } },
  }) });

  await assert.rejects(() => zeroPage.listStaff({ accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });
  await assert.rejects(() => zeroLimit.listStaff({ accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });
  assert.deepEqual(await validEmpty.listStaff({ accessToken: 'token' }), {
    staff: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
  });
});

test('staff adapter rejects malformed mutation responses', async () => {
  const api = createStaffApi({ post: async () => ({ data: { staff: {} } }) });

  await assert.rejects(
    () => api.createStaff({ fullName: 'Aye Aye' }, { accessToken: 'token' }),
    { code: 'STAFF_RESPONSE_INVALID' },
  );
});

test('staff adapter rejects invalid lookup identifiers and malformed mutation responses', async () => {
  const invalidRoles = createStaffApi({ get: async () => ({ data: { roles: [{ roleId: 0, name: 'Trainer' }] } }) });
  const invalidUsers = createStaffApi({ get: async () => ({
    data: { users: [{ userId: null, email: 'account@example.test' }], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } },
  }) });

  await assert.rejects(() => invalidRoles.listSystemRoles({ accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });
  await assert.rejects(() => invalidUsers.listEligibleUnlinkedUsers({ accessToken: 'token' }), { code: 'STAFF_RESPONSE_INVALID' });

  const mutations = [
    ['post', (api) => api.createStaff({ fullName: 'Aye Aye' }, { accessToken: 'token' })],
    ['put', (api) => api.updateStaff(7, { fullName: 'Aye Aye' }, { accessToken: 'token' })],
    ['patch', (api) => api.changeStaffRole(7, 'Trainer', { accessToken: 'token' })],
    ['patch', (api) => api.changeStaffStatus(7, 'Inactive', { accessToken: 'token' })],
    ['post', (api) => api.assignStaffAccount(7, { mode: 'none' }, { accessToken: 'token' })],
    ['post', (api) => api.uploadStaffImage(7, new Blob(['image']), { accessToken: 'token' })],
    ['delete', (api) => api.deleteStaffImage(7, { accessToken: 'token' })],
  ];
  for (const [method, call] of mutations) {
    const api = createStaffApi({ [method]: async () => ({ data: { staff: {} } }) });
    await assert.rejects(() => call(api), { code: 'STAFF_RESPONSE_INVALID' });
  }
});

test('staff adapter accepts valid empty collections and nullable Staff fields', async () => {
  const emptyList = createStaffApi({ get: async () => ({
    data: { staff: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } },
  }) });
  const nullableStaff = createStaffApi({ get: async () => ({
    data: { staff: { staffId: 7, phone: null, contactEmail: null, position: null, hireDate: null, salaryType: null, baseSalary: null } },
  }) });

  assert.deepEqual(await emptyList.listStaff({ accessToken: 'token' }), { staff: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });
  assert.equal((await nullableStaff.getStaff(7, { accessToken: 'token' })).staffId, 7);
});
