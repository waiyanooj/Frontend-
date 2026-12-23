import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from '../api/notificationsApi.js';

const authQuery = (withAccessToken, run) => ({ signal }) => withAccessToken((accessToken, authSignal) => run(accessToken, authSignal), { signal });
export function notificationListQueryOptions({ withAccessToken, sessionVersion, page = 1, status = 'all', api = notificationsApi } = {}) {
  return { queryKey: ['notifications', sessionVersion, 'list', page, status], queryFn: authQuery(withAccessToken, (accessToken, signal) => api.list({ accessToken, signal, page, status })), enabled: typeof withAccessToken === 'function', refetchInterval: 30_000, refetchIntervalInBackground: true };
}
export function unreadCountQueryOptions({ withAccessToken, sessionVersion, api = notificationsApi } = {}) {
  return { queryKey: ['notifications', sessionVersion, 'unread-count'], queryFn: authQuery(withAccessToken, (accessToken, signal) => api.unreadCount({ accessToken, signal })), enabled: typeof withAccessToken === 'function', refetchInterval: 30_000, refetchIntervalInBackground: true };
}
export function announcementQueryOptions({ withAccessToken, sessionVersion, role, page = 1, api = notificationsApi } = {}) {
  return { queryKey: ['notifications', sessionVersion, 'announcements', page], queryFn: authQuery(withAccessToken, (accessToken, signal) => api.listAnnouncements({ accessToken, signal, page })), enabled: role === 'Admin' && typeof withAccessToken === 'function' };
}
export function notificationMutationOptions({ withAccessToken, sessionVersion, queryClient, role, api = notificationsApi }) {
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['notifications', sessionVersion] });
  const invoke = (method, admin = false) => async value => {
    if (admin && role !== 'Admin') throw new Error('Admin access required.');
    return withAccessToken((accessToken, signal) => api[method]({ accessToken, signal, ...(typeof value === 'object' && value !== null ? value : value === undefined ? {} : { id: value }) }));
  };
  return Object.fromEntries([['markRead', false], ['markAllRead', false], ['createAnnouncement', true], ['archiveAnnouncement', true]].map(([method, admin]) => [method, { mutationFn: invoke(method, admin), onSuccess: invalidate }]));
}
export const useNotificationList = options => useQuery(notificationListQueryOptions(options));
export const useUnreadCount = options => useQuery(unreadCountQueryOptions(options));
export const useAnnouncementHistory = options => useQuery(announcementQueryOptions(options));
export function useNotificationActions(options) {
  const queryClient = useQueryClient();
  const mutations = notificationMutationOptions({ ...options, queryClient });
  return { markRead: useMutation(mutations.markRead), markAllRead: useMutation(mutations.markAllRead), createAnnouncement: useMutation(mutations.createAnnouncement), archiveAnnouncement: useMutation(mutations.archiveAnnouncement) };
}
