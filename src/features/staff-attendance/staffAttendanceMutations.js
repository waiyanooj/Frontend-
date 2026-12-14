import { useMutation, useQueryClient } from '@tanstack/react-query';
import { staffAttendanceApi } from '../staff/api/staffAttendanceApi.js';
import { STAFF_ATTENDANCE_QUERY_KEY } from './staffAttendanceQueries.js';

export function useStaffAttendanceMutations({ withAccessToken } = {}) {
  const queryClient = useQueryClient();

  const checkInMutation = useMutation({
    mutationFn: (staffId) =>
      staffAttendanceApi.checkIn(staffId, { withAccessToken }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: STAFF_ATTENDANCE_QUERY_KEY,
      }),
  });

  const checkOutMutation = useMutation({
    mutationFn: (staffId) =>
      staffAttendanceApi.checkOut(staffId, { withAccessToken }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: STAFF_ATTENDANCE_QUERY_KEY,
      }),
  });

  return {
    checkIn: checkInMutation.mutateAsync,
    checkOut: checkOutMutation.mutateAsync,
    isCheckingIn: checkInMutation.isPending,
    isCheckingOut: checkOutMutation.isPending,
    checkInError: checkInMutation.error,
    checkOutError: checkOutMutation.error,
  };
}
