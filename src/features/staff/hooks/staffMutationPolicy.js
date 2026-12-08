import { eligibleUsersQueryKey, staffDetailsQueryKey } from './staffQueries.js';

export const STAFF_LIST_QUERY_PREFIX = ['staff', 'list'];

export function invalidateStaffMutationQueries(queryClient, { staffId, accountMode } = {}) {
  const invalidations = [
    queryClient.invalidateQueries({ queryKey: STAFF_LIST_QUERY_PREFIX }, { throwOnError: true }),
  ];
  if (Number.isSafeInteger(staffId) && staffId > 0) {
    invalidations.push(queryClient.invalidateQueries({ queryKey: staffDetailsQueryKey(staffId) }, { throwOnError: true }));
  }
  if (accountMode === 'existing') {
    invalidations.push(queryClient.invalidateQueries({ queryKey: eligibleUsersQueryKey }, { throwOnError: true }));
  }
  return Promise.all(invalidations);
}
