import { validateCheckout } from '../../payments/api/checkout.js';
import { isDailyPassPlanAvailable } from '../utils/dailyPassPlans.js';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import { buildDailyPassPlanPayload } from '../../../lib/planInput.js';

const PLANS_STORAGE_KEY = 'ironpulse_daily_pass_plans_v1';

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

function toEnglishDigits(str = '') {
  return String(str).replace(/[\u1040-\u1049]/g, (ch) => MM_DIGIT_MAP[ch] || ch);
}

async function apiRequest(path, options = {}) {
  return authenticatedApiRequest(
    String(options.method || 'GET').toLowerCase(),
    path,
    {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    },
  );
}

export function sanitizePhoneInput(rawValue = '') {
  const digitsOnly = toEnglishDigits(String(rawValue || '')).replace(/\D/g, '');
  if (!digitsOnly) return '09';
  if (digitsOnly.startsWith('09')) {
    return digitsOnly.slice(0, 11);
  }
  return `09${digitsOnly.replace(/^0+/, '')}`.slice(0, 11);
}

export function formatMMK(value) {
  const num = Number(value || 0);
  return `${num.toLocaleString('en-US')} MMK`;
}

function toLocalDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO() {
  return toLocalDateISO(new Date());
}

export function isValidMyanmarPhone(phone = '') {
  return /^09\d{9}$/.test(String(phone).trim());
}

export function getPlans() {
  return [];
}

export function savePlans(nextPlans) {
  const safe = Array.isArray(nextPlans) ? nextPlans : [];
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(safe));
    } catch {
      // ignore storage errors
    }
  }
  return safe;
}

export async function fetchDailyPassPlans() {
  const res = await apiRequest('/daily-pass-plans');
  const list = Array.isArray(res) ? res : res?.data || res?.plans;
  if (!Array.isArray(list)) {
    throw new Error('Daily pass plans endpoint returned an unrecognized response.');
  }
  return savePlans(list);
}

export function createDailyPassPlanUpdater(request = apiRequest) {
  return async function updateDailyPassPlan(planId, payload) {
    const data = await request(`/daily-pass-plans/${encodeURIComponent(planId)}`, {
      method: 'PATCH',
      body: JSON.stringify(buildDailyPassPlanPayload(payload)),
    });
    return data?.data || data?.plan || data;
  };
}

export const updateDailyPassPlan = createDailyPassPlanUpdater();

export async function fetchDailyPassPromotions() {
  const res = await apiRequest('/promotions');
  const list = Array.isArray(res) ? res : res?.data || res?.promotions || [];
  if (!Array.isArray(list)) {
    throw new Error('Promotions endpoint returned an unrecognized response.');
  }
  return list.filter((promotion) => {
    const status = String(promotion?.status || '').toLowerCase();
    return (
      promotion?.active !== false &&
      promotion?.is_active !== false &&
      status !== 'inactive' &&
      status !== 'expired'
    );
  });
}

function addDaysISO(dateStr, daysToAdd) {
  const parts = String(dateStr || '').split('-').map(Number);
  const base =
    parts.length === 3 && parts.every((n) => !Number.isNaN(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  if (Number.isNaN(base.getTime())) return getTodayISO();
  base.setDate(base.getDate() + Number(daysToAdd || 0));
  return toLocalDateISO(base);
}

export function calculatePassPricing({ plan, promo, joinedDate, today }) {
  const basePrice = Number(plan?.price ?? plan?.base_price ?? 0);
  const effectiveJoinedDate = joinedDate || today || getTodayISO();
  const bonusDays = Number(promo?.bonus_days ?? promo?.bonusDays ?? 0);

  let discountAmount = 0;
  const benefitType = promo?.benefit_type || promo?.discountType;
  if (promo && basePrice > 0) {
    if (benefitType === 'discount_percent' || benefitType === 'percent') {
      const pct = Number(promo.discount_percent ?? promo.discountValue ?? 0);
      discountAmount = Math.round((basePrice * pct) / 100 / 100) * 100;
    } else {
      const amt = Number(promo.discount_amount ?? promo.discountValue ?? 0);
      discountAmount = amt;
    }
  }

  discountAmount = Math.max(0, Math.min(basePrice, discountAmount));
  const finalAmount = Math.max(0, Math.round((basePrice - discountAmount) * 100) / 100);
  const duration = Math.max(1, Number(plan?.duration_days ?? plan?.durationDays ?? 1));
  const validUntilDate = addDaysISO(
    effectiveJoinedDate,
    Math.max(0, duration - 1) + bonusDays
  );

  return {
    basePrice,
    discountAmount,
    finalAmount,
    effectiveJoinedDate,
    validUntilDate,
    bonusDays,
  };
}

function normalizeDbDailyPassRecord(row, fallback = {}) {
  const dp = row?.dailyPass || row?.daily_pass || row || {};
  const pay = row?.payment || row ||
    (Array.isArray(dp?.payments) && dp.payments.length > 0 ? dp.payments[0] : {});
  const guest = row?.guest || pay?.guest || {};

  const guestName =
    guest.fullName || guest.full_name || dp.guest_name || dp.full_name || dp.fullName || row?.guest_name || row?.fullName || row?.full_name || fallback.fullName || fallback.guest_name || '';
  const guestPhone =
    guest.phone || dp.guest_phone || dp.guestPhone || dp.phone || row?.guest_phone || row?.guestPhone || row?.phone || fallback.phone || fallback.guest_phone || '';
  const visitDate = String(
    dp.visit_date ||
      row?.joinedDate ||
      row?.pass_date ||
      row?.paid_at || fallback.joinedDate ||
      getTodayISO()
  ).slice(0, 10);
  const passName =
    dp.pass_name || dp.name ||
    pay?.item_name_snapshot ||
    row?.planName ||
    dp.tier ||
    fallback.planName ||
    'Daily Pass';
  const receiptNo =
    pay?.receipt_no || pay?.receiptNo || row?.receipt_no || row?.receiptNo || row?.passCode || fallback.receipt_no || '';

  const baseAmt = Number(
    pay?.base_amount_snapshot ??
      dp.base_price ??
      row?.base_amount_snapshot ??
      fallback.basePrice ??
      0
  );
  const discountAmt = Number(
    pay?.discount_amount_snapshot ??
      dp.discount_amount ??
      row?.discount_amount_snapshot ??
      fallback.discountAmount ??
      0
  );
  const paidAmt = Number(
    pay?.paid_amount_snapshot ??
      pay?.amount ??
      dp.paid_amount ??
      row?.paid_amount_snapshot ??
      row?.amount ??
      fallback.paidAmount ??
      0
  );
  const remainingAmt = Number(
    pay?.remaining_amount ??
      dp.remaining_amount ??
      row?.remaining_amount ??
      Math.max(0, baseAmt - discountAmt - paidAmt)
  );
  const promotion = row?.promotion || row?.promo || pay?.promotion || {};
  const bonusDays = Number(
    dp.bonus_days ??
      dp.bonusDays ??
      row?.bonus_days ??
      row?.bonusDays ??
      pay?.bonus_days ??
      promotion.bonus_days ??
      promotion.bonusDays ??
      fallback.bonusDays ??
      0
  );
  const validUntilDate =
    dp.valid_until_date ||
    dp.validUntilDate ||
    row?.valid_until_date ||
    row?.validUntilDate ||
    pay?.guest_active_until ||
    guest.activeUntil ||
    fallback.validUntilDate ||
    '';
  const receiptPrinted = Math.max(
    Number(pay?.receipt_printed ?? dp.receipt_printed ?? row?.receipt_printed) || 0,
    Number(fallback.receipt_printed) || 0
  );
  const printCount = Math.max(
    Number(pay?.print_count ?? dp.print_count ?? row?.print_count) || 0,
    Number(fallback.print_count) || 0
  );

  return {
    ...fallback,
    ...dp,
    ...pay,
    ...row,
    payment_id: pay?.payment_id ?? row?.payment_id ?? null,
    daily_pass_id: row?.daily_pass_id ?? dp.daily_pass_id ?? dp.id ?? null,
    guest_id: row?.guest_id ?? guest.guestId ?? guest.guest_id ?? null,
    receipt_no: receiptNo,
    passCode: receiptNo || row?.passCode || '',
    guest_name: guestName,
    fullName: guestName,
    guest_phone: guestPhone,
    phone: guestPhone,
    visit_date: visitDate,
    joinedDate: visitDate,
    pass_date: visitDate,
    payment_method:
      pay?.payment_method ??
      pay?.paymentMethod ??
      dp.payment_method ??
      row?.payment_method ??
      fallback.payment_method ??
      'cash',
    mobile_provider:
      pay?.mobile_provider ??
      pay?.mobileProvider ??
      dp.mobile_provider ??
      row?.mobile_provider ??
      fallback.mobile_provider ??
      null,
    bonus_days: bonusDays,
    bonusDays,
    valid_until_date: String(validUntilDate).slice(0, 10),
    validUntilDate: String(validUntilDate).slice(0, 10),
    receipt_printed: receiptPrinted,
    print_count: printCount,
    planName: passName,
    item_name_snapshot: pay?.item_name_snapshot || passName,
    promo_code_snapshot:
      pay?.promo_code_snapshot ??
      row?.promo_code_snapshot ??
      fallback.promoCode ??
      null,
    base_amount_snapshot: baseAmt,
    discount_amount_snapshot: discountAmt,
    paid_amount_snapshot: paidAmt,
    remaining_amount: remainingAmt,
    amount: paidAmt,
    status: pay?.status || dp.status || row?.status || (remainingAmt > 0 ? 'partial' : 'paid'),
  };
}

function readApiList(payload, keys) {
  let value = payload;
  for (let depth = 0; depth < 5; depth += 1) {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== 'object') return null;

    const list = [...keys, 'rows', 'items', 'results']
      .map((key) => value[key])
      .find(Array.isArray);
    if (list) return list;

    const next = value.data ?? value.result ?? value.payload;
    if (next === undefined || next === value) return null;
    value = next;
  }
  return null;
}

export async function fetchDailyPasses(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      search.set(k, String(v).trim());
    }
  });
  const qs = search.toString();
  const data = await apiRequest(`/payments?payment_type=daily${qs ? `&${qs}` : ''}`);
  const list = readApiList(data, [
    'payments',
    'dailyPasses',
    'daily_passes',
    'records',
  ]);
  if (!Array.isArray(list)) {
    throw new Error('Daily Pass records endpoint returned an unrecognized response.');
  }
  return list.map((item) => normalizeDbDailyPassRecord(item));
}

export async function createDailyPassSale(payload, request = authenticatedApiRequest) {
  const { plan, paymentMethod = 'cash', fullName, phone, joinedDate, promo } = payload;
  validateCheckout(paymentMethod);
  if (!isDailyPassPlanAvailable(plan)) {
    throw new Error('Select an active, announced daily pass.');
  }
  const amount = Number(payload.paidAmount);
  if (!Number.isFinite(amount) || amount <= 0 || amount !== Number(payload.finalAmount)) {
    throw new Error('Daily passes must be paid in full.');
  }
  const isMobile = paymentMethod === 'mobile_banking';
  const response = await request('post', '/payments/daily-pass/checkout', {
    json: {
      guest_name: fullName.trim(),
      guest_phone: phone.trim(),
      plan_id: plan.daily_pass_id ?? plan.plan_id ?? plan.id,
      pass_name: plan.name || plan.tier,
      visit_date: joinedDate,
      promo_code: promo?.code || null,
      paid_amount: amount,
      payment_method: paymentMethod,
      mobile_provider: isMobile ? payload.mobileProvider : null,
      reference_id: isMobile ? payload.referenceId?.trim() || null : null,
      payment_proof_url: isMobile ? payload.slipImagePreview || null : null,
      status: 'paid',
    },
    csrf: true,
  });
  const result = response?.data ?? response;
  const payment = result?.payment;
  if (!payment?.payment_id || !payment.receipt_no || payment.status !== 'paid' ||
      payment.payment_type !== 'daily' || Number(payment.remaining_amount) !== 0) {
    throw new Error('Sale was not confirmed. Check Payments before retrying.');
  }
  return normalizeDbDailyPassRecord(result, { fullName, phone, joinedDate });
}
