import { validateCheckout } from '../../payments/api/checkout.js';
import { subscriptionDates } from '../../../lib/subscriptionRules.js';
import money from '../../../utils/formatCurrency.js';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import { finishPhotoChange } from './memberPhoto.js';
import { memberNameError } from '../utils/memberNormalization.js';

export const MM_PHONE_09_REGEX = /^09\d{9}$/;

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

function getPlanId(plan) {
  return plan?.plan_id ?? plan?.id ?? null;
}

function getPromoId(promo) {
  return promo?.promotion_id ?? promo?.id ?? null;
}

export async function fetchMembershipSettings(
  authenticatedRequest = authenticatedApiRequest
) {
  const payload = await authenticatedRequest('get', '/membership-settings');
  const rawFee =
    payload?.registration_fee ??
    payload?.registrationFee ??
    payload?.data?.registration_fee ??
    payload?.data?.registrationFee;
  const validType = typeof rawFee === 'number' ||
    (typeof rawFee === 'string' && /^\d+(?:\.\d{1,2})?$/.test(rawFee.trim()));
  const registrationFee = validType ? Number(rawFee) : NaN;

  if (
    rawFee === undefined ||
    rawFee === null ||
    rawFee === '' ||
    !Number.isFinite(registrationFee) ||
    registrationFee < 0
  ) {
    throw new Error(
      'The server did not return a valid configured registration fee.'
    );
  }

  return { registrationFee, registration_fee: registrationFee };
}

function roundMoney(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100) / 100;
}

function parsePendingRegistration(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

const KNOWN_PAYMENT_STATUSES = ['paid', 'partial', 'pending', 'failed', 'refunded'];

function isValidServerAmount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function readServerAmount(...values) {
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'boolean' || typeof value === 'object') return null;
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return null;
    return numeric;
  }
  return null;
}

export function normalizeRegistrationPaymentStatus(
  rawStatus,
  paidAmount,
  remainingAmount,
  context = {}
) {
  const status = String(rawStatus || '').trim().toLowerCase();
  if (!KNOWN_PAYMENT_STATUSES.includes(status)) return 'unconfirmed';
  if (!isValidServerAmount(paidAmount) || !isValidServerAmount(remainingAmount)) {
    return 'unconfirmed';
  }
  if (status === 'failed' || status === 'refunded') return status;
  if (status === 'paid') {
    if (remainingAmount !== 0) return 'unconfirmed';
    if (context.netTotal !== undefined && context.netTotal !== null) {
      if (
        !isValidServerAmount(context.netTotal) ||
        Math.abs(paidAmount - context.netTotal) > 0.01
      ) {
        return 'unconfirmed';
      }
    }
    if (context.hasMember === false || context.hasSubscription === false) {
      return 'unconfirmed';
    }
    return 'paid';
  }
  if (status === 'partial') {
    if (paidAmount <= 0 || remainingAmount <= 0) return 'unconfirmed';
    if (context.netTotal !== undefined && context.netTotal !== null) {
      if (
        !isValidServerAmount(context.netTotal) ||
        Math.abs(paidAmount + remainingAmount - context.netTotal) > 0.01
      ) {
        return 'unconfirmed';
      }
    }
    return 'partial';
  }
  if (status === 'pending') {
    if (paidAmount !== 0 || remainingAmount <= 0) return 'unconfirmed';
    if (context.netTotal !== undefined && context.netTotal !== null) {
      if (
        !isValidServerAmount(context.netTotal) ||
        Math.abs(remainingAmount - context.netTotal) > 0.01
      ) {
        return 'unconfirmed';
      }
    }
    return 'pending';
  }
  return 'unconfirmed';
}

function asPlainObject(value) {
  if (!value || typeof value !== 'object') return null;
  return typeof value.toJSON === 'function' ? value.toJSON() : value;
}

function resolveTimestamp(raw) {
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

function unwrapRegistrationResponse(apiData) {
  const candidate =
    apiData?.data &&
    typeof apiData.data === 'object' &&
    (apiData.data.payment ||
      apiData.data.member ||
      apiData.data.subscription)
      ? apiData.data
      : apiData;
  return {
    member: asPlainObject(candidate?.member),
    subscription: asPlainObject(candidate?.subscription),
    payment: asPlainObject(candidate?.payment),
    previousSubscription: asPlainObject(
      candidate?.previous_subscription ?? candidate?.previousSubscription
    ),
    candidate,
  };
}

function extractReceiptIdentifier(apiData, payment) {
  const candidate =
    apiData?.data &&
    typeof apiData.data === 'object' &&
    (apiData.data.payment ||
      apiData.data.member ||
      apiData.data.subscription ||
      apiData.data.receipt)
      ? apiData.data
      : apiData;
  const raw =
    payment?.receipt_no ||
    payment?.receiptNo ||
    (payment?.payment_id != null ? String(payment.payment_id) : '') ||
    (payment?.id != null ? String(payment.id) : '') ||
    candidate?.receipt_no ||
    candidate?.receiptNo ||
    (candidate?.payment_id != null ? String(candidate.payment_id) : '') ||
    (candidate?.id != null ? String(candidate.id) : '');
  return raw ? String(raw) : '';
}

export function normalizeRegistrationResponse(
  apiData,
  { selectedPlan, selectedPromo, form } = {}
) {
  const { member, subscription, payment, previousSubscription, candidate } =
    unwrapRegistrationResponse(apiData);

  const rawCredit = candidate?.credit?.applied_credit;
  const appliedCredit = candidate?.credit == null ? 0 : readServerAmount(rawCredit);

  const pendingRegistration = payment
    ? parsePendingRegistration(
        payment.pending_registration_data ??
          payment.pendingRegistrationData ??
          payment.pending_registration ??
          payment.pendingRegistration
      )
    : null;
  const paidAmount = payment
    ? readServerAmount(
        payment.paid_amount_snapshot,
        payment.paid_amount,
        payment.amount
      )
    : null;
  const baseAmount = payment
    ? readServerAmount(payment.base_amount_snapshot, payment.base_amount)
    : null;
  const reportedDiscountAmount = payment
    ? readServerAmount(
        payment.discount_amount_snapshot,
        payment.discount_amount
      )
    : null;
  const isRenewalCreditRecord = String(
    payment?.item_name_snapshot ?? payment?.item_name ?? ''
  ).toLowerCase().includes('(renewal)');
  // Renewal payment snapshots include the credit deduction in discount_amount;
  // keep promotion discount separate because appliedCredit is accounted below.
  const discountAmount = isRenewalCreditRecord && candidate?.credit
    ? roundMoney(Math.max(0, reportedDiscountAmount - appliedCredit))
    : reportedDiscountAmount;
  const remainingAmount = payment
    ? readServerAmount(
        payment.remaining_amount,
        payment.balance_due,
        payment.remaining
      )
    : null;

  let paymentStatus = 'unconfirmed';
  let incompleteReason = '';
  if (!payment) {
    incompleteReason = 'The server did not return a registration payment record.';
  } else if (!isValidServerAmount(paidAmount)) {
    incompleteReason = 'The server did not return a valid paid amount.';
  } else if (!isValidServerAmount(baseAmount)) {
    incompleteReason = 'The server did not return a valid base amount.';
  } else if (!isValidServerAmount(discountAmount)) {
    incompleteReason = 'The server did not return a valid discount amount.';
  } else if (!isValidServerAmount(remainingAmount)) {
    incompleteReason = 'The server did not return a valid remaining balance.';
  } else if (!isValidServerAmount(appliedCredit)) {
    incompleteReason = 'The server did not return a valid applied credit.';
  } else {
    const rawNetTotal = roundMoney(baseAmount - discountAmount - appliedCredit);
    const netTotal = candidate?.credit && rawNetTotal >= 0
      ? Math.ceil(rawNetTotal / 100) * 100
      : rawNetTotal;
    if (rawNetTotal < 0) {
      incompleteReason =
        'The server returned a discount larger than the base amount.';
    } else if (
      Math.abs(roundMoney(paidAmount + remainingAmount) - netTotal) > 0.01
    ) {
      incompleteReason =
        'The server returned paid and remaining amounts that do not match the total.';
    } else {
      const rawStatus =
        payment.status ?? payment.payment_status ?? payment.paymentStatus;
      paymentStatus = normalizeRegistrationPaymentStatus(
        rawStatus,
        paidAmount,
        remainingAmount,
        {
          netTotal,
          hasMember: Boolean(member),
          hasSubscription: Boolean(subscription),
        }
      );
      if (paymentStatus === 'unconfirmed') {
        incompleteReason = rawStatus
          ? `The server returned an unconfirmed or inconsistent payment status ("${rawStatus}").`
          : 'The server did not return a payment status.';
      }
    }
  }

  const receiptNo = extractReceiptIdentifier(apiData, payment);
  const isUnconfirmed = paymentStatus === 'unconfirmed';
  const memberId =
    member?.member_id ?? member?.memberId ?? member?.id ?? null;
  const memberCode =
    member?.member_code ?? member?.memberCode ?? null;
  const subscriptionId =
    subscription?.subscription_id ??
    subscription?.subscriptionId ??
    subscription?.id ??
    null;
  const subscriptionCode =
    subscription?.subscription_code ?? subscription?.subscriptionCode ?? null;
  const paidAtLabel = resolveTimestamp(
    payment?.paid_at ?? payment?.paidAt ?? payment?.created_at
  );
  const paidDate = getTodayIso(new Date(paidAtLabel));
  const planName =
    subscription?.plan_name_snapshot ||
    subscription?.plan_name ||
    pendingRegistration?.plan_name_snapshot ||
    pendingRegistration?.plan_name ||
    selectedPlan?.name ||
    'Membership Plan';
  const planTier =
    subscription?.plan_tier_snapshot ||
    subscription?.plan_tier ||
    pendingRegistration?.plan_tier_snapshot ||
    pendingRegistration?.plan_tier ||
    selectedPlan?.tier ||
    '';
  const itemName =
    payment?.item_name_snapshot ||
    payment?.item_name ||
    planName;
  const promoCode =
    payment?.promo_code_snapshot ||
    payment?.promo_code ||
    pendingRegistration?.promo_code_snapshot ||
    selectedPromo?.code ||
    null;
  const memberName =
    member?.full_name ||
    member?.fullName ||
    pendingRegistration?.full_name ||
    pendingRegistration?.member_name ||
    form?.full_name?.trim() ||
    'Member';
  const memberPhone =
    member?.phone ||
    pendingRegistration?.phone ||
    pendingRegistration?.member_phone ||
    form?.phone?.trim() ||
    null;
  const isRegistrationComplete = Boolean(
    paymentStatus === 'paid' &&
      remainingAmount === 0 &&
      member &&
      subscription
  );

  return {
    member,
    subscription,
    payment,
    previousSubscription,
    pendingRegistration,
    paymentStatus,
    isUnconfirmed,
    incompleteReason,
    paidAmount: isValidServerAmount(paidAmount) ? paidAmount : null,
    appliedCredit: isValidServerAmount(appliedCredit) ? appliedCredit : 0,
    remainingAmount: isValidServerAmount(remainingAmount)
      ? remainingAmount
      : null,
    baseAmount: isValidServerAmount(baseAmount) ? baseAmount : null,
    discountAmount: isValidServerAmount(discountAmount)
      ? discountAmount
      : null,
    receiptNo: receiptNo || null,
    paymentId: receiptNo || null,
    paymentRecordId: payment?.payment_id ?? payment?.id ?? null,
    paymentType: payment?.payment_type || 'registration',
    paymentMethod: payment?.payment_method || form?.payment_method || 'cash',
    referenceId: payment?.reference_id || form?.reference_id?.trim() || null,
    memberId,
    memberCode,
    memberName,
    memberPhone,
    subscriptionId,
    subscriptionCode,
    planName,
    planTier,
    itemName,
    promoCode,
    durationMonths:
      subscription?.duration_months_snapshot ??
      pendingRegistration?.duration_months_snapshot ??
      selectedPlan?.duration_months ??
      null,
    paidDate,
    paidAtLabel,
    isRegistrationComplete,
  };
}

const RECEIPT_PAYMENT_METHODS = {
  cash: 'cash',
  mobile_banking: 'mobile_banking',
  stripe_onetime: 'stripe',
  card: 'card',
  visa: 'card',
};

export function buildRegistrationReceiptItem({
  result,
  selectedPlan,
  selectedPromo,
  form,
  activeReceipt,
} = {}) {
  if (!result || (result.type !== 'success' && result.type !== 'warning')) {
    return null;
  }
  if (
    result.isUnconfirmed ||
    String(result.paymentStatus || result.statusBadge || '').toLowerCase() ===
      'unconfirmed'
  ) {
    return null;
  }

  const paidNow = readServerAmount(result.paidAmount);
  const dueNow = readServerAmount(result.remainingAmount);
  const baseAmt = readServerAmount(result.baseAmount);
  const discAmt = readServerAmount(result.discountAmount);
  const methodKey =
    RECEIPT_PAYMENT_METHODS[result.paymentMethod || form?.payment_method] ||
    result.paymentMethod ||
    form?.payment_method ||
    'cash';
  const promoCode = result.promoCode ?? selectedPromo?.code ?? null;
  const referenceText =
    result.referenceId ||
    String(form?.reference_id || '').trim() ||
    '';

  return {
    payment_type: result.paymentType || 'registration',
    receipt_no: result.receiptNo || result.paymentId,
    subscription_id: result.subscriptionId || '—',
    subscription_code: result.subscriptionCode || result.subscriptionId || null,
    paid_date: result.paidDate,
    paid_at: result.paidAtLabel,
    status: String(
      result.paymentStatus || result.statusBadge || 'unconfirmed'
    ).toLowerCase(),
    payer_name: result.memberName || '—',
    payer_code: result.memberCode || '—',
    payer_phone: result.memberPhone || result.phone || '—',
    item_name: result.itemName || result.planName || 'Membership Plan',
    plan_tier_snapshot: result.planTier || selectedPlan?.tier || '',
    duration_months_snapshot:
      result.durationMonths ?? selectedPlan?.duration_months,
    payment_method: methodKey,
    is_stripe: methodKey === 'stripe' || methodKey === 'card',
    reference_id:
      form?.payment_method === 'mobile_banking'
        ? `${form?.mobile_wallet || ''} · ${referenceText}`
        : referenceText || null,
    base_amount: baseAmt,
    base_amount_snapshot: baseAmt,
    discount_amount: discAmt,
    discount_amount_snapshot: discAmt,
    credit_applied_amount: Math.max(0, readServerAmount(result.appliedCredit) || 0),
    is_renewal_credit_record: Boolean(result.isRenewalUpdate && result.appliedCredit > 0),
    promo_code: promoCode,
    promo_code_snapshot: promoCode,
    paid_amount: paidNow,
    paid_amount_snapshot: paidNow,
    amount: paidNow,
    remaining_amount: dueNow,
    balance_due: dueNow,
    print_count: activeReceipt?.print_count ?? 0,
  };
}

export function calculateMemberPricing({
  selectedPlan,
  selectedPromo,
  startDate,
  registrationFee,
  defaultRegisterFee,
  waiveRegisterFee = false,
}) {
  const effectiveStart = startDate || getTodayIso();
  const configuredFee =
    registrationFee !== undefined && registrationFee !== null
      ? registrationFee
      : defaultRegisterFee !== undefined && defaultRegisterFee !== null
        ? defaultRegisterFee
        : selectedPlan?.registration_fee ??
          selectedPlan?.register_fee ??
          0;
  const parsedFee = Number(configuredFee);
  const registerFee = waiveRegisterFee
    ? 0
    : Number.isFinite(parsedFee) && parsedFee >= 0
      ? parsedFee
      : 0;

  if (!selectedPlan) {
    return {
      planPrice: 0,
      registerFee,
      planDiscount: 0,
      feeDiscount: 0,
      bonusDays: 0,
      endDate: effectiveStart,
      finalPrice: Math.max(0, registerFee),
    };
  }

  const planPrice = roundMoney(
    Number(selectedPlan.price ?? selectedPlan.base_price ?? 0)
  );
  let planDiscount = 0;
  let feeDiscount = 0;
  let bonusDays = 0;

  if (selectedPromo) {
    const benefitType =
      selectedPromo.benefit_type ||
      selectedPromo.benefitType ||
      (selectedPromo.discount_type === 'Percentage'
        ? 'discount_percent'
        : 'discount_amount');

    if (benefitType === 'discount_percent') {
      const pct = Number(
        selectedPromo.discount_percent ??
          selectedPromo.discountPercent ??
          selectedPromo.discount_value ??
          0
      );
      planDiscount = Math.round(((planPrice * pct) / 100) / 100) * 100;
    } else if (benefitType === 'discount_amount') {
      const rawAmount = Number(
        selectedPromo.discount_amount ??
          selectedPromo.discountAmount ??
          selectedPromo.discount_value ??
          0
      );
      planDiscount = roundMoney(Math.max(0, rawAmount));
    } else if (benefitType === 'bonus_days') {
      bonusDays = Number(
        selectedPromo.bonus_days ?? selectedPromo.bonusDays ?? 0
      );
    } else if (benefitType === 'fee_discount') {
      const rawFeeOff = Number(
        selectedPromo.fee_discount ??
          selectedPromo.discount_amount ??
          selectedPromo.discount_value ??
          registerFee
      );
      feeDiscount = Math.min(
        registerFee,
        Math.max(0, roundMoney(rawFeeOff))
      );
    }

    if (benefitType !== 'fee_discount' && registerFee > 0) {
      const extraFeeOff = Number(
        selectedPromo.fee_discount ??
          selectedPromo.registration_fee_discount ??
          0
      );
      if (extraFeeOff > 0) {
        feeDiscount = Math.min(
          registerFee,
          Math.max(0, roundMoney(extraFeeOff))
        );
      }
    }

    const extraBonus = Number(
      selectedPromo.bonus_days ?? selectedPromo.bonusDays ?? 0
    );
    if (benefitType !== 'bonus_days' && extraBonus > 0) {
      bonusDays = extraBonus;
    }
  }

  planDiscount = Math.min(planPrice, Math.max(0, planDiscount));

  let endDate = effectiveStart;
  try {
    const dates = subscriptionDates(
      effectiveStart,
      selectedPlan.duration_months || 1
    );
    endDate = dates.end_date || endDate;

    if (bonusDays > 0 && endDate) {
      const dt = new Date(`${endDate}T00:00:00Z`);
      dt.setUTCDate(dt.getUTCDate() + bonusDays);
      endDate = dt.toISOString().slice(0, 10);
    }
  } catch {
    // keep fallback date
  }

  const netPlanPrice = Math.max(0, planPrice - planDiscount);
  const netRegisterFee = Math.max(0, registerFee - feeDiscount);
  const finalPrice = roundMoney(
    Math.max(0, netPlanPrice + netRegisterFee)
  );

  return {
    planPrice,
    registerFee,
    planDiscount,
    feeDiscount,
    bonusDays,
    endDate,
    finalPrice,
  };
}

export function toEnglishDigits(str = '') {
  return String(str).replace(/[၀-၉]/g, (ch) => MM_DIGIT_MAP[ch] || ch);
}

export function ensureStartsWith09(raw = '') {
  const digits = toEnglishDigits(raw).replace(/\D/g, '').slice(0, 11);
  if (!digits) return '09';
  if (digits.startsWith('09')) return digits;
  if (digits.startsWith('0')) return `09${digits.slice(1, 10)}`;
  return `09${digits.slice(0, 9)}`;
}

export function getTodayIso(now = new Date()) {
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

export function addDaysToIso(dateStr, days = 1) {
  const base = dateStr
    ? new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`)
    : new Date();
  const safe = Number.isNaN(base.getTime()) ? new Date() : base;
  safe.setUTCDate(safe.getUTCDate() + Number(days || 0));
  return safe.toISOString().slice(0, 10);
}

export function readPendingRenewalFromSession() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem('member_register_renewal');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearPendingRenewalFromSession() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem('member_register_renewal');
      window.sessionStorage.removeItem('member_register_step');
    }
  } catch {
    // ignore storage error
  }
}

export function readPlanSwitchFromSession() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem('planSwitchContext');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearPlanSwitchFromSession() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem('planSwitchContext');
    }
  } catch {
    // ignore storage error
  }
}

export function getPreselectedPlan() {
  try {
    return sessionStorage.getItem('selectedPlanId') || '';
  } catch {
    return '';
  }
}

export function savePreselectedPlan(planId) {
  try {
    sessionStorage.setItem('selectedPlanId', String(planId));
  } catch {
    // ignore storage error
  }
}

export function toEnglishOnly(value, allowSpace = true) {
  const stripped = value.replace(/[^\x20-\x7E]/g, '');
  return allowSpace ? stripped : stripped.replace(/\s+/g, '');
}

export function isValidEmail(value) {
  if (!value.trim()) return true;
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value.trim());
}

export function validateMemberFormInput({ full_name, phone, email }) {
  const trimmedName = String(full_name || '').trim();
  const digitsPhone = ensureStartsWith09(phone);
  const trimmedEmail = String(email || '').trim();
  const errors = {};
  const nameError = memberNameError(full_name);
  if (nameError) errors.full_name = nameError;

  if (!digitsPhone || digitsPhone === '09') {
    errors.phone = 'Phone number is required and have 9 digits after it (11 English digits).';
  } else if (!MM_PHONE_09_REGEX.test(digitsPhone)) {
    errors.phone = 'Phone number is required and have 9 digits after it (11 English digits).';
  }

  if (!isValidEmail(trimmedEmail)) {
    errors.email = 'Please enter a valid English email address (e.g. name@example.com).';
  }

  if (Object.keys(errors).length) {
    return { ok: false, errors, error: Object.values(errors)[0] };
  }

  return {
    ok: true,
    cleaned: {
      full_name: trimmedName,
      phone: digitsPhone,
      email: trimmedEmail,
    },
  };
}

function parseCollectedPaidAmount(rawValue) {
  if (typeof rawValue === 'number') {
    if (!Number.isFinite(rawValue) || rawValue < 0) return null;
    return rawValue;
  }
  if (typeof rawValue === 'string' && rawValue.trim() !== '') {
    const numeric = Number(rawValue);
    if (!Number.isFinite(numeric) || numeric < 0) return null;
    return numeric;
  }
  return null;
}

async function reconcileRegistrationResponse({
  apiResponse,
  normalized,
  authenticatedRequest,
  selectedPlan,
  selectedPromo,
  form,
}) {
  const identifier =
    normalized.receiptNo ||
    (normalized.paymentRecordId != null
      ? String(normalized.paymentRecordId)
      : '');
  let readPayload = null;

  if (identifier) {
    try {
      const receiptData = await authenticatedRequest(
        'get',
        `/receipts/${encodeURIComponent(identifier)}`
      );
      const body =
        receiptData?.data &&
        typeof receiptData.data === 'object' &&
        (receiptData.data.receipt ||
          receiptData.data.payment ||
          receiptData.data.member ||
          receiptData.data.subscription)
          ? receiptData.data
          : receiptData;
      const payment = asPlainObject(body?.receipt ?? body?.payment ?? null);
      if (payment) {
        const originalCandidate = apiResponse?.data ?? apiResponse;
        readPayload = {
          member:
            asPlainObject(body?.member ?? payment?.member ?? null) ??
            asPlainObject(originalCandidate?.member ?? null),
          subscription:
            asPlainObject(body?.subscription ?? payment?.subscription ?? null) ??
            asPlainObject(originalCandidate?.subscription ?? null),
          payment,
          previous_subscription: asPlainObject(
            originalCandidate?.previous_subscription ??
              originalCandidate?.previousSubscription ??
              null
          ),
        };
      }
    } catch {
      // Fall back to the authoritative payments list read below.
    }
  }

  if (!readPayload) {
    try {
      const paymentsData = await authenticatedRequest('get', '/payments');
      const rows = Array.isArray(paymentsData)
        ? paymentsData
        : paymentsData?.data || paymentsData?.payments || [];
      if (Array.isArray(rows) && rows.length > 0) {
        const targetReceipt = normalized.receiptNo
          ? String(normalized.receiptNo)
          : '';
        const targetPaymentId =
          normalized.paymentRecordId != null
            ? String(normalized.paymentRecordId)
            : '';
        const targetPhone = String(form?.phone || '').replace(/\D/g, '');
        const targetName = String(form?.full_name || '')
          .trim()
          .toLowerCase();
        const matched =
          rows.find((row) => {
            const receipt = String(
              row?.receipt_no ?? row?.receiptNo ?? ''
            );
            const paymentId = String(
              row?.payment_id ?? row?.paymentId ?? row?.id ?? ''
            );
            return (
              (targetReceipt && receipt === targetReceipt) ||
              (targetPaymentId && paymentId === targetPaymentId)
            );
          }) ||
          rows.find((row) => {
            const rowPhone = String(
              row?.phone ||
                row?.member_phone ||
                row?.payer_phone ||
                row?.member?.phone ||
                ''
            ).replace(/\D/g, '');
            const rowName = String(
              row?.full_name ||
                row?.member_name ||
                row?.payer_name ||
                row?.member?.full_name ||
                ''
            )
              .trim()
              .toLowerCase();
            return (
              (targetPhone && rowPhone && rowPhone === targetPhone) ||
              (targetName && rowName && rowName === targetName)
            );
          }) ||
          rows[0];
        const plainRow = asPlainObject(matched);
        if (plainRow) {
          readPayload = {
            member: asPlainObject(plainRow.member ?? null),
            subscription: asPlainObject(plainRow.subscription ?? null),
            payment: plainRow,
            previous_subscription: asPlainObject(
              apiResponse?.previous_subscription ??
                apiResponse?.previousSubscription ??
                null
            ),
          };
        }
      }
    } catch {
      return null;
    }
  }

  if (!readPayload) return null;
  return normalizeRegistrationResponse(readPayload, {
    selectedPlan,
    selectedPromo,
    form,
  });
}

export async function submitMemberRegistration({
  form,
  photoFile,
  selectedPlan,
  selectedPromo,
  pricing,
  effectivePaidAmount,
  existingSubscriptions = [],
  existingMember = null,
  save,
  authenticatedRequest = authenticatedApiRequest,
}) {
  validateCheckout(form.payment_method, form.billing_mode);
  const paidAtIso = new Date().toISOString();
  const paidDateIso = getTodayIso();
  const pendingRenewal = readPendingRenewalFromSession();
  const planSwitch = readPlanSwitchFromSession();

  const isManualRenewalUpdate =
    pendingRenewal &&
    pendingRenewal.mode === 'subscription_update' &&
    pendingRenewal.subscription_id;

  const isPlanSwitchMode = Boolean(
    !isManualRenewalUpdate &&
      planSwitch &&
      (planSwitch.create_new_member === false ||
        planSwitch.switch_from_subscription_id)
  );

  const waiveRegisterFee = Boolean(isManualRenewalUpdate || isPlanSwitchMode);

  const renewalStartDate = isManualRenewalUpdate
    ? pendingRenewal.next_start_date ||
      addDaysToIso(pendingRenewal.previous_end_date || paidDateIso, 1)
    : null;

  const selectedStartDate = String(form.start_date || '').trim();
  const effectiveStartDate =
    selectedStartDate ||
    (isManualRenewalUpdate ? renewalStartDate : paidDateIso);

  const effectivePricing = calculateMemberPricing({
    selectedPlan,
    selectedPromo,
    startDate: effectiveStartDate,
    registrationFee: waiveRegisterFee ? 0 : pricing?.registerFee,
    waiveRegisterFee,
  });

  const paymentSuccess = !form.simulate_payment_fail;

  const apiPaymentMethod = form.payment_method || 'cash';
  const paymentMethodLabel = apiPaymentMethod === 'mobile_banking'
    ? `Mobile Banking (${form.mobile_wallet})`
    : apiPaymentMethod === 'stripe'
      ? 'Stripe'
      : 'Cash';

  const planId = getPlanId(selectedPlan);
  const promoId = getPromoId(selectedPromo);
  const effectiveName =
    String(form.full_name || '').trim() ||
    existingMember?.full_name ||
    pendingRenewal?.member_name ||
    planSwitch?.full_name ||
    '';
  const effectivePhone =
    String(form.phone || '').trim() ||
    existingMember?.phone ||
    pendingRenewal?.member_phone ||
    planSwitch?.phone ||
    '';

  if (!paymentSuccess) {
    return {
      type: 'error',
      title: 'Plan register မအောင်မြင်ပါ',
      detail:
        'Payment success ဖြစ်မှာသာ အောင်မြင်ပါပြီ။ ငွေပေးချေမှု မအောင်မြင်သေးသဖြင့် member_code၊ payment နှင့် subscription ကို မလည်ပတ်သေးပါ (refund: false)။',
      paymentId: null,
      memberCode: isPlanSwitchMode ? planSwitch.member_code || null : null,
      stripeCustomerId: null,
    };
  }

  if (planId === null || planId === undefined || planId === '') {
    throw new Error('Selected membership plan is missing.');
  }

  const rawCollectedAmount =
    effectivePaidAmount === undefined
      ? effectivePricing.finalPrice
      : effectivePaidAmount;
  const requestedPaidAmount = parseCollectedPaidAmount(rawCollectedAmount);
  if (requestedPaidAmount === null) {
    throw new Error(
      'Paid amount must be a valid non-negative number before submitting.'
    );
  }

  const commonPayload = {
    full_name: effectiveName,
    phone: effectivePhone,
    email: String(form.email || '').trim() || null,
    plan_id: planId,
    promotion_id: promoId,
    promo_code: selectedPromo?.code || null,
    start_date: effectiveStartDate,
    billing_mode: form.billing_mode === 'auto_recurring' ? 'auto_recurring' : 'one_time',
    billing_provider: apiPaymentMethod === 'stripe' ? 'stripe' : 'manual',
    payment_method: apiPaymentMethod,
    mobile_provider:
      form.payment_method === 'mobile_banking' ? form.mobile_wallet : null,
    reference_id: String(form.reference_id || '').trim() || null,
    payment_proof_url: form.slip_image_preview || null,
    paid_amount: requestedPaidAmount,
  };

  let requestPath = '/members/register';
  let requestPayload = commonPayload;

  if (isManualRenewalUpdate) {
    const renewMemberId =
      existingMember?.member_id ??
      existingMember?.id ??
      pendingRenewal.member_id ??
      null;
    if (renewMemberId === null || renewMemberId === undefined || renewMemberId === '') {
      throw new Error('The member for this renewal could not be identified.');
    }
    requestPath = `/members/${encodeURIComponent(renewMemberId)}/renew`;
    requestPayload = {
      ...commonPayload,
      subscription_id: pendingRenewal.subscription_id ?? null,
      start_date: effectiveStartDate,
    };
  } else if (isPlanSwitchMode) {
    const switchMemberId =
      existingMember?.member_id ??
      existingMember?.id ??
      planSwitch.member_id ??
      null;
    if (switchMemberId === null || switchMemberId === undefined || switchMemberId === '') {
      throw new Error('The member for this plan change could not be identified.');
    }
    requestPath = `/members/${encodeURIComponent(switchMemberId)}/switch-plan`;
    requestPayload = {
      ...commonPayload,
      from_subscription_id: planSwitch.switch_from_subscription_id || null,
      start_date: effectiveStartDate,
    };
  }

  const apiResponse = await authenticatedRequest('post', requestPath, {
    json: requestPayload,
    csrf: true,
  });

  let normalized = normalizeRegistrationResponse(apiResponse, {
    selectedPlan,
    selectedPromo,
    form,
  });
  let reconciliationAttempted = false;
  if (normalized.isUnconfirmed) {
    reconciliationAttempted = true;
    const reconciled = await reconcileRegistrationResponse({
      apiResponse,
      normalized,
      authenticatedRequest,
      selectedPlan,
      selectedPromo,
      form,
    });
    if (reconciled && !reconciled.isUnconfirmed) {
      normalized = reconciled;
    } else if (reconciled && !normalized.payment && reconciled.payment) {
      normalized = reconciled;
    }
  }

  const {
    member: apiMemberObj,
    subscription: apiSubObj,
    payment: apiPayObj,
    previousSubscription: apiPrevSubObj,
    pendingRegistration,
    paymentStatus,
    paidAmount,
    remainingAmount,
    baseAmount,
    discountAmount,
    receiptNo,
    memberId: resolvedMemberId,
    memberCode: resolvedMemberCode,
    memberName: resolvedMemberName,
    memberPhone: resolvedMemberPhone,
    subscriptionId: resolvedSubscriptionId,
    subscriptionCode: resolvedSubscriptionCode,
    planName: resolvedPlanName,
    itemName: resolvedItemName,
    promoCode: resolvedPromoCode,
    durationMonths: resolvedDurationMonths,
    paidDate,
    paidAtLabel,
    incompleteReason,
  } = normalized;

  if (paymentStatus === 'failed' || paymentStatus === 'refunded') {
    return {
      type: 'error',
      title: 'Registration payment was not completed',
      detail: `The server reported payment status "${paymentStatus}". No member or subscription was created.`,
      paymentId: receiptNo,
      paymentStatus,
      statusBadge: paymentStatus,
      paidAmount,
      remainingAmount,
      baseAmount,
      discountAmount,
      memberCode: isPlanSwitchMode ? planSwitch.member_code || null : null,
      stripeCustomerId: null,
    };
  }

  if (normalized.isUnconfirmed) {
    return {
      type: 'unconfirmed',
      title: 'Payment Status Unconfirmed',
      detail: `The server accepted the request but did not return a complete, consistent payment confirmation${
        incompleteReason ? ` (${incompleteReason})` : ''
      }. Check the Payments list or receipt before trying again.`,
      isRegistrationComplete: false,
      isUnconfirmed: true,
      reconciliationAttempted,
      paymentStatus: 'unconfirmed',
      statusBadge: 'unconfirmed',
      paymentId: receiptNo,
      receiptNo,
      paymentRecordId: normalized.paymentRecordId,
      memberId: resolvedMemberId,
      memberCode: resolvedMemberCode,
      memberName: resolvedMemberName,
      memberPhone: resolvedMemberPhone,
      phone: resolvedMemberPhone,
      subscriptionId: resolvedSubscriptionId,
      subscriptionCode: resolvedSubscriptionCode,
      planName: resolvedPlanName,
      itemName: resolvedItemName,
      durationMonths: resolvedDurationMonths,
      promoCode: resolvedPromoCode,
      paymentType: normalized.paymentType,
      paymentMethod: normalized.paymentMethod,
      referenceId: normalized.referenceId,
      paidAmount,
      remainingAmount,
      baseAmount,
      discountAmount,
      paidDate,
      paidAtLabel,
      pendingRegistration,
      member: apiMemberObj,
      subscription: apiSubObj,
      payment: apiPayObj,
      stripeCustomerId: null,
    };
  }

  const isRegistrationComplete = normalized.isRegistrationComplete;
  const photo = await finishPhotoChange(resolvedMemberId, photoFile, authenticatedRequest);

  if (typeof save === 'function') {
    if (apiMemberObj && resolvedMemberId != null) {
      save('members', {
        ...apiMemberObj,
        id: resolvedMemberId,
        member_id: resolvedMemberId,
        member_code: resolvedMemberCode,
        full_name: resolvedMemberName,
        image: photo.image ?? apiMemberObj.image ?? null,
        email: apiMemberObj.email || String(form.email || '').trim() || null,
        phone: resolvedMemberPhone,
        promo_code: resolvedPromoCode,
        billing_mode: 'one_time',
        auto_renew: false,
        next_billing_date: null,
        stripe_customer_id: apiMemberObj.stripe_customer_id || null,
        status: apiMemberObj.status || 'active',
        created_at: apiMemberObj.created_at || paidAtIso,
      });
    }

    if (apiSubObj && resolvedSubscriptionId != null) {
      const existingSubMatch =
        existingSubscriptions.find(
          (s) =>
            String(s.subscription_id ?? s.id ?? '') ===
            String(resolvedSubscriptionId)
        ) || {};
      save('subscriptions', {
        ...existingSubMatch,
        ...apiSubObj,
        id: resolvedSubscriptionId,
        subscription_id: resolvedSubscriptionId,
        subscription_code:
          resolvedSubscriptionCode ||
          existingSubMatch.subscription_code ||
          String(resolvedSubscriptionId),
        member_id:
          resolvedMemberId ??
          apiSubObj.member_id ??
          existingSubMatch.member_id ??
          null,
        member_code: resolvedMemberCode ?? existingSubMatch.member_code ?? null,
        member_name: resolvedMemberName,
        plan_id: apiSubObj.plan_id ?? planId,
        plan_name: resolvedPlanName,
        plan_name_snapshot: apiSubObj.plan_name_snapshot || resolvedPlanName,
        plan_tier_snapshot:
          apiSubObj.plan_tier_snapshot || apiSubObj.plan_tier || selectedPlan?.tier || '',
        duration_months_snapshot:
          apiSubObj.duration_months_snapshot ??
          resolvedDurationMonths ??
          selectedPlan?.duration_months ??
          1,
        promotion_id: apiSubObj.promotion_id ?? promoId,
        promo_code_snapshot: apiSubObj.promo_code_snapshot ?? resolvedPromoCode,
        switched_from_subscription_id: isPlanSwitchMode
          ? planSwitch.switch_from_subscription_id || null
          : existingSubMatch.switched_from_subscription_id || null,
        start_date: apiSubObj.start_date || effectiveStartDate,
        end_date: apiSubObj.end_date || effectivePricing.endDate,
        last_paid_date: apiSubObj.last_paid_date || paidDateIso,
        next_billing_date: null,
        billing_provider:
          apiSubObj.billing_provider || 'manual',
        billing_mode: 'one_time',
        auto_renew: false,
        register_fee:
          apiSubObj.registration_fee_snapshot ??
          pendingRegistration?.registration_fee_snapshot ??
          null,
        final_price:
          apiSubObj.final_amount_snapshot ??
          (baseAmount != null
            ? Math.max(0, baseAmount - (discountAmount || 0))
            : null),
        paid_amount: paidAmount,
        remaining_amount: remainingAmount,
        payment_method: paymentMethodLabel,
        status: apiSubObj.status || 'active',
      });
    }

    if (apiPrevSubObj) {
      const prevId =
        apiPrevSubObj.subscription_id ?? apiPrevSubObj.id ?? null;
      if (
        prevId != null &&
        String(prevId) !== String(resolvedSubscriptionId)
      ) {
        const existingPrev =
          existingSubscriptions.find(
            (s) => String(s.subscription_id ?? s.id ?? '') === String(prevId)
          ) || {};
        save('subscriptions', {
          ...existingPrev,
          ...apiPrevSubObj,
          id: prevId,
          subscription_id: prevId,
          subscription_code:
            apiPrevSubObj.subscription_code ||
            existingPrev.subscription_code ||
            String(prevId),
          member_id:
            apiPrevSubObj.member_id ??
            resolvedMemberId ??
            existingPrev.member_id ??
            null,
          member_code:
            existingPrev.member_code ?? resolvedMemberCode ?? null,
          member_name: existingPrev.member_name ?? resolvedMemberName,
          plan_name:
            apiPrevSubObj.plan_name_snapshot ||
            existingPrev.plan_name ||
            'Membership Plan',
        });
      }
    }

    if (apiPayObj) {
      save('payments', {
        ...apiPayObj,
        id: apiPayObj.payment_id ?? apiPayObj.id ?? receiptNo,
        payment_id: apiPayObj.payment_id ?? apiPayObj.id ?? receiptNo,
        receipt_no: receiptNo,
        payment_type:
          apiPayObj.payment_type ||
          (isManualRenewalUpdate || isPlanSwitchMode
            ? 'membership'
            : 'registration'),
        member_id: resolvedMemberId ?? apiPayObj.member_id ?? null,
        member_code: resolvedMemberCode ?? apiPayObj.member_code ?? null,
        subscription_id:
          resolvedSubscriptionId ?? apiPayObj.subscription_id ?? null,
        subscription_code:
          resolvedSubscriptionCode ?? apiPayObj.subscription_code ?? null,
        member_name: resolvedMemberName,
        payer_name: resolvedMemberName,
        payer_code: resolvedMemberCode,
        full_name: resolvedMemberName,
        phone: resolvedMemberPhone,
        member_phone: resolvedMemberPhone,
        payer_phone: resolvedMemberPhone,
        plan_id: apiSubObj?.plan_id ?? planId,
        plan_name: resolvedPlanName,
        plan_tier_snapshot:
          apiSubObj?.plan_tier_snapshot || apiSubObj?.plan_tier || selectedPlan?.tier || '',
        item_name: resolvedItemName,
        item_name_snapshot: resolvedItemName,
        promotion_id: apiSubObj?.promotion_id ?? promoId,
        promo_code: resolvedPromoCode,
        promo_code_snapshot: resolvedPromoCode,
        billing_mode: 'one_time',
        auto_renew: false,
        next_billing_date: null,
        register_fee:
          apiSubObj?.registration_fee_snapshot ??
          pendingRegistration?.registration_fee_snapshot ??
          null,
        method: paymentMethodLabel,
        provider: paymentMethodLabel,
        payment_method: apiPayObj.payment_method || apiPaymentMethod,
        is_plan_switch: isPlanSwitchMode || Boolean(apiPayObj.is_plan_switch),
        switch_from_subscription_id:
          apiPayObj.switch_from_subscription_id ??
          (isPlanSwitchMode ? planSwitch.switch_from_subscription_id : null),
        credit_applied_amount:
          apiPayObj.credit_applied_amount ?? normalized.appliedCredit,
        is_renewal_credit_record:
          Boolean(apiPayObj.is_renewal_credit_record) ||
          Boolean(isManualRenewalUpdate && normalized.appliedCredit > 0),
        mobile_provider:
          apiPayObj.mobile_provider ??
          (form.payment_method === 'mobile_banking'
            ? form.mobile_wallet
            : null),
        reference_id:
          apiPayObj.reference_id ?? (String(form.reference_id || '').trim() || null),
        amount: paidAmount,
        paid_amount: paidAmount,
        paid_amount_snapshot: paidAmount,
        ...(baseAmount != null
          ? { base_amount: baseAmount, base_amount_snapshot: baseAmount }
          : {}),
        ...(discountAmount != null
          ? {
              discount_amount: discountAmount,
              discount_amount_snapshot: discountAmount,
            }
          : {}),
        remaining_amount: remainingAmount,
        balance_due: remainingAmount,
        final_price:
          baseAmount != null
            ? Math.max(0, baseAmount - (discountAmount || 0))
            : null,
        currency: selectedPlan?.currency || 'MMK',
        status: paymentStatus,
        refund: false,
        paid_date: paidDate,
        paid_at: paidAtLabel,
        pending_registration_data:
          apiPayObj.pending_registration_data ?? (pendingRegistration || null),
        pending_registration: pendingRegistration || null,
        registration_pending:
          Boolean(pendingRegistration) ||
          (paymentStatus !== 'paid' && remainingAmount > 0),
        is_settled: paymentStatus === 'paid' && remainingAmount <= 0,
        settled_at:
          paymentStatus === 'paid' && remainingAmount <= 0
            ? paidAtLabel
            : null,
      });
    }
  }

  if (isManualRenewalUpdate) {
    clearPendingRenewalFromSession();
  }
  if (isPlanSwitchMode) {
    clearPlanSwitchFromSession();
  }

  let title;
  let detail;

  if (isRegistrationComplete) {
    title = isPlanSwitchMode
      ? 'Plan Changed & Paid'
      : isManualRenewalUpdate
        ? 'Subscription Updated & Paid'
        : 'Payment & Registration Completed';
    detail = isPlanSwitchMode
      ? `လက်ရှိ Member (${resolvedMemberCode}) အတွက် Plan အသစ် (${resolvedPlanName}) နှင့် Subscription #${resolvedSubscriptionCode || resolvedSubscriptionId} ကို Register Fee ထပ်မယူဘဲ ပြောင်းလဲပြီးပါပြီ။`
      : isManualRenewalUpdate
        ? `ငွေပေးချေသည့်ရက် (${paidDate}) နှင့် သက်တမ်းစတင်ရက် (${effectiveStartDate} → ${apiSubObj?.end_date || effectivePricing.endDate}) ကို သီးခြားစီ သတ်မှတ်ပြီး Subscription update ပြီးပါပြီ။`
        : `ငွေပေးချေမှု အောင်မြင်ပြီး Start Date (${effectiveStartDate}) မှစ၍ member_code၊ payment နှင့် subscription record များ ထည့်သွင်းပြီးပါပြီ။`;
  } else if (paymentStatus === 'pending') {
    title = isPlanSwitchMode
      ? 'Plan Change Payment Pending'
      : isManualRenewalUpdate
        ? 'Renewal Payment Pending'
        : 'Registration Payment Pending';
    detail =
      isManualRenewalUpdate || isPlanSwitchMode
        ? `Paid ${money(paidAmount)} · Remaining ${money(remainingAmount)}။ ကျန်ရှိငွေကို ဆက်လက်ရှင်းလင်းရန် လိုအပ်ပါသည်။`
        : `Paid ${money(paidAmount)} · Remaining ${money(remainingAmount)}။ ငွေအပြည့် ရှင်းပြီးမှသာ member နှင့် subscription ထုတ်ပေးပါမည်။ ငွေပြန်မအမ်းပါ (refund: false)။`;
  } else if (paymentStatus === 'partial') {
    title = isPlanSwitchMode
      ? 'Plan Change Partial Payment Saved (Balance Due)'
      : isManualRenewalUpdate
        ? 'Renewal Partial Payment Saved (Balance Due)'
        : 'Partial Payment Saved (Balance Due)';
    detail =
      isManualRenewalUpdate || isPlanSwitchMode
        ? `Paid ${money(paidAmount)} · Remaining ${money(remainingAmount)}။ ကျန်ရှိငွေကို ဆက်လက်ရှင်းလင်းရန် လိုအပ်ပါသည်။`
        : `Paid ${money(paidAmount)} · Remaining ${money(remainingAmount)}။ ငွေအပြည့် ရှင်းပြီးမှသာ subscription ထုတ်ပေးပါမည်။ ငွေအပြည့် မရှင်းနိုင်ပါက ငွေပြန်မအမ်းပါ (refund: false)။`;
  } else {
    title = 'Payment Status Pending Confirmation';
    detail = `Paid ${money(paidAmount)} · Remaining ${money(remainingAmount)}။`;
  }

  return {
    type: isRegistrationComplete ? 'success' : 'warning',
    photoWarning: photo.photoWarning,
    title,
    detail,
    isRegistrationComplete,
    paymentStatus,
    statusBadge: paymentStatus,
    paymentId: receiptNo,
    receiptNo,
    paymentRecordId: normalized.paymentRecordId,
    memberId: resolvedMemberId,
    memberCode: resolvedMemberCode,
    memberName: resolvedMemberName,
    memberPhone: resolvedMemberPhone,
    phone: resolvedMemberPhone,
    subscriptionId: resolvedSubscriptionCode || resolvedSubscriptionId,
    subscriptionCode: resolvedSubscriptionCode,
    subscriptionRecordId: resolvedSubscriptionId,
    planName: resolvedPlanName,
      planTier: normalized.planTier,
    itemName: resolvedItemName,
    durationMonths: resolvedDurationMonths,
    promoCode: resolvedPromoCode,
    paymentType: normalized.paymentType,
    paymentMethod: normalized.paymentMethod,
    referenceId: normalized.referenceId,
    paidAmount,
    appliedCredit: normalized.appliedCredit,
    remainingAmount,
    baseAmount,
    discountAmount,
    paidDate,
    paidAtLabel,
    pendingRegistration,
    member: apiMemberObj,
    subscription: apiSubObj,
    payment: apiPayObj,
    stripeCustomerId: null,
  };
}

export const processMemberRegistration = submitMemberRegistration;
