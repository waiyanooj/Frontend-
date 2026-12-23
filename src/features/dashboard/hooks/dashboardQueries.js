import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../api/dashboardApi.js';

export function dashboardQueryOptions({ withAccessToken, sessionVersion, api = dashboardApi } = {}) {
  return {
    queryKey: ['dashboard', sessionVersion],
    queryFn: ({ signal }) => withAccessToken(
      (accessToken, authSignal) => api.getDashboard({ accessToken, signal: authSignal }),
      { signal },
    ),
    enabled: typeof withAccessToken === 'function',
    staleTime: 30_000,
  };
}
export function useDashboardQuery(options) {
  return useQuery(dashboardQueryOptions(options));
}
