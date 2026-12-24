
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { staffAttendanceApi } from '../staff/api/staffAttendanceApi.js';
import { STAFF_ATTENDANCE_QUERY_KEY } from './staffAttendanceQueries.js';

export function useStaffAttendanceMutations({ withAccessToken } = {}) {
  const queryClient = useQueryClient();

  // Create Attendance Mutation
  const createMutation = useMutation({
    mutationFn: (data) =>
      staffAttendanceApi.createAttendance(data, {
        withAccessToken,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: STAFF_ATTENDANCE_QUERY_KEY,
      }),
  });

  // Check-in Mutation
  
  const checkInMutation = useMutation({
    mutationFn: (staffId) =>
      staffAttendanceApi.checkIn(staffId, { withAccessToken }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: STAFF_ATTENDANCE_QUERY_KEY,
      }),
  });

  // Check-out Mutation
  const checkOutMutation = useMutation({
    mutationFn: (staffId) =>
      staffAttendanceApi.checkOut(staffId, { withAccessToken }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: STAFF_ATTENDANCE_QUERY_KEY,
      }),
  });

  // Delete Attendance Mutation
  const deleteMutation = useMutation({
    mutationFn: (attendanceId) =>
      staffAttendanceApi.deleteAttendance(attendanceId, {
        withAccessToken,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: STAFF_ATTENDANCE_QUERY_KEY,
      }),
  });

  return {
    createAttendance: createMutation.mutateAsync,
    checkIn: checkInMutation.mutateAsync,
    checkOut: checkOutMutation.mutateAsync,
    deleteAttendance: deleteMutation.mutateAsync,

    isCreating: createMutation.isPending,
    isCheckingIn: checkInMutation.isPending,
    isCheckingOut: checkOutMutation.isPending,
    isDeleting: deleteMutation.isPending,

    createError: createMutation.error,
    checkInError: checkInMutation.error,
    checkOutError: checkOutMutation.error,
    deleteError: deleteMutation.error,
  };
}
