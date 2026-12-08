import { ApiHttpError } from '../../../lib/httpClient.js';
import { authApi } from '../api/authApi.js';

function normalizeUser(user) {
  if (
    !user
    || !Number.isSafeInteger(user.userId)
    || user.userId < 1
    || typeof user.email !== 'string'
    || !user.email
    || !user.role
    || !Number.isSafeInteger(user.role.roleId)
    || typeof user.role.name !== 'string'
    || !user.role.name
  ) {
    throw new TypeError('The authentication response is invalid.');
  }

  return {
    id: user.userId,
    auth_id: user.userId,
    name: user.email,
    email: user.email,
    role: user.role.name,
    roleId: user.role.roleId,
  };
}

function normalizeAuthentication(result) {
  if (!result || typeof result.accessToken !== 'string' || !result.accessToken.trim()) {
    throw new TypeError('The authentication response is invalid.');
  }
  return { accessToken: result.accessToken, user: normalizeUser(result.user) };
}

function isUnauthorized(error) {
  return error instanceof ApiHttpError && error.status === 401;
}

function createSnapshot(status, { user = null, error = null, recoverable = false } = {}) {
  return { status, user, error, recoverable };
}

export function createSessionManager({
  authApi: api = authApi,
  BroadcastChannelImpl = typeof window === 'undefined' ? null : globalThis.BroadcastChannel,
  lockManager = typeof window === 'undefined' ? null : globalThis.navigator?.locks,
} = {}) {
  let accessToken = null;
  let snapshot = createSnapshot('unauthenticated');
  let generation = 0;
  let initialization = null;
  let refresh = null;
  const listeners = new Set();
  const channel = typeof BroadcastChannelImpl === 'function'
    ? new BroadcastChannelImpl('ironpulse-auth-session')
    : null;

  function withAuthCookieLock(operation) {
    if (typeof lockManager?.request !== 'function') return operation();
    return lockManager.request('ironpulse-auth-cookie-mutation', { mode: 'exclusive' }, operation);
  }

  function publish() {
    listeners.forEach((listener) => listener(snapshot));
  }

  function setSnapshot(next) {
    snapshot = next;
    publish();
  }

  function invalidate({ error = null, recoverable = false } = {}) {
    generation += 1;
    accessToken = null;
    setSnapshot(createSnapshot('unauthenticated', { error, recoverable }));
  }

  function acceptAuthentication(result) {
    const authentication = normalizeAuthentication(result);
    accessToken = authentication.accessToken;
    generation += 1;
    setSnapshot(createSnapshot('authenticated', { user: authentication.user }));
    return snapshot;
  }

  async function refreshSession(expectedGeneration) {
    if (refresh) return refresh;

    refresh = (async () => {
      try {
        const { authentication, currentUser } = await withAuthCookieLock(async () => {
          const refreshedAuthentication = normalizeAuthentication(await api.refresh());
          return {
            authentication: refreshedAuthentication,
            currentUser: normalizeUser(await api.getCurrentUser(refreshedAuthentication.accessToken)),
          };
        });
        if (
          currentUser.id !== authentication.user.id
          || currentUser.roleId !== authentication.user.roleId
        ) {
          throw new TypeError('The authentication response is inconsistent.');
        }
        if (expectedGeneration !== generation) return null;
        accessToken = authentication.accessToken;
        generation += 1;
        setSnapshot(createSnapshot('authenticated', { user: currentUser }));
        return { accessToken, user: currentUser };
      } catch (error) {
        if (expectedGeneration === generation) {
          if (isUnauthorized(error)) {
            invalidate();
          } else {
            accessToken = null;
            setSnapshot(createSnapshot('error', { error, recoverable: true }));
          }
        }
        throw error;
      } finally {
        refresh = null;
      }
    })();

    return refresh;
  }

  async function initialize() {
    if (initialization) return initialization;
    const expectedGeneration = generation;
    setSnapshot(createSnapshot('initializing'));
    initialization = refreshSession(expectedGeneration)
      .then(() => snapshot)
      .catch(() => snapshot)
      .finally(() => { initialization = null; });
    return initialization;
  }

  async function login(credentials, { signal } = {}) {
    generation += 1;
    const expectedGeneration = generation;
    accessToken = null;
    setSnapshot(createSnapshot('unauthenticated'));
    const authentication = await withAuthCookieLock(() => api.login(credentials, { signal }));
    if (expectedGeneration !== generation) return snapshot;
    const accepted = acceptAuthentication(authentication);
    channel?.postMessage({ type: 'session-changed' });
    return accepted;
  }

  async function withAccessToken(operation, { signal } = {}) {
    const initialToken = accessToken;
    if (!initialToken) throw new ApiHttpError({ status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required.' });

    try {
      return await operation(initialToken, signal);
    } catch (error) {
      if (!isUnauthorized(error) || signal?.aborted) throw error;

      if (accessToken && accessToken !== initialToken) {
        return operation(accessToken, signal);
      }

      try {
        const refreshed = await refreshSession(generation);
        if (!refreshed?.accessToken || signal?.aborted) throw error;
        return operation(refreshed.accessToken, signal);
      } catch {
        throw error;
      }
    }
  }

  async function logout() {
    invalidate();
    const expectedGeneration = generation;
    try {
      const result = await withAuthCookieLock(() => api.logout());
      channel?.postMessage({ type: 'logout' });
      return result;
    } catch (error) {
      if (expectedGeneration === generation) {
        setSnapshot(createSnapshot('unauthenticated', { error, recoverable: true }));
      }
      throw error;
    }
  }

  async function logoutAll() {
    const token = accessToken;
    invalidate();
    const expectedGeneration = generation;
    try {
      const result = await withAuthCookieLock(() => api.logoutAll(token));
      channel?.postMessage({ type: 'logout' });
      return result;
    } catch (error) {
      if (expectedGeneration === generation) {
        setSnapshot(createSnapshot('unauthenticated', { error, recoverable: true }));
      }
      throw error;
    }
  }

  channel?.addEventListener('message', (event) => {
    if (event.data?.type === 'logout' || event.data?.type === 'session-changed') invalidate();
  });

  return {
    acceptAuthentication,
    getAccessToken: () => accessToken,
    getSnapshot: () => snapshot,
    initialize,
    login,
    logout,
    logoutAll,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    withAccessToken,
  };
}

export const sessionManager = createSessionManager();
