import { QueryClient } from '@tanstack/react-query';

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000, gcTime: 300_000, refetchOnWindowFocus: true, refetchOnReconnect: true },
      mutations: {
        retry: false,
        // "always" starts immediately while offline instead of pausing for reconnection.
        networkMode: 'always',
      },
    },
  });
}

export async function disposeProtectedQueryClient(queryClient, { isActive = () => false } = {}) {
  if (isActive()) return false;
  await queryClient.cancelQueries();
  if (isActive()) return false;
  queryClient.clear();
  return true;
}

export function createProtectedQueryClientOwnership(queryClient) {
  let activeOwner = null;
  let nextOwner = 0;

  return {
    acquire() {
      const owner = ++nextOwner;
      activeOwner = owner;
      return async () => {
        // StrictMode re-runs effect setup before this microtask can retire the client.
        await Promise.resolve();
        if (activeOwner !== owner) return false;
        activeOwner = null;
        return disposeProtectedQueryClient(queryClient, { isActive: () => activeOwner !== null });
      };
    },
  };
}
