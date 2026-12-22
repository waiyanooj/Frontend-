import { httpClient } from '../../../lib/httpClient.js';

function contractError(message) {
  const error = new Error(message);
  error.code = 'EXPENSE_RESPONSE_INVALID';
  return error;
}

function unwrapData(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)
    || !response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
    throw contractError('The server returned an invalid Expense response.');
  }
  return response.data;
}

function expenseRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !Number.isSafeInteger(value.expenseId) || value.expenseId < 1
    || typeof value.amount !== 'number') {
    throw contractError('The server returned an invalid Expense record.');
  }
  return value;
}

function checkPagination(pagination) {
  if (!pagination || typeof pagination !== 'object' || Array.isArray(pagination)
    || !Number.isSafeInteger(pagination.page) || pagination.page < 1
    || !Number.isSafeInteger(pagination.limit) || pagination.limit < 1
    || !['total', 'totalPages'].every((key) => Number.isSafeInteger(pagination[key]) && pagination[key] >= 0)) {
    throw contractError('The server returned invalid Expense pagination.');
  }
}

function paginatedExpenses(value) {
  if (!Array.isArray(value?.expenses) || typeof value?.summary?.totalAmount !== 'number') {
    throw contractError('The server returned an invalid Expense list.');
  }
  checkPagination(value.pagination);
  value.expenses.forEach(expenseRecord);
  return value;
}

function monthlyReport(value) {
  const report = value?.report;
  if (!report || typeof report !== 'object'
    || typeof report.month !== 'string'
    || !['totalIncome', 'totalExpenses', 'netProfit'].every((key) => typeof report[key] === 'number')
    || !Array.isArray(report.expensesByCategory)) {
    throw contractError('The server returned an invalid financial report.');
  }
  return report;
}

function queryPath(path, values) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') query.set(name, String(value));
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

export function createExpensesApi(client = httpClient) {
  return {
    async listExpenses({ search, categoryId, from, to, page, limit, accessToken, signal } = {}) {
      return paginatedExpenses(unwrapData(await client.get(
        queryPath('/expenses', { search, categoryId, from, to, page, limit }),
        { accessToken, signal },
      )));
    },

    async getMonthlyReport({ month, accessToken, signal } = {}) {
      return monthlyReport(unwrapData(await client.get(
        queryPath('/expenses/report', { month }),
        { accessToken, signal },
      )));
    },

    async createExpense(values, { accessToken, signal } = {}) {
      return expenseRecord(unwrapData(
        await client.post('/expenses', { json: values, accessToken, signal }),
      ).expense);
    },

    async updateExpense(expenseId, values, { accessToken, signal } = {}) {
      return expenseRecord(unwrapData(
        await client.put(`/expenses/${expenseId}`, { json: values, accessToken, signal }),
      ).expense);
    },

    async deleteExpense(expenseId, { accessToken, signal } = {}) {
      await client.delete(`/expenses/${expenseId}`, { accessToken, signal });
    },
  };
}

export const expensesApi = createExpensesApi();