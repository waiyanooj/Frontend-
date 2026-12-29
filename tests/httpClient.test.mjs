import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ApiHttpError,
  ApiNetworkError,
  ApiResponseParseError,
  createApiClient,
} from '../src/lib/httpClient.js';
import { createAuthApi } from '../src/features/auth/api/authApi.js';

function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

test('client constructs API URLs below the configured trusted origin', async () => {
  const requested = [];
  const client = createApiClient({
    baseUrl: 'http://localhost:3000/',
    fetchImpl: async (url, options) => {
      requested.push({ url, options });
      return jsonResponse({ data: { ok: true } });
    },
  });

  const result = await client.get('/health');

  assert.deepEqual(result, { data: { ok: true } });
  assert.equal(requested[0].url, 'http://localhost:3000/api/health');
  assert.equal(requested[0].options.credentials, 'same-origin');
  await assert.rejects(() => client.get('https://example.test/collect'), /relative API path/);
  await assert.rejects(() => client.get('/../auth/logout'), /must not contain traversal/);
  await assert.rejects(() => client.get('/%2e%2e/auth/logout'), /must remain below \/api/);
});

test('client rejects redirects and never follows an authenticated request to another origin', async () => {
  let request;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ data: { ok: true } });
    },
  });

  await client.get('/auth/me', { accessToken: 'access-token' });

  assert.equal(request.url, 'https://api.example.test/api/auth/me');
  assert.equal(request.options.redirect, 'error');
  assert.equal(request.options.headers.get('authorization'), 'Bearer access-token');
});

test('client serializes JSON and returns successful JSON responses', async () => {
  let request;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ data: { userId: 12 } });
    },
  });

  const result = await client.post('/users', { json: { email: 'staff@example.test' } });

  assert.deepEqual(result, { data: { userId: 12 } });
  assert.equal(request.url, 'https://api.example.test/api/users');
  assert.equal(request.options.headers.get('content-type'), 'application/json');
  assert.equal(request.options.body, '{"email":"staff@example.test"}');
});

test('client surfaces HTTP errors with the backend error contract', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse(
      { error: { code: 'FORBIDDEN', message: 'You do not have permission to perform this action.' } },
      { status: 403 },
    ),
  });

  await assert.rejects(
    () => client.get('/staff'),
    (error) => error instanceof ApiHttpError
      && error.status === 403
      && error.code === 'FORBIDDEN'
      && error.message === 'You do not have permission to perform this action.',
  );
});

test('OTM validation errors and photo errors retain their details without exposing internal failures', async () => {
  const client = createApiClient({ fetchImpl: async url => {
    if (url.endsWith('/image')) return jsonResponse({ error: { code: 'MEMBER_IMAGE_NOT_FOUND', message: 'Photo missing' } }, { status: 404 });
    if (url.endsWith('/register')) return jsonResponse({ error: 'Duplicate member', message: 'Duplicate member' }, { status: 409 });
    return jsonResponse({ message: 'private database details' }, { status: 500 });
  } });
  await assert.rejects(client.get('/members/2/image', { responseType: 'blob' }), { status: 404, code: 'MEMBER_IMAGE_NOT_FOUND' });
  await assert.rejects(client.post('/members/register'), { status: 409, message: 'Duplicate member' });
  await assert.rejects(client.get('/members'), { status: 500, message: 'Request failed with status 500.' });
});

test('client classifies unreadable successful JSON while retaining the HTTP status', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => new Response('{', { status: 201, headers: { 'content-type': 'application/json' } }),
  });

  await assert.rejects(
    () => client.post('/staff', { json: { fullName: 'Aye Aye' } }),
    (error) => error instanceof ApiResponseParseError && error.status === 201 && error.code === 'RESPONSE_PARSE_FAILED',
  );
});

test('client retains authoritative authorization status when an error body is unreadable', async () => {
  for (const status of [401, 403]) {
    const client = createApiClient({
      baseUrl: 'https://api.example.test',
      fetchImpl: async () => new Response('{', { status, headers: { 'content-type': 'application/json' } }),
    });
    await assert.rejects(
      () => client.get('/staff'),
      (error) => error instanceof ApiHttpError && error.status === status && error.code === 'HTTP_ERROR',
    );
  }
});

test('client normalizes network failures without exposing request data', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => { throw new TypeError('network unavailable'); },
  });

  await assert.rejects(
    () => client.get('/health'),
    (error) => error instanceof ApiNetworkError
      && error.message === 'Unable to reach the server. Please try again.',
  );
});

test('client applies optional Bearer, cookie, CSRF, FormData, signal, and blob options safely', async () => {
  let request;
  const signal = new AbortController().signal;
  const form = new FormData();
  form.set('image', new Blob(['image'], { type: 'image/png' }), 'profile.png');
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response('image bytes', { headers: { 'content-type': 'image/webp' } });
    },
  });

  const image = await client.post('/staff/7/image', {
    body: form,
    headers: { 'content-type': 'multipart/form-data' },
    accessToken: 'access-token',
    credentials: 'include',
    csrf: true,
    signal,
    responseType: 'blob',
  });

  assert.equal(await image.text(), 'image bytes');
  assert.equal(request.options.headers.get('authorization'), 'Bearer access-token');
  assert.equal(request.options.headers.get('x-csrf-protection'), '1');
  assert.equal(request.options.headers.has('content-type'), false);
  assert.equal(request.options.credentials, 'include');
  assert.equal(request.options.signal, signal);
});

test('authentication adapter matches Express login, refresh, current-user, and logout contracts', async () => {
  const calls = [];
  const api = createAuthApi({
    post: async (path, options) => {
      calls.push({ method: 'POST', path, options });
      if (path === '/auth/logout' || path === '/auth/logout-all') return { message: 'Logged out.' };
      return { data: { accessToken: 'token', user: { userId: 12, email: 'staff@example.test', role: { roleId: 3, name: 'Trainer' } } } };
    },
    get: async (path, options) => {
      calls.push({ method: 'GET', path, options });
      return { data: { user: { userId: 12, email: 'staff@example.test', role: { roleId: 3, name: 'Trainer' } } } };
    },
  });

  assert.deepEqual(await api.login({ email: 'staff@example.test', password: 'password123' }), {
    accessToken: 'token', user: { userId: 12, email: 'staff@example.test', role: { roleId: 3, name: 'Trainer' } },
  });
  assert.deepEqual(await api.refresh(), {
    accessToken: 'token', user: { userId: 12, email: 'staff@example.test', role: { roleId: 3, name: 'Trainer' } },
  });
  assert.equal((await api.getCurrentUser('token')).email, 'staff@example.test');
  await api.logout();
  await api.logoutAll('token');

  assert.deepEqual(calls, [
    { method: 'POST', path: '/auth/login', options: { json: { email: 'staff@example.test', password: 'password123' }, credentials: 'include', csrf: true, signal: undefined } },
    { method: 'POST', path: '/auth/refresh', options: { credentials: 'include', csrf: true, signal: undefined } },
    { method: 'GET', path: '/auth/me', options: { accessToken: 'token', signal: undefined } },
    { method: 'POST', path: '/auth/logout', options: { credentials: 'include', csrf: true, signal: undefined } },
    { method: 'POST', path: '/auth/logout-all', options: { accessToken: 'token', credentials: 'include', signal: undefined } },
  ]);
});
