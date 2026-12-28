import money from '../../../utils/formatCurrency.js';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';

const DAY_MS = 86400000;

export const RENEWAL_STORAGE_KEY = 'member_register_renewal';
export const REGISTER_STEP_KEY = 'member_register_step';

const MM_DIGIT_MAP = {
  '\u1040': '0',
  '\u1041': '1',
  '\u1042': '2',
  '\u1043': '3',
  '\u1044': '4',
  '\u1045': '5',
  '\u1046': '6',
  '\u1047': '7',
  '\u1048': '8',
  '\u1049': '9',
};

export function buildSubscriptionPaymentSummary(payments = [], sub = {}) {
  const id = String(sub.subscription_id ?? sub.id ?? '');
  const code = String(sub.subscription_code ?? '');
  const history = (Array.isArray(payments) ? payments : []).filter((row) => {
    if (!row || ['daily', 'class'].includes(row.payment_type)) return false;
    const paymentSubId = String(row.subscription_id ?? row.sub_id ?? '');
    if (paymentSubId) return id !== '' && id === paymentSubId;
    return code !== '' && code === String(row.subscription_code ?? '');
  });
  const open = history.filter((row) =>
    ['partial', 'unpaid', 'pending'].includes(String(row.status || '').toLowerCase()) &&
    Number(row.remaining_amount ?? row.balance_due) > 0
  );
  const balance = open.reduce((total, row) => total + Number(row.remaining_amount ?? row.balance_due), 0);
  const receipts = [...new Set(history.map((row) => row.receipt_no || row.receiptNo).filter(Boolean))];
  return {
    payment_count: history.length,
    open_payment_count: open.length,
    remaining_amount: Math.round(balance * 100) / 100,
    has_partial_payment: open.length > 0,
    open_balance_receipt_no: open[0]?.receipt_no || open[0]?.receiptNo || '',
    latest_receipt_no: receipts[0] || '',
    receipts,
    payment_history: history,
  };
}

export async function fetchSubscriptionsFromApi() {
  const json = await authenticatedApiRequest('get', '/subscriptions');
  return Array.isArray(json) ? json : json?.data || json?.subscriptions || [];
}

export async function renewSubscriptionViaApi(subscriptionId, payload = {}) {
  if (!subscriptionId) return null;
  return authenticatedApiRequest(
    'post',
    `/subscriptions/${encodeURIComponent(String(subscriptionId))}/renew`,
    { json: payload },
  );
}

export async function updateSubscriptionStatusViaApi(subscriptionId, status, request = authenticatedApiRequest) {
  const result = await request('patch', `/subscriptions/${encodeURIComponent(String(subscriptionId))}/status`, { json: { status } });
  if (!result?.subscription) throw new Error('The server did not return the updated subscription.');
  return result.subscription;
}

export function toEnglishDigits(str = '') {
  return String(str).replace(/[\u1040-\u1049]/g, (ch) => MM_DIGIT_MAP[ch] || ch);
}

export function getTodayISO(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Yangon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map(({ type, value }) => [type, value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

export function formatDateOnly(value) {
  if (!value) return 'â€”';
  const match = String(value).trim().match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function parseDateSafe(dateInput) {
  if (!dateInput) return new Date();
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const parsed = new Date(`${dateInput}T00:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }
  const parsed = new Date(dateInput);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function addDaysIso(dateInput, daysToAdd) {
  const safeBase = parseDateSafe(dateInput);
  const next = new Date(safeBase.getTime() + Number(daysToAdd || 0) * DAY_MS);
  return next.toISOString();
}

export function computeEndDateIso(startDateVal, durationMonths = 1) {
  const months = Number(durationMonths || 1);
  const cycleDays = Math.max(30, months * 30);
  return addDaysIso(startDateVal, cycleDays);
}

export function resolveEndDateIso(sub, durationMonths = 1) {
  if (sub?.end_date) {
    const parsed = parseDateSafe(sub.end_date);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return computeEndDateIso(sub?.start_date, durationMonths);
}

function getMyanmarEndOfDate(endDateVal) {
  const endDate = formatDateOnly(endDateVal);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return null;
  const end = new Date(`${endDate}T23:59:59.999+06:30`);
  return Number.isNaN(end.getTime()) ? null : end;
}

export function getDaysRemaining(endDateVal, now = new Date()) {
  if (!endDateVal) return null;
  const end = getMyanmarEndOfDate(endDateVal);
  if (!end) return null;
  return Math.ceil((end.getTime() - now.getTime()) / DAY_MS);
}

export function hasReachedEndDate(endDateVal, now = new Date()) {
  if (!endDateVal) return false;
  const end = getMyanmarEndOfDate(endDateVal);
  if (!end) return false;
  return now.getTime() > end.getTime();
}

export function normalizeSubscriptionStatus(sub, resolvedEndDateIso) {
  const raw = String(sub?.status || 'active').toLowerCase();
  if (
    raw === 'cancel' ||
    raw === 'canceled' ||
    raw === 'cancelled' ||
    raw === 'switched'
  ) {
    return 'cancel';
  }
  if (
    raw === 'inactive' ||
    raw === 'expired' ||
    raw === 'past_due' ||
    raw === 'unpaid'
  ) {
    return 'inactive';
  }
  if (raw === 'active' && hasReachedEndDate(resolvedEndDateIso)) {
    return 'inactive';
  }
  return ['active', 'inactive', 'cancel'].includes(raw) ? raw : 'active';
}

export function isStripeBilling(sub) {
  return String(sub?.billing_provider || '').toLowerCase() === 'stripe';
}

/**
 * Payment date (paid_date) is kept separate from the subscription period,
 * which starts the day AFTER current end_date (e.g. day 30 -> day 31, day 31 -> day 1).
 */
export function computeNextSubscriptionPeriod(sub = {}, paidDateStr = getTodayISO()) {
  const durationMonths =
    Number(
      sub?.duration_months_snapshot ??
        sub?.duration_months ??
        sub?.months ??
        1
    ) || 1;
  const cycleDays = Math.max(30, durationMonths * 30);
  const resolvedCurrentEndIso = resolveEndDateIso(sub, durationMonths);

  const nextStartIso = addDaysIso(resolvedCurrentEndIso, 1);
  const nextEndIso = addDaysIso(nextStartIso, cycleDays);

  return {
    paid_date: formatDateOnly(paidDateStr || getTodayISO()),
    previous_end_date: formatDateOnly(resolvedCurrentEndIso),
    next_start_iso: nextStartIso,
    next_end_iso: nextEndIso,
    next_start_date: formatDateOnly(nextStartIso),
    next_end_date: formatDateOnly(nextEndIso),
    duration_months: durationMonths,
    cycle_days: cycleDays,
  };
}

export function savePendingSubscriptionUpdate(payload) {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(REGISTER_STEP_KEY, 'payment');
      window.sessionStorage.setItem(
        RENEWAL_STORAGE_KEY,
        JSON.stringify(payload)
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export function readPendingSubscriptionUpdate() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(RENEWAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearPendingSubscriptionUpdate() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(RENEWAL_STORAGE_KEY);
      window.sessionStorage.removeItem(REGISTER_STEP_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function formatSubscriptionAmount(amount = 0) {
  return money(Number(amount) || 0);
}

/**
 * Call inside Member Registration "Pay & Complete" when completing a manual subscription update.
 * Updates the active subscription period in-place while preserving previous period history.
 */
export function applySubscriptionRenewalOnPaymentSuccess({
  data,
  save,
  paymentMethod = 'cash',
  paidAmount = 0,
  paidDate = getTodayISO(),
  receiptNo = '',
}) {
  const pending = readPendingSubscriptionUpdate();
  if (!pending || pending.mode !== 'subscription_update') return null;

  const existingSubs = Array.isArray(data?.subscriptions)
    ? data.subscriptions
    : [];
  const targetSub = existingSubs.find(
    (s) =>
      String(s.subscription_id ?? s.id) === String(pending.subscription_id)
  );

  const period = computeNextSubscriptionPeriod(
    targetSub || {
      end_date: pending.previous_end_date,
      duration_months: pending.duration_months,
    },
    paidDate
  );

  const nowIso = new Date().toISOString();
  const nextAmount = Number(
    paidAmount || targetSub?.final_amount_snapshot || pending.amount || 0
  );

  const prevHistory = Array.isArray(targetSub?.renewal_history)
    ? targetSub.renewal_history
    : [];

  const historyEntry = {
    renewed_at: nowIso,
    paid_date: period.paid_date,
    payment_method: paymentMethod,
    receipt_no: receiptNo || '',
    amount: nextAmount,
    previous_start_date: formatDateOnly(targetSub?.start_date),
    previous_end_date: period.previous_end_date,
    new_start_date: period.next_start_date,
    new_end_date: period.next_end_date,
    duration_months: period.duration_months,
  };

  const updatedSub = {
    ...(targetSub || {}),
    subscription_id: pending.subscription_id,
    member_id: targetSub?.member_id ?? pending.member_id ?? null,
    member_code: targetSub?.member_code || pending.member_code || '',
    member_name: targetSub?.member_name || pending.member_name || '',
    plan_id: targetSub?.plan_id ?? pending.plan_id ?? null,
    plan_name_snapshot:
      targetSub?.plan_name_snapshot || pending.plan_name || '',
    duration_months_snapshot: period.duration_months,
    billing_provider: 'manual',
    start_date: period.next_start_iso,
    end_date: period.next_end_iso,
    last_paid_date: period.paid_date,
    last_receipt_no: receiptNo || '',
    payment_method: paymentMethod,
    final_amount_snapshot: nextAmount,
    status: 'active',
    renewal_history: [historyEntry, ...prevHistory],
    updated_at: nowIso,
  };

  if (typeof save === 'function') {
    save('subscriptions', updatedSub);
  }

  renewSubscriptionViaApi(pending.subscription_id, {
    payment_method: paymentMethod,
    paid_amount: nextAmount,
    paid_date: period.paid_date,
    receipt_no: receiptNo || '',
    start_date: period.next_start_iso,
    end_date: period.next_end_iso,
  }).catch(() => {
    // Ignore network error when backend is offline
  });

  clearPendingSubscriptionUpdate();
  return updatedSub;
}
