import { useQuery } from '@tanstack/react-query';
import { equipmentApi } from '../api/equipmentApi.js';
import { EQUIPMENT_PAGE_LIMIT } from '../utils/equipmentConstants.js';

export const EQUIPMENT_QUERY_STALE_TIME = 30_000;
export const equipmentRootKey = ['equipment'];

function normalizedListQuery({ search = '', condition = '', page = 1, limit = EQUIPMENT_PAGE_LIMIT } = {}) {
  return {
    search: String(search).trim(),
    condition: String(condition),
    page: Number(page) || 1,
    limit: Number(limit) || EQUIPMENT_PAGE_LIMIT,
  };
}

export function equipmentListQueryKey(query) {
  return [...equipmentRootKey, 'list', normalizedListQuery(query)];
}

export function normalizeEquipmentList(data) {
  return {
    equipment: Array.isArray(data?.equipment) ? data.equipment : [],
    pagination: data?.pagination || { page: 1, limit: EQUIPMENT_PAGE_LIMIT, total: 0, totalPages: 0 },
  };
}

export function equipmentListQueryOptions({ withAccessToken, api = equipmentApi, ...query } = {}) {
  const normalized = normalizedListQuery(query);
  return {
    queryKey: equipmentListQueryKey(normalized),
    queryFn: ({ signal }) => withAccessToken(
      (accessToken, authSignal) => api.listEquipment({ ...normalized, accessToken, signal: authSignal }),
      { signal },
    ),
    select: normalizeEquipmentList,
    staleTime: EQUIPMENT_QUERY_STALE_TIME,
    enabled: typeof withAccessToken === 'function',
  };
}

export function useEquipmentListQuery(options) {
  return useQuery(equipmentListQueryOptions(options));
}