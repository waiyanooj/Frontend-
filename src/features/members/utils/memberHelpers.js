import { today } from '../../../utils/formatDateTime';

export const ENGLISH_NAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]*$/;
export const MM_PHONE_09_REGEX = /^09\d{9}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MYANMAR_CHAR_REGEX = /[\u1000-\u109F\uAA60-\uAA7F\uA9E0-\uA9FF]/;

const MM_DIGIT_MAP = {
  '၀': '0',
  '၁': '1',
  '၂': '2',
  '၃': '3',
  '၄': '4',
  '၅': '5',
  '၆': '6',
  '၇': '7',
  '၈': '8',
  '၉': '9',
};

export function toEnglishDigits(str = '') {
  return String(str).replace(/[၀-၉]/g, (ch) => MM_DIGIT_MAP[ch] || ch);
}

export function normalizePhoneSearch(raw = '') {
  return toEnglishDigits(raw).replace(/\D/g, '');
}

export function ensureStartsWith09(raw = '') {
  const digits = toEnglishDigits(raw).replace(/\D/g, '').slice(0, 11);
  if (!digits) return '09';
  if (digits.startsWith('09')) return digits;
  if (digits.startsWith('0')) return `09${digits.slice(1, 10)}`;
  return `09${digits.slice(0, 9)}`;
}

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'MB';
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export function formatJoinedDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function getTodayIso() {
  return typeof today === 'function'
    ? today()
    : new Date().toISOString().slice(0, 10);
}

export function formatMoneyAmount(value, currency = 'MMK') {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return `0 ${currency}`;
  return `${num.toLocaleString()} ${currency}`;
}

export function getDaysRemaining(endDateStr) {
  if (!endDateStr) return null;
  const end = new Date(`${endDateStr}T23:59:59+06:30`);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}