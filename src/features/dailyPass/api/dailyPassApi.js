const STORAGE_KEY = 'ironpulse_daily_pass_records_v1';
import { authenticatedFetch } from '../../auth/api/backendAuth';

const PLANS_STORAGE_KEY = 'ironpulse_daily_pass_plans_v1';
export const SETTLE_TARGET_STORAGE_KEY = 'ironpulse_daily_pass_settle_target_v1';

const API_BASE =
  (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';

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
  const res = await authenticatedFetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(
      data?.message || data?.error || `Request failed (${res.status})`
    );
    err.statusCode = res.status;
    err.data = data;
    throw err;
  }

  return data;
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
  try {
    const res = await apiRequest('/daily-pass-plans');
    const list = Array.isArray(res) ? res : res?.data || res?.plans || [];
    if (Array.isArray(list)) return savePlans(list);
  } catch {
    return [];
  }
  return [];
}

export async function updateDailyPassPlan(planId, payload) {
  const data = await apiRequest(`/daily-pass-plans/${encodeURIComponent(planId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data?.data || data?.plan || data;
}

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
      discountAmount = Math.round((basePrice * pct) / 100);
    } else {
      const amt = Number(promo.discount_amount ?? promo.discountValue ?? 0);
      discountAmount = amt;
    }
  }

  discountAmount = Math.max(0, Math.min(basePrice, discountAmount));
  const finalAmount = Math.max(0, basePrice - discountAmount);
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

function readRawRecords() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRawRecords(list) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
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

export function getRecords() {
  return readRawRecords();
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
  const localRecords = readRawRecords();
  const normalized = list.map((item) => {
    const receiptNo =
      item?.payment?.receipt_no ||
      item?.receipt_no ||
      item?.receiptNo ||
      item?.passCode ||
      '';
    const fallback = localRecords.find(
      (record) =>
        String(record?.receipt_no || record?.passCode || '') ===
        String(receiptNo)
    );
    return normalizeDbDailyPassRecord(item, fallback);
  });
  if (normalized.length > 0) {
    writeRawRecords(normalized);
  }
  return normalized;
}

export function setPendingSettleTarget(target) {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (!target) {
      window.sessionStorage.removeItem(SETTLE_TARGET_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(
      SETTLE_TARGET_STORAGE_KEY,
      JSON.stringify(target)
    );
  } catch {
    // ignore storage errors
  }
}

export function getPendingSettleTarget() {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(SETTLE_TARGET_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearPendingSettleTarget() {
  setPendingSettleTarget(null);
}

export function lookupGuest({ fullName = '', phone = '' } = {}) {
  const cleanPhone = String(phone || '').trim();
  const cleanName = String(fullName || '').trim().toLowerCase();
  const records = readRawRecords();

  if (cleanName.length < 2 || cleanPhone.length < 6) {
    return {
      found: false,
      visitCount: 0,
      guestId: null,
      fullName,
      phone,
    };
  }

  const matches = records.filter((r) => {
    const rowPhone = String(r.phone || r.guest_phone || '').trim();
    const rowName = String(r.fullName || r.guest_name || '').trim().toLowerCase();
    return rowPhone === cleanPhone && rowName === cleanName;
  });

  const latest = matches[0] || null;

  return {
    found: matches.length > 0,
    visitCount: matches.length,
    guestId: matches.length > 0 && latest?.guest_id ? latest.guest_id : null,
    fullName: latest?.fullName || fullName,
    phone: latest?.phone || phone,
  };
}

function getNextReceiptSeq(records) {
  let maxSeq = 201;
  for (const row of records) {
    const rawNo = String(row.receipt_no || row.passCode || '');
    const match = rawNo.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (!Number.isNaN(n) && n >= maxSeq) {
        maxSeq = n + 1;
      }
    }
  }
  return Math.max(maxSeq, records.length + 202);
}

function getNextGuestSeq(records) {
  let maxGuest = 12;
  for (const row of records) {
    const gId = String(row.guest_id || '');
    const match = gId.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (!Number.isNaN(n) && n > maxGuest) {
        maxGuest = n;
      }
    }
  }
  return maxGuest + 1;
}

function buildLocalSaleRecord(existing, payload) {
  const {
    fullName,
    phone,
    plan,
    joinedDate,
    validUntilDate,
    bonusDays = 0,
    promo = null,
    basePrice = 0,
    discountAmount = 0,
    finalAmount = 0,
    paidAmount = null,
    paymentMethod = 'cash',
    mobileProvider = '',
    paymentStatus = 'paid',
    referenceId = '',
    slipImageName = '',
    slipImagePreview = '',
    stripeReference = '',
  } = payload;

  const seq = getNextReceiptSeq(existing);
  const receiptNo = `RCP-DP-${seq}`;
  const passCode = receiptNo;
  const nowIso = new Date().toISOString();
  const effectiveDate = joinedDate || getTodayISO();
  const lookup = lookupGuest({ fullName, phone });
  const resolvedGuestId =
    lookup.found && lookup.guestId
      ? lookup.guestId
      : `GUEST-${String(getNextGuestSeq(existing)).padStart(2, '0')}`;

  const netFinal = Math.max(0, Number(finalAmount ?? 0));
  const resolvedPaid = Math.min(
    netFinal,
    Math.max(0, Number(paidAmount ?? netFinal))
  );
  const remainingAmount = Math.max(0, netFinal - resolvedPaid);
  const derivedStatus = remainingAmount > 0 ? 'partial' : paymentStatus || 'paid';

  return {
    receipt_no: receiptNo,
    passCode,
    daily_pass_id: `DP-${seq}`,
    guest_id: resolvedGuestId,
    guest_name: String(fullName || '').trim(),
    fullName: String(fullName || '').trim(),
    guest_phone: String(phone || '').trim(),
    phone: String(phone || '').trim(),
    planId: plan?.plan_id ?? plan?.id ?? '',
    planName: plan?.name || 'Daily Pass',
    pass_name: plan?.name || 'Daily Pass',
    item_name_snapshot: plan?.name || 'Daily Pass',
    joinedDate: effectiveDate,
    visit_date: effectiveDate,
    pass_date: effectiveDate,
    validUntilDate: validUntilDate || effectiveDate,
    valid_until_date: validUntilDate || effectiveDate,
    bonusDays: Number(bonusDays || 0),
    bonus_days: Number(bonusDays || 0),
    promo_code_snapshot: promo?.code || null,
    base_amount_snapshot: Number(basePrice ?? netFinal),
    discount_amount_snapshot: Number(discountAmount ?? 0),
    paid_amount_snapshot: resolvedPaid,
    remaining_amount: remainingAmount,
    amount: resolvedPaid,
    payment_method: paymentMethod || 'cash',
    mobile_provider:
      paymentMethod === 'mobile_banking' ? mobileProvider || 'KPay' : '',
    reference_id:
      paymentMethod === 'mobile_banking' ? String(referenceId || '').trim() : '',
    slip_image_name:
      paymentMethod === 'mobile_banking' ? slipImageName || '' : '',
    slip_image_preview:
      paymentMethod === 'mobile_banking' ? slipImagePreview || '' : '',
    stripe_reference:
      paymentMethod === 'card' ? String(stripeReference || '').trim() : '',
    receipt_printed: 0,
    print_count: 0,
    paid_at: nowIso,
    createdAt: nowIso,
    status: derivedStatus,
    payment_history:
      resolvedPaid > 0
        ? [
            {
              date: effectiveDate,
              paidAt: nowIso,
              amount: resolvedPaid,
              paymentMethod: paymentMethod || 'cash',
              mobileProvider:
                paymentMethod === 'mobile_banking'
                  ? mobileProvider || 'KPay'
                  : '',
              referenceId: String(referenceId || '').trim(),
              note: 'Initial payment',
            },
          ]
        : [],
  };
}

export async function createDailyPassSale(payload) {
  const existing = readRawRecords();
  const fallbackRecord = buildLocalSaleRecord(existing, payload);

  const apiPayload = {
    // The payments endpoint creates a Payment row as part of checkout, so it
    // requires the receipt and payment classification alongside the pass data.
    receipt_no: fallbackRecord.receipt_no,
    receiptNo: fallbackRecord.receipt_no,
    payment_type: 'daily',
    paymentType: 'daily',
    fullName: fallbackRecord.fullName,
    full_name: fallbackRecord.fullName,
    guest_name: fallbackRecord.fullName,
    guestPhone: fallbackRecord.phone,
    phone: fallbackRecord.phone,
    guest_phone: fallbackRecord.phone,
    plan_id: payload.plan?.plan_id ?? payload.plan?.id ?? null,
    pass_name: fallbackRecord.planName,
    visit_date: fallbackRecord.visit_date,
    valid_until_date: fallbackRecord.valid_until_date,
    bonus_days: fallbackRecord.bonus_days,
    promo_code: payload.promo?.code || null,
    base_amount: fallbackRecord.base_amount_snapshot,
    paid_amount: fallbackRecord.paid_amount_snapshot,
    payment_method: fallbackRecord.payment_method,
    paymentMethod: fallbackRecord.payment_method,
    mobile_provider: fallbackRecord.mobile_provider || null,
    reference_id: fallbackRecord.reference_id || null,
    payment_proof_url: fallbackRecord.slip_image_preview || null,
    stripe_payment_intent_id: fallbackRecord.stripe_reference || null,
    currency: payload.plan?.currency || 'MMK',
    status: fallbackRecord.status,
  };

  const response = await apiRequest('/payments/daily-pass/checkout', {
    method: 'POST',
    body: JSON.stringify(apiPayload),
  });
  const created = response?.data || response;
  const finalRecord = normalizeDbDailyPassRecord(created, fallbackRecord);

  const nextList = [finalRecord, ...existing];
  writeRawRecords(nextList);
  return finalRecord;
}

export async function settleDailyPassBalance({
  receiptNo = '',
  dailyPassId = '',
  topUpAmount = 0,
  paymentMethod = 'cash',
  mobileProvider = '',
  referenceId = '',
  paidDate = '',
}) {
  const targetReceipt = String(receiptNo || '').trim();
  const targetPassId = String(dailyPassId || '').trim();
  const rawTopUp = Number(
    toEnglishDigits(String(topUpAmount ?? 0)).replace(/[^0-9.]/g, '')
  );

  if (!targetReceipt && !targetPassId) return null;
  if (Number.isNaN(rawTopUp) || rawTopUp <= 0) return null;

  const currentList = readRawRecords();
  let updatedRecord = null;
  const nowIso = new Date().toISOString();
  const effectivePayDate = paidDate || getTodayISO();

  const nextList = currentList.map((row) => {
    const rCode = String(row.receipt_no || row.passCode || '').trim();
    const pId = String(row.daily_pass_id || row.id || '').trim();
    const isMatch =
      (targetReceipt && rCode === targetReceipt) ||
      (targetPassId && pId === targetPassId);

    if (!isMatch) return row;

    const baseAmt = Number(
      row.base_amount_snapshot ??
        (Number(row.paid_amount_snapshot ?? row.amount ?? 0) +
          Number(row.discount_amount_snapshot ?? 0))
    );
    const discountAmt = Number(row.discount_amount_snapshot ?? 0);
    const netPayable = Math.max(0, baseAmt - discountAmt);

    const prevPaid = Number(row.paid_amount_snapshot ?? row.amount ?? 0);
    const currentRemaining =
      row.remaining_amount != null
        ? Math.max(0, Number(row.remaining_amount))
        : Math.max(0, netPayable - prevPaid);

    const appliedTopUp = Math.min(currentRemaining, rawTopUp);
    const nextPaidTotal = Math.min(netPayable, prevPaid + appliedTopUp);
    const nextRemaining = Math.max(0, netPayable - nextPaidTotal);
    const nextStatus = nextRemaining === 0 ? 'paid' : 'partial';

    const prevHistory = Array.isArray(row.payment_history)
      ? row.payment_history
      : [];

    updatedRecord = {
      ...row,
      paid_amount_snapshot: nextPaidTotal,
      amount: nextPaidTotal,
      remaining_amount: nextRemaining,
      status: nextStatus,
      payment_method: paymentMethod || row.payment_method || 'cash',
      mobile_provider:
        paymentMethod === 'mobile_banking'
          ? mobileProvider || row.mobile_provider || 'KPay'
          : row.mobile_provider || '',
      reference_id:
        paymentMethod === 'mobile_banking'
          ? String(referenceId || '').trim() || row.reference_id || ''
          : row.reference_id || '',
      last_topup_at: nowIso,
      payment_history: [
        ...prevHistory,
        {
          date: effectivePayDate,
          paidAt: nowIso,
          amount: appliedTopUp,
          paymentMethod: paymentMethod || row.payment_method || 'cash',
          mobileProvider:
            paymentMethod === 'mobile_banking' ? mobileProvider || 'KPay' : '',
          referenceId: String(referenceId || '').trim(),
          remainingAfter: nextRemaining,
          note:
            nextRemaining === 0
              ? 'Final balance settled'
              : 'Partial balance top-up',
        },
      ],
    };

    return updatedRecord;
  });

  if (updatedRecord) {
    try {
      const res = await apiRequest('/payments/settle', {
        method: 'POST',
        body: JSON.stringify({
          receipt_no: updatedRecord.receipt_no || targetReceipt || null,
          daily_pass_id: updatedRecord.daily_pass_id || targetPassId || null,
          settle_amount: rawTopUp,
          amount: rawTopUp,
          payment_method: paymentMethod || 'cash',
          mobile_provider:
            paymentMethod === 'mobile_banking' ? mobileProvider || 'KPay' : null,
          reference_id: String(referenceId || '').trim() || null,
        }),
      });
      if (res?.data || res?.payment) {
        updatedRecord = normalizeDbDailyPassRecord(res?.data || res, updatedRecord);
      }
    } catch {
      // Keep local updated record if backend settle endpoint is offline
    }

    const finalList = nextList.map((item) =>
      String(item.receipt_no || item.passCode) ===
      String(updatedRecord.receipt_no || updatedRecord.passCode)
        ? updatedRecord
        : item
    );
    writeRawRecords(finalList);
  }

  return updatedRecord;
}

export function recordSlipPrint(receiptNo) {
  if (!receiptNo) return null;

  const currentList = readRawRecords();
  let updatedRecord = null;

  const nextList = currentList.map((row) => {
    const code = row.receipt_no || row.passCode;
    if (code !== receiptNo) return row;

    const nextCount = Number(row.print_count || 0) + 1;
    updatedRecord = {
      ...row,
      receipt_printed: 1,
      print_count: nextCount,
    };
    return updatedRecord;
  });

  if (updatedRecord) {
    writeRawRecords(nextList);
  }

  return updatedRecord;
}
