import { STAFF_EMAIL_MAX_LENGTH } from './staffConstants.js';

export function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= STAFF_EMAIL_MAX_LENGTH;
}
