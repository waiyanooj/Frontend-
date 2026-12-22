import {
  subscriptionDates,
  subscriptionSnapshot,
} from '../../../lib/subscriptionRules';
import money from '../../../utils/formatCurrency';
import { authenticatedFetch } from '../../auth/api/backendAuth';

export const DEFAULT_REGISTER_FEE = 30000;
export const MM_PHONE_09_REGEX = /^09\d{9}$/;

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';

export const BILLING_MODES = [
  {
    id: 'one_time',
    label: 'One Time Payment',
    desc: 'Cash · Mobile Banking · Card (Stripe)',
  },
  {
    id: 'auto_recurring',
    label: 'Auto-Recurring',
    desc: 'Card / Stripe recurring billing · Full payment',
  },
];

export const ONE_TIME_PAYMENT_OPTIONS = [
  { id: 'cash', label: 'Cash', desc: 'Front desk cash settlement' },
  {
    id: 'mobile_banking',
    label: 'Mobile Banking',
    desc: 'KPay · WavePay · AyaPay',
  },
  {
    id: 'stripe_onetime',
    label: 'Card (Stripe)',
    desc: 'Pay via Stripe Checkout (Test Card)',
  },
];

export const AUTO_PAYMENT_OPTIONS = [
  {
    id: 'card',
    label: 'Card (Stripe)',
    desc: 'Auto-recurring via Stripe Checkout',
  },
  {
    id: 'visa',
    label: 'Visa',
    desc: 'Auto-recurring card billing',
  },
];

export const MOBILE_WALLETS = ['KPay', 'WavePay', 'AyaPay'];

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

function diffDaysIso(startIso, endIso) {
  const s = new Date(`${String(startIso).slice(0, 10)}T00:00:00Z`);
  const e = new Date(`${String(endIso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  return Math.round((e.getTime() - s.getTime()) / 86400000);
}

function addInclusiveDaysToIso(startIso, totalDays) {
  const safeDays = Math.max(1, parseInt(totalDays || 1, 10));
  return addDaysToIso(startIso, safeDays - 1);
}

async function postBackend(path, payload) {
  const res = await authenticatedFetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok) {
    const err = new Error(
      json?.error?.message ||
        json?.message ||
        json?.error ||
        `API request failed (${res.status})`
    );
    err.statusCode = res.status;
    err.data = json;
    throw err;
  }
  return json?.data ?? json;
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

  if (!trimmedName) {
    return {
      ok: false,
      error: 'Full name is required and cannot be blank or spaces only.',
    };
  }

  if (!digitsPhone || digitsPhone === '09') {
    return {
      ok: false,
      error: 'Phone number is required and cannot be blank.',
    };
  }

  if (!MM_PHONE_09_REGEX.test(digitsPhone)) {
    return {
      ok: false,
      error: 'Phone number must start with 09 followed by 9 digits.',
    };
  }

  if (!isValidEmail(trimmedEmail)) {
    return {
      ok: false,
      error:
        'Please enter a valid English email address (e.g. name@example.com).',
    };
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

export function findDuplicateMember(existingMembers = [], phone = '', email = '') {
  const list = Array.isArray(existingMembers) ? existingMembers : [];
  const cleanPhone = toEnglishDigits(phone).replace(/\D/g, '');
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!cleanPhone && !cleanEmail) return null;

  return (
    list.find((m) => {
      if (!m || typeof m !== 'object') return false;
      const mPhone = toEnglishDigits(m.phone || '').replace(/\D/g, '');
      const mEmail = String(m.email || '').trim().toLowerCase();
      const phoneMatch = Boolean(cleanPhone && mPhone && mPhone === cleanPhone);
      const emailMatch = Boolean(cleanEmail && mEmail && mEmail === cleanEmail);
      return phoneMatch || emailMatch;
    }) || null
  );
}

export function calculateMemberPricing({
  selectedPlan,
  selectedPromo,
  startDate,
  defaultRegisterFee = DEFAULT_REGISTER_FEE,
  waiveRegisterFee = false,
}) {
  const effectiveStart = String(startDate || getTodayIso()).slice(0, 10);
  const registerFee = waiveRegisterFee ? 0 : Number(defaultRegisterFee);

  if (!selectedPlan) {
    return {
      planPrice: 0,
      registerFee,
      planDiscount: 0,
      feeDiscount: 0,
      bonusDays: 0,
      startDate: effectiveStart,
      endDate: effectiveStart,
      finalPrice: Math.max(0, registerFee),
    };
  }

  const planPrice = Number(selectedPlan.price ?? selectedPlan.base_price ?? 0);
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
      planDiscount = Math.round((planPrice * pct) / 100);
    } else if (benefitType === 'discount_amount') {
      const rawAmount = Number(
        selectedPromo.discount_amount ??
          selectedPromo.discountAmount ??
          selectedPromo.discount_value ??
          0
      );
      planDiscount = Math.min(planPrice, Math.max(0, rawAmount));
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
      feeDiscount = Math.min(registerFee, Math.max(0, rawFeeOff));
    }

    if (benefitType !== 'fee_discount' && registerFee > 0) {
      const extraFeeOff = Number(
        selectedPromo.fee_discount ??
          selectedPromo.registration_fee_discount ??
          0
      );
      if (extraFeeOff > 0) {
        feeDiscount = Math.min(registerFee, Math.max(0, extraFeeOff));
      }
    }

    const extraBonus = Number(
      selectedPromo.bonus_days ?? selectedPromo.bonusDays ?? 0
    );
    if (benefitType !== 'bonus_days' && extraBonus > 0) {
      bonusDays = extraBonus;
    }
  }

  const durationMonths = Math.max(
    1,
    parseInt(selectedPlan.duration_months ?? selectedPlan.months ?? 1, 10)
  );
  const fallbackDays = Math.max(
    1,
    parseInt(
      selectedPlan.duration_days ?? selectedPlan.days ?? durationMonths * 30,
      10
    )
  );

  let baseDays = fallbackDays;
  try {
    const dates = subscriptionDates(effectiveStart, durationMonths);
    if (dates?.end_date) {
      const diff = diffDaysIso(effectiveStart, dates.end_date);
      if (diff != null && diff > 0) {
        baseDays = diff;
      }
    }
  } catch {
    // keep fallbackDays
  }

  const totalDays = Math.max(1, baseDays + Math.max(0, bonusDays));
  const endDate = addInclusiveDaysToIso(effectiveStart, totalDays);

  const netPlanPrice = Math.max(0, planPrice - planDiscount);
  const netRegisterFee = Math.max(0, registerFee - feeDiscount);
  const finalPrice = Math.max(0, netPlanPrice + netRegisterFee);

  return {
    planPrice,
    registerFee,
    planDiscount,
    feeDiscount,
    bonusDays,
    startDate: effectiveStart,
    endDate,
    finalPrice,
  };
}

export async function submitMemberRegistration({
  form,
  selectedPlan,
  selectedPromo,
  pricing,
  effectivePaidAmount,
  remainingBalance,
  existingSubscriptions = [],
  existingMembers = [],
  existingMember = null,
  save,
}) {
  const isAutoMode = form.billing_mode === 'auto_recurring';
  const paidAtIso = new Date().toISOString();
  const paidDateIso = getTodayIso();
  const pendingRenewal = readPendingRenewalFromSession();
  const planSwitch = readPlanSwitchFromSession();

  const isManualRenewalUpdate =
    !isAutoMode &&
    pendingRenewal &&
    pendingRenewal.mode === 'subscription_update' &&
    pendingRenewal.subscription_id;

  const isPlanSwitchMode = Boolean(
    !isManualRenewalUpdate &&
      planSwitch &&
      (planSwitch.create_new_member === false ||
        planSwitch.switch_from_subscription_id)
  );

  const planId = getPlanId(selectedPlan);
  if (!planId) {
    return {
      type: 'error',
      title: 'Plan Selection Required',
      detail: 'ကျေးဇူးပြု၍ Plan တစ်ခုကို အရင်ရွေးချယ်ပါ။',
      paymentId: null,
      memberCode: isPlanSwitchMode ? planSwitch.member_code || null : null,
      stripeCustomerId: null,
    };
  }

  const waiveRegisterFee = Boolean(isManualRenewalUpdate || isPlanSwitchMode);

  const renewalStartDate = isManualRenewalUpdate
    ? pendingRenewal.next_start_date ||
      addDaysToIso(pendingRenewal.previous_end_date || paidDateIso, 1)
    : null;

  const effectiveStartDate = isManualRenewalUpdate
    ? renewalStartDate
    : paidDateIso;

  const effectivePricing = calculateMemberPricing({
    selectedPlan,
    selectedPromo,
    startDate: effectiveStartDate,
    defaultRegisterFee: pricing?.registerFee ?? DEFAULT_REGISTER_FEE,
    waiveRegisterFee,
  });

  const paymentSuccess = !form.simulate_payment_fail;
  const isFullSettlement =
    paymentSuccess && (isAutoMode || !form.allow_partial || remainingBalance <= 0);

  const amountSettled = isFullSettlement
    ? effectivePricing.finalPrice
    : Math.min(effectivePricing.finalPrice, effectivePaidAmount);

  const netRegisterFee = waiveRegisterFee
    ? 0
    : Math.max(0, effectivePricing.registerFee - effectivePricing.feeDiscount);

  const usesStripe =
    form.payment_method === 'card' || form.payment_method === 'stripe_onetime';

  const paymentMethodLabel =
    form.payment_method === 'mobile_banking'
      ? `Mobile Banking (${form.mobile_wallet})`
      : form.payment_method === 'card'
        ? 'Card (Stripe Auto-Billing)'
        : form.payment_method === 'stripe_onetime'
          ? 'Card (Stripe)'
          : form.payment_method === 'visa'
            ? 'Visa'
            : 'Cash';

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

  if (!isFullSettlement) {
    const dueAfterPartial = Math.max(
      0,
      effectivePricing.finalPrice - amountSettled
    );
    const totalDiscount =
      effectivePricing.planDiscount + effectivePricing.feeDiscount;
    const grossPrice = effectivePricing.finalPrice + totalDiscount;
    const pendingRegistration =
      !isManualRenewalUpdate && !isPlanSwitchMode
        ? {
            full_name: effectiveName,
            phone: effectivePhone,
            email: form.email.trim() || null,
            image: form.image || null,
            plan_id: planId,
            plan_name: selectedPlan?.name || '',
            promotion_id: promoId,
            promo_code: selectedPromo?.code || null,
            start_date: effectiveStartDate,
            end_date: effectivePricing.endDate,
            register_fee: netRegisterFee,
            final_price: effectivePricing.finalPrice,
            discount_amount: totalDiscount,
          }
        : null;

    const paymentPayload = {
      payment_type:
        isManualRenewalUpdate || isPlanSwitchMode
          ? 'membership'
          : 'registration',
      member_id: isPlanSwitchMode
        ? existingMember?.member_id ??
          existingMember?.id ??
          planSwitch.member_id ??
          null
        : isManualRenewalUpdate
          ? existingMember?.member_id ??
            existingMember?.id ??
            pendingRenewal.member_id ??
            null
          : null,
      member_code: isPlanSwitchMode
        ? existingMember?.member_code || planSwitch.member_code || null
        : isManualRenewalUpdate
          ? existingMember?.member_code || pendingRenewal.member_code || null
          : null,
      switch_from_subscription_id: isPlanSwitchMode
        ? planSwitch.switch_from_subscription_id || null
        : null,
      full_name: effectiveName,
      member_name: effectiveName,
      phone: effectivePhone,
      email: form.email.trim() || null,
      image: form.image || null,
      plan_id: planId,
      plan_name: selectedPlan?.name || '',
      item_name: selectedPlan?.name || '',
      item_name_snapshot: selectedPlan?.name || '',
      promotion_id: promoId,
      promo_code: selectedPromo?.code || null,
      promo_code_snapshot: selectedPromo?.code || null,
      pending_registration: pendingRegistration,
      pending_registration_data: pendingRegistration,
      registration_pending: Boolean(pendingRegistration),
      billing_mode: 'one_time',
      auto_renew: false,
      next_billing_date: null,
      register_fee: netRegisterFee,
      payment_method: form.payment_method,
      mobile_provider:
        form.payment_method === 'mobile_banking' ? form.mobile_wallet : null,
      method: paymentMethodLabel,
      provider: usesStripe ? 'Stripe' : paymentMethodLabel,
      reference_id: form.reference_id.trim() || null,
      amount: amountSettled,
      paid_amount: amountSettled,
      paid_amount_snapshot: amountSettled,
      base_amount: grossPrice,
      base_amount_snapshot: grossPrice,
      final_price: effectivePricing.finalPrice,
      discount_amount: totalDiscount,
      remaining_amount: dueAfterPartial,
      currency: selectedPlan?.currency || 'MMK',
      status: 'partial',
      refund: false,
      paid_date: paidDateIso,
      paid_at: paidAtIso,
    };

    const paymentResponse = await postBackend('/payments', paymentPayload);
    const apiPayment =
      paymentResponse?.payment && typeof paymentResponse.payment === 'object'
        ? paymentResponse.payment
        : paymentResponse?.data?.payment &&
            typeof paymentResponse.data.payment === 'object'
          ? paymentResponse.data.payment
          : paymentResponse && typeof paymentResponse === 'object'
            ? paymentResponse
            : {};

    const savedPaymentId =
      apiPayment.payment_id ?? apiPayment.paymentId ?? apiPayment.id;
    const savedReceiptNo =
      apiPayment.receipt_no || apiPayment.receiptNo || '';

    if (!savedReceiptNo && (savedPaymentId == null || savedPaymentId === '')) {
      throw new Error(
        'The backend did not return the saved payment ID or receipt number.'
      );
    }

    const rowKey = savedReceiptNo || String(savedPaymentId);
    const partialPaymentRow = {
      ...paymentPayload,
      ...apiPayment,
      id: apiPayment.id ?? savedPaymentId ?? rowKey,
      payment_id:
        apiPayment.payment_id ?? apiPayment.paymentId ?? savedPaymentId ?? rowKey,
      receipt_no: rowKey,
      payment_type: apiPayment.payment_type || paymentPayload.payment_type,
      full_name: effectiveName,
      member_name: effectiveName,
      payer_name: effectiveName,
      phone: effectivePhone,
      payer_phone: effectivePhone,
      amount: amountSettled,
      paid_amount: amountSettled,
      paid_amount_snapshot: amountSettled,
      remaining_amount: dueAfterPartial,
      status: 'partial',
      pending_registration: pendingRegistration,
      registration_pending: Boolean(pendingRegistration),
    };

    if (typeof save === 'function') {
      save('payments', partialPaymentRow);
    }

    return {
      type: 'warning',
      title: 'Partial Payment Saved (Balance Due)',
      detail: `Paid ${money(amountSettled)} · Remaining ${money(dueAfterPartial)}။ ငွေအပြည့် ရှင်းပြီးမှသာ subscription ထုတ်ပေးပါမည်။ ငွေအပြည့် မရှင်းနိုင်ပါက ငွေပြန်မအမ်းပါ (refund: false)။`,
      paymentId: rowKey,
      memberCode: isPlanSwitchMode ? planSwitch.member_code || null : null,
      stripeCustomerId: null,
    };
  }

  let memberId = isManualRenewalUpdate
    ? existingMember?.member_id ??
      existingMember?.id ??
      pendingRenewal.member_id ??
      null
    : isPlanSwitchMode
      ? existingMember?.member_id ??
        existingMember?.id ??
        planSwitch.member_id ??
        null
      : null;
  let memberCode = isManualRenewalUpdate
    ? existingMember?.member_code || pendingRenewal.member_code || null
    : isPlanSwitchMode
      ? existingMember?.member_code || planSwitch.member_code || null
      : null;
  let subscriptionId = isManualRenewalUpdate
    ? pendingRenewal.subscription_id
    : null;
  let subscriptionCode = null;
  let resolvedReceiptNo = null;
  let apiMemberObj = null;
  let apiSubObj = null;
  let apiPayObj = null;

  if (!isManualRenewalUpdate && !isPlanSwitchMode) {
    const duplicateMember = findDuplicateMember(
      existingMembers,
      effectivePhone,
      form?.email
    );

    if (duplicateMember) {
      return {
        type: 'error',
        title: 'Existing Member Found',
        detail: `ဤဖုန်းနံပါတ် / Email ဖြင့် ${duplicateMember.full_name} (${duplicateMember.member_code || 'Member'}) ရှိပြီးသား ဖြစ်နေပါသည်။ New Member အသစ်အစား Plan Switch သို့မဟုတ် Renewal ကို အသုံးပြုပါ။`,
        paymentId: null,
        memberCode: duplicateMember.member_code || null,
        stripeCustomerId: null,
      };
    }

    const apiData = await postBackend('/members/register', {
      fullName: effectiveName,
      full_name: effectiveName,
      phone: effectivePhone,
      email: form.email.trim() || null,
      image: form.image || null,
      plan_id: planId,
      promotion_id: promoId,
      promo_code: selectedPromo?.code || null,
      start_date: effectiveStartDate,
      end_date: effectivePricing.endDate,
      billing_mode: form.billing_mode,
      billing_provider: isAutoMode ? 'stripe' : 'manual',
      register_fee: effectivePricing.registerFee,
      paid_amount: amountSettled,
      remaining_amount: Math.max(0, effectivePricing.finalPrice - amountSettled),
      payment_method: form.payment_method,
      mobile_provider:
        form.payment_method === 'mobile_banking' ? form.mobile_wallet : null,
      reference_id: form.reference_id.trim() || null,
      payment_proof_url: form.slip_image_preview || null,
    });

    apiMemberObj = apiData?.member || null;
    apiSubObj = apiData?.subscription || null;
    apiPayObj = apiData?.payment || null;

    if (apiMemberObj) {
      memberId =
        apiMemberObj.member_id ??
        apiMemberObj.memberId ??
        apiMemberObj.id ??
        null;
      memberCode =
        apiMemberObj.member_code || apiMemberObj.memberCode || null;
    }
    if (apiSubObj) {
      subscriptionId =
        apiSubObj.subscription_id ??
        apiSubObj.subscriptionId ??
        apiSubObj.id ??
        null;
      subscriptionCode =
        apiSubObj.subscription_code || apiSubObj.subscriptionCode || null;
    }
    if (apiPayObj) {
      resolvedReceiptNo =
        apiPayObj.receipt_no ||
        apiPayObj.receiptNo ||
        apiPayObj.payment_id ||
        null;
    }
  }

  const stripeCustomerId = usesStripe
    ? apiMemberObj?.stripe_customer_id || null
    : null;

  let snap = {};
  try {
    snap = subscriptionSnapshot(
      selectedPlan,
      selectedPromo,
      effectiveStartDate,
      {
        registrationFee: effectivePricing.registerFee,
        usedCount: existingSubscriptions.filter(
          (s) => String(s.promotion_id) === String(promoId)
        ).length,
      }
    );
  } catch {
    snap = {
      start_date: effectiveStartDate,
      end_date: effectivePricing.endDate,
      final_price: effectivePricing.finalPrice,
    };
  }

  const existingSubMatch = isManualRenewalUpdate
    ? existingSubscriptions.find(
        (s) => String(s.subscription_id ?? s.id) === String(subscriptionId)
      ) || {}
    : {};

  if (typeof save === 'function') {
    if (
      !isManualRenewalUpdate &&
      !isPlanSwitchMode &&
      apiMemberObj &&
      memberId != null
    ) {
      save('members', {
        ...apiMemberObj,
        id: memberId,
        member_id: memberId,
        member_code: memberCode,
        full_name: apiMemberObj.full_name || effectiveName,
        image: apiMemberObj.image || form.image || null,
        email: apiMemberObj.email || form.email.trim() || null,
        phone: apiMemberObj.phone || effectivePhone,
        promo_code: selectedPromo?.code || null,
        billing_mode: form.billing_mode,
        auto_renew: isAutoMode,
        next_billing_date: isAutoMode ? effectivePricing.endDate : null,
        stripe_customer_id: stripeCustomerId,
        status: apiMemberObj.status || 'active',
        created_at: apiMemberObj.created_at || paidAtIso,
      });
    }

    if (apiSubObj && subscriptionId != null) {
      save('subscriptions', {
        ...existingSubMatch,
        ...apiSubObj,
        ...snap,
        id: subscriptionId,
        subscription_id: subscriptionId,
        subscription_code: subscriptionCode || String(subscriptionId),
        member_id: memberId,
        member_code: memberCode,
        member_name: effectiveName,
        plan_id: planId,
        plan_name: selectedPlan?.name || '',
        plan_name_snapshot: selectedPlan?.name || '',
        duration_months_snapshot: selectedPlan?.duration_months || 1,
        promotion_id: promoId,
        switched_from_subscription_id: isPlanSwitchMode
          ? planSwitch.switch_from_subscription_id || null
          : existingSubMatch.switched_from_subscription_id || null,
        start_date: apiSubObj.start_date || effectiveStartDate,
        end_date: apiSubObj.end_date || effectivePricing.endDate,
        last_paid_date: paidDateIso,
        next_billing_date: isAutoMode ? effectivePricing.endDate : null,
        billing_provider: isAutoMode ? 'stripe' : 'manual',
        billing_mode: form.billing_mode,
        auto_renew: isAutoMode,
        register_fee: netRegisterFee,
        final_price: effectivePricing.finalPrice,
        paid_amount: effectivePricing.finalPrice,
        remaining_amount: 0,
        payment_method: paymentMethodLabel,
        status: apiSubObj.status || 'active',
      });
    }

    if (apiPayObj && resolvedReceiptNo) {
      save('payments', {
        ...apiPayObj,
        id: apiPayObj.payment_id ?? apiPayObj.id ?? resolvedReceiptNo,
        payment_id: apiPayObj.payment_id ?? apiPayObj.id ?? resolvedReceiptNo,
        receipt_no: resolvedReceiptNo,
        member_id: memberId,
        member_code: memberCode,
        subscription_id: subscriptionId,
        subscription_code: subscriptionCode,
        member_name: effectiveName,
        payer_name: effectiveName,
        phone: effectivePhone,
        payer_phone: effectivePhone,
        plan_id: planId,
        plan_name: selectedPlan?.name || '',
        item_name: apiPayObj.item_name_snapshot || selectedPlan?.name || '',
        item_name_snapshot:
          apiPayObj.item_name_snapshot || selectedPlan?.name || '',
        promotion_id: promoId,
        promo_code: selectedPromo?.code || null,
        promo_code_snapshot: selectedPromo?.code || null,
        billing_mode: form.billing_mode,
        auto_renew: isAutoMode,
        next_billing_date: isAutoMode ? effectivePricing.endDate : null,
        register_fee: netRegisterFee,
        method: paymentMethodLabel,
        provider: usesStripe ? 'Stripe' : paymentMethodLabel,
        reference_id: form.reference_id.trim() || null,
        amount: effectivePricing.finalPrice,
        paid_amount: effectivePricing.finalPrice,
        paid_amount_snapshot: effectivePricing.finalPrice,
        remaining_amount: 0,
        currency: selectedPlan?.currency || 'MMK',
        status: 'paid',
        refund: false,
        paid_date: paidDateIso,
        paid_at: apiPayObj.paid_at || paidAtIso,
      });
    }
  }

  if (isManualRenewalUpdate) {
    clearPendingRenewalFromSession();
  }
  if (isPlanSwitchMode) {
    clearPlanSwitchFromSession();
  }

  return {
    type: 'success',
    title: isPlanSwitchMode
      ? 'Plan Changed & Paid'
      : isManualRenewalUpdate
        ? 'Subscription Updated & Paid'
        : 'Payment & Registration Completed',
    detail: isPlanSwitchMode
      ? `လက်ရှိ Member (${memberCode}) အတွက် Plan အသစ် (${selectedPlan?.name}) နှင့် Subscription #${subscriptionCode || subscriptionId} ကို Register Fee ထပ်မယူဘဲ ပြောင်းလဲပြီးပါပြီ။`
      : isManualRenewalUpdate
        ? `ငွေပေးချေသည့်ရက် (${paidDateIso}) နှင့် သက်တမ်းစတင်ရက် (${effectiveStartDate} → ${effectivePricing.endDate}) ကို သီးခြားစီ သတ်မှတ်ပြီး Subscription update ပြီးပါပြီ။`
        : isAutoMode
          ? `ငွေပေးချေမှု အောင်မြင်ပြီး Start Date (${effectiveStartDate}) မှစ၍ Auto Subscription စတင်လည်ပတ်နေပါပြီ · member_code ထုတ်ပေးပြီးပါပြီ။`
          : `ငွေပေးချေမှု အောင်မြင်ပြီး Start Date (${effectiveStartDate}) မှစ၍ member_code၊ payment နှင့် subscription record များ ထည့်သွင်းပြီးပါပြီ။`,
    memberId,
    memberCode,
    stripeCustomerId,
    subscriptionId: subscriptionCode || subscriptionId,
    paymentId: resolvedReceiptNo,
  };
}

export const processMemberRegistration = submitMemberRegistration;