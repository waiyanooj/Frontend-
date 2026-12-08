import { parseStaffId } from './staffDetailsState.js';
import { useStaffDetailsQuery } from './staffQueries.js';

function isObsoleteSession(error) {
  return error?.code === 'SESSION_OBSOLETE' || error?.status === 401;
}

export function staffDetailsView(staffId, query) {
  if (!staffId) return { status: 'invalid', staff: null, error: null, refreshError: null, fetching: false };
  if (query.isLoading && !query.data) return { status: 'loading', staff: null, error: null, refreshError: null, fetching: true };
  if (query.error?.status === 403 || isObsoleteSession(query.error)) {
    return { status: 'denied', staff: null, error: query.error, refreshError: null, fetching: false };
  }
  if (query.error?.status === 404) return { status: 'not-found', staff: null, error: query.error, refreshError: null, fetching: false };
  if (query.error && query.data) {
    return { status: 'success', staff: query.data, error: null, refreshError: query.error, fetching: false };
  }
  if (query.error) return { status: 'error', staff: null, error: query.error, refreshError: null, fetching: false };
  return { status: 'success', staff: query.data || null, error: null, refreshError: null, fetching: query.isFetching };
}

export function shouldCloseStaffDetailsDialog({ activeDialog, pending, status, refreshError }) {
  return Boolean(activeDialog) && !pending && (status !== 'success' || Boolean(refreshError));
}

export function useStaffDetails(staffIdValue, options = {}) {
  const staffId = parseStaffId(staffIdValue);
  const query = useStaffDetailsQuery(staffId, options);
  const retry = async () => {
    const result = await query.refetch();
    if (result.error?.status === 403) return { status: 'denied' };
    if (result.error?.status === 404) return { status: 'not-found' };
    return { status: result.error ? 'error' : 'success', staff: result.data || null };
  };
  return { ...staffDetailsView(staffId, query), retry };
}
