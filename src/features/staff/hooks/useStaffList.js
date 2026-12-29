import { useCallback, useEffect, useState } from 'react';
import { useStaffListQuery } from './staffQueries.js';
import { STAFF_PAGE_LIMIT } from '../utils/staffConstants.js';

const SEARCH_DEBOUNCE_MS = 300;

export function useStaffList({ api, withAccessToken } = {}) {
  const [search, setSearchValue] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatusValue] = useState('');
  const [account, setAccountValue] = useState('all');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useStaffListQuery({ search: debouncedSearch, status, account, page, limit: STAFF_PAGE_LIMIT, withAccessToken, api });
  const data = query.data || { staff: [], pagination: { page, limit: STAFF_PAGE_LIMIT, total: 0, totalPages: 0 } };
  const setSearch = useCallback((value) => { setSearchValue(value); setPage(1); }, []);
  const setStatus = useCallback((value) => { setStatusValue(value); setPage(1); }, []);
  const setAccount = useCallback((value) => { setAccountValue(value); setPage(1); }, []);
  return {
    staff: query.error?.status === 403 ? [] : data.staff,
    pagination: data.pagination,
    loading: query.isLoading,
    fetching: query.isFetching,
    error: query.error || null,
    denied: query.error?.status === 403,
    search, status, account, page,
    setSearch, setStatus, setAccount, setPage,
    retry: query.refetch,
    pageLimit: STAFF_PAGE_LIMIT,
  };
}
