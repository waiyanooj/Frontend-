export const STAFF_PAGE_LIMIT = 10;
export const ELIGIBLE_ACCOUNT_PAGE_LIMIT = 100;
export const SALARY_TYPES = Object.freeze(["monthly", "daily", "hourly"]);
export const API_ASSIGNABLE_ROLE_NAMES = new Set([
  "Receptionist",
  "Trainer",
  "Accountant",
]);
export const STAFF_POSITIONS = Object.freeze([
  "Receptionist",
  "Trainer",
  "Head trainer",
  "Yoga coach",
  "Accountant",
  "Manager",
]);
export const STAFF_FULL_NAME_MAX_LENGTH = 150;
export const STAFF_POSITION_MAX_LENGTH = 100;
export const STAFF_EMAIL_MAX_LENGTH = 254;
export const STAFF_PASSWORD_MIN_LENGTH = 8;
export const STAFF_PASSWORD_MAX_LENGTH = 128;
export const MAX_STAFF_IMAGE_BYTES = 2 * 1024 * 1024;
export const SUPPORTED_STAFF_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
