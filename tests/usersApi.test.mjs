import test from 'node:test';
import assert from 'node:assert/strict';
import { createUser } from '../src/features/users/api/usersApi.js';
import { prepareStaffAccountPayload } from '../src/features/staff/components/staffAccountState.js';

const account = { email: 'trainer@example.test', role: 'Trainer', password: 'example only' };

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
