import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryObserver } from '@tanstack/react-query';
import { ApiNetworkError, createApiClient } from '../src/lib/httpClient.js';
import { ObsoleteSessionError, createSessionManager } from '../src/features/auth/session/sessionManager.js';
import { createStaffApi } from '../src/features/staff/api/staffApi.js';
import { createAppQueryClient } from '../src/lib/queryClient.js';
import { staffDetailsQueryKey } from '../src/features/staff/hooks/staffQueries.js';
import { invalidateStaffMutationQueries } from '../src/features/staff/hooks/staffMutationPolicy.js';
import { createStaffMutationRunner, resolveStaffMutationOutcome } from '../src/features/staff/hooks/staffMutationCompletion.js';
import { createStaffSubmissionLock } from '../src/features/staff/utils/staffSubmissionLock.js';

function buildRunner({ current = true, invalidate = async () => {}, withAccessToken = (operation) => operation('token') } = {}) {
  const state = { current };
  let started = 0;
  let settled = 0;
  const runner = createStaffMutationRunner({
    lock: createStaffSubmissionLock(),
    withAccessToken,
    invalidate,
    captureLifecycle: () => ({ isCurrent: () => state.current }),
    onStart: () => { started += 1; },
    onSettle: () => { settled += 1; },
  });
  return { runner, state, counts: () => ({ started, settled }) };
}

test('a confirmed mutation followed by a failed refresh is not reported as rejected', async () => {
  const client = createAppQueryClient();
  let shouldFail = false;
  const observer = new QueryObserver(client, {
    queryKey: staffDetailsQueryKey(7),
    queryFn: async () => {
      if (shouldFail) throw new Error('refresh offline');
      return { staffId: 7, status: 'Active' };
    },
    retry: false,
  });
  client.mount();
  const unsubscribe = observer.subscribe(() => {});
  try {
    await observer.fetch({});
    shouldFail = true;
    const { runner } = buildRunner({ invalidate: (staff) => invalidateStaffMutationQueries(client, { staffId: staff.staffId }) });
    const outcome = await runner(async () => ({ staffId: 7, status: 'Inactive' }));

    assert.equal(outcome.status, 'refresh-failed');
    assert.equal(outcome.submitted, true);
    assert.deepEqual(outcome.staff, { staffId: 7, status: 'Inactive' });
    assert.match(outcome.error.message, /refresh offline/);
  } finally {
    unsubscribe();
    observer.destroy();
    client.clear();
    client.unmount();
  }
});

test('a UI scope change during asynchronous invalidation suppresses later callbacks', async () => {
  const { runner, state } = buildRunner({
    invalidate: async () => { state.current = false; },
  });
  const callbacks = [];
  const outcome = await runner(async () => ({ staffId: 7 }));

  assert.equal(outcome.status, 'success');
  assert.equal(outcome.current, false);
  assert.equal(resolveStaffMutationOutcome(outcome, { onConfirmed: () => callbacks.push('confirmed') }), 'obsolete');
  assert.deepEqual(callbacks, []);
});

test('a session change blocks invalidation and suppresses callbacks', async () => {
  let invalidations = 0;
  const { runner } = buildRunner({
    invalidate: async () => { invalidations += 1; },
    withAccessToken: () => { throw new ObsoleteSessionError(); },
  });
  const outcome = await runner(async () => ({ staffId: 7 }));

  assert.equal(outcome.status, 'obsolete-session');
  assert.equal(invalidations, 0);
  assert.equal(outcome.isCurrent(), false);
});

test('a session change during invalidation is classified as obsolete, not rejected', async () => {
  let invalidations = 0;
  const { runner } = buildRunner({
    invalidate: async () => { invalidations += 1; },
    withAccessToken: async (operation) => {
      await operation('token');
      throw new ObsoleteSessionError();
    },
  });
  const outcome = await runner(async () => ({ staffId: 7 }));

  assert.equal(outcome.status, 'obsolete-session');
  assert.equal(invalidations, 1);
  assert.deepEqual(outcome.staff, { staffId: 7 });
});

test('non-current UI completions still invalidate within the active session', async () => {
  let invalidations = 0;
  const guarded = createStaffMutationRunner({
    lock: createStaffSubmissionLock(),
    withAccessToken: (operation) => operation('token'),
    invalidate: async () => { invalidations += 1; },
    captureLifecycle: () => ({ isCurrent: () => false }),
  });
  const outcome = await guarded(async () => ({ staffId: 7 }));

  assert.equal(outcome.status, 'success');
  assert.equal(outcome.current, false);
  assert.equal(invalidations, 1);
});

test('rejected, ambiguous, and competing submissions produce distinct outcomes', async () => {
  const rejected = await buildRunner().runner(async () => { throw new Error('validation failed'); });
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.current, true);

  const ambiguous = await buildRunner().runner(async () => { throw new ApiNetworkError(); });
  assert.equal(ambiguous.status, 'ambiguous');
  assert.equal(ambiguous.current, true);

  const lock = createStaffSubmissionLock();
  let release;
  const first = lock.run(() => new Promise((done) => { release = done; }));
  const blocked = createStaffMutationRunner({
    lock,
    withAccessToken: (operation) => operation('token'),
    invalidate: async () => {},
    captureLifecycle: () => ({ isCurrent: () => true }),
  });
  const outcome = await blocked(async () => ({ staffId: 8 }));
  assert.equal(outcome.status, 'blocked');
  assert.equal(outcome.submitted, false);
  release({ staffId: 7 });
  await first;
});

test('a malformed successful mutation response is uncertain and requests reconciliation', async () => {
  const error = new Error('invalid Staff response');
  error.code = 'STAFF_RESPONSE_INVALID';
  const outcome = await buildRunner().runner(async () => { throw error; });
  const failures = [];

  assert.equal(outcome.status, 'ambiguous');
  assert.equal(resolveStaffMutationOutcome(outcome, {
    onFailure: (_error, status) => failures.push(status),
  }), 'ambiguous');
  assert.deepEqual(failures, ['ambiguous']);
});

test('an arbitrary programming SyntaxError remains a rejected mutation', async () => {
  const outcome = await buildRunner().runner(async () => { throw new SyntaxError('implementation bug'); });

  assert.equal(outcome.status, 'rejected');
});

test('a real unreadable successful mutation response is uncertain', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => new Response('{', { status: 201, headers: { 'content-type': 'application/json' } }),
  });
  const api = createStaffApi(client);
  const outcome = await buildRunner().runner(() => api.createStaff({ fullName: 'Aye Aye' }, { accessToken: 'token' }));

  assert.equal(outcome.status, 'ambiguous');
  assert.equal(outcome.error.code, 'RESPONSE_PARSE_FAILED');
});

function authentication(accessToken, userId = 12) {
  return {
    accessToken,
    user: { userId, email: `staff${userId}@example.test`, role: { roleId: 3, name: 'Trainer' } },
  };
}

test('a real Session Manager prevents an old mutation from invalidating after a session change', async () => {
  const manager = createSessionManager({ authApi: { login: async () => authentication('token-b', 13) } });
  manager.acceptAuthentication(authentication('token-a'));
  let invalidations = 0;
  const runner = createStaffMutationRunner({
    lock: createStaffSubmissionLock(),
    withAccessToken: manager.withAccessToken,
    captureAuthenticatedSession: manager.captureAuthenticatedScope,
    isCurrentAuthenticatedSession: manager.isCurrentAuthenticatedScope,
    invalidate: async () => { invalidations += 1; },
    captureLifecycle: () => ({ isCurrent: () => true }),
  });

  const outcome = await runner(async () => {
    const staff = await manager.withAccessToken(async () => ({ staffId: 7 }));
    await manager.login({ email: 'other@example.test', password: 'password123' });
    return staff;
  });

  assert.equal(outcome.status, 'obsolete-session');
  assert.equal(invalidations, 0);
});

test('a real Session Manager detects session changes during invalidation but permits same-session rotation', async () => {
  const manager = createSessionManager({ authApi: { login: async () => authentication('token-b', 13) } });
  manager.acceptAuthentication(authentication('token-a'));
  let switchDuringInvalidation = true;
  const runner = createStaffMutationRunner({
    lock: createStaffSubmissionLock(),
    withAccessToken: manager.withAccessToken,
    captureAuthenticatedSession: manager.captureAuthenticatedScope,
    isCurrentAuthenticatedSession: manager.isCurrentAuthenticatedScope,
    invalidate: async () => {
      if (switchDuringInvalidation) await manager.login({ email: 'other@example.test', password: 'password123' });
    },
    captureLifecycle: () => ({ isCurrent: () => true }),
  });

  const obsolete = await runner(() => manager.withAccessToken(async () => ({ staffId: 7 })));
  assert.equal(obsolete.status, 'obsolete-session');

  manager.acceptAuthentication(authentication('token-c', 13));
  switchDuringInvalidation = false;
  const sameSession = await runner(() => manager.withAccessToken(async () => ({ staffId: 7 })));
  assert.equal(sameSession.status, 'success');
});

test('a real Session Manager invalidates the originating scope after same-user reauthentication', async () => {
  const manager = createSessionManager({ authApi: { login: async () => authentication('token-b') } });
  manager.acceptAuthentication(authentication('token-a'));
  let invalidations = 0;
  const runner = createStaffMutationRunner({
    lock: createStaffSubmissionLock(),
    withAccessToken: manager.withAccessToken,
    captureAuthenticatedSession: manager.captureAuthenticatedScope,
    isCurrentAuthenticatedSession: manager.isCurrentAuthenticatedScope,
    invalidate: async () => { invalidations += 1; },
    captureLifecycle: () => ({ isCurrent: () => true }),
  });

  const outcome = await runner(async () => {
    const staff = await manager.withAccessToken(async () => ({ staffId: 7 }));
    await manager.login({ email: 'staff@example.test', password: 'password123' });
    return staff;
  });

  assert.equal(outcome.status, 'obsolete-session');
  assert.equal(invalidations, 0);
});
