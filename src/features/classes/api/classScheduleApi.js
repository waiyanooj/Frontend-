
import { httpClient } from '../../../lib/httpClient.js';
import { sessionManager } from '../../auth/session/sessionManager.js';

async function request(method, path, options = {}) {
  return sessionManager.withAccessToken((accessToken, signal) =>
    httpClient[method](path, {
      ...options,
      accessToken,
      signal,
    })
  );
}

const classScheduleApi = {
  async getAll() {
    const result = await request('get', '/class-schedules');
    return result.data;
  },

  async getTrainers() {
    const result = await request('get', '/class-schedules/trainers');
    return result.data;
  },

  async getById(id) {
    const result = await request('get', `/class-schedules/${id}`);
    return result.data;
  },

  async create(data) {
    const result = await request('post', '/class-schedules', {
      json: data,
    });
    return result.data;
  },

  async update(id, data) {
    const result = await request('put', `/class-schedules/${id}`, {
      json: data,
    });
    return result.data;
  },

  async delete(id) {
    return request('delete', `/class-schedules/${id}`);
  },
};

export default classScheduleApi;
export { classScheduleApi };
