import { useCallback, useEffect, useState } from 'react';
import { usePaymentReportQuery } from './reportQueries.js';
import { defaultRange, rangeError } from '../utils/reportUtils.js';

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_LIMIT = 10;

export function usePaymentReport({ withAccessToken, api } = {}) {
  const [range, setRange] = useState(defaultRange);
  const [search, setSearchValue] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [method, setMethodValue] = useState('');
  const [type, setTypeValue] = useState('');
  const [status, setStatusValue] = useState('paid');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const invalidRange = rangeError(range);
  const filters = { from: range.from, to: range.to, search: debouncedSearch, method, type, status };
  const query = usePaymentReportQuery({
    ...filters, page, limit: PAGE_LIMIT, enabled: !invalidRange, withAccessToken, api,
  });

  // Any filter change returns to the first page.
  const reset = useCallback((setter) => (value) => { setter(value); setPage(1); }, []);
  const data = query.data;

  return {
    payments: data?.payments || [],
    summary: data?.summary || { totalAmount: 0, paymentCount: 0, byMethod: [] },
    availableMethods: data?.availableMethods || [],
    pagination: data?.pagination || { page, limit: PAGE_LIMIT, total: 0, totalPages: 0 },
    loading: query.isLoading,
    fetching: query.isFetching,
    error: query.error || null,
    denied: query.error?.status === 403,
    invalidRange,
    filters,
    range, search, method, type, status, page,
    setFrom: reset((from) => setRange((current) => ({ ...current, from }))),
    setTo: reset((to) => setRange((current) => ({ ...current, to }))),
    setSearch: reset(setSearchValue),
    setMethod: reset(setMethodValue),
    setType: reset(setTypeValue),
    setStatus: reset(setStatusValue),
    setPage,
    retry: query.refetch,
  };
}