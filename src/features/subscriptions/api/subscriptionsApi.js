import money from '../../../utils/formatCurrency';

const DAY_MS = 86400000;

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  '/api';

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

function getPaymentRemainingAmount(payment = {}) {
  const candidates = [
    payment?.remaining_amount,
    payment?.balance_due,
    payment?.due_amount,
    payment?.unpaid_amount,
    payment?.pending_amount,
  ];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      return num;
    }
  }
  return 0;
}

/**
 * Additive helper: collects partial/open payment counts & history for a subscription
 * without changing existing fetchSubscriptionsFromApi() behavior.
 */
export function buildSubscriptionPaymentSummary(payments = [], sub = {}) {
  const subId = String(sub?.subscription_id ?? sub?.id ?? '').trim();
  const memberId = String(sub?.member_id ?? '').trim();
  const memberCode = String(sub?.member_code ?? '').trim();
  const list = Array.isArray(payments) ? payments : [];

  const matched = list.filter((p) => {
    const pSubId = String(p?.subscription_id ?? p?.sub_id ?? '').trim();
    if (subId && pSubId) return pSubId === subId;

    const pMemberId = String(p?.member_id ?? '').trim();
    const pMemberCode = String(p?.member_code ?? p?.payer_code ?? '').trim();
    return (
      (memberId && pMemberId === memberId) ||
      (memberCode && pMemberCode === memberCode)
    );
  });

  const openPayments = matched.filter((p) => {
    const status = String(p?.status || '').toLowerCase();
    const rem = getPaymentRemainingAmount(p);
    return ['partial', 'pending', 'unpaid'].includes(status) && rem > 0;
  });

  const receipts = Array.from(
    new Set(
      matched
        .map((p) => String(p?.receipt_no || p?.receiptNo || '').trim())
        .filter(Boolean)
    )
  );

  return {
    payment_count: matched.length,
    open_payment_count: openPayments.length,
    receipts,
    payment_history: matched,
  };
}

export async function fetchSubscriptionsFromApi() {
  const [subRes, payRes] = await Promise.all([
    fetch(`${API_BASE}/subscriptions`),
    fetch(`${API_BASE}/payments`).catch(() => null),
  ]);
  if (!subRes.ok) {
    throw new Error(`Failed to fetch subscriptions (${subRes.status})`);
  }
  const json = await subRes.json();
  const rows = Array.isArray(json)
    ? json
    : json?.data || json?.subscriptions || [];

  let payments = [];
  if (payRes && payRes.ok) {
    const payJson = await payRes.json().catch(() => null);
    payments = Array.isArray(payJson)
      ? payJson
      : payJson?.data || payJson?.payments || [];
  }

  if (!Array.isArray(payments) || !payments.length) {
    return rows;
  }

  const openBalanceByMember = new Map();
  payments.forEach((p) => {
    const status = String(p?.status || '').toLowerCase();
    const rem = Number(p?.remaining_amount ?? p?.balance_due ?? 0);
    if (!['partial', 'pending'].includes(status) || !(rem > 0)) return;

    const memberId = String(p?.member_id ?? '').trim();
    const memberCode = String(p?.member_code ?? p?.payer_code ?? '').trim();
    const keys = [memberId, memberCode].filter(Boolean);
    const receiptNo = String(p?.receipt_no || p?.receiptNo || '').trim();

    keys.forEach((key) => {
      const prev = openBalanceByMember.get(key) || {
        remaining_amount: 0,
        receipt_no: '',
        status,
      };
      openBalanceByMember.set(key, {
        remaining_amount: Math.max(prev.remaining_amount, rem),
        receipt_no: receiptNo || prev.receipt_no,
        status: 'partial',
      });
    });
  });

  return rows.map((row) => {
    const memberId = String(row?.member_id ?? '').trim();
    const memberCode = String(row?.member_code ?? '').trim();
    const openInfo =
      openBalanceByMember.get(memberId) ||
      openBalanceByMember.get(memberCode) ||
      null;

    if (!openInfo) return row;

    return {
      ...row,
      has_partial_payment: true,
      has_unsettled_balance: true,
      payment_status: 'partial',
      remaining_amount: openInfo.remaining_amount,
      open_balance_receipt_no: openInfo.receipt_no || row?.last_receipt_no,
      latest_receipt_no: openInfo.receipt_no || row?.latest_receipt_no,
    };
  });
}

export async function renewSubscriptionViaApi(subscriptionId, payload = {}) {
  if (!subscriptionId) return null;
  const res = await fetch(
    `${API_BASE}/subscriptions/${encodeURIComponent(
      String(subscriptionId)
    )}/renew`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to renew subscription (${res.status})`);
  }
  return res.json();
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
  if (!value) return '—';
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
  const months = Math.max(1, Number(durationMonths || 1));
  const cycleDays = months * 30;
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
  const endDateStr = formatDateOnly(endDateVal);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDateStr)) return null;

  const todayStr = getTodayISO(now);
  const endUtc = new Date(`${endDateStr}T00:00:00.000Z`);
  const todayUtc = new Date(`${todayStr}T00:00:00.000Z`);

  if (Number.isNaN(endUtc.getTime()) || Number.isNaN(todayUtc.getTime())) {
    return null;
  }

  return Math.round((endUtc.getTime() - todayUtc.getTime()) / DAY_MS);
}

export function hasReachedEndDate(endDateVal, now = new Date()) {
  if (!endDateVal) return false;
  const end = getMyanmarEndOfDate(endDateVal);
  if (!end) return false;
  return now.getTime() > end.getTime();
}

export function normalizeSubscriptionStatus(sub, resolvedEndDateIso) {
  const raw = String(sub?.status || 'active').toLowerCase();
  if (raw === 'switched') {
    return 'switched';
  }
  if (raw === 'cancel' || raw === 'canceled' || raw === 'cancelled') {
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
  return ['active', 'inactive', 'cancel', 'switched'].includes(raw)
    ? raw
    : 'active';
}

export function isStripeBilling(sub) {
  return String(sub?.billing_provider || '').toLowerCase() === 'stripe';
}

/**
 * - သက်တမ်းမကုန်သေးရင် (today <= end_date): start_date ကို အရင် period အတိုင်း ဆက်ထားပြီး end_date ကိုပဲ တိုးမယ်
 * - သက်တမ်းကုန်သွားပြီးမှ တိုးရင် (today > end_date): start_date က အရင် end_date ရဲ့ နောက်ရက် (+1 day) ကနေ စမယ်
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
  const previousEndDateStr = formatDateOnly(resolvedCurrentEndIso);
  const todayStr = getTodayISO();

  const isAlreadyExpired = /^\d{4}-\d{2}-\d{2}$/.test(previousEndDateStr)
    ? todayStr > previousEndDateStr
    : true;

  const currentStartIso = sub?.start_date
    ? parseDateSafe(sub.start_date).toISOString()
    : resolvedCurrentEndIso;

  const nextStartIso = !isAlreadyExpired
    ? currentStartIso
    : addDaysIso(resolvedCurrentEndIso, 1);

  const baseForEnd = !isAlreadyExpired ? resolvedCurrentEndIso : nextStartIso;
  const nextEndIso = addDaysIso(baseForEnd, cycleDays);

  return {
    paid_date: formatDateOnly(paidDateStr || getTodayISO()),
    previous_end_date: previousEndDateStr,
    is_already_expired: isAlreadyExpired,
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
      start_date: pending.previous_start_date || pending.start_date,
      end_date: pending.previous_end_date,
      duration_months: pending.duration_months,
    },
    paidDate
  );

  const nowIso = new Date().toISOString();
  const expectedAmount = Number(
    pending?.amount ??
      targetSub?.final_price_snapshot ??
      targetSub?.final_amount_snapshot ??
      0
  );
  const nextAmount = Number(paidAmount ?? 0);
  const isFullPaid =
    expectedAmount <= 0 ? nextAmount > 0 : nextAmount >= expectedAmount;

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
    start_date: isFullPaid
      ? period.next_start_iso
      : targetSub?.start_date || period.next_start_iso,
    end_date: isFullPaid
      ? period.next_end_iso
      : targetSub?.end_date || period.next_end_iso,
    ...(isFullPaid
      ? {
          last_paid_date: period.paid_date,
          last_receipt_no: receiptNo || '',
        }
      : {}),
    payment_method: paymentMethod,
    final_amount_snapshot: expectedAmount || nextAmount,
    status: isFullPaid ? 'active' : targetSub?.status || 'active',
    renewal_history: isFullPaid ? [historyEntry, ...prevHistory] : prevHistory,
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