
import { useQuery } from '@tanstack/react-query';
import { classesApi } from '../api/classesApi.js';

export const CLASS_SCHEDULE_STALE_TIME = 30_000;

export const classSchedulesQueryKey = ['classes', 'list'];
export const classTrainersQueryKey = ['classes', 'trainers'];

function authenticatedQuery(withAccessToken, signal, operation) {
  return withAccessToken(
    (accessToken, authSignal) => operation(accessToken, authSignal),
    { signal }
  );
}

export function classSchedulesQueryOptions({
  withAccessToken,
  api = classesApi,
} = {}) {
  return {
    queryKey: classSchedulesQueryKey,
    queryFn: ({ signal }) =>
      authenticatedQuery(withAccessToken, signal, (accessToken, authSignal) =>
        api.listClassSchedules({
          accessToken,
          signal: authSignal,
        })
      ),
    staleTime: CLASS_SCHEDULE_STALE_TIME,
    enabled: typeof withAccessToken === 'function',
  };
}

export function classTrainersQueryOptions({
  withAccessToken,
  api = classesApi,
} = {}) {
  return {
    queryKey: classTrainersQueryKey,
    queryFn: ({ signal }) =>
      authenticatedQuery(withAccessToken, signal, (accessToken, authSignal) =>
        api.listTrainers({
          accessToken,
          signal: authSignal,
        })
      ),
    staleTime: CLASS_SCHEDULE_STALE_TIME,
    enabled: typeof withAccessToken === 'function',
  };
}

export function useClassSchedulesQuery(options = {}) {
  return useQuery(classSchedulesQueryOptions(options));
}

export function useClassTrainersQuery(options = {}) {
  return useQuery(classTrainersQueryOptions(options));
}
