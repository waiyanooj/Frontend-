import { sessionManager } from '../features/auth/session/sessionManager.js';
import { httpClient } from './httpClient.js';

export function createAuthenticatedApiRequest(
  client = httpClient,
  withAccessToken = sessionManager.withAccessToken,
) {
  return (method, path, options = {}) => withAccessToken(
    (accessToken, signal) => client[method](path, {
      ...options,
      accessToken,
      signal: signal || options.signal,
    }),
    { signal: options.signal },
  );
}

export const authenticatedApiRequest = createAuthenticatedApiRequest();
