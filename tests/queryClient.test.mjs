import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAppQueryClient,
  createProtectedQueryClientOwnership,
  disposeProtectedQueryClient,
} from '../src/lib/queryClient.js';

test('protected QueryClient disables retries and offline mutation pausing', () => {
  const client = createAppQueryClient();
  const defaults = client.getDefaultOptions();
  assert.equal(defaults.queries.retry, false);
  assert.equal(defaults.queries.staleTime, 30_000);
  assert.equal(defaults.queries.gcTime, 300_000);
  assert.equal(defaults.queries.refetchOnWindowFocus, true);
  assert.equal(defaults.queries.refetchOnReconnect, true);
  assert.equal(defaults.mutations.retry, false);
  assert.equal(defaults.mutations.networkMode, 'always');
});

test('disposing a protected QueryClient clears cached session data', async () => {
  const client = createAppQueryClient();
  client.setQueryData(['staff', 'session-one'], { fullName: 'Private staff data' });
  await disposeProtectedQueryClient(client);
  assert.equal(client.getQueryData(['staff', 'session-one']), undefined);
});

test('QueryClient ownership ignores StrictMode cleanup when the same client is immediately reacquired', async () => {
  const client = createAppQueryClient();
  const ownership = createProtectedQueryClientOwnership(client);
  client.setQueryData(['staff', 'session-one'], { fullName: 'Private staff data' });

  const initialCleanup = ownership.acquire();
  const staleRetirement = initialCleanup();
  const activeCleanup = ownership.acquire();

  assert.equal(await staleRetirement, false);
  assert.deepEqual(client.getQueryData(['staff', 'session-one']), { fullName: 'Private staff data' });
  assert.equal(await activeCleanup(), true);
  assert.equal(client.getQueryData(['staff', 'session-one']), undefined);
});

test('actual QueryClient retirement cancels work, clears late completions, and isolates the next client', async () => {
  const previousClient = createAppQueryClient();
  const nextClient = createAppQueryClient();
  const ownership = createProtectedQueryClientOwnership(previousClient);
  let resolveQuery;
  let querySignal;
  const pending = previousClient.fetchQuery({
    queryKey: ['staff', 'session-one'],
    queryFn: ({ signal }) => {
      querySignal = signal;
      return new Promise((resolve) => { resolveQuery = resolve; });
    },
  });
  void pending.catch(() => {});
  await Promise.resolve();

  const release = ownership.acquire();
  assert.equal(await release(), true);
  assert.equal(querySignal.aborted, true);
  resolveQuery({ fullName: 'Late private staff data' });
  await Promise.resolve();

  assert.equal(previousClient.getQueryData(['staff', 'session-one']), undefined);
  assert.equal(nextClient.getQueryData(['staff', 'session-one']), undefined);
  nextClient.setQueryData(['staff', 'session-two'], { fullName: 'New session data' });
  assert.deepEqual(nextClient.getQueryData(['staff', 'session-two']), { fullName: 'New session data' });
  nextClient.clear();
});
