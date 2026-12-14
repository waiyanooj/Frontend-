import { useEligibleUsersQuery, useSystemRolesQuery } from './staffQueries.js';

export function visibleStaffAccountLookups({ rolesResult = {}, usersResult = {}, includeUsers = false } = {}) {
  const rolesDenied = rolesResult.error?.status === 403;
  const usersDenied = Boolean(includeUsers && usersResult.error?.status === 403);
  const roles = rolesDenied ? [] : (Array.isArray(rolesResult.data) ? rolesResult.data : []);
  const users = usersDenied || !includeUsers
    ? []
    : (usersResult.data?.pages || []).flatMap((entry) => (Array.isArray(entry?.users) ? entry.users : []));
  return { roles, users, rolesDenied, usersDenied, denied: rolesDenied || usersDenied };
}

export function useStaffAccountLookups({ enabled, includeUsers, api, withAccessToken } = {}) {
  const roles = useSystemRolesQuery({ enabled, api, withAccessToken });
  const users = useEligibleUsersQuery({ enabled: enabled && includeUsers, api, withAccessToken });
  const visible = visibleStaffAccountLookups({ rolesResult: roles, usersResult: users, includeUsers });
  return {
    ...visible,
    loading: roles.isLoading || (includeUsers && users.isLoading),
    fetchingMore: users.isFetchingNextPage,
    error: roles.error || (includeUsers ? users.error : null),
    hasMoreUsers: !visible.usersDenied && Boolean(users.hasNextPage),
    loadMoreUsers: users.fetchNextPage,
    retry: () => Promise.all([roles.refetch(), includeUsers ? users.refetch() : Promise.resolve()]),
  };
}
