import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiHttpError } from '../src/lib/httpClient.js';
import { getStaffStatusAction } from '../src/features/staff/components/staffStatusState.js';
import { staffStatusChangeMutationOptions } from '../src/features/staff/hooks/staffMutationOptions.js';
import { staffErrorMessage } from '../src/features/staff/utils/staffErrors.js';
import { createStaffSubmissionLock } from '../src/features/staff/utils/staffSubmissionLock.js';

test('staff status actions use only supported employment transitions', () => {
  assert.deepEqual(getStaffStatusAction({ status: 'Active', user: null }, { id: 3 }), {
    targetStatus: 'Inactive', label: 'Deactivate staff',
  });
  assert.deepEqual(getStaffStatusAction({ status: 'Inactive', user: null }, { id: 3 }), {
    targetStatus: 'Active', label: 'Reactivate staff',
  });
  assert.equal(getStaffStatusAction({ status: 'Pending', user: null }, { id: 3 }), null);
});

test('staff status actions hide backend-known protected Admin and self-deactivation targets', () => {
  assert.equal(getStaffStatusAction({ status: 'Active', user: { userId: 8, role: { name: 'Admin' } } }, { id: 3 }), null);
  assert.equal(getStaffStatusAction({ status: 'Active', user: { userId: 3, role: { name: 'Admin' } } }, { id: 3 }), null);
  assert.equal(getStaffStatusAction({ status: 'Inactive', user: { userId: 3, role: { name: 'Admin' } } }, { id: 3 }), null);
});

test('status mutation options send the exact backend payload without optimistic writes or retries', async () => {
  const calls = [];
  const options = staffStatusChangeMutationOptions({
    api: { changeStaffStatus: async (staffId, status, request) => { calls.push({ staffId, status, request }); return { staffId, status }; } },
    withAccessToken: (operation) => operation('access-token'),
  });

  assert.equal(options.retry, false);
  assert.equal(options.networkMode, 'always');
  assert.equal(options.onMutate, undefined);
  assert.deepEqual(await options.mutationFn({ staffId: 7, status: 'Inactive' }), { staffId: 7, status: 'Inactive' });
  assert.deepEqual(calls, [{ staffId: 7, status: 'Inactive', request: { accessToken: 'access-token', signal: undefined } }]);
});

test('status errors map backend failures to the shared safe staff messages', () => {
  const message = (error) => staffErrorMessage(error, 'change employment status');
  assert.match(message(new ApiHttpError({ status: 400, code: 'VALIDATION_ERROR' })), /correct the highlighted information/i);
  assert.match(message(new ApiHttpError({ status: 403, code: 'STAFF_STATUS_CHANGE_FORBIDDEN' })), /do not have permission/i);
  assert.match(message(new ApiHttpError({ status: 404, code: 'STAFF_NOT_FOUND' })), /no longer available/i);
  assert.match(message(new ApiHttpError({ status: 409, code: 'CONFLICT' })), /conflicts with an existing/i);
  assert.match(message(new Error('offline')), /unable to change employment status staff/i);
});

test('status submissions use the shared synchronous duplicate-submission lock', async () => {
  const lock = createStaffSubmissionLock();
  let resolve;
  const first = lock.run(() => new Promise((done) => { resolve = done; }));
  assert.ok(first);
  assert.equal(lock.run(async () => {}), null);
  resolve();
  await first;
  assert.ok(lock.run(async () => {}));
});
