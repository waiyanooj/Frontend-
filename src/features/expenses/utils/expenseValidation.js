import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_STATUSES,
  EXPENSE_DESCRIPTION_MAX_LENGTH,
} from './expenseConstants.js';

const moneyFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function formatMoney(value) {
  return `${moneyFormat.format(Number(value) || 0)} MMK`;
}

export function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function pad(number) {
  return String(number).padStart(2, '0');
}

export function todayText(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function currentMonthText(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function expenseFormValues(expense, today = todayText()) {
  if (!expense) return { categoryId: '', expenseDate: today, amount: '', description: '' };
  return {
    categoryId: String(expense.categoryId ?? ''),
    expenseDate: expense.expenseDate ?? today,
    amount: expense.amount === undefined || expense.amount === null ? '' : String(expense.amount),
    description: expense.description ?? '',
  };
}

/**
 * Mirrors the backend rules (EXP-01, EXP-02) for instant feedback. The server
 * validates again. Returns { errors, payload }; payload is null on errors.
 */
export function validateExpenseForm(values) {
  const errors = {};

  const categoryId = Number(values.categoryId);
  if (!values.categoryId || !Number.isSafeInteger(categoryId) || categoryId < 1) {
    errors.categoryId = 'Choose a category.';
  }

  const date = String(values.expenseDate ?? '').trim();
  if (!date) errors.expenseDate = 'Expense date is required.';
  else if (!isValidDate(date)) errors.expenseDate = 'Enter a valid date.';

  const amountText = String(values.amount ?? '').trim();
  let amount = null;
  if (!amountText) {
    errors.amount = 'Amount is required.';
  } else if (!/^\d+(\.\d+)?$/.test(amountText)) {
    errors.amount = 'Amount must be a positive number.';
  } else if (Number(amountText) <= 0) {
    errors.amount = 'Amount must be greater than 0.';
  } else if (!/^\d{1,10}(\.\d{1,2})?$/.test(amountText)) {
    errors.amount = 'Use at most 10 digits and 2 decimal places.';
  } else {
    amount = Number(amountText);
  }

  const description = String(values.description ?? '').trim();
  if (!description) errors.description = 'Description is required.';
  else if (Array.from(description).length > EXPENSE_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Description must not exceed ${EXPENSE_DESCRIPTION_MAX_LENGTH} characters.`;
  }

  if (Object.keys(errors).length > 0) return { errors, payload: null };
  return { errors, payload: { categoryId, expenseDate: date, amount, description } };
}

export function categoryFormValues(category) {
  return { name: category?.name ?? '', status: category?.status ?? 'Active' };
}

export function validateCategoryForm(values) {
  const errors = {};
  const name = String(values.name ?? '').trim();
  if (!name) errors.name = 'Category name is required.';
  else if (Array.from(name).length > CATEGORY_NAME_MAX_LENGTH) {
    errors.name = `Name must not exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`;
  }
  if (!CATEGORY_STATUSES.some((status) => status.value === values.status)) {
    errors.status = 'Choose a status.';
  }
  if (Object.keys(errors).length > 0) return { errors, payload: null };
  return { errors, payload: { name, status: values.status } };
}

/** Categories a person may pick for an expense: Active ones, plus the one already on the record. */
export function selectableCategories(categories, currentCategoryId) {
  return categories.filter(
    (category) => category.status === 'Active' || category.categoryId === Number(currentCategoryId),
  );
}