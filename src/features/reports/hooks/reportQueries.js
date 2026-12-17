import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { reportsApi } from '../api/reportsApi.js';
import { EXPORT_MAX_ROWS, EXPORT_PAGE_SIZE } from '../utils/reportUtils.js';

export const REPORT_QUERY_STALE_TIME = 30_000;
export const reportRootKey = ['reports'];

export function financialReportQueryOptions({ withAccessToken, api = reportsApi, from, to, enabled = true } = {}) {
  return {
    queryKey: [...reportRootKey, 'financial', { from, to }],
    queryFn: ({ signal }) => withAccessToken(
      (accessToken, authSignal) => api.getFinancialReport({ from, to, accessToken, signal: authSignal }),
      { signal },
    ),
    staleTime: REPORT_QUERY_STALE_TIME,
    placeholderData: keepPreviousData,
    enabled: enabled && typeof withAccessToken === 'function',
  };
}

export function useFinancialReportQuery(options) {
  return useQuery(financialReportQueryOptions(options));
}

export function paymentReportQueryOptions({
  withAccessToken, api = reportsApi, enabled = true, from, to, search = '', method = '', type = '', status = 'paid',
  page = 1, limit = 10,
} = {}) {
  const filters = { from, to, search: String(search).trim(), method, type, status, page, limit };
  return {
    queryKey: [...reportRootKey, 'payments', filters],
    queryFn: ({ signal }) => withAccessToken(
      (accessToken, authSignal) => api.getPaymentReport({ ...filters, accessToken, signal: authSignal }),
      { signal },
    ),
    staleTime: REPORT_QUERY_STALE_TIME,
    placeholderData: keepPreviousData,
    enabled: enabled && typeof withAccessToken === 'function',
  };
}

export function usePaymentReportQuery(options) {
  return useQuery(paymentReportQueryOptions(options));
}

/**
 * Loads every payment matching the filters (all pages) for Excel/PDF export, so the
 * file always matches the report total and not just the page on screen.
 */
export async function fetchAllPayments({ withAccessToken, api = reportsApi, ...filters }) {
  const payments = [];
  let page = 1;
  let totalPages = 1;
  while (page <= totalPages && payments.length < EXPORT_MAX_ROWS) {
    const currentPage = page;
    const result = await withAccessToken((accessToken, signal) => api.getPaymentReport({
      ...filters, page: currentPage, limit: EXPORT_PAGE_SIZE, accessToken, signal,
    }));
    payments.push(...result.payments);
    totalPages = result.pagination.totalPages;
    page += 1;
  }
  return payments;
}