import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiClient } from '../src/lib/httpClient.js';
import { createAuthenticatedApiRequest } from '../src/lib/authenticatedApi.js';

test('authenticated API requests use the /api origin and the active bearer token', async () => {
  const calls = [];
  const client = createApiClient({
    baseUrl: 'http://localhost:3000',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  const withAccessToken = async (operation, { signal } = {}) => (
    operation('test-access-token', signal)
  );
  const request = createAuthenticatedApiRequest(client, withAccessToken);

  const result = await request('get', '/promotions?status=active');

  assert.deepEqual(result, { data: [] });
  assert.equal(calls[0].url, 'http://localhost:3000/api/promotions?status=active');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.headers.get('authorization'), 'Bearer test-access-token');
});

test('authenticated API requests preserve empty collections and JSON request bodies', async () => {
  const calls = [];
  const client = createApiClient({
    baseUrl: 'http://localhost:3000',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  const request = createAuthenticatedApiRequest(
    client,
    async (operation, { signal } = {}) => operation('test-access-token', signal),
  );
  const payload = { amount: 1250 };

  const result = await request('post', '/payments/settle', { json: payload });

  assert.deepEqual(result, { data: [] });
  assert.equal(calls[0].url, 'http://localhost:3000/api/payments/settle');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers.get('authorization'), 'Bearer test-access-token');
  assert.equal(calls[0].options.headers.get('content-type'), 'application/json');
  assert.equal(calls[0].options.body, JSON.stringify(payload));
});
