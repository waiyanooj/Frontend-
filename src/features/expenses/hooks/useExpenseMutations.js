import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { expenseCategoriesApi } from '../api/expenseCategoriesApi.js';
import { expensesApi } from '../api/expensesApi.js';
import { categoryRootKey, expenseRootKey } from './expenseQueries.js';

function useInvalidatingMutation(operation, queryKeys) {
  const { withAccessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables) => withAccessToken(
      (accessToken, signal) => operation(variables, { accessToken, signal }),
    ),
    onSuccess: () => Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

// Expense changes also change the monthly report, which lives under the same root key.
const EXPENSE_KEYS = [expenseRootKey, categoryRootKey];
// Renaming a category changes the names shown on expenses.
const CATEGORY_KEYS = [categoryRootKey, expenseRootKey];

export function useCreateExpense() {
  return useInvalidatingMutation((values, options) => expensesApi.createExpense(values, options), EXPENSE_KEYS);
}

export function useUpdateExpense() {
  return useInvalidatingMutation(({ expenseId, values }, options) => (
    expensesApi.updateExpense(expenseId, values, options)
  ), EXPENSE_KEYS);
}

export function useDeleteExpense() {
  return useInvalidatingMutation(({ expenseId }, options) => (
    expensesApi.deleteExpense(expenseId, options)
  ), EXPENSE_KEYS);
}

export function useCreateCategory() {
  return useInvalidatingMutation((values, options) => (
    expenseCategoriesApi.createCategory(values, options)
  ), CATEGORY_KEYS);
}

export function useUpdateCategory() {
  return useInvalidatingMutation(({ categoryId, values }, options) => (
    expenseCategoriesApi.updateCategory(categoryId, values, options)
  ), CATEGORY_KEYS);
}

export function useDeleteCategory() {
  return useInvalidatingMutation(({ categoryId }, options) => (
    expenseCategoriesApi.deleteCategory(categoryId, options)
  ), CATEGORY_KEYS);
}