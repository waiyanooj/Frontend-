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

export class ObsoleteSessionError extends Error {
  constructor() {
    super('The protected operation belongs to an obsolete session.');
    this.name = 'ObsoleteSessionError';
    this.code = 'SESSION_OBSOLETE';
  }
}

export function createSessionManager({
  authApi: api = authApi,
  BroadcastChannelImpl = typeof window === 'undefined' ? null : globalThis.BroadcastChannel,
  lockManager = typeof window === 'undefined' ? null : globalThis.navigator?.locks,
} = {}) {
  let accessToken = null;
  let sessionVersion = 0;
  let snapshot = { ...createSnapshot('unauthenticated'), sessionVersion };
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
    snapshot = { ...next, sessionVersion };
    publish();
  }

  function sameAuthorization(first, second) {
    return first?.id === second?.id
      && first?.roleId === second?.roleId
      && first?.role === second?.role;
  }

  function captureAuthenticatedScope() {
    if (snapshot.status !== 'authenticated' || !accessToken) return null;
    return { sessionVersion, user: snapshot.user };
  }

  function isCurrentAuthenticatedScope(scope) {
    return Boolean(
      scope
      && snapshot.status === 'authenticated'
      && sessionVersion === scope.sessionVersion
      && sameAuthorization(snapshot.user, scope.user),
    );
  }

  function assertCurrentAuthenticatedScope(scope) {
    if (!isCurrentAuthenticatedScope(scope)) throw new ObsoleteSessionError();
  }

  function isCurrentRefreshContext(context) {
    if (generation !== context.generation || sessionVersion !== context.sessionVersion) return false;
    return context.scope
      ? isCurrentAuthenticatedScope(context.scope)
      : snapshot.status === 'initializing';
  }

  function invalidate({ error = null, recoverable = false, status = 'unauthenticated' } = {}) {
    generation += 1;
    sessionVersion += 1;
    accessToken = null;
    setSnapshot(createSnapshot(status, { error, recoverable }));
  }

  function acceptAuthentication(result) {
    const authentication = normalizeAuthentication(result);
    const establishesSession = snapshot.status !== 'authenticated';
    const authorizationChanged = !establishesSession && !sameAuthorization(snapshot.user, authentication.user);
    accessToken = authentication.accessToken;
    generation += 1;
    if (establishesSession || authorizationChanged) sessionVersion += 1;
    setSnapshot(createSnapshot('authenticated', { user: authentication.user }));
    return snapshot;
  }

  async function refreshSession(context) {
    if (!isCurrentRefreshContext(context)) throw new ObsoleteSessionError();
    if (refresh?.sessionVersion === context.sessionVersion) return refresh.promise;

    const refreshRecord = { sessionVersion: context.sessionVersion, promise: null };
    refreshRecord.promise = (async () => {
      try {
        const { authentication, currentUser } = await withAuthCookieLock(async () => {
          if (!isCurrentRefreshContext(context)) throw new ObsoleteSessionError();
          const refreshedAuthentication = normalizeAuthentication(await api.refresh());
          if (!isCurrentRefreshContext(context)) throw new ObsoleteSessionError();
          return {
            authentication: refreshedAuthentication,
            currentUser: normalizeUser(await api.getCurrentUser(refreshedAuthentication.accessToken)),
          };
        });
        if (!isCurrentRefreshContext(context)) throw new ObsoleteSessionError();
        if (
          currentUser.id !== authentication.user.id
          || currentUser.roleId !== authentication.user.roleId
          || currentUser.role !== authentication.user.role
        ) {
          throw new TypeError('The authentication response is inconsistent.');
        }
        if (context.scope && currentUser.id !== context.scope.user.id) {
          invalidate();
          throw new TypeError('The authenticated identity changed during refresh.');
        }
        const establishesSession = snapshot.status !== 'authenticated';
        const authorizationChanged = context.scope && !sameAuthorization(currentUser, context.scope.user);
        accessToken = authentication.accessToken;
        generation += 1;
        if (establishesSession || authorizationChanged) sessionVersion += 1;
        setSnapshot(createSnapshot('authenticated', { user: currentUser }));
        return { accessToken, user: currentUser };
      } catch (error) {
        if (error instanceof ObsoleteSessionError) throw error;
        if (isCurrentRefreshContext(context)) {
          if (isUnauthorized(error)) {
            invalidate();
          } else {
            invalidate({ error, recoverable: true, status: 'error' });
          }
        }
        throw error;
      } finally {
        if (refresh === refreshRecord) refresh = null;
      }
    })();
    refresh = refreshRecord;
    return refreshRecord.promise;
  }

  async function initialize() {
    if (initialization) return initialization;
    const context = { generation, sessionVersion, scope: null };
    setSnapshot(createSnapshot('initializing'));
    initialization = refreshSession(context)
      .then(() => snapshot)
      .catch(() => snapshot)
      .finally(() => { initialization = null; });
    return initialization;
  }

  async function login(credentials, { signal } = {}) {
    invalidate();
    const expectedGeneration = generation;
    const authentication = await withAuthCookieLock(() => (
      expectedGeneration === generation ? api.login(credentials, { signal }) : null
    ));
    if (!authentication || expectedGeneration !== generation) return snapshot;
    const accepted = acceptAuthentication(authentication);
    channel?.postMessage({ type: 'session-changed' });
    return accepted;
  }

  async function withAccessToken(operation, { signal } = {}) {
    const scope = captureAuthenticatedScope();
    const initialToken = accessToken;
    if (!scope || !initialToken) throw new ApiHttpError({ status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required.' });

    const execute = async (token) => {
      assertCurrentAuthenticatedScope(scope);
      const result = await operation(token, signal);
      assertCurrentAuthenticatedScope(scope);
      return result;
    };

    try {
      return await execute(initialToken);
    } catch (error) {
      if (error instanceof ObsoleteSessionError) throw error;
      if (!isUnauthorized(error) || signal?.aborted) throw error;

      assertCurrentAuthenticatedScope(scope);

      if (accessToken && accessToken !== initialToken) {
        return execute(accessToken);
      }

      try {
        const refreshed = await refreshSession({ generation, sessionVersion: scope.sessionVersion, scope });
        assertCurrentAuthenticatedScope(scope);
        if (!refreshed?.accessToken || signal?.aborted) throw error;
        return execute(refreshed.accessToken);
      } catch (recoveryError) {
        if (recoveryError instanceof ObsoleteSessionError || recoveryError instanceof TypeError) throw recoveryError;
        throw error;
      }
    }
  }

  async function logout() {
    invalidate();
    const expectedGeneration = generation;
    try {
      const result = await withAuthCookieLock(() => (
        expectedGeneration === generation ? api.logout() : null
      ));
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
      const result = await withAuthCookieLock(() => (
        expectedGeneration === generation ? api.logoutAll(token) : null
      ));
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
    captureAuthenticatedScope,
    getAccessToken: () => accessToken,
    getSnapshot: () => snapshot,
    initialize,
    isCurrentAuthenticatedScope,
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
