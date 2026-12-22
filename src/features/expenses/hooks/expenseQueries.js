import { useQuery } from '@tanstack/react-query';
import { expenseCategoriesApi } from '../api/expenseCategoriesApi.js';
import { expensesApi } from '../api/expensesApi.js';
import { CATEGORY_OPTIONS_LIMIT, EXPENSE_PAGE_LIMIT } from '../utils/expenseConstants.js';

export const EXPENSE_QUERY_STALE_TIME = 30_000;
export const expenseRootKey = ['expenses'];
export const categoryRootKey = ['expense-categories'];

const EMPTY_PAGINATION = { page: 1, limit: EXPENSE_PAGE_LIMIT, total: 0, totalPages: 0 };

export function expenseListQueryOptions({
  withAccessToken, api = expensesApi, enabled = true, search = '', categoryId = '', from = '', to = '', page = 1,
  limit = EXPENSE_PAGE_LIMIT,
} = {}) {
  const query = { search: String(search).trim(), categoryId: String(categoryId), from, to, page: Number(page) || 1, limit };
  return {
    queryKey: [...expenseRootKey, 'list', query],
    queryFn: ({ signal }) => withAccessToken(
      (accessToken, authSignal) => api.listExpenses({ ...query, accessToken, signal: authSignal }),
      { signal },
    ),
    select: (data) => ({
      expenses: Array.isArray(data?.expenses) ? data.expenses : [],
      summary: data?.summary || { totalAmount: 0 },
      pagination: data?.pagination || EMPTY_PAGINATION,
    }),
    staleTime: EXPENSE_QUERY_STALE_TIME,
    enabled: enabled && typeof withAccessToken === 'function',
  };
}

export function useExpenseListQuery(options) {
  return useQuery(expenseListQueryOptions(options));
}

export function monthlyReportQueryOptions({ withAccessToken, api = expensesApi, month } = {}) {
  return {
    queryKey: [...expenseRootKey, 'report', month],
    queryFn: ({ signal }) => withAccessToken(
      (accessToken, authSignal) => api.getMonthlyReport({ month, accessToken, signal: authSignal }),
      { signal },
    ),
    staleTime: EXPENSE_QUERY_STALE_TIME,
    enabled: Boolean(month) && typeof withAccessToken === 'function',
  };
}

export function useMonthlyReportQuery(options) {
  return useQuery(monthlyReportQueryOptions(options));
}

export function categoryListQueryOptions({
  withAccessToken, api = expenseCategoriesApi, search = '', status = '', page = 1, limit = EXPENSE_PAGE_LIMIT,
} = {}) {
  const query = { search: String(search).trim(), status, page: Number(page) || 1, limit };
  return {
    queryKey: [...categoryRootKey, 'list', query],
    queryFn: ({ signal }) => withAccessToken(
      (accessToken, authSignal) => api.listCategories({ ...query, accessToken, signal: authSignal }),
      { signal },
    ),
    select: (data) => ({
      categories: Array.isArray(data?.categories) ? data.categories : [],
      pagination: data?.pagination || EMPTY_PAGINATION,
    }),
    staleTime: EXPENSE_QUERY_STALE_TIME,
    enabled: typeof withAccessToken === 'function',
  };
}

export function useCategoryListQuery(options) {
  return useQuery(categoryListQueryOptions(options));
}

/** Every category (up to the API maximum), used by dropdowns. */
export function useCategoryOptions(withAccessToken) {
  const query = useCategoryListQuery({ withAccessToken, page: 1, limit: CATEGORY_OPTIONS_LIMIT });
  return { categories: query.data?.categories || [], loading: query.isLoading };
}