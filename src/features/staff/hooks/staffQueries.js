import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { staffApi } from '../api/staffApi.js';
import { ELIGIBLE_ACCOUNT_PAGE_LIMIT, STAFF_PAGE_LIMIT } from '../utils/staffConstants.js';

export const STAFF_QUERY_STALE_TIME = 30_000;
export const SYSTEM_ROLES_QUERY_STALE_TIME = 300_000;
export const ELIGIBLE_USERS_QUERY_STALE_TIME = 0;

const DEFAULT_LIST_LIMIT = STAFF_PAGE_LIMIT;
const LOOKUP_LIMIT = ELIGIBLE_ACCOUNT_PAGE_LIMIT;

function normalizedListQuery({ search = '', status = '', account = 'all', page = 1, limit = DEFAULT_LIST_LIMIT } = {}) {
  return {
    search: String(search).trim(),
    status: String(status),
    ...(account === 'all' ? {} : { account }),
    page: Number(page) || 1,
    limit: Number(limit) || DEFAULT_LIST_LIMIT,
  };
}

export function staffListQueryKey(query) { return ['staff', 'list', normalizedListQuery(query)]; }
export function staffDetailsQueryKey(staffId) { return ['staff', 'detail', staffId]; }
export const systemRolesQueryKey = ['staff', 'system-roles'];
export const eligibleUsersQueryKey = ['staff', 'eligible-users'];

export function normalizeStaffList(data) {
  return { staff: Array.isArray(data?.staff) ? data.staff : [], pagination: data?.pagination || { page: 1, limit: DEFAULT_LIST_LIMIT, total: 0, totalPages: 0 } };
}

export function eligibleUsersNextPage(lastPage) {
  const pagination = lastPage?.pagination;
  return pagination?.page < pagination?.totalPages ? pagination.page + 1 : undefined;
}

function authenticatedQuery(withAccessToken, signal, operation) {
  return withAccessToken((accessToken, authSignal) => operation(accessToken, authSignal), { signal });
}

export function staffListQueryOptions({ withAccessToken, api = staffApi, ...query } = {}) {
  const normalized = normalizedListQuery(query);
  return {
    queryKey: staffListQueryKey(normalized),
    queryFn: ({ signal }) => authenticatedQuery(withAccessToken, signal, (accessToken, authSignal) => api.listStaff({ ...normalized, accessToken, signal: authSignal })),
    select: normalizeStaffList,
    staleTime: STAFF_QUERY_STALE_TIME,
    enabled: typeof withAccessToken === 'function',
  };
}

export function staffDetailsQueryOptions(staffId, { withAccessToken, api = staffApi } = {}) {
  return {
    queryKey: staffDetailsQueryKey(staffId),
    queryFn: ({ signal }) => authenticatedQuery(withAccessToken, signal, (accessToken, authSignal) => api.getStaff(staffId, { accessToken, signal: authSignal })),
    staleTime: STAFF_QUERY_STALE_TIME,
    enabled: Number.isSafeInteger(staffId) && staffId > 0 && typeof withAccessToken === 'function',
  };
}

export function systemRolesQueryOptions({ enabled = true, withAccessToken, api = staffApi } = {}) {
  return {
    queryKey: systemRolesQueryKey,
    queryFn: ({ signal }) => authenticatedQuery(withAccessToken, signal, (accessToken, authSignal) => api.listSystemRoles({ accessToken, signal: authSignal })),
    staleTime: SYSTEM_ROLES_QUERY_STALE_TIME,
    enabled: enabled && typeof withAccessToken === 'function',
  };
}

export function eligibleUsersQueryOptions({ enabled = true, withAccessToken, api = staffApi } = {}) {
  return {
    queryKey: eligibleUsersQueryKey,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => authenticatedQuery(withAccessToken, signal, (accessToken, authSignal) => api.listEligibleUnlinkedUsers({ page: pageParam, limit: LOOKUP_LIMIT, accessToken, signal: authSignal })),
    getNextPageParam: eligibleUsersNextPage,
    staleTime: ELIGIBLE_USERS_QUERY_STALE_TIME,
    enabled: enabled && typeof withAccessToken === 'function',
  };
}

export function useStaffListQuery(options) {
  return useQuery(staffListQueryOptions(options));
}

export function useStaffDetailsQuery(staffId, options = {}) {
  return useQuery(staffDetailsQueryOptions(staffId, options));
}

export function useSystemRolesQuery(options = {}) {
  return useQuery(systemRolesQueryOptions(options));
}

export function useEligibleUsersQuery(options = {}) {
  return useInfiniteQuery(eligibleUsersQueryOptions(options));
}
