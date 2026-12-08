import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiHttpError, ApiNetworkError } from '../src/lib/httpClient.js';
import { createSessionManager } from '../src/features/auth/session/sessionManager.js';

const authResult = {
  accessToken: 'access-token',
  user: { userId: 12, email: 'staff@example.test', role: { roleId: 3, name: 'Trainer' } },
};

function unauthorized() {
  return new ApiHttpError({ status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required.' });
}

function createExclusiveLockManager() {
  let tail = Promise.resolve();
  return {
    request(_name, _options, callback) {
      const previous = tail;
      let release;
      tail = new Promise((resolve) => { release = resolve; });
      return previous.then(() => Promise.resolve(callback()).finally(release));
    },
  };
}

function createBroadcastChannelClass() {
  const channels = new Set();
  return class TestBroadcastChannel {
    constructor() {
      this.listeners = new Set();
      channels.add(this);
    }
    addEventListener(type, listener) {
      if (type === 'message') this.listeners.add(listener);
    }
    postMessage(data) {
      for (const channel of channels) {
        if (channel !== this) channel.listeners.forEach((listener) => listener({ data }));
      }
    }
  };
}

test('session manager restores a valid server session without persistent browser tokens', async () => {
  const calls = [];
  const manager = createSessionManager({
    authApi: {
      refresh: async () => { calls.push('refresh'); return authResult; },
      getCurrentUser: async (token) => { calls.push(`me:${token}`); return authResult.user; },
    },
  });

  const result = await manager.initialize();

  assert.equal(result.status, 'authenticated');
  assert.equal(manager.getAccessToken(), 'access-token');
  assert.equal(manager.getSnapshot().user.role, 'Trainer');
  assert.deepEqual(calls, ['refresh', 'me:access-token']);
  assert.equal(Object.keys(globalThis).includes('access-token'), false);
});

test('separate tabs serialize refresh-cookie mutations with an exclusive browser lock', async () => {
  const lockManager = createExclusiveLockManager();
  let activeRefreshes = 0;
  let maximumActiveRefreshes = 0;
  const authApi = {
    refresh: async () => {
      activeRefreshes += 1;
      maximumActiveRefreshes = Math.max(maximumActiveRefreshes, activeRefreshes);
      await Promise.resolve();
      activeRefreshes -= 1;
      return authResult;
    },
    getCurrentUser: async () => authResult.user,
  };
  const firstTab = createSessionManager({ authApi, lockManager });
  const secondTab = createSessionManager({ authApi, lockManager });

  await Promise.all([firstTab.initialize(), secondTab.initialize()]);

  assert.equal(maximumActiveRefreshes, 1);
  assert.equal(firstTab.getSnapshot().status, 'authenticated');
  assert.equal(secondTab.getSnapshot().status, 'authenticated');
});

test('a successful login invalidates other-tab state without broadcasting tokens', async () => {
  const BroadcastChannelImpl = createBroadcastChannelClass();
  const firstTab = createSessionManager({ BroadcastChannelImpl, authApi: { login: async () => authResult } });
  const secondTab = createSessionManager({ BroadcastChannelImpl, authApi: { login: async () => authResult } });
  firstTab.acceptAuthentication(authResult);

  await secondTab.login({ email: 'other@example.test', password: 'password123' });

  assert.equal(firstTab.getSnapshot().status, 'unauthenticated');
  assert.equal(secondTab.getSnapshot().status, 'authenticated');
  assert.equal(firstTab.getAccessToken(), null);
});

test('session manager clears invalid refresh sessions but preserves recoverable network failures', async () => {
  const invalid = createSessionManager({ authApi: { refresh: async () => { throw unauthorized(); } } });
  const unavailable = createSessionManager({ authApi: { refresh: async () => { throw new ApiNetworkError(new Error('offline')); } } });

  assert.equal((await invalid.initialize()).status, 'unauthenticated');
  assert.equal((await unavailable.initialize()).status, 'error');
  assert.equal(unavailable.getSnapshot().recoverable, true);
});

test('session manager rejects unsuccessful or malformed login responses without retaining credentials', async () => {
  const failed = createSessionManager({ authApi: { login: async () => { throw unauthorized(); } } });
  const malformed = createSessionManager({ authApi: { login: async () => ({ accessToken: 'token', user: {} }) } });

  await assert.rejects(() => failed.login({ email: 'staff@example.test', password: 'password123' }), (error) => error.status === 401);
  await assert.rejects(() => malformed.login({ email: 'staff@example.test', password: 'password123' }), /authentication response is invalid/);
  assert.equal(failed.getAccessToken(), null);
  assert.equal(malformed.getSnapshot().status, 'unauthenticated');
});

test('session manager never exposes submitted passwords after failed, expired, or successful sessions', async () => {
  const password = 'not-for-storage';
  const failed = createSessionManager({ authApi: { login: async () => { throw unauthorized(); } } });
  const successful = createSessionManager({ authApi: { login: async () => authResult, logout: async () => ({ message: 'Logged out.' }) } });

  await assert.rejects(() => failed.login({ email: 'staff@example.test', password }), (error) => error.status === 401);
  await successful.login({ email: 'staff@example.test', password });
  await successful.logout();

  for (const snapshot of [failed.getSnapshot(), successful.getSnapshot()]) {
    assert.equal(JSON.stringify(snapshot).includes(password), false);
    assert.equal(Object.hasOwn(snapshot, 'password'), false);
  }
});

test('concurrent 401 requests share one refresh and delayed stale failures reuse the latest token', async () => {
  let resolveRefresh;
  let refreshCount = 0;
  const manager = createSessionManager({
    authApi: {
      refresh: async () => {
        refreshCount += 1;
        return new Promise((resolve) => { resolveRefresh = () => resolve({ ...authResult, accessToken: 'new-token' }); });
      },
      getCurrentUser: async () => authResult.user,
    },
  });
  manager.acceptAuthentication(authResult);
  let firstCalls = 0;
  let secondCalls = 0;
  const first = manager.withAccessToken(async () => {
    if (firstCalls++ === 0) throw unauthorized();
    return 'first retried';
  });
  const second = manager.withAccessToken(async () => {
    if (secondCalls++ === 0) throw unauthorized();
    return 'second retried';
  });
  await Promise.resolve();
  resolveRefresh();
  assert.deepEqual(await Promise.all([first, second]), ['first retried', 'second retried']);
  assert.equal(refreshCount, 1);

  let staleCalls = 0;
  let retriedWith;
  await manager.withAccessToken(async (token) => {
    if (staleCalls++ === 0) {
      manager.acceptAuthentication({ ...authResult, accessToken: 'newer-token' });
      throw unauthorized();
    }
    retriedWith = token;
  });
  assert.equal(retriedWith, 'newer-token');
  assert.equal(refreshCount, 1);
});

test('session manager does not refresh 403 responses or retry a request more than once', async () => {
  let refreshCount = 0;
  const manager = createSessionManager({
    authApi: {
      refresh: async () => { refreshCount += 1; return { ...authResult, accessToken: 'new-token' }; },
      getCurrentUser: async () => authResult.user,
    },
  });
  manager.acceptAuthentication(authResult);
  const forbidden = new ApiHttpError({ status: 403, code: 'FORBIDDEN', message: 'Forbidden' });
  await assert.rejects(() => manager.withAccessToken(async () => { throw forbidden; }), (error) => error === forbidden);
  await assert.rejects(() => manager.withAccessToken(async () => { throw unauthorized(); }), (error) => error.status === 401);
  assert.equal(refreshCount, 1);
});

test('session manager does not refresh canceled requests or use browser storage for credentials', async () => {
  let refreshCount = 0;
  const controller = new AbortController();
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const storage = new Map([['unrelated-browser-data', 'preserved']]);
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: () => { throw new Error('Authentication must not persist credentials.'); },
      removeItem: () => { throw new Error('Authentication must not clear browser storage.'); },
    },
  });
  const manager = createSessionManager({
    authApi: {
      refresh: async () => { refreshCount += 1; return authResult; },
      getCurrentUser: async () => authResult.user,
    },
  });
  try {
    manager.acceptAuthentication(authResult);
    controller.abort();

    await assert.rejects(() => manager.withAccessToken(async () => { throw unauthorized(); }, { signal: controller.signal }), (error) => error.status === 401);
    assert.equal(refreshCount, 0);
    assert.equal(sessionStorage.getItem('unrelated-browser-data'), 'preserved');
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'sessionStorage', originalStorage);
    else delete globalThis.sessionStorage;
  }
});

test('logout invalidates an in-flight refresh and only reports success after the server responds', async () => {
  let resolveRefresh;
  let resolveLogout;
  const manager = createSessionManager({
    authApi: {
      refresh: async () => new Promise((resolve) => { resolveRefresh = () => resolve(authResult); }),
      logout: async () => new Promise((resolve) => { resolveLogout = resolve; }),
    },
  });
  const initialization = manager.initialize();
  const logout = manager.logout();
  resolveRefresh();
  resolveLogout({ message: 'Logged out.' });
  await Promise.all([initialization, logout]);
  assert.equal(manager.getSnapshot().status, 'unauthenticated');
  assert.equal(manager.getAccessToken(), null);
});

test('a stale logout failure cannot overwrite newer authentication state', async () => {
  let rejectLogout;
  const manager = createSessionManager({
    lockManager: null,
    authApi: {
      logout: async () => new Promise((_, reject) => { rejectLogout = reject; }),
    },
  });
  manager.acceptAuthentication(authResult);
  const logout = manager.logout();
  await Promise.resolve();
  manager.acceptAuthentication({ ...authResult, accessToken: 'newer-token' });
  rejectLogout(new Error('offline'));

  await assert.rejects(() => logout, /offline/);
  assert.equal(manager.getSnapshot().status, 'authenticated');
  assert.equal(manager.getAccessToken(), 'newer-token');
});

test('session manager coalesces duplicate initialization and validates login/logout-all contracts', async () => {
  let refreshCount = 0;
  const manager = createSessionManager({
    authApi: {
      refresh: async () => { refreshCount += 1; return authResult; },
      getCurrentUser: async () => authResult.user,
      login: async ({ email, password }) => {
        assert.equal(email, 'staff@example.test');
        assert.equal(password, 'password123');
        return authResult;
      },
      logoutAll: async (token) => { assert.equal(token, 'access-token'); return { message: 'Logged out from all sessions.' }; },
    },
  });
  await Promise.all([manager.initialize(), manager.initialize()]);
  assert.equal(refreshCount, 1);
  await manager.login({ email: 'staff@example.test', password: 'password123' });
  await manager.logoutAll();
  assert.equal(manager.getSnapshot().status, 'unauthenticated');
});
