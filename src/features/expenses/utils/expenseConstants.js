export const EXPENSE_PAGE_LIMIT = 10;
export const EXPENSE_DESCRIPTION_MAX_LENGTH = 255;
export const CATEGORY_NAME_MAX_LENGTH = 80;
export const CATEGORY_OPTIONS_LIMIT = 100;

export const CATEGORY_STATUSES = Object.freeze([
  { value: 'Active', label: 'Active', tone: 'green' },
  { value: 'Inactive', label: 'Inactive', tone: 'red' },
]);

export function categoryStatusMeta(value) {
  return CATEGORY_STATUSES.find((status) => status.value === value)
    || { value, label: value || '—', tone: 'amber' };
}