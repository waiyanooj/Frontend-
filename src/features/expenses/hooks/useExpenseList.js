import { useCallback, useEffect, useState } from 'react';
import { useExpenseListQuery } from './expenseQueries.js';
import { EXPENSE_PAGE_LIMIT } from '../utils/expenseConstants.js';

const SEARCH_DEBOUNCE_MS = 300;

export function useExpenseList({ api, withAccessToken } = {}) {
  const [search, setSearchValue] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryId, setCategoryValue] = useState('');
  const [from, setFromValue] = useState('');
  const [to, setToValue] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const invalidRange = Boolean(from && to && to < from);
  const query = useExpenseListQuery({
    search: debouncedSearch, categoryId, from, to, page, limit: EXPENSE_PAGE_LIMIT,
    enabled: !invalidRange, withAccessToken, api,
  });
  const data = query.data || {
    expenses: [],
    summary: { totalAmount: 0 },
    pagination: { page, limit: EXPENSE_PAGE_LIMIT, total: 0, totalPages: 0 },
  };

  const reset = useCallback((setter) => (value) => { setter(value); setPage(1); }, []);

  return {
    expenses: query.error?.status === 403 ? [] : data.expenses,
    summary: data.summary,
    pagination: data.pagination,
    loading: query.isLoading,
    fetching: query.isFetching,
    error: query.error || null,
    denied: query.error?.status === 403,
    invalidRange,
    search, categoryId, from, to, page,
    setSearch: reset(setSearchValue),
    setCategoryId: reset(setCategoryValue),
    setFrom: reset(setFromValue),
    setTo: reset(setToValue),
    setPage,
    retry: query.refetch,
  };
}