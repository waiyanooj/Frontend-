import { httpClient } from '../../../lib/httpClient.js';

function contractError(message) {
  const error = new Error(message);
  error.code = 'EQUIPMENT_RESPONSE_INVALID';
  return error;
}

function unwrapData(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)
    || !response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
    throw contractError('The server returned an invalid Equipment response.');
  }
  return response.data;
}

function equipmentRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !Number.isSafeInteger(value.equipmentId) || value.equipmentId < 1) {
    throw contractError('The server returned an invalid Equipment record.');
  }
  return value;
}

function paginatedEquipment(value) {
  const pagination = value?.pagination;
  if (!Array.isArray(value?.equipment)
    || !pagination || typeof pagination !== 'object' || Array.isArray(pagination)
    || !Number.isSafeInteger(pagination.page) || pagination.page < 1
    || !Number.isSafeInteger(pagination.limit) || pagination.limit < 1
    || !['total', 'totalPages'].every((key) => Number.isSafeInteger(pagination[key]) && pagination[key] >= 0)) {
    throw contractError('The server returned invalid Equipment pagination.');
  }
  value.equipment.forEach(equipmentRecord);
  return value;
}

function queryPath(path, values) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') query.set(name, String(value));
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

export function createEquipmentApi(client = httpClient) {
  return {
    async listEquipment({ search, condition, page, limit, accessToken, signal } = {}) {
      return paginatedEquipment(unwrapData(
        await client.get(queryPath('/equipment', { search, condition, page, limit }), { accessToken, signal }),
      ));
    },

    async getEquipment(equipmentId, { accessToken, signal } = {}) {
      return equipmentRecord(unwrapData(
        await client.get(`/equipment/${equipmentId}`, { accessToken, signal }),
      ).equipment);
    },

    async createEquipment(values, { accessToken, signal } = {}) {
      return equipmentRecord(unwrapData(
        await client.post('/equipment', { json: values, accessToken, signal }),
      ).equipment);
    },

    async updateEquipment(equipmentId, values, { accessToken, signal } = {}) {
      return equipmentRecord(unwrapData(
        await client.put(`/equipment/${equipmentId}`, { json: values, accessToken, signal }),
      ).equipment);
    },

    async deleteEquipment(equipmentId, { accessToken, signal } = {}) {
      await client.delete(`/equipment/${equipmentId}`, { accessToken, signal });
    },
  };
}

export const equipmentApi = createEquipmentApi();