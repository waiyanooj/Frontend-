import { httpClient } from '../../../lib/httpClient.js';

function contractError(message) {
  const error = new Error(message);
  error.code = 'EXPENSE_CATEGORY_RESPONSE_INVALID';
  return error;
}

function unwrapData(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)
    || !response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
    throw contractError('The server returned an invalid category response.');
  }
  return response.data;
}

function categoryRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !Number.isSafeInteger(value.categoryId) || value.categoryId < 1
    || typeof value.name !== 'string') {
    throw contractError('The server returned an invalid category record.');
  }
  return value;
}

function paginatedCategories(value) {
  const pagination = value?.pagination;
  if (!Array.isArray(value?.categories)
    || !pagination || typeof pagination !== 'object'
    || !['page', 'limit'].every((key) => Number.isSafeInteger(pagination[key]) && pagination[key] >= 1)
    || !['total', 'totalPages'].every((key) => Number.isSafeInteger(pagination[key]) && pagination[key] >= 0)) {
    throw contractError('The server returned an invalid category list.');
  }
  value.categories.forEach(categoryRecord);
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

export function createExpenseCategoriesApi(client = httpClient) {
  return {
    async listCategories({ search, status, page, limit, accessToken, signal } = {}) {
      return paginatedCategories(unwrapData(await client.get(
        queryPath('/expense-categories', { search, status, page, limit }),
        { accessToken, signal },
      )));
    },

    async createCategory(values, { accessToken, signal } = {}) {
      return categoryRecord(unwrapData(
        await client.post('/expense-categories', { json: values, accessToken, signal }),
      ).category);
    },

    async updateCategory(categoryId, values, { accessToken, signal } = {}) {
      return categoryRecord(unwrapData(
        await client.put(`/expense-categories/${categoryId}`, { json: values, accessToken, signal }),
      ).category);
    },

    async deleteCategory(categoryId, { accessToken, signal } = {}) {
      await client.delete(`/expense-categories/${categoryId}`, { accessToken, signal });
    },
  };
}

export const expenseCategoriesApi = createExpenseCategoriesApi();