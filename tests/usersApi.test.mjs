import test from 'node:test';
import assert from 'node:assert/strict';
import { createUser, listUsers } from '../src/features/users/api/usersApi.js';
import { prepareStaffAccountPayload } from '../src/features/staff/components/staffAccountState.js';

const account = { email: 'trainer@example.test', role: 'Trainer', password: 'example only' };

test('Directory includes admin, inactive and unlinked accounts without changing Staff eligibility', async () => {
  const data = {
    users: [
      { userId: 1, email: 'admin@example.test', status: 'Active', role: { roleId: 1, name: 'Admin' }, staff: null },
      { userId: 2, email: account.email, status: 'Inactive', role: { roleId: 2, name: 'Trainer' },
        staff: { staffId: 7, fullName: 'May', position: 'Coach', status: 'Active' } },
    ],
    pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
  };
  const result = await listUsers({ search: ' ', role: '', status: '' }, async (method, path) => {
    assert.equal(method, 'get');
    assert.equal(path, '/users?page=1&limit=10&account=all');
    return { data };
  });
  assert.deepEqual(result, data);
});

test('Directory encodes email search and sends supported filters and pagination with an abort signal', async () => {
  const signal = new AbortController().signal;
  const query = { search: '  A+B & Co  ', role: 'Trainer', account: 'linked', status: 'Inactive', page: 2, limit: 20 };
  await listUsers({ ...query, signal, password: 'ignore' }, async (method, path, options) => {
    assert.equal(method, 'get');
    assert.equal(options.signal, signal);
    const url = new URL(path, 'https://example.test');
    assert.equal(url.pathname, '/users');
    assert.deepEqual(Object.fromEntries(url.searchParams), { ...query, search: 'A+B & Co', page: '2', limit: '20' });
    return { data: { users: [], pagination: { page: 2, limit: 20, total: 0, totalPages: 0 } } };
  });
});

test('Directory propagates access denial and refuses partial or malformed data', async () => {
  const denied = Object.assign(new Error(), { status: 403 });
  await assert.rejects(listUsers({}, async () => { throw denied; }), { status: 403 });
  await assert.rejects(listUsers({}, async () => ({ data: { users: [] } })), /verify/);
  await assert.rejects(listUsers({}, async () => ({ data: {
    users: [{ userId: 5, email: account.email, status: 'Active' }],
    pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
  } })), /verify/);
});

test('User access sends only validated account fields and returns the created user', async () => {
  const role = { roleId: 2, name: account.role };
  const prepared = prepareStaffAccountPayload(
    { ...account, mode: 'new', email: ' TRAINER@example.test ' }, { roles: [role] },
  );
  assert.equal(prepared.valid, true);
  const user = { userId: 5, email: account.email, role };
  const result = await createUser({ ...prepared.values, userId: 8, status: 'Inactive' }, async (method, path, options) => {
    assert.equal(method, 'post');
    assert.equal(path, '/users');
    assert.deepEqual(options, { json: account });
    return { data: { user } };
  });
  assert.deepEqual(result, user);
});

test('User access cannot issue an Admin creation request', async () => {
  let sent = false;
  await assert.rejects(createUser({ ...account, role: 'Admin' }, () => { sent = true; }), /staff role/);
  assert.equal(sent, false);
});

test('User access handles duplicate emails and incomplete responses without reporting success', async () => {
  const conflict = Object.assign(new Error(), { status: 409, code: 'EMAIL_ALREADY_EXISTS' });
  await assert.rejects(createUser(account, async () => { throw conflict; }), { code: conflict.code });
  await assert.rejects(createUser(account, async () => ({ data: {} })), /verify/);
});
