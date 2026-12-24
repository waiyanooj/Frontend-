
import { httpClient } from '../../../lib/httpClient.js';

function contractError(message) {
  const error = new Error(message);
  error.code = 'CLASS_SCHEDULE_RESPONSE_INVALID';
  return error;
}

function unwrapData(response) {
  if (
    !response ||
    typeof response !== 'object' ||
    Array.isArray(response) ||
    !response.data
  ) {
    throw contractError('The server returned an invalid Class Schedule response.');
  }

  return response.data;
}

function validId(value, field) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Number.isSafeInteger(value[field]) &&
    value[field] > 0
  );
}

function validateClass(value) {
  if (!validId(value, 'classId')) {
    throw contractError('The server returned an invalid Class Schedule record.');
  }

  return value;
}

function validateTrainer(value) {
  if (!validId(value, 'trainerId')) {
    throw contractError('The server returned an invalid Trainer record.');
  }

  return value;
}

function authenticatedOptions(accessToken, signal) {
  return { accessToken, signal };
}

export function createClassesApi(client = httpClient) {
  return {
    async listClassSchedules({ status, trainerId, accessToken, signal } = {}) {
      const query = new URLSearchParams();

      if (status) query.set('status', status);
      if (trainerId) query.set('trainerId', String(trainerId));

      const search = query.toString();
      const path = search
        ? `/class-schedules?${search}`
        : '/class-schedules';

      const data = unwrapData(
        await client.get(path, authenticatedOptions(accessToken, signal))
      );

      if (!Array.isArray(data) || !data.every(validateClass)) {
        throw contractError('The server returned an invalid Class Schedule list.');
      }

      return data;
    },

    async listTrainers({ accessToken, signal } = {}) {
      const response = unwrapData(
        await client.get(
          '/trainers',
          authenticatedOptions(accessToken, signal)
        )
      );

      const data = response.trainers;

      if (!Array.isArray(data) || !data.every(validateTrainer)) {
        throw contractError('The server returned an invalid Trainer list.');
      }

      return data;
    },

    async getClassSchedule(classId, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.get(
          `/class-schedules/${classId}`,
          authenticatedOptions(accessToken, signal)
        )
      );

      return validateClass(data);
    },

    async createClassSchedule(schedule, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.post('/class-schedules', {
          json: schedule,
          ...authenticatedOptions(accessToken, signal),
          csrf: true,
        })
      );

      return validateClass(data);
    },

    async updateClassSchedule(classId, schedule, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.put(`/class-schedules/${classId}`, {
          json: schedule,
          ...authenticatedOptions(accessToken, signal),
          csrf: true,
        })
      );

      return validateClass(data);
    },

    async deleteClassSchedule(classId, { accessToken, signal } = {}) {
      return client.delete(
        `/class-schedules/${classId}`,
        {
          ...authenticatedOptions(accessToken, signal),
          csrf: true,
        }
      );
    },
  };
}

export const classesApi = createClassesApi();
