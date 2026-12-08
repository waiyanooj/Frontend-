import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isCredentialBearingAccount,
  staffAccountAssignmentMutationOptions,
  staffCreateMutationOptions,
  staffImageDeleteMutationOptions,
  staffImageUploadMutationOptions,
  staffRoleChangeMutationOptions,
  staffStatusChangeMutationOptions,
  staffUpdateMutationOptions,
} from '../src/features/staff/hooks/staffMutationOptions.js';

const withAccessToken = (operation) => operation('access-token');
const employment = {
  fullName: 'Aye Aye', phone: null, contactEmail: null, position: null,
  hireDate: null, salaryType: null, baseSalary: null,
};

function assertProductionQueryMutationConfig(options) {
  assert.equal(options.retry, false);
  assert.equal(options.networkMode, 'always');
  assert.equal(options.onMutate, undefined);
  assert.equal(options.mutationKey, undefined);
}

test('creation mutation options preserve both non-credential payload contracts and reject passwords', async () => {
  const calls = [];
  const options = staffCreateMutationOptions({
    api: { createStaff: async (payload) => { calls.push(payload); return { staffId: 7 }; } },
    withAccessToken,
  });
  assertProductionQueryMutationConfig(options);

  await options.mutationFn({ employment, account: { mode: 'none' } });
  await options.mutationFn({ employment, account: { mode: 'existing', userId: 12 } });

  assert.deepEqual(calls[0], { ...employment, account: { mode: 'none' } });
  assert.deepEqual(calls[1], { ...employment, account: { mode: 'existing', userId: 12 } });
  assert.equal(isCredentialBearingAccount({ mode: 'new', password: 'secret' }), true);
  assert.equal(isCredentialBearingAccount({ mode: 'existing', userId: 12 }), false);
  await assert.rejects(
    async () => options.mutationFn({ employment, account: { mode: 'new', password: 'secret' } }),
    (error) => /imperative workflow/.test(error.message) && !error.message.includes('secret'),
  );
});

test('update, role, and status mutation options keep the existing backend payload contracts', async () => {
  const calls = [];
  const update = staffUpdateMutationOptions({
    api: { updateStaff: async (...args) => { calls.push(['update', ...args]); return { staffId: 7 }; } },
    withAccessToken,
  });
  const role = staffRoleChangeMutationOptions({
    api: { changeStaffRole: async (...args) => { calls.push(['role', ...args]); return { staffId: 7 }; } },
    withAccessToken,
  });
  const status = staffStatusChangeMutationOptions({
    api: { changeStaffStatus: async (...args) => { calls.push(['status', ...args]); return { staffId: 7 }; } },
    withAccessToken,
  });
  [update, role, status].forEach(assertProductionQueryMutationConfig);

  await update.mutationFn({ staffId: 7, employment: { ...employment, staffId: 7, user: { userId: 2 }, image: 'private.webp' } });
  await role.mutationFn({ staffId: 7, role: 'Trainer' });
  await status.mutationFn({ staffId: 7, status: 'Inactive' });

  assert.deepEqual(calls[0], ['update', 7, employment, { accessToken: 'access-token', signal: undefined }]);
  assert.deepEqual(calls[1], ['role', 7, 'Trainer', { accessToken: 'access-token', signal: undefined }]);
  assert.deepEqual(calls[2], ['status', 7, 'Inactive', { accessToken: 'access-token', signal: undefined }]);
});

test('account assignment mutation options accept only existing accounts without password variables', async () => {
  const calls = [];
  const options = staffAccountAssignmentMutationOptions({
    api: { assignStaffAccount: async (...args) => { calls.push(args); return { staffId: 7 }; } },
    withAccessToken,
  });
  assertProductionQueryMutationConfig(options);

  await options.mutationFn({ staffId: 7, account: { mode: 'existing', userId: 12 } });
  assert.deepEqual(calls, [[7, { mode: 'existing', userId: 12 }, { accessToken: 'access-token', signal: undefined }]]);
  await assert.rejects(
    async () => options.mutationFn({ staffId: 7, account: { mode: 'new', email: 'new@example.test', password: 'secret', role: 'Trainer' } }),
    /existing-account assignment/,
  );
});

test('image mutation options avoid retained File variables and keep authenticated adapter contracts', async () => {
  const image = new Blob(['image'], { type: 'image/png' });
  const calls = [];
  const upload = staffImageUploadMutationOptions({
    api: { uploadStaffImage: async (...args) => { calls.push(['upload', ...args]); return { staffId: 7 }; } },
    withAccessToken,
  });
  const remove = staffImageDeleteMutationOptions({
    api: { deleteStaffImage: async (...args) => { calls.push(['delete', ...args]); return { staffId: 7 }; } },
    withAccessToken,
  });
  [upload, remove].forEach(assertProductionQueryMutationConfig);
  assert.equal(upload.gcTime, 0);
  assert.equal(remove.gcTime, 0);

  await upload.mutationFn({ staffId: 7, image });
  await remove.mutationFn({ staffId: 7 });
  assert.deepEqual(calls, [
    ['upload', 7, image, { accessToken: 'access-token', signal: undefined }],
    ['delete', 7, { accessToken: 'access-token', signal: undefined }],
  ]);
});
