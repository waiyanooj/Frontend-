import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createAppQueryClient, createProtectedQueryClientOwnership } from '../../../lib/queryClient.js';
import { useAuth } from '../hooks/useAuth.js';

export default function AuthenticatedQueryProvider({ children }) {
  const { sessionVersion } = useAuth();
  return <SessionQueryClient key={sessionVersion}>{children}</SessionQueryClient>;
}

function SessionQueryClient({ children }) {
  // This client is stable for ordinary renders and is remounted only at a session boundary.
  const [queryClient] = useState(() => createAppQueryClient());
  const [ownership] = useState(() => createProtectedQueryClientOwnership(queryClient));
  useEffect(() => {
    const release = ownership.acquire();
    return () => { void release(); };
  }, [ownership]);
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
