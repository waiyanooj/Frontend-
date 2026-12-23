import { httpClient } from '../../../lib/httpClient.js';

function collection(response) {
  if (!Array.isArray(response?.data) || !response.pagination || !Number.isInteger(response.pagination.total)) {
    throw new Error('The server returned an invalid notifications response.');
  }
  return response;
}
const pathId = id => encodeURIComponent(String(id));
export function createNotificationsApi(client = httpClient) {
  return {
    async list({ accessToken, signal, page = 1, limit = 20, status = 'all' } = {}) {
      return collection(await client.get(`/notifications?page=${page}&limit=${limit}&status=${encodeURIComponent(status)}`, { accessToken, signal }));
    },
    async unreadCount({ accessToken, signal } = {}) {
      const response = await client.get('/notifications/unread-count', { accessToken, signal });
      if (!Number.isInteger(response?.data?.count) || response.data.count < 0) throw new Error('The server returned an invalid unread count.');
      return response.data.count;
    },
    markRead: ({ accessToken, signal, id }) => client.patch(`/notifications/${pathId(id)}/read`, { accessToken, signal }),
    markAllRead: ({ accessToken, signal }) => client.patch('/notifications/read-all', { accessToken, signal }),
    async listAnnouncements({ accessToken, signal, page = 1, limit = 20 } = {}) {
      return collection(await client.get(`/notifications/announcements?page=${page}&limit=${limit}`, { accessToken, signal }));
    },
    createAnnouncement: ({ accessToken, signal, title, message, targetRoles }) => client.post('/notifications/announcements', { accessToken, signal, json: { title, message, targetRoles } }),
    archiveAnnouncement: ({ accessToken, signal, id }) => client.patch(`/notifications/announcements/${pathId(id)}/archive`, { accessToken, signal }),
  };
}
export const notificationsApi = createNotificationsApi();
