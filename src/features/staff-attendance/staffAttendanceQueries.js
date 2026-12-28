import { useQuery } from '@tanstack/react-query';
import { staffAttendanceApi } from '../staff/api/staffAttendanceApi.js';

export const STAFF_ATTENDANCE_QUERY_KEY = ['staff-attendance'];

export function normalizeStaffAttendance(response) {
  return {
    attendances: Array.isArray(response?.data) ? response.data : [],
    pagination: response?.pagination || {
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  };
}

export function staffAttendanceQueryOptions({
  withAccessToken,
  page = 1,
  limit = 10,
  date = '',
  search = '',
} = {}) {
  const filters = { page, limit, date, search: search.trim() };
  return {
    queryKey: [...STAFF_ATTENDANCE_QUERY_KEY, filters],
    queryFn: ({ signal }) =>
      staffAttendanceApi.listAttendances({
        withAccessToken,
        ...filters,
        signal,
      }),
    select: normalizeStaffAttendance,
    enabled: typeof withAccessToken === 'function',
    staleTime: 30_000,
  };
}

export function useStaffAttendanceQuery(options) {
  return useQuery(staffAttendanceQueryOptions(options));
}
