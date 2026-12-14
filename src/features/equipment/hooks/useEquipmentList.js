import { useCallback, useEffect, useState } from 'react';
import { useEquipmentListQuery } from './equipmentQueries.js';
import { EQUIPMENT_PAGE_LIMIT } from '../utils/equipmentConstants.js';

const SEARCH_DEBOUNCE_MS = 300;

export function useEquipmentList({ api, withAccessToken } = {}) {
  const [search, setSearchValue] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [condition, setConditionValue] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useEquipmentListQuery({
    search: debouncedSearch,
    condition,
    page,
    limit: EQUIPMENT_PAGE_LIMIT,
    withAccessToken,
    api,
  });
  const data = query.data || {
    equipment: [],
    pagination: { page, limit: EQUIPMENT_PAGE_LIMIT, total: 0, totalPages: 0 },
  };

  const setSearch = useCallback((value) => { setSearchValue(value); setPage(1); }, []);
  const setCondition = useCallback((value) => { setConditionValue(value); setPage(1); }, []);

  return {
    equipment: query.error?.status === 403 ? [] : data.equipment,
    pagination: data.pagination,
    loading: query.isLoading,
    fetching: query.isFetching,
    error: query.error || null,
    denied: query.error?.status === 403,
    search,
    condition,
    page,
    setSearch,
    setCondition,
    setPage,
    retry: query.refetch,
  };
}