import { httpClient } from '../../../lib/httpClient.js';

function contractError(message) {
  const error = new Error(message);
  error.code = 'REPORT_RESPONSE_INVALID';
  return error;
}

function unwrapData(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)
    || !response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
    throw contractError('The server returned an invalid report response.');
  }
  return response.data;
}

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

function financialReport(value) {
  const report = value?.report;
  if (!report || typeof report !== 'object'
    || !['totalIncome', 'totalExpenses', 'netProfit', 'paymentCount', 'expenseCount'].every((key) => isNumber(report[key]))
    || !['incomeByMethod', 'incomeByType', 'expensesByCategory', 'monthly'].every((key) => Array.isArray(report[key]))) {
    throw contractError('The server returned an invalid financial report.');
  }
  return report;
}

function paymentReport(value) {
  const pagination = value?.pagination;
  if (!Array.isArray(value?.payments)
    || !isNumber(value?.summary?.totalAmount) || !isNumber(value?.summary?.paymentCount)
    || !Array.isArray(value?.summary?.byMethod) || !Array.isArray(value?.availableMethods)
    || !pagination || typeof pagination !== 'object'
    || !['page', 'limit'].every((key) => Number.isSafeInteger(pagination[key]) && pagination[key] >= 1)
    || !['total', 'totalPages'].every((key) => Number.isSafeInteger(pagination[key]) && pagination[key] >= 0)
    || value.payments.some((payment) => !Number.isSafeInteger(payment?.paymentId) || !isNumber(payment.amount))) {
    throw contractError('The server returned an invalid payment report.');
  }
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

export function createReportsApi(client = httpClient) {
  return {
    async getFinancialReport({ from, to, accessToken, signal } = {}) {
      return financialReport(unwrapData(await client.get(
        queryPath('/reports/financial', { from, to }),
        { accessToken, signal },
      )));
    },

    async getPaymentReport({ from, to, search, method, type, status, page, limit, accessToken, signal } = {}) {
      return paymentReport(unwrapData(await client.get(
        queryPath('/reports/payments', { from, to, search, method, type, status, page, limit }),
        { accessToken, signal },
      )));
    },
  };
}

export const reportsApi = createReportsApi();