import money from '../../../utils/formatCurrency.js';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';

export const PAYMENT_METHODS = ['mobile_banking', 'cash', 'card', 'stripe'];

const EM_DASH = '—';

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

function cleanStr(val) {
  if (val == null) return '';
  const s = String(val).trim();
  if (!s || s === 'â€”' || s === 'â€"' || s === EM_DASH) return '';
  return s;
}

export function parsePendingReg(row) {
  let raw =
    row?.pending_registration_data ??
    row?.pendingRegistrationData ??
    row?.pending_registration ??
    null;

  for (let i = 0; i < 3; i += 1) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return {};
      try {
        raw = JSON.parse(trimmed);
      } catch {
        return {};
      }
    } else {
      return {};
    }
  }

  return raw && typeof raw === 'object' ? raw : {};
}

export async function fetchPaymentsFromApi() {
  const json = await authenticatedApiRequest('get', '/payments');
  return Array.isArray(json) ? json : json?.data || json?.payments || [];
}

export async function settlePaymentViaApi(paymentId, payload = {}) {
  const recordId = paymentId ?? payload.id ?? payload.payment_id;
  if (!recordId) return null;
  const body = await authenticatedApiRequest('post', '/payments/settle', {
    json: {
      ...payload,
      id: payload.id ?? recordId,
      payment_id: payload.payment_id ?? recordId,
    },
    csrf: true,
  });
  return body?.data ?? body;
}

function asPlainSettlementObject(value) {
  if (!value || typeof value !== 'object') return null;
  return typeof value.toJSON === 'function' ? value.toJSON() : value;
}

function readSettlementAmount(...values) {
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'boolean' || typeof value === 'object') return null;
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return null;
    return numeric;
  }
  return null;
}

export function normalizeSettlementResponse(apiRes) {
  const body =
    apiRes?.data &&
    typeof apiRes.data === 'object' &&
    (apiRes.data.settlement_payment ||
      apiRes.data.original_payment ||
      apiRes.data.payment)
      ? apiRes.data
      : apiRes;
  const settlementPayment = asPlainSettlementObject(
    body?.settlement_payment ?? body?.payment ?? null
  );
  const originalPayment = asPlainSettlementObject(
    body?.original_payment ?? body?.source_payment ?? null
  );
  const member = asPlainSettlementObject(body?.member ?? null);
  const subscription = asPlainSettlementObject(body?.subscription ?? null);

  if (!settlementPayment) {
    return {
      ok: false,
      isUnconfirmed: true,
      reason: 'The backend did not return the new settlement payment record.',
      settlementPayment: null,
      originalPayment,
      member,
      subscription,
    };
  }

  const receiptNo =
    settlementPayment.receipt_no ||
    settlementPayment.receiptNo ||
    (settlementPayment.payment_id != null
      ? String(settlementPayment.payment_id)
      : '') ||
    (settlementPayment.id != null ? String(settlementPayment.id) : '');
  if (!receiptNo) {
    return {
      ok: false,
      isUnconfirmed: true,
      reason:
        'The backend returned a settlement without a payment ID or receipt number.',
      settlementPayment,
      originalPayment,
      member,
      subscription,
    };
  }

  const settledNow = readSettlementAmount(
    settlementPayment.paid_amount_snapshot,
    settlementPayment.paid_amount,
    settlementPayment.amount
  );
  if (settledNow === null || settledNow <= 0) {
    return {
      ok: false,
      isUnconfirmed: true,
      reason:
        'The backend did not return a valid amount for the new settlement payment.',
      receiptNo,
      settlementPayment,
      originalPayment,
      member,
      subscription,
    };
  }

  const remainingCandidates = [];
  for (const raw of [body?.remaining_amount, originalPayment?.remaining_amount]) {
    if (raw === undefined || raw === null || raw === '') continue;
    if (typeof raw === 'boolean' || typeof raw === 'object') {
      return {
        ok: false,
        isUnconfirmed: true,
        reason: 'The backend returned an invalid original remaining balance.',
        receiptNo,
        settlementPayment,
        originalPayment,
        member,
        subscription,
      };
    }
    const numeric = Number(raw);
    if (!Number.isFinite(numeric) || numeric < 0) {
      return {
        ok: false,
        isUnconfirmed: true,
        reason: 'The backend returned an invalid original remaining balance.',
        receiptNo,
        settlementPayment,
        originalPayment,
        member,
        subscription,
      };
    }
    remainingCandidates.push(numeric);
  }

  if (remainingCandidates.length === 0) {
    return {
      ok: false,
      isUnconfirmed: true,
      reason:
        'The backend did not report the original payment remaining balance.',
      receiptNo,
      settlementPayment,
      originalPayment,
      member,
      subscription,
    };
  }

  if (
    remainingCandidates.some(
      (candidate) =>
        Math.abs(candidate - remainingCandidates[0]) > 0.01
    )
  ) {
    return {
      ok: false,
      isUnconfirmed: true,
      reason:
        'The backend returned inconsistent original payment remaining balances.',
      receiptNo,
      settlementPayment,
      originalPayment,
      member,
      subscription,
    };
  }

  const originalRemaining = Math.max(
    0,
    Math.round(remainingCandidates[0] * 100) / 100
  );
  const originalStatus = String(originalPayment?.status || '')
    .trim()
    .toLowerCase();
  if (originalRemaining > 0 && originalStatus === 'paid') {
    return {
      ok: false,
      isUnconfirmed: true,
      reason:
        'The backend reported the original payment as paid while it still has an outstanding balance.',
      receiptNo,
      settlementPayment,
      originalPayment,
      member,
      subscription,
    };
  }
  if (originalRemaining === 0 && originalStatus === 'partial') {
    return {
      ok: false,
      isUnconfirmed: true,
      reason:
        'The backend reported the original payment as partial after a zero remaining balance.',
      receiptNo,
      settlementPayment,
      originalPayment,
      member,
      subscription,
    };
  }

  const settlementRemaining = readSettlementAmount(
    settlementPayment.remaining_amount,
    settlementPayment.balance_due,
    settlementPayment.remaining
  );
  const paidTotalSoFar = readSettlementAmount(body?.paid_total_so_far);

  return {
    ok: true,
    isUnconfirmed: false,
    isFullySettled: originalRemaining <= 0,
    status: originalRemaining <= 0 ? 'paid' : 'partial',
    originalRemaining,
    settlementRemaining:
      settlementRemaining !== null && settlementRemaining >= 0
        ? settlementRemaining
        : null,
    settledNow,
    paidTotalSoFar,
    receiptNo,
    settlementPayment,
    originalPayment,
    member,
    subscription,
  };
}

export async function fetchReceipt(identifier, signal, request = authenticatedApiRequest) {
  const key = String(identifier ?? '').trim();
  if (!key || key === '.' || key === '..') throw new Error('A receipt number or payment ID is required.');
  const detail = await request('get', '/receipts/' + encodeURIComponent(key), { signal });
  const row = detail?.receipt;
  if (!row || ![row.payment_id, row.receipt_no].some(id => id != null && String(id) === key)) {
    throw new Error('The returned receipt does not match the requested payment.');
  }
  const subscription = detail.subscription ?? row.subscription;
  const dailyPass = detail.dailyPass ?? row.dailyPass;
  let guestName = row.guest_name ?? dailyPass?.guest_name;
  if (row.payment_type === 'daily' && row.guest_id && row.receipt_no && !guestName && !row.guest) {
    // OTM includes the guest on payment search, but omits it on receipt detail.
    const path = '/payments?payment_type=daily&q=' + encodeURIComponent(row.receipt_no);
    try {
      const { data } = await request('get', path, { signal });
      const match = data.find(item => item.receipt_no === row.receipt_no &&
        String(item.payment_id) === String(row.payment_id) && String(item.guest_id) === String(row.guest_id));
      guestName = match?.guest_name ?? match?.guest?.fullName;
    } catch (error) {
      if (signal?.aborted || [401, 403].includes(error.status)) throw error;
      // The receipt is still usable with the guest ID if the lookup is unavailable.
    }
  }
  const payment = normalizePaymentRecord({
    ...row,
    member: detail.member ?? row.member,
    guest_name: guestName,
    item_name_snapshot: row.item_name_snapshot || subscription?.plan_name_snapshot || dailyPass?.pass_name_snapshot,
  });
  return {
    payment,
    original: detail.settledFromPayment ?? row.settledFromPayment,
    settlements: detail.settlementPayments ?? [],
  };
}

export async function recordReceiptPrintViaApi(receiptNo) {
  if (!receiptNo) return null;
  const body = await authenticatedApiRequest(
    'post',
    `/receipts/${encodeURIComponent(String(receiptNo))}/print`,
  );
  return body?.data ?? body;
}

export function toEnglishDigits(str = '') {
  return String(str).replace(/[၀-၉]/g, (ch) => MM_DIGIT_MAP[ch] || ch);
}

export function formatDateOnly(value) {
  if (!value) return EM_DASH;
  const match = String(value).trim().match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10) || EM_DASH;
  return d.toISOString().slice(0, 10);
}

export function normalizeMethod(rawMethod, pay = {}) {
  const m = String(rawMethod || '').toLowerCase();
  if (
    m === 'stripe' ||
    m === 'stripe_onetime' ||
    Boolean(pay.stripe_invoice_id || pay.stripe_payment_intent_id)
  ) {
    return 'stripe';
  }
  if (
    m === 'mobile_banking' ||
    m === 'mobile banking' ||
    m === 'kpay' ||
    m === 'wave' ||
    m === 'kbzpay' ||
    m === 'wavepay'
  ) {
    return 'mobile_banking';
  }
  if (m === 'card' || m === 'pos' || m === 'visa' || m === 'mastercard') {
    return 'card';
  }
  return 'cash';
}

export function normalizeBillingMode(rawMode, pay = {}, paymentMethod = '') {
  const mode = String(rawMode || '').toLowerCase();
  if (
    mode === 'auto_recurring' ||
    mode === 'recurring' ||
    mode === 'subscription' ||
    Boolean(pay.stripe_subscription_id || pay.stripe_invoice_id)
  ) {
    return 'auto_recurring';
  }
  if (paymentMethod === 'stripe') {
    return 'one_time';
  }
  return 'one_time';
}

export function normalizeType(rawType, pay = {}) {
  const t = String(rawType || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (
    ['class', 'class_payment', 'class_package'].includes(t) ||
    pay.class_id ||
    pay.classId
  ) {
    return 'class';
  }
  if (
    [
      'daily',
      'daily_pass',
      'daily_pass_payment',
      'dailypass',
      'dailypasspayment',
      'day_pass',
    ].includes(t) ||
    pay.daily_pass_id ||
    pay.dailyPassId ||
    pay.guest_id ||
    pay.guestId
  ) {
    return 'daily';
  }
  return 'membership';
}

export function isStripeAutoRow(row = {}) {
  const method = String(row?.payment_method || '').toLowerCase();
  const billingMode = String(row?.billing_mode || '').toLowerCase();
  return (
    Boolean(row?.is_stripe) ||
    method === 'stripe' ||
    method === 'card' ||
    method === 'stripe_onetime' ||
    billingMode === 'auto_recurring'
  );
}

export function isRowAlreadySettled(row = {}, allRows = []) {
  const explicitRemaining =
    row?.remaining_amount ?? row?.balance_due ?? row?.remaining;
  if (
    explicitRemaining != null &&
    explicitRemaining !== '' &&
    Number(explicitRemaining) > 0
  ) {
    return false;
  }

  if (String(row?.status || '').toLowerCase() === 'partial') {
    return false;
  }

  if (row?.is_settled === true || Boolean(row?.settled_at)) {
    return true;
  }

  if (String(row?.status || '').toLowerCase() === 'paid') {
    return true;
  }

  const rowId =
    row?.id != null && row?.id !== ''
      ? String(row.id)
      : row?.payment_id != null && row?.payment_id !== ''
        ? String(row.payment_id)
        : '';
  const rowPayId =
    row?.payment_id != null && row?.payment_id !== ''
      ? String(row.payment_id)
      : '';
  const rowRcpt =
    row?.receipt_no && row.receipt_no !== EM_DASH
      ? String(row.receipt_no)
      : '';

  if (Array.isArray(allRows) && allRows.length > 0) {
    const matchingSettlements = allRows.filter((other) => {
      if (!other || other === row) return false;
      const fromId =
        other.settled_from_payment_id != null
          ? String(other.settled_from_payment_id)
          : '';
      const fromRcpt = other.settled_from_receipt_no
        ? String(other.settled_from_receipt_no)
        : '';

      const matchesId =
        Boolean(fromId) &&
        ((rowId && fromId === rowId) || (rowPayId && fromId === rowPayId));
      const matchesRcpt = Boolean(fromRcpt && rowRcpt && fromRcpt === rowRcpt);

      return matchesId || matchesRcpt;
    });

    if (matchingSettlements.length > 0) {
      const latest = matchingSettlements[matchingSettlements.length - 1];
      const latestRem = Number(
        latest?.remaining_amount ?? latest?.balance_due ?? latest?.remaining ?? 0
      );
      return latestRem <= 0;
    }
  }

  return false;
}

export function getOutstandingBalance(row = {}, allRows = []) {
  // Persisted payments already carry the balance after every settlement.
  // Legacy receipt histories instead need their linked payments deducted.
  const liveBalance = row?.remaining_amount ?? row?.balance_due;
  if (
    (row?.paid_amount_snapshot != null || row?.base_amount_snapshot != null) &&
    liveBalance != null && liveBalance !== ''
  ) {
    const balance = Number(liveBalance);
    return Number.isFinite(balance) ? Math.max(0, balance) : null;
  }

  const rawRemaining =
    row?.original_remaining_amount_snapshot ??
    row?.originalRemainingAmountSnapshot ??
    row?.remaining_amount ??
    row?.balance_due ??
    row?.remaining;
  let originalRemaining;

  if (rawRemaining != null && rawRemaining !== '') {
    originalRemaining = Number(rawRemaining);
  } else {
    const netPayable = Number(
      row?.net_payable ?? row?.base_amount ?? row?.final_price
    );
    const originalPaid = Number(
      row?.original_paid_amount_snapshot ??
        row?.paid_amount_snapshot ??
        row?.paid_amount ??
        row?.amount ??
        0
    );
    if (!Number.isFinite(netPayable) || !Number.isFinite(originalPaid)) {
      return null;
    }
    originalRemaining = Math.max(0, netPayable - originalPaid);
  }

  if (!Number.isFinite(originalRemaining) || originalRemaining < 0) {
    return null;
  }

  const sourceIds = new Set(
    [row?.id, row?.payment_id]
      .filter((value) => value != null && value !== '')
      .map(String)
  );
  const sourceReceipt = row?.receipt_no === EM_DASH ? '' : String(row?.receipt_no || '');
  const settledAmount = (Array.isArray(allRows) ? allRows : []).reduce(
    (total, other) => {
      if (!other || other === row) return total;
      const status = String(other.status ?? '').trim().toLowerCase();
      if (status && !['paid', 'completed', 'succeeded', 'success'].includes(status)) return total;

      const sourcePaymentId = String(
        other.settled_from_payment_id ?? other.settledFromPaymentId ?? ''
      );
      const sourceReceiptNo = String(
        other.settled_from_receipt_no ?? other.settledFromReceiptNo ?? ''
      );
      if (
        !sourceIds.has(sourcePaymentId) &&
        !(sourceReceipt && sourceReceiptNo === sourceReceipt)
      ) {
        return total;
      }

      const amount = Number(
        other.amount ??
          other.paid_amount_snapshot ??
          other.paid_amount ??
          other.paidAmount ??
          0
      );
      return total + (Number.isFinite(amount) ? Math.max(0, amount) : 0);
    },
    0
  );

  return Math.max(0, originalRemaining - settledAmount);
}

export function isPendingRegistration(row) {
  return row?.payment_type === 'registration' && !row.member_id && !row.subscription_id &&
    !row.settled_from_payment_id && ['partial', 'pending', 'unpaid'].includes(row.status) &&
    Number(row.remaining_amount) > 0;
}

export function canManualSettleRow(row = {}, allRows = []) {
  if (row.settled_from_payment_id) return false;
  if (isStripeAutoRow(row)) return false;
  if (String(row?.payment_type || '').toLowerCase() === 'daily') return false;

  const status = String(row?.status || '').trim().toLowerCase();
  if (status && !['unpaid', 'partial'].includes(status) &&
      !(status === 'pending' && (row.registration_pending || parsePendingReg(row).full_name))) return false;

  const due = getOutstandingBalance(row, allRows);
  if (due != null) return due > 0;
  if (isRowAlreadySettled(row, allRows)) return false;

  return status === 'partial' || status === 'unpaid';
}

export function buildStripeStatusMessage(row, nextStatus, reason = '') {
  const memberLabel =
    cleanStr(row?.payer_name) || cleanStr(row?.member_name) || 'Member';
  const codeLabel =
    cleanStr(row?.payer_code) || cleanStr(row?.member_code) || '';
  const subscriptionCode =
    cleanStr(row?.subscription_code) || cleanStr(row?.subscription_id) || '';
  const subLabel = subscriptionCode ? ` · Sub ${subscriptionCode}` : '';
  const rcptLabel = cleanStr(row?.receipt_no)
    ? ` (${cleanStr(row?.receipt_no)})`
    : '';
  const statusLabel = String(nextStatus || row?.status || 'paid').toUpperCase();
  const detail = reason ? ` — ${reason}` : '';

  return `Stripe Auto Notification — ${memberLabel}${codeLabel ? ` (${codeLabel})` : ''}${subLabel}${rcptLabel} status ကို Stripe ဘက်မှ ${statusLabel} ပြောင်းလဲထားပါသည်။${detail}`;
}

export function normalizePaymentRecord(
  p,
  idx = 0,
  memberMap = new Map(),
  subscriptionMap = new Map(),
  planMap = new Map()
) {
  const id = p.payment_id ?? p.id ?? idx + 1;
  const rawSubKey = p.subscription_id ?? p.subscription_code;
  const subKey = rawSubKey != null ? String(rawSubKey) : '';
  const matchedSub = subKey ? subscriptionMap.get(subKey) || null : null;
  const member =
    memberMap.get(String(matchedSub?.member_id || '')) ||
    memberMap.get(String(matchedSub?.member_code || '')) ||
    memberMap.get(String(p.member_id || '')) ||
    memberMap.get(String(p.member_code || '')) ||
    null;
  const planKey =
    p.plan_id != null
      ? String(p.plan_id)
      : matchedSub?.plan_id != null
        ? String(matchedSub.plan_id)
        : '';
  const matchedPlan = planKey ? planMap.get(planKey) || null : null;
  const pendingReg = parsePendingReg(p);

  const paymentType = normalizeType(
    p.payment_type ??
      p.paymentType ??
      p.type ??
      p.payment_category ??
      p.paymentCategory,
    p
  );
  const paymentMethod = normalizeMethod(p.payment_method ?? p.paymentMethod, p);
  const billingMode = normalizeBillingMode(p.billing_mode, p, paymentMethod);
  const isStripe =
    paymentMethod === 'stripe' ||
    paymentMethod === 'card' ||
    billingMode === 'auto_recurring';

  const paidAmount = Number(
    p.original_paid_amount_snapshot ??
      p.originalPaidAmountSnapshot ??
      p.paid_amount_snapshot ??
      p.paid_amount ??
      p.amount ??
      0
  );
  const discountAmount = Number(
    p.discount_amount_snapshot ?? p.discount_amount ?? 0
  );
  const rawBase =
    p.base_amount_snapshot ?? p.base_amount ?? p.final_price ?? null;
  const baseAmount =
    rawBase != null
      ? Number(rawBase)
      : Math.max(paidAmount, paidAmount + discountAmount);

  const netPayable = Math.max(0, baseAmount - discountAmount);

  const explicitRemaining =
    p.remaining_amount != null && p.remaining_amount !== ''
      ? Number(p.remaining_amount)
      : p.balance_due != null && p.balance_due !== ''
        ? Number(p.balance_due)
        : null;

  const remainingAmount = isStripe
    ? 0
    : explicitRemaining != null
      ? Math.max(0, explicitRemaining)
      : Math.max(0, netPayable - paidAmount);

  const statusRaw = String(p.status || '').trim().toLowerCase();
  const terminalStatuses = ['pending', 'failed', 'refunded'];
  const computedStatus = terminalStatuses.includes(statusRaw)
    ? statusRaw
    : remainingAmount > 0 || ['partial', 'unpaid'].includes(statusRaw)
      ? 'partial'
      : 'paid';

  const resolvedNameStr =
    cleanStr(member?.full_name) ||
    cleanStr(p.member?.full_name) ||
    cleanStr(p.guest?.full_name) ||
    cleanStr(p.guest?.fullName) ||
    cleanStr(p.full_name) ||
    cleanStr(p.fullName) ||
    cleanStr(p.guest_name) ||
    cleanStr(p.member_name) ||
    cleanStr(pendingReg.full_name) ||
    cleanStr(pendingReg.member_name) ||
    cleanStr(matchedSub?.member_name) ||
    (p.guest_id ? `Guest #${p.guest_id}` : '');

  const resolvedCodeStr =
    cleanStr(member?.member_code) ||
    cleanStr(p.member?.member_code) ||
    cleanStr(p.member_code) ||
    cleanStr(pendingReg.member_code) ||
    cleanStr(matchedSub?.member_code) ||
    (p.guest_id ? `GUEST-${p.guest_id}` : '');

  const resolvedPhoneStr =
    cleanStr(member?.phone) ||
    cleanStr(p.member?.phone) ||
    cleanStr(p.guest?.phone) ||
    cleanStr(p.guest_phone) ||
    cleanStr(p.guestPhone) ||
    cleanStr(p.member_phone) ||
    cleanStr(p.phone) ||
    cleanStr(pendingReg.phone) ||
    cleanStr(pendingReg.member_phone) ||
    cleanStr(matchedSub?.phone) ||
    '';

  const payerName = resolvedNameStr || EM_DASH;
  const payerCode = resolvedCodeStr || EM_DASH;
  const payerPhone = resolvedPhoneStr || EM_DASH;

  const resolvedItemName =
    cleanStr(p.item_name_snapshot) ||
    cleanStr(pendingReg.plan_name_snapshot) ||
    cleanStr(pendingReg.plan_name) ||
    cleanStr(p.plan_name) ||
    cleanStr(p.planName) ||
    cleanStr(p.class_name) ||
    cleanStr(matchedSub?.plan_name) ||
    cleanStr(matchedSub?.planName) ||
    cleanStr(matchedPlan?.name) ||
    cleanStr(matchedPlan?.plan_name) ||
    EM_DASH;

  const resolvedReceiptNo =
    cleanStr(p.receipt_no) ||
    cleanStr(p.receiptNo) ||
    String(p.payment_id ?? p.id ?? EM_DASH);

  const createdByUserId =
    p.created_by_user_id ??
    p.createdByUserId ??
    p.payment?.created_by_user_id ??
    p.payment?.createdByUserId ??
    null;
  const createdByRecord = [
    p.created_by_user,
    p.createdByUser,
    p.created_by,
    p.createdBy,
    p.creator,
    p.payment?.created_by_user,
    p.payment?.createdByUser,
    p.payment?.created_by,
    p.payment?.createdBy,
    p.payment?.creator,
  ].find((value) => value && typeof value === 'object') || {};
  const createdByStaff =
    (createdByRecord.staff && typeof createdByRecord.staff === 'object'
      ? createdByRecord.staff
      : {}) || {};
  const createdByName =
    cleanStr(p.created_by_name) ||
    cleanStr(p.createdByName) ||
    cleanStr(p.created_by_user_name) ||
    cleanStr(p.createdByUserName) ||
    cleanStr(p.created_by_display_name) ||
    cleanStr(p.creator_name) ||
    cleanStr(p.payment?.created_by_name) ||
    cleanStr(p.payment?.createdByName) ||
    cleanStr(p.payment?.created_by_user_name) ||
    cleanStr(p.payment?.created_by_display_name) ||
    cleanStr(createdByRecord.full_name) ||
    cleanStr(createdByRecord.fullName) ||
    cleanStr(createdByRecord.name) ||
    cleanStr(createdByStaff.full_name) ||
    cleanStr(createdByStaff.fullName) ||
    cleanStr(createdByStaff.name) ||
    [cleanStr(createdByStaff.first_name), cleanStr(createdByStaff.last_name)]
      .filter(Boolean)
      .join(' ') ||
    [cleanStr(createdByStaff.firstName), cleanStr(createdByStaff.lastName)]
      .filter(Boolean)
      .join(' ') ||
    '';
  const createdByEmail =
    cleanStr(p.created_by_email) ||
    cleanStr(p.createdByEmail) ||
    cleanStr(p.created_by_user_email) ||
    cleanStr(p.createdByUserEmail) ||
    cleanStr(p.creator_email) ||
    cleanStr(p.payment?.created_by_email) ||
    cleanStr(p.payment?.createdByEmail) ||
    cleanStr(p.payment?.created_by_user_email) ||
    cleanStr(createdByRecord.email) ||
    cleanStr(createdByStaff.email) ||
    '';
  const createdByRole =
    cleanStr(p.created_by_role) ||
    cleanStr(p.createdByRole) ||
    cleanStr(p.created_by_user_role) ||
    cleanStr(p.createdByUserRole) ||
    cleanStr(p.created_by_role_name) ||
    cleanStr(p.creator_role) ||
    cleanStr(p.payment?.created_by_role) ||
    cleanStr(p.payment?.createdByRole) ||
    cleanStr(p.payment?.created_by_user_role) ||
    cleanStr(createdByRecord.role?.name) ||
    cleanStr(createdByRecord.role) ||
    cleanStr(createdByStaff.role?.name) ||
    cleanStr(createdByStaff.role) ||
    '';

  const verifiedByUserId =
    p.verified_by_user_id ?? p.verifiedByUserId ?? null;
  const verifiedByName =
    cleanStr(p.verified_by_name) || cleanStr(p.verifiedByName) || '';
  const verifiedByRole =
    cleanStr(p.verified_by_role) || cleanStr(p.verifiedByRole) || '';
  const verifiedAt = p.verified_at ?? p.verifiedAt ?? null;
  const rejectedByName =
    cleanStr(p.rejected_by_name) || cleanStr(p.rejectedByName) || '';
  const rejectedByUserId = p.rejected_by_user_id ?? p.rejectedByUserId ?? null;
  const rejectedAt = p.rejected_at ?? p.rejectedAt ?? null;
  const verificationStatus =
    cleanStr(p.verification_status) || cleanStr(p.verificationStatus) || '';
  const verificationNote =
    cleanStr(p.verification_note) || cleanStr(p.verificationNote) || '';

  return {
    ...p,
    id: p.id ?? id,
    payment_id: id,
    receipt_no: resolvedReceiptNo,
    subscription_code:
      cleanStr(matchedSub?.subscription_code) ||
      cleanStr(p.subscription_code) || '',
    payment_type: paymentType,
    billing_mode: billingMode,
    payment_method: paymentMethod,
    plan_tier:
      p.plan_tier_snapshot ??
      p.plan_tier ??
      matchedSub?.plan_tier_snapshot ??
      matchedSub?.plan_tier ??
      matchedPlan?.tier ??
      '',
    duration_months_snapshot:
      p.duration_months_snapshot ??
      p.duration_months ??
      pendingReg.duration_months_snapshot ??
      pendingReg.duration_months ??
      matchedSub?.duration_months_snapshot ??
      matchedSub?.duration_months ??
      matchedPlan?.duration_months ??
      null,
    mobile_provider:
      p.mobile_provider ??
      p.mobileProvider ??
      p.payment?.mobile_provider ??
      p.daily_pass?.mobile_provider ??
      p.dailyPass?.mobile_provider ??
      '',
    is_stripe: isStripe,
    full_name: resolvedNameStr || null,
    member_name: resolvedNameStr || null,
    phone: resolvedPhoneStr || null,
    member_phone: resolvedPhoneStr || null,
    payer_name: payerName,
    payer_code: payerCode,
    member_code: resolvedCodeStr || null,
    payer_phone: payerPhone,
    item_name: resolvedItemName,
    promo_code: p.promo_code_snapshot ?? p.promo_code ?? null,
    base_amount: baseAmount,
    discount_amount: discountAmount,
    net_payable: netPayable,
    paid_amount: paidAmount,
    remaining_amount: remainingAmount,
    balance_due: remainingAmount,
    paid_date: formatDateOnly(
      p.paid_date || p.paid_at || p.created_at || p.pass_date
    ),
    receipt_printed: Number(
      p.receipt_printed ?? p.payment?.receipt_printed ?? 0
    ),
    status: computedStatus,
    created_by_user_id: createdByUserId,
    created_by_name: createdByName || null,
    created_by_email: createdByEmail || null,
    created_by_role: createdByRole || null,
    verified_by_user_id: verifiedByUserId,
    verified_by_name: verifiedByName || null,
    verified_by_role: verifiedByRole || null,
    verified_at: verifiedAt,
    rejected_by_name: rejectedByName || null,
    rejected_by_user_id: rejectedByUserId,
    rejected_at: rejectedAt,
    verification_status: verificationStatus || null,
    verification_note: verificationNote || null,
  };
}

export function buildReceiptText(item) {
  const remAmt = Number(item.remaining_amount ?? item.balance_due ?? 0);
  const isPlanSwitch =
    Boolean(item.is_plan_switch) ||
    item.switch_from_subscription_id != null ||
    String(item.item_name ?? item.item_name_snapshot ?? '').toLowerCase().includes('plan switch');
  const isCreditAppliedRecord =
    isPlanSwitch || Boolean(item.is_renewal_credit_record);
  const creditApplied = Math.max(
    0,
    Number(item.credit_applied_amount ?? 0) || 0
  );
  const lines = [
    `Receipt No: ${item.receipt_no}`,
    `Type: ${isPlanSwitch ? 'plan switch credit record' : item.is_renewal_credit_record ? 'renewal credit record' : item.payment_type}`,
    `Billing: ${item.billing_mode || 'one_time'}`,
    `Payer: ${item.payer_name} (${item.payer_code})`,
    `Item: ${item.item_name}`,
    `Method: ${item.receipt_display_method || item.payment_method}`,
    ...(isCreditAppliedRecord && creditApplied > 0
      ? [`Credit applied: ${money(creditApplied)}`]
      : []),
    `${isCreditAppliedRecord ? 'Cash paid' : 'Paid'}: ${money(item.paid_amount)}`,
    `Remaining: ${money(remAmt)}`,
    `Date: ${item.paid_date}`,
    `Status: ${item.receipt_display_status || item.status}`,
  ];
  if (item.reference_id) lines.push(`Ref: ${item.reference_id}`);
  if (item.stripe_invoice_id) {
    lines.push(`Stripe Invoice: ${item.stripe_invoice_id}`);
  }
  return lines.join('\n');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatReceiptTimestamp(value) {
  if (!value) return EM_DASH;
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;

  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Yangon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Yangon',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return `${ymd}, ${time}`;
}

export function printReceiptElement(item) {
  if (
    !item ||
    typeof document === 'undefined' ||
    typeof window === 'undefined'
  ) {
    return;
  }

  const oldArea = document.getElementById('receipt-print-area');
  if (oldArea) oldArea.remove();

  const rawType = String(item.payment_type || '').toLowerCase();
  const isDaily = rawType === 'daily' || Boolean(item.daily_pass_id);
  const isClass = rawType === 'class' || Boolean(item.class_id);

  const titleText = isDaily
    ? 'DAILY PASS RECEIPT'
    : isClass
      ? 'CLASS RECEIPT'
      : 'MEMBER RECEIPT';

  const receiptNo = escapeHtml(item.receipt_no || item.passCode || EM_DASH);
  const paidAt = escapeHtml(
    formatReceiptTimestamp(item.paid_at || item.createdAt || item.paid_date)
  );
  const isPlanSwitch =
    Boolean(item.is_plan_switch) ||
    item.switch_from_subscription_id != null ||
    String(item.item_name ?? item.item_name_snapshot ?? '').toLowerCase().includes('plan switch');
  const isRenewalCredit = Boolean(item.is_renewal_credit_record);
  const isCreditAppliedRecord = isPlanSwitch || isRenewalCredit;
  const creditApplied = Math.max(
    0,
    Number(item.credit_applied_amount ?? 0) || 0
  );
  const statusText = escapeHtml(
    String(item.receipt_display_status || item.status || 'paid').toUpperCase()
  );
  const payerName = escapeHtml(
    item.payer_name || item.member_name || item.fullName || EM_DASH
  );
  const payerCode = escapeHtml(
    item.payer_code || item.guest_id || item.member_code || ''
  );
  const payerPhone = escapeHtml(
    item.payer_phone || item.member_phone || item.phone || EM_DASH
  );
  const rawItemName = item.item_name || item.item_name_snapshot || item.planName || EM_DASH;
  const planTier = String(item.plan_tier_snapshot || item.plan_tier || '').trim();
  const durationMonths = Number(item.duration_months_snapshot ?? item.duration_months);
  const itemName = escapeHtml([
    planTier ? `${planTier} Tier` : '',
    rawItemName,
    Number.isFinite(durationMonths) && durationMonths > 0 ? `${durationMonths} mo` : '',
  ].filter(Boolean).join(' · '));
  const promoCode = item.promo_code || item.promo_code_snapshot || null;
  const discountAmount = Number(
    item.discount_amount ?? item.discount_amount_snapshot ?? 0
  );
  const paidAmount = Number(
    item.paid_amount ?? item.paid_amount_snapshot ?? item.amount ?? 0
  );
  const remainingAmount = Number(
    item.remaining_amount ?? item.balance_due ?? 0
  );
  const methodText = escapeHtml(
    String(item.receipt_display_method || item.payment_method || 'cash')
      .replace('_', ' ')
      .toUpperCase()
  );
  const titleLabel = isPlanSwitch
    ? 'PLAN SWITCH CREDIT RECORD'
    : isRenewalCredit
      ? 'RENEWAL PAYMENT'
      : titleText;

  const printArea = document.createElement('div');
  printArea.id = 'receipt-print-area';
  printArea.innerHTML = `
    <div class="slip-header">
      <div class="slip-title">${titleLabel}</div>
      <div class="slip-badge">${statusText}</div>
      <div class="slip-sub">No: ${receiptNo}</div>
      <div class="slip-sub">${paidAt}</div>
    </div>

    <hr class="slip-hr" />

    <div class="slip-body">
      <div class="slip-line">
        <span>${isDaily ? 'Guest' : 'Member'}</span>
        <span>${payerName}${payerCode ? ` (${payerCode})` : ''}</span>
      </div>
      <div class="slip-line">
        <span>Phone</span>
        <span>${payerPhone}</span>
      </div>
      <div class="slip-line">
        <span>${isDaily ? 'Plan' : 'Item'}</span>
        <span>${itemName}</span>
      </div>
      ${
        promoCode
          ? `<div class="slip-line">
               <span>Promotion</span>
               <span>${escapeHtml(promoCode)}</span>
             </div>`
          : ''
      }
      ${
        promoCode && discountAmount > 0
          ? `<div class="slip-line">
               <span>Discount</span>
               <span>-${escapeHtml(money(discountAmount))}</span>
             </div>`
          : ''
      }
      <div class="slip-line">
        <span>Method</span>
        <span>${methodText}</span>
      </div>
      ${
        isCreditAppliedRecord && creditApplied > 0
          ? `<div class="slip-line">
               <span>Credit Applied</span>
               <span>${escapeHtml(money(creditApplied))}</span>
             </div>`
          : ''
      }
    </div>

    <hr class="slip-hr" />

    <div class="slip-total">
      <span>${isCreditAppliedRecord && creditApplied > 0 ? 'CREDIT APPLIED' : 'TOTAL PAID'}</span>
      <span>${escapeHtml(money(isCreditAppliedRecord && creditApplied > 0 ? creditApplied : paidAmount))}</span>
    </div>
    ${
      isCreditAppliedRecord
        ? `<div class="slip-line">
             <span>CASH PAID</span>
             <span>${escapeHtml(money(paidAmount))}</span>
           </div>`
        : ''
    }
    <div class="slip-line">
      <span>REMAINING</span>
      <span>${escapeHtml(money(Math.max(0, remainingAmount)))}</span>
    </div>

    <div class="slip-footer">Thank you for visiting</div>
  `;

  const printWin = window.open('', '_blank', 'width=520,height=760');
  if (!printWin) {
    document.body.appendChild(printArea);
    document.body.classList.add('is-printing-receipt');
    const cleanup = () => {
      document.body.classList.remove('is-printing-receipt');
      document.getElementById('receipt-print-area')?.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    requestAnimationFrame(() => window.print());
    setTimeout(cleanup, 15000);
    return;
  }

  printWin.addEventListener('afterprint', () => printWin.close(), { once: true });
  printWin.document.open();
  printWin.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>Receipt ${receiptNo}</title>
<style>
  @page { size: 80mm 103mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body { width: 80mm; height: 103mm; margin: 0; padding: 0; background: #fff; color: #202536; }
  body { font: 10pt/1.45 "Courier New", Courier, monospace; }
  #receipt-print-area { display: flex; flex-direction: column; width: 80mm; height: 103mm; margin: 0; padding: 6mm; background: #fff; color: #202536; }
  .slip-header { text-align: center; }
  .slip-title { color: #202536; font-size: 16pt; font-weight: 700; letter-spacing: .03em; }
  .slip-badge { display: table; margin: 2mm auto 3mm; padding: 1mm 5mm; border: 1px solid #202536; color: #202536; font-size: 10pt; font-weight: 700; }
  .slip-sub { color: #202536; font-size: 10pt; }
  .slip-hr { flex: 0 0 auto; width: 100%; margin: 5mm 0; border: 0; border-top: 1px dashed #7f899d; }
  .slip-body { display: flex; flex-direction: column; gap: 2.5mm; }
  .slip-line, .slip-total { display: flex; justify-content: space-between; align-items: flex-start; gap: 4mm; }
  .slip-line span:first-child { color: #4b5567; }
  .slip-line span:last-child { color: #202536; font-weight: 700; text-align: right; min-width: 0; overflow-wrap: anywhere; }
  .slip-total { align-items: baseline; color: #202536; font-size: 12pt; font-weight: 700; }
  .slip-total span:last-child { font-size: 13pt; }
  .slip-total + .slip-line { margin-top: 2mm; font-weight: 700; }
  .slip-total + .slip-line span:last-child { color: #c52222; }
  .slip-footer { margin-top: auto; padding-bottom: 2mm; color: #4b5567; text-align: center; font-size: 10pt; }
  @media print { #receipt-print-area { break-inside: avoid; page-break-inside: avoid; } }
</style></head><body>${printArea.outerHTML}</body></html>`);
  printWin.document.close();
  printWin.focus();
  printWin.requestAnimationFrame(() => printWin.print());
}
