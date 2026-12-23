import { httpClient } from '../../../lib/httpClient.js';

export function createDashboardApi(client = httpClient) {
  return {
    async getDashboard({ accessToken, signal } = {}) {
      const response = await client.get('/dashboard', { accessToken, signal });
      if (!response?.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
        const error = new Error('The server returned an invalid dashboard response.');
        error.code = 'DASHBOARD_RESPONSE_INVALID';
        throw error;
      }
      return response.data;
    },
  };
}
export const dashboardApi = createDashboardApi();
