import { ApiNetworkError, ApiResponseParseError } from '../../../lib/httpClient.js';
import { ObsoleteSessionError } from '../../auth/session/sessionManager.js';

function isSessionError(error) {
  return error instanceof ObsoleteSessionError || error?.code === 'SESSION_OBSOLETE' || error?.status === 401;
}

function isUncertainMutationError(error) {
  return error instanceof ApiNetworkError
    || error instanceof ApiResponseParseError
    || error?.code === 'STAFF_RESPONSE_INVALID';
}

export function createStaffMutationRunner({ lock, withAccessToken, invalidate, captureLifecycle, captureAuthenticatedSession, isCurrentAuthenticatedSession, onStart = () => {}, onSettle = () => {} }) {
  return async function run(operation, meta = {}) {
    const completion = captureLifecycle();
    const authenticatedSession = captureAuthenticatedSession?.();
    const assertAuthenticatedSession = () => {
      if (captureAuthenticatedSession && (!authenticatedSession || !isCurrentAuthenticatedSession?.(authenticatedSession))) {
        throw new ObsoleteSessionError();
      }
    };
    let staff = null;
    let refreshError = null;

    const request = lock.run(async () => {
      assertAuthenticatedSession();
      staff = await operation();
      assertAuthenticatedSession();
      try {
        if (captureAuthenticatedSession) await invalidate(staff, meta);
        else await withAccessToken(async () => { await invalidate(staff, meta); });
      } catch (error) { refreshError = error; }
      assertAuthenticatedSession();
      return staff;
    });
    if (!request) return { submitted: false, status: 'blocked', current: false, isCurrent: () => false };

    onStart();
    try {
      await request;
    } catch (error) {
      if (isSessionError(error)) {
        return { submitted: true, status: 'obsolete-session', current: false, error, isCurrent: () => false };
      }
      if (isUncertainMutationError(error)) {
        return { submitted: true, status: 'ambiguous', current: completion.isCurrent(), error, isCurrent: completion.isCurrent };
      }
      if (!completion.isCurrent()) {
        return { submitted: true, status: 'obsolete-ui', current: false, error, isCurrent: () => false };
      }
      return { submitted: true, status: 'rejected', current: true, error, isCurrent: completion.isCurrent };
    } finally {
      onSettle();
    }

    if (isSessionError(refreshError)) {
      return { submitted: true, status: 'obsolete-session', current: false, staff, error: refreshError, isCurrent: () => false };
    }
    const current = completion.isCurrent();
    if (refreshError) {
      return { submitted: true, status: 'refresh-failed', current, staff, error: refreshError, isCurrent: completion.isCurrent };
    }
    return { submitted: true, status: 'success', current, staff, isCurrent: completion.isCurrent };
  };
}

export function resolveStaffMutationOutcome(outcome, { onConfirmed, onRefreshFailure, onFailure } = {}) {
  if (!outcome?.submitted || !outcome.isCurrent()) return 'obsolete';
  if (outcome.status === 'success' || outcome.status === 'refresh-failed') {
    onConfirmed?.(outcome);
    if (outcome.status === 'refresh-failed') onRefreshFailure?.(outcome);
    return outcome.status;
  }
  if (outcome.status === 'ambiguous' || outcome.status === 'rejected') {
    onFailure?.(outcome.error, outcome.status);
    return outcome.status;
  }
  return outcome.status;
}
