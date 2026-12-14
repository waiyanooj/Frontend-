import { STAFF_EMAIL_MAX_LENGTH } from './staffConstants.js';

const PLAIN_SALARY_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/;
const GROUPED_SALARY_PATTERN = /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/;

export function sanitizeStaffPhoneInput(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 11);
}

export function sanitizeStaffSalaryInput(value) {
  return String(value || '').replace(/[^\d,.]/g, '').slice(0, 16);
}

export function normalizeStaffSalary(value) {
  const salary = String(value || '').trim();
  if (!salary) return { valid: true, value: null };
  if (!PLAIN_SALARY_PATTERN.test(salary) && !GROUPED_SALARY_PATTERN.test(salary)) {
    return { valid: false, value: null };
  }
  const normalized = salary.replaceAll(',', '');
  if (!PLAIN_SALARY_PATTERN.test(normalized)) return { valid: false, value: null };
  return { valid: true, value: normalized };
}

export function formatStaffSalary(value) {
  const normalized = normalizeStaffSalary(value);
  if (!normalized.valid || !normalized.value) return 'Not specified';
  const [whole, fraction] = normalized.value.split('.');
  const groupedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${groupedWhole}${fraction ? `.${fraction}` : ''} MMK`;
}

export function staffSalaryTypeLabel(value) {
  return ({ monthly: 'Monthly', daily: 'Daily', hourly: 'Hourly' })[value] || 'Not specified';
}

export function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= STAFF_EMAIL_MAX_LENGTH;
}
