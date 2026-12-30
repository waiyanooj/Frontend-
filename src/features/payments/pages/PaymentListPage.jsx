import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadAllMembers } from '../../members/api/membersApi';
import { useAuth } from '../../auth/hooks/useAuth';
import money from '../../../utils/formatCurrency';
import Icon from '../../../components/ui/Icon';
import Modal from '../../../components/ui/Modal';
import {
  PAYMENT_METHODS,
  canManualSettleRow,
  isPendingRegistration,
  getOutstandingBalance,
  isStripeAutoRow,
  normalizePaymentRecord,
  toEnglishDigits,
} from '../api/paymentsApi';
import PaymentCategoryTable from '../components/PaymentCategoryTable';
import PaymentReceiptModal from '../../../components/common/PaymentReceiptModal';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import { promotionsApi } from '../../promotions/api/promotionsApi.js';
import { fetchVerificationQueue, isPaymentReviewView, reviewPayment, verifyPayments } from '../api/verificationApi.js';
import '../../dailyPass/pages/DailyPass.css';
import './PaymentListPage.css';

const EM_DASH = '\u2014';
const ALL_PAYMENT_STATUSES = ['pending', 'partial', 'paid', 'failed', 'refunded'];
const ONE_TIME_PAYMENT_STATUSES = ['pending', 'partial'];
function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMonthISO() {
  return getTodayISO().slice(0, 7);
}

function getPaymentRowKey(row) {
  return String(
    row?.payment_id ??
    row?.paymentId ??
    row?.payment?.payment_id ??
    row?.payment?.id ??
    row?.id ??
    row?.receipt_no ??
    row?.receiptNo ??
    ''
  );
}

function getPaymentReceiptKey(row) {
  return String(
    row?.receipt_no ??
    row?.receiptNo ??
    row?.payment?.receipt_no ??
    row?.payment?.receiptNo ??
    ''
  ).trim();
}


function readApiList(payload, keys) {
  let value = payload;
  for (let depth = 0; depth < 4; depth += 1) {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== 'object') return null;
    const keyedList = [...keys, 'rows', 'items', 'results']
      .map((key) => value[key])
      .find(Array.isArray);
    if (keyedList) return keyedList;
    const next = value.data ?? value.result ?? value.payload;
    if (next === undefined || next === value) return null;
    value = next;
  }
  return null;
}

function mapDailyPassToPaymentRaw(dp, idx) {
  const paidAmount = Number(
    dp?.paid_amount_snapshot ??
      dp?.paid_amount ??
      dp?.amount ??
      dp?.paidAmount ??
      dp?.finalAmount ??
      0
  );
  const discountAmount = Number(
    dp?.discount_amount_snapshot ??
      dp?.discount_amount ??
      dp?.discountAmount ??
      0
  );
  const baseAmount = Number(
    dp?.base_amount_snapshot ??
      dp?.base_amount ??
      dp?.basePrice ??
      paidAmount + discountAmount
  );
  const remainingAmount =
    dp?.remaining_amount != null
      ? Number(dp.remaining_amount)
      : Math.max(0, Math.max(0, baseAmount - discountAmount) - paidAmount);
  const rawDateStr = String(
    dp?.joinedDate ||
      dp?.paid_date ||
      dp?.pass_date ||
      dp?.paid_at ||
      dp?.createdAt ||
      ''
  ).trim();
  const isoMatch = rawDateStr.match(/\d{4}-\d{2}-\d{2}/);
  const paidDate = isoMatch ? isoMatch[0] : getTodayISO();
  const receiptNo = String(dp?.receipt_no || dp?.passCode || EM_DASH).trim();
  const rawMethod = String(dp?.payment_method || 'cash')
    .trim()
    .toLowerCase();
  const methodForNormalize =
    rawMethod === 'mobile_banking' || rawMethod === 'mobile banking'
      ? 'mobile_banking'
      : rawMethod === 'card'
        ? 'card'
        : rawMethod === 'stripe'
          ? 'stripe'
          : 'cash';

  return {
    id: dp?.daily_pass_id ?? dp?.id ?? receiptNo ?? `dp-${idx}`,
    payment_id: dp?.daily_pass_id ?? dp?.id ?? receiptNo ?? `dp-${idx}`,
    receipt_no: receiptNo,
    payment_type: 'daily',
    billing_mode: 'one_time',
    guest_id: dp?.guest_id || '',
    member_name: dp?.fullName || dp?.guest_name || dp?.payer_name || 'Guest',
    fullName: dp?.fullName || dp?.guest_name || dp?.payer_name || 'Guest',
    payer_name: dp?.fullName || dp?.guest_name || dp?.payer_name || 'Guest',
    payer_code: dp?.guest_id || dp?.phone || EM_DASH,
    payer_phone: dp?.phone || EM_DASH,
    phone: dp?.phone || EM_DASH,
    item_name: dp?.item_name_snapshot || dp?.planName || 'Daily Pass',
    item_name_snapshot: dp?.item_name_snapshot || dp?.planName || 'Daily Pass',
    planName: dp?.planName || dp?.item_name_snapshot || 'Daily Pass',
    daily_pass_id: dp?.daily_pass_id || dp?.dailyPassId || '',
    promo_code: dp?.promo_code_snapshot || dp?.promoCode || null,
    promo_code_snapshot: dp?.promo_code_snapshot || dp?.promoCode || null,
    base_amount: baseAmount,
    base_amount_snapshot: baseAmount,
    discount_amount: discountAmount,
    discount_amount_snapshot: discountAmount,
    paid_amount: paidAmount,
    paid_amount_snapshot: paidAmount,
    amount: paidAmount,
    remaining_amount: remainingAmount,
    payment_method: methodForNormalize,
    mobile_provider:
      dp?.mobile_provider ||
      dp?.mobileProvider ||
      dp?.payment?.mobile_provider ||
      '',
    reference_id: dp?.reference_id || '',
    slip_image_name: dp?.slip_image_name || '',
    slip_image_preview: dp?.slip_image_preview || '',
    stripe_payment_intent_id: dp?.stripe_reference || '',
    paid_date: paidDate,
    pass_date: paidDate,
    paid_at: dp?.paid_at || dp?.createdAt || paidDate,
    createdAt: dp?.createdAt || dp?.paid_at || paidDate,
    receipt_printed: Number(
      dp?.receipt_printed ?? dp?.payment?.receipt_printed ?? 0
    ),
    status: dp?.status,
    payment_history: Array.isArray(dp?.payment_history)
      ? dp.payment_history
      : [],
    created_by_user_id:
      dp?.created_by_user_id ?? dp?.payment?.created_by_user_id ?? null,
    created_by_name:
      dp?.created_by_name ??
      dp?.payment?.created_by_name ??
      dp?.created_by_user?.full_name ??
      dp?.created_by_user?.name ??
      dp?.payment?.created_by_user?.full_name ??
      dp?.payment?.created_by_user?.name ??
      null,
    created_by_email:
      dp?.created_by_email ??
      dp?.payment?.created_by_email ??
      dp?.created_by_user?.email ??
      dp?.payment?.created_by_user?.email ??
      null,
    created_by_role:
      dp?.created_by_role ??
      dp?.payment?.created_by_role ??
      dp?.created_by_user?.role?.name ??
      dp?.created_by_user?.role ??
      dp?.payment?.created_by_user?.role?.name ??
      dp?.payment?.created_by_user?.role ??
      null,
    verified_by_user_id:
      dp?.verified_by_user_id ?? dp?.payment?.verified_by_user_id ?? null,
    verified_by_name:
      dp?.verified_by_name ?? dp?.payment?.verified_by_name ?? null,
    verified_by_role:
      dp?.verified_by_role ?? dp?.payment?.verified_by_role ?? null,
    verified_at: dp?.verified_at ?? dp?.payment?.verified_at ?? null,
    rejected_by_name: dp?.rejected_by_name ?? dp?.payment?.rejected_by_name ?? null,
    rejected_by_user_id: dp?.rejected_by_user_id ?? dp?.payment?.rejected_by_user_id ?? null,
    rejected_at: dp?.rejected_at ?? dp?.payment?.rejected_at ?? null,
    verification_status:
      dp?.verification_status ?? dp?.payment?.verification_status ?? null,
    verification_note:
      dp?.verification_note ?? dp?.payment?.verification_note ?? null,
  };
}

function readPaymentPreset() {
  try {
    const tab = sessionStorage.getItem('payments_preset_tab');
    return {
      tab: ['membership', 'daily'].includes(tab) ? tab : 'membership',
      query: sessionStorage.getItem('payments_preset_query') || '',
    };
  } catch {
    return { tab: 'membership', query: '' };
  }
}

export default function PaymentListPage({ onNavigate, pendingRegistrations = false }) {
  const { user } = useAuth();
  const today = useMemo(() => getTodayISO(), []);
  const currentMonth = useMemo(() => getCurrentMonthISO(), []);
  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin';
  const reviewView = isPaymentReviewView(userRole, pendingRegistrations, globalThis.location?.hash);

  const [apiPayments, setApiPayments] = useState(null);
  const [apiDailyPasses, setApiDailyPasses] = useState(null);
  const [apiMembers, setApiMembers] = useState(null);
  const [apiSubscriptions, setApiSubscriptions] = useState(null);
  const [apiPlans, setApiPlans] = useState(null);
  const [promotionCatalog, setPromotionCatalog] = useState([]);
  const [loadingSync, setLoadingSync] = useState(true);
  const [syncError, setSyncError] = useState('');

  const rawPayments = useMemo(() => pendingRegistrations
    ? (apiPayments ?? []).filter(isPendingRegistration)
    : apiPayments ?? [], [apiPayments, pendingRegistrations]);
  const members = useMemo(() => apiMembers ?? [], [apiMembers]);

  const [preset] = useState(readPaymentPreset);
  const [activeTab, setActiveTab] = useState(pendingRegistrations ? 'membership' : preset.tab);
  const [reviewScope, setReviewScope] = useState(preset.query ? 'all' : 'needs_review');
  const [billingFilter, setBillingFilter] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState(reviewView ? '' : today);
  const [monthFilter, setMonthFilter] = useState('');
  const [promoFilter, setPromoFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [verificationFilter, setVerificationFilter] = useState('All');
  const [query, setQuery] = useState(pendingRegistrations ? '' : preset.query);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const [printedOverrides, setPrintedOverrides] = useState({});
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [selectedVerificationIds, setSelectedVerificationIds] = useState([]);
  const [verificationPrompt, setVerificationPrompt] = useState(null);
  const [verificationNote, setVerificationNote] = useState('');

  const syncPaymentsFromBackend = useCallback((signal) => {
    const request = (method, path) => authenticatedApiRequest(method, path, { signal });
    if (pendingRegistrations) {
      return request('get', '/payments?payment_type=registration').then((response) => {
        if (signal?.aborted) return;
        if (!Array.isArray(response?.data)) throw new Error('Invalid registration payments response.');
        setApiPayments(response.data);
        setSyncError('');
      }).catch(error => {
        if (!signal?.aborted) setSyncError(error.message);
      }).finally(() => {
        if (!signal?.aborted) setLoadingSync(false);
      });
    }
    const endpoints = [
      ['Payments', request('get', '/payments'), ['payments']],
      reviewView
        ? ['Review queue', fetchVerificationQueue(request), ['payments']]
        : ['Daily Pass payments', request('get', '/payments?payment_type=daily'),
          ['payments', 'dailyPasses', 'daily_passes', 'records']],
      ['Members', loadAllMembers({ signal }), ['members']],
      ['Subscriptions', request('get', '/subscriptions'), ['subscriptions']],
      ['Membership plans', request('get', '/membership-plans'), ['plans', 'membershipPlans']],
    ];
    return Promise.allSettled(endpoints.map(([, promise]) => promise)).then((results) => {
      if (signal?.aborted) return;
      const errors = [];
      const [payments, supplementalRows, members, subscriptions, plans] = results.map((result, index) => {
        const [label, , keys] = endpoints[index];
        if (result.status === 'rejected') {
          errors.push(label + ': ' + (result.reason?.message || 'request failed'));
          return null;
        }
        const list = readApiList(result.value, keys);
        if (!Array.isArray(list)) {
          errors.push(label + ': response did not contain a record list');
          return null;
        }
        return list;
      });
      if (reviewView && supplementalRows) {
        const ledger = new Map();
        const ledgerKeysByReceipt = new Map();
        for (const row of payments || []) {
          const key = getPaymentRowKey(row);
          if (key) ledger.set(key, row);
          const receipt = getPaymentReceiptKey(row);
          if (receipt) ledgerKeysByReceipt.set(receipt, key);
        }
        for (const row of supplementalRows) {
          const key = getPaymentRowKey(row);
          const receipt = getPaymentReceiptKey(row);
          const matchedKey = ledger.has(key)
            ? key
            : (receipt && ledgerKeysByReceipt.get(receipt)) || key;
          const ledgerRow = ledger.get(matchedKey) || {};
          const merged = { ...ledgerRow, ...row };
          if (matchedKey !== key) {
            const ledgerPaymentId =
              ledgerRow.payment_id ?? ledgerRow.paymentId ?? ledgerRow.id;
            if (ledgerPaymentId != null) merged.payment_id = ledgerPaymentId;
          }
          for (const field of [
            'created_by_user_id',
            'created_by_name',
            'createdByName',
            'created_by_email',
            'createdByEmail',
            'created_by_role',
            'createdByRole',
            'created_by_user',
            'createdByUser',
            'created_by',
            'createdBy',
            'creator',
          ]) {
            const mergedValue = merged[field];
            const ledgerValue = ledgerRow[field];
            if (
              mergedValue == null ||
              mergedValue === '' ||
              (['created_by_user', 'createdByUser', 'created_by', 'createdBy', 'creator'].includes(field) &&
                typeof mergedValue !== 'object' &&
                ledgerValue && typeof ledgerValue === 'object')
            ) {
              merged[field] = ledgerValue;
            }
          }
          ledger.set(matchedKey, merged);
        }
        setApiPayments([...ledger.values()]);
      } else if (payments) {
        setApiPayments(payments);
      }
      if (!reviewView && supplementalRows) setApiDailyPasses(supplementalRows);
      if (members) setApiMembers(members);
      if (subscriptions) setApiSubscriptions(subscriptions);
      if (plans) setApiPlans(plans);
      setSyncError(errors.join(' \u00b7 '));
      setLoadingSync(false);
    });
  }, [reviewView, pendingRegistrations]);

  useEffect(() => {
    const controller = new AbortController();
    syncPaymentsFromBackend(controller.signal);
    return () => controller.abort();
  }, [syncPaymentsFromBackend]);

  useEffect(() => {
    let active = true;
    promotionsApi.getPromotions()
      .then((rows) => {
        if (active) setPromotionCatalog(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (active) setPromotionCatalog([]);
      });
    return () => { active = false; };
  }, []);

  const isPromoMode = promoFilter !== 'ALL';
  const hasActiveFilters =
    Boolean(query.trim()) ||
    (selectedDate !== '' && selectedDate !== today) ||
    monthFilter !== '' ||
    billingFilter !== 'ALL' ||
    promoFilter !== 'ALL' ||
    methodFilter !== 'All' ||
    statusFilter !== 'All' ||
    verificationFilter !== 'All' ||
    (reviewView && reviewScope !== 'needs_review');

  useEffect(() => {
    try {
      sessionStorage.removeItem('payments_preset_tab');
      sessionStorage.removeItem('payments_preset_query');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const memberMap = useMemo(() => {
    const map = new Map();
    members.forEach((m) => {
      const id = m.member_id ?? m.id;
      if (id != null) map.set(String(id), m);
      if (m.member_code) map.set(String(m.member_code), m);
    });
    return map;
  }, [members]);

  const subscriptionMap = useMemo(() => {
    const map = new Map();
    const subscriptions = apiSubscriptions ?? [];
    (Array.isArray(subscriptions) ? subscriptions : []).forEach((sub) => {
      const id = sub?.subscription_id ?? sub?.id;
      if (id != null) map.set(String(id), sub);
      if (sub?.subscription_code) map.set(String(sub.subscription_code), sub);
    });
    return map;
  }, [apiSubscriptions]);

  const planMap = useMemo(() => {
    const map = new Map();
    (Array.isArray(apiPlans) ? apiPlans : []).forEach((plan) => {
      const id = plan?.plan_id ?? plan?.id;
      if (id != null) map.set(String(id), plan);
    });
    return map;
  }, [apiPlans]);

  const allPayments = useMemo(() => {
    const dailyPassRecords = apiDailyPasses ?? [];
    const dailyPassRows = dailyPassRecords.map((record, idx) =>
      mapDailyPassToPaymentRaw(record, idx)
    );
    const combinedByKey = new Map();
    const unkeyedRows = [];
    const sourceList = [...dailyPassRows, ...rawPayments];

    for (const row of sourceList) {
      if (!row || typeof row !== 'object') continue;
      const receiptNo = String(row?.receipt_no || row?.receiptNo || '').trim();
      const key =
        receiptNo && receiptNo !== EM_DASH
          ? receiptNo
          : getPaymentRowKey(row).trim();
      if (!key) {
        unkeyedRows.push(row);
        continue;
      }
      const existing = combinedByKey.get(key) || {};
      const merged = {
        ...existing,
        ...row,
      };
      const explicitPaid =
        row?.paid_amount_snapshot ??
        row?.paid_amount ??
        existing?.paid_amount_snapshot ??
        existing?.paid_amount ??
        null;
      if (explicitPaid != null && explicitPaid !== '') {
        const numPaid = Number(explicitPaid);
        if (Number.isFinite(numPaid)) {
          merged.paid_amount = numPaid;
          merged.paid_amount_snapshot = numPaid;
        }
      }
      combinedByKey.set(key, merged);
    }

    const combined = [...combinedByKey.values(), ...unkeyedRows];
    return combined.map((p, idx) => {
      const normalized = normalizePaymentRecord(
        p,
        idx,
        memberMap,
        subscriptionMap,
        planMap
      );
      const pid = getPaymentRowKey(normalized);
      const override = printedOverrides[pid];
      if (!override) return normalized;
      return {
        ...normalized,
        receipt_printed: override.receipt_printed,
        print_count: override.print_count ?? normalized.print_count,
      };
    });
  }, [
    apiDailyPasses,
    rawPayments,
    memberMap,
    subscriptionMap,
    planMap,
    printedOverrides,
  ]);

  const accountantSummary = useMemo(() => {
    const needsReview = allPayments.filter((item) =>
      ['pending', 'flagged'].includes(
        String(item.verification_status || 'pending').toLowerCase()
      )
    );
    const verifiedMonth = allPayments.filter((item) => {
      const vStatus = String(item.verification_status || '').toLowerCase();
      const isVer = vStatus === 'verified' || vStatus === 'approved';
      if (!isVer) return false;
      const targetMonth = monthFilter || currentMonth;
      return String(item.paid_date || '').startsWith(targetMonth);
    });
    const verifiedMonthTotal = verifiedMonth.reduce(
      (sum, item) => sum + Number(item.paid_amount ?? item.amount ?? 0),
      0
    );
    return {
      needsReviewCount: needsReview.length,
      verifiedMonthCount: verifiedMonth.length,
      verifiedMonthTotal,
    };
  }, [allPayments, monthFilter, currentMonth]);

  const promoOptions = useMemo(() => {
    const set = new Set();
    const allowedTargets = activeTab === 'daily'
      ? new Set(['daily_pass', 'both'])
      : new Set(['membership', 'both']);
    promotionCatalog.forEach((promotion) => {
      const code = String(promotion?.code || '').trim();
      if (code && allowedTargets.has(String(promotion?.applicable_to || 'membership').toLowerCase())) {
        set.add(code);
      }
    });
    allPayments.forEach((p) => {
      const belongsToActiveCategory = activeTab === 'daily'
        ? p.payment_type === 'daily'
        : p.payment_type === 'membership' ||
          ((isAdmin || reviewView) && p.payment_type === 'registration');
      if (!belongsToActiveCategory) return;
      if (p.promo_code) set.add(String(p.promo_code).trim());
    });
    return Array.from(set);
  }, [allPayments, promotionCatalog, activeTab, isAdmin, reviewView]);

  const visiblePaymentStatuses =
    activeTab === 'membership' && billingFilter === 'one_time'
      ? ONE_TIME_PAYMENT_STATUSES
      : ALL_PAYMENT_STATUSES;
  const showPaymentMethodFilter =
    !(activeTab === 'membership' && billingFilter === 'auto_recurring');
  const visiblePaymentMethods =
    activeTab === 'daily' || (activeTab === 'membership' && billingFilter === 'one_time')
      ? PAYMENT_METHODS.filter((method) => method !== 'stripe')
      : PAYMENT_METHODS;

  function handleBillingFilterChange(value) {
    setBillingFilter(value);
    setMethodFilter('All');
    setStatusFilter('All');
    setSelectedVerificationIds([]);
  }

  const membershipBillingCounts = useMemo(() => {
    const base = allPayments.filter((p) => {
      if (p.payment_type !== 'membership') return false;
      if (isPromoMode) {
        return String(p.promo_code || '').trim() === promoFilter;
      }
      if (selectedDate && p.paid_date !== selectedDate) return false;
      if (
        !selectedDate &&
        monthFilter &&
        !String(p.paid_date || '').startsWith(monthFilter)
      ) {
        return false;
      }
      return true;
    });
    return {
      all: base.length,
      oneTime: base.filter((p) => p.billing_mode !== 'auto_recurring').length,
      autoRecurring: base.filter((p) => p.billing_mode === 'auto_recurring')
        .length,
    };
  }, [allPayments, isPromoMode, promoFilter, selectedDate, monthFilter]);

  const matchesAccountantScope = useCallback(
    (item) => {
      if (!reviewView) return true;
      const vStatus = String(item.verification_status || 'pending').toLowerCase();
      if (reviewScope === 'needs_review') {
        return vStatus === 'pending' || vStatus === 'flagged';
      }
      if (reviewScope === 'verified') {
        return vStatus === 'verified' || vStatus === 'approved';
      }
      return true;
    },
    [reviewView, reviewScope]
  );

  const tabPayments = useMemo(() => {
    const qRaw = query.trim().toLowerCase();
    const qEng = toEnglishDigits(qRaw);
    const sourcePayments = allPayments.filter(matchesAccountantScope);

    return sourcePayments.filter((item) => {
      const paymentTypeMatches =
        item.payment_type === activeTab ||
        (activeTab === 'membership' &&
          (isAdmin || reviewView) &&
          item.payment_type === 'registration');
      if (!paymentTypeMatches) return false;

      if (
        isAdmin &&
        verificationFilter !== 'All' &&
        String(item.verification_status || 'pending').toLowerCase() !==
          verificationFilter
      ) {
        return false;
      }

      if (isPromoMode) {
        if (String(item.promo_code || '').trim() !== promoFilter) return false;
      } else {
        if (selectedDate && item.paid_date !== selectedDate) return false;
        if (
          !selectedDate &&
          monthFilter &&
          !String(item.paid_date || '').startsWith(monthFilter)
        ) {
          return false;
        }
      }

      if (activeTab === 'membership' && billingFilter !== 'ALL') {
        if (item.billing_mode !== billingFilter) return false;
      }
      if (showPaymentMethodFilter && methodFilter !== 'All' && item.payment_method !== methodFilter) {
        return false;
      }
      if (activeTab !== 'daily' && statusFilter !== 'All' && item.status !== statusFilter.toLowerCase()) {
        return false;
      }
      if (!qRaw) return true;
      return [
        item.payment_id,
        item.receipt_no,
        item.payer_name,
        item.payer_code,
        item.payer_phone,
        item.member_code,
        item.item_name,
        item.promo_code,
        item.billing_mode,
        item.subscription_id,
        item.subscription_code,
        item.daily_pass_id,
        item.class_id,
        item.payment_method,
        item.mobile_provider,
        item.reference_id,
        item.stripe_invoice_id,
        item.stripe_payment_intent_id,
        item.paid_date,
        item.status,
        ...(isAdmin || reviewView
          ? [
              item.created_by_name,
              item.created_by_email,
              item.created_by_role,
              item.verified_by_name,
              item.verification_status,
            ]
          : []),
      ]
        .filter(Boolean)
        .some((v) => {
          const norm = toEnglishDigits(String(v).toLowerCase());
          return norm.includes(qEng) || String(v).toLowerCase().includes(qRaw);
        });
    });
  }, [
    allPayments,
    matchesAccountantScope,
    isPromoMode,
    promoFilter,
    activeTab,
    billingFilter,
    showPaymentMethodFilter,
    selectedDate,
    monthFilter,
    methodFilter,
    statusFilter,
    verificationFilter,
    query,
    isAdmin,
    reviewView,
  ]);

  const tabCounts = useMemo(() => {
    const sourcePayments = allPayments.filter(matchesAccountantScope);
    const dateFiltered = isPromoMode
      ? sourcePayments
      : sourcePayments.filter((p) => {
          if (selectedDate && p.paid_date !== selectedDate) return false;
          if (
            !selectedDate &&
            monthFilter &&
            !String(p.paid_date || '').startsWith(monthFilter)
          ) {
            return false;
          }
          return true;
        });
    return {
      membership: dateFiltered.filter(
        (p) =>
          p.payment_type === 'membership' ||
          ((isAdmin || reviewView) && p.payment_type === 'registration')
      ).length,
      daily: dateFiltered.filter((p) => p.payment_type === 'daily').length,
      class: dateFiltered.filter((p) => p.payment_type === 'class').length,
    };
  }, [
    allPayments,
    matchesAccountantScope,
    isPromoMode,
    selectedDate,
    monthFilter,
    isAdmin,
    reviewView,
  ]);

  async function submitVerificationAction(paymentId, action, note) {
    if (!reviewView || verificationBusy || loadingSync) return;
    setVerificationBusy(true);
    setNotice('');
    try {
      await reviewPayment(paymentId, action, note);
      setSelectedVerificationIds((current) =>
        current.filter((id) => id !== String(paymentId))
      );
      setNotice(
        `Payment ${action === 'verify' ? 'verified' : action === 'reject' ? 'rejected' : 'flagged'} successfully.`
      );
      await syncPaymentsFromBackend();
    } catch (error) {
      setNotice(error?.message || 'Could not update payment verification.');
    } finally {
      setVerificationBusy(false);
    }
  }

  function openVerificationReason(row, action) {
    setVerificationNote('');
    setVerificationPrompt({ row, action });
  }

  async function submitVerificationReason(event) {
    event.preventDefault();
    if (!verificationPrompt || !verificationNote.trim()) return;
    const { row, action } = verificationPrompt;
    setVerificationPrompt(null);
    setVerificationNote('');
    await submitVerificationAction(getPaymentRowKey(row), action, verificationNote.trim());
  }

  async function bulkVerifySelected() {
    if (!reviewView || !selectedVerificationIds.length || verificationBusy) return;
    setVerificationBusy(true);
    setNotice('');
    try {
      const body = await verifyPayments(selectedVerificationIds);
      setSelectedVerificationIds([]);
      const results = body?.data?.results || body?.results || [];
      const skipped = Array.isArray(results)
        ? results.filter(
            (result) =>
              String(result.status || result.result || '').includes('skipped') ||
              String(result.status || result.result || '').includes('not_found')
          ).length
        : 0;
      setNotice(
        `Bulk verification completed${skipped ? ` · ${skipped} item(s) need another look` : ''}.`
      );
      await syncPaymentsFromBackend();
    } catch (error) {
      setNotice(error?.message || 'Could not bulk verify payments.');
    } finally {
      setVerificationBusy(false);
    }
  }

  function handleResetFilters() {
    setSelectedVerificationIds([]);
    setActiveTab('membership');
    setReviewScope('needs_review');
    setQuery('');
    setSelectedDate(reviewView ? '' : today);
    setMonthFilter('');
    setBillingFilter('ALL');
    setPromoFilter('ALL');
    setMethodFilter('All');
    setStatusFilter('All');
    setVerificationFilter('All');
  }

  function handleScopeChange(nextScope) {
    setReviewScope(nextScope);
    if (nextScope === 'needs_review') setMonthFilter('');
    setSelectedVerificationIds([]);
    if (nextScope !== 'needs_review') {
      setSelectedDate('');
    }
  }

  function navigateToRoute(routeName, hashPath) {
    if (typeof onNavigate === 'function') {
      onNavigate(routeName);
    }
    if (typeof window !== 'undefined' && hashPath) {
      window.location.hash = hashPath;
    }
  }

  function handleSettleRemaining(row) {
    if (!isAdmin && userRole !== 'receptionist') return;
    if (isStripeAutoRow(row) || row.billing_mode === 'auto_recurring') {
      setNotice(
        'Stripe / Card / Auto-Recurring payments ကို manual Settle လုပ်လို့ မရပါ။'
      );
      return;
    }
    if (!canManualSettleRow(row, allPayments)) return;
    const outstandingBalance = getOutstandingBalance(row, allPayments);
    const effectiveDue =
      outstandingBalance ??
      Math.max(
        0,
        Number(row.net_payable || 0) - Number(row.paid_amount || 0)
      );
    if (effectiveDue <= 0) return;
    try {
      window.sessionStorage.setItem('member_register_settle', JSON.stringify({
        payment_id: row.payment_id ?? row.id,
        receipt_no: row.receipt_no,
      }));
    } catch {
      setNotice('Unable to open this payment. Please allow session storage and try again.');
      return;
    }
    navigateToRoute('member-register', '#/member-register');
  }

  function handleNavigateGuest(row) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const targetQuery =
          row.payer_phone && row.payer_phone !== EM_DASH
            ? row.payer_phone
            : row.payer_name && row.payer_name !== EM_DASH
              ? row.payer_name
              : '';
        if (targetQuery) {
          sessionStorage.setItem('pass_records_preset_query', targetQuery);
        }
        if (row.paid_date) {
          sessionStorage.setItem('pass_records_preset_date', row.paid_date);
        }
      }
    } catch {
      // Ignore storage errors
    }
    navigateToRoute('pass-records', '#/pass-records');
  }

  function handleNavigateMember(row) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const targetMember =
          row.payer_code && row.payer_code !== EM_DASH
            ? row.payer_code
            : row.payer_name && row.payer_name !== EM_DASH
              ? row.payer_name
              : '';
        if (targetMember) {
          sessionStorage.setItem('members_preset_query', targetMember);
        }
      }
    } catch {
      // Ignore storage errors
    }
    navigateToRoute('members', '#/members');
  }

  function handleNavigateSubscription(row) {
    if (!row?.subscription_id) return;
    const linkedSubscription = subscriptionMap.get(String(row.subscription_id));
    const subscriptionCode = String(
      row.subscription_code || row.subscription?.subscription_code || linkedSubscription?.subscription_code || ''
    ).trim();
    if (!subscriptionCode) return;
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('subscriptions_preset_query', subscriptionCode);
      }
    } catch {
      // Ignore storage errors
    }
    navigateToRoute(
      'subscriptions',
      `#/subscriptions?q=${encodeURIComponent(subscriptionCode)}`
    );
  }

  function handleNavigatePromo(promoCode) {
    if (!promoCode) return;
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('promotions_preset_code', promoCode);
      }
    } catch {
      // Ignore storage errors
    }
    navigateToRoute('promotions', '#/promotions');
  }

  function handlePromoChange(value) {
    setPromoFilter(value);
    setSelectedDate('');
    setMonthFilter('');
  }

  function handleDateChange(value) {
    if (promoFilter !== 'ALL') {
      setPromoFilter('ALL');
    }
    setSelectedDate(value);
    if (value) setMonthFilter('');
  }

  function handleMonthChange(value) {
    if (promoFilter !== 'ALL') {
      setPromoFilter('ALL');
    }
    setSelectedVerificationIds([]);
    setMonthFilter(value);
    if (value) setSelectedDate('');
  }

  function handlePrintReceipt(item) {
    const nextCount = (Number(item.print_count) || 0) + 1;
    const pid = getPaymentRowKey(item);
    const updatePrintedState = (printCount) => {
      const updated = {
        ...item,
        receipt_printed: 1,
        print_count: printCount,
      };

      setPrintedOverrides((prev) => ({
        ...prev,
        [pid]: {
          receipt_printed: 1,
          print_count: printCount,
        },
      }));
      setSelected(updated);
    };

    updatePrintedState(nextCount);
    setNotice(`Receipt ${item.receipt_no} slip printed (${nextCount}x).`);
  }

  const [proofPreviewRow, setProofPreviewRow] = useState(null);

  function getProofPreviewUrl(row) {
    const url = String(row?.payment_proof_url || row?.paymentProofUrl ||
      row?.slip_image_preview || row?.payment?.payment_proof_url || '').trim();
    return /^(?:data:image\/(?:png|jpe?g|webp|gif);base64,|https?:\/\/|\/(?!\/))/i.test(url)
      ? url : '';
  }

  return (
    <section className="payp-page">
      <div className="page-heading">
        <div>
          <h1>{pendingRegistrations ? 'Pending registrations' : 'Payments'}</h1>
          <p className="muted">
            {pendingRegistrations
              ? 'Collect the outstanding balance to issue a membership.'
              : reviewView
              ? reviewScope === 'needs_review'
                ? 'Payment review queue · Pending and flagged payments'
                : reviewScope === 'verified'
                  ? `Verified payments · ${monthFilter || 'All months'} audit & reconciliation`
                  : `All payments ledger · ${monthFilter || 'All months'} reconciliation`
              : isAdmin
                ? 'Payment ledger · Verification audit'
                : isPromoMode
                  ? `Promotion: ${promoFilter} (All Dates)`
                  : selectedDate === today
                    ? `Today (${today}) · Membership · Daily Pass · Class`
                    : selectedDate
                      ? `Date: ${selectedDate} · Membership · Daily Pass · Class`
                      : 'All Dates · Membership · Daily Pass · Class'}
            {loadingSync ? ' · Syncing…' : ''}
          </p>
        </div>
        {isAdmin && !pendingRegistrations && (
          <a className="button secondary" href={reviewView ? '#/payments' : '#/payments?view=verification'}>
            {reviewView ? 'Payment ledger' : 'Review payments'}
          </a>
        )}
      </div>

      {syncError && (
        <div className="payp-stripe-banner" role="alert">
          Payment records could not be synced: {syncError}
        </div>
      )}

      {!pendingRegistrations && <div className="payp-segmented-wrap">
        <div
          className="payp-segmented"
          role="tablist"
          aria-label="Payment category"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'membership'}
            className={`payp-seg-btn ${activeTab === 'membership' ? 'is-active' : ''}`}
            onClick={() => {
              setPromoFilter('ALL');
              setSelectedVerificationIds([]);
              setMethodFilter('All');
              setStatusFilter('All');
              setActiveTab('membership');
            }}
          >
            Membership ({tabCounts.membership})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'daily'}
            className={`payp-seg-btn ${activeTab === 'daily' ? 'is-active' : ''}`}
            onClick={() => {
              setPromoFilter('ALL');
              setBillingFilter('ALL');
              setSelectedVerificationIds([]);
              setMethodFilter('All');
              setStatusFilter('All');
              setActiveTab('daily');
            }}
          >
            Daily Pass ({tabCounts.daily})
          </button>
        </div>
      </div>}

      {notice && (
        <div className="payp-notice" role="status">
          {notice}
        </div>
      )}

      <section className="panel payp-integrated-panel">
      {reviewView ? (
        <div
          className="payp-filter-card payp-accountant-card table-filter-bar"
          aria-label="Payment verification and filters"
        >
          <div className="payp-review-toolbar payp-toolbar--embedded">
            <div className="payp-review-summary">
              <strong>{accountantSummary.needsReviewCount} items need review</strong>
              <span className="muted">
                {' '}
                · Verified ({monthFilter || currentMonth}): {accountantSummary.verifiedMonthCount} ({money(accountantSummary.verifiedMonthTotal)})
              </span>
            </div>
            <div className="payp-review-actions">
              <div className="payp-segmented" role="group" aria-label="Payment review scope">
                <button
                  type="button"
                  className={`payp-seg-btn ${reviewScope === 'needs_review' ? 'is-active' : ''}`}
                  onClick={() => handleScopeChange('needs_review')}
                >
                  Needs Review
                </button>
                <button
                  type="button"
                  className={`payp-seg-btn ${reviewScope === 'verified' ? 'is-active' : ''}`}
                  onClick={() => handleScopeChange('verified')}
                >
                  Verified
                </button>
                <button
                  type="button"
                  className={`payp-seg-btn ${reviewScope === 'all' ? 'is-active' : ''}`}
                  onClick={() => handleScopeChange('all')}
                >
                  All Ledger
                </button>
              </div>
              <button
                type="button"
                className="button primary"
                disabled={verificationBusy || !selectedVerificationIds.length}
                onClick={bulkVerifySelected}
              >
                Verify selected ({selectedVerificationIds.length})
              </button>
            </div>
          </div>

          <div className="payp-filter-top">
            <div className="search-box">
              <Icon name="search" size={16} />
              <input
                type="text"
                aria-label="Search payments"
                placeholder="Search receipt, name, phone, member code, promo…"
                value={query}
                onChange={(e) => { setSelectedVerificationIds([]); setQuery(e.target.value); }}
              />
            </div>

            <div className="payp-date-group payp-date-group--with-reset">
              <label className={`payp-month-filter${monthFilter ? '' : ' is-empty'}`}>
                <span>{monthFilter ? `${monthFilter.slice(5, 7)}/${monthFilter.slice(0, 4)}` : 'Month'}</span>
                <input
                  type="month"
                  className="payp-date-input"
                  aria-label="Filter by month"
                  disabled={isPromoMode}
                  value={monthFilter}
                  onChange={(e) => handleMonthChange(e.target.value)}
                />
              </label>
              {activeTab === 'membership' && (
                <select
                  className="payp-select"
                  aria-label="Filter membership billing type"
                  value={billingFilter}
                  onChange={(e) => handleBillingFilterChange(e.target.value)}
                >
                  <option value="ALL">All Membership ({membershipBillingCounts.all})</option>
                  <option value="one_time">One-Time ({membershipBillingCounts.oneTime})</option>
                  <option value="auto_recurring">Auto-Recurring ({membershipBillingCounts.autoRecurring})</option>
                </select>
              )}
              <select
                className="payp-select"
                aria-label="Filter by promotion code"
                value={promoFilter}
                onChange={(e) => handlePromoChange(e.target.value)}
              >
                <option value="ALL">All Promotions</option>
                {promoOptions.map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </select>
              {showPaymentMethodFilter && (
                <select
                  className="payp-select"
                  aria-label="Filter payment method"
                  value={methodFilter}
                  onChange={(e) => { setSelectedVerificationIds([]); setMethodFilter(e.target.value); }}
                >
                  <option value="All">All Methods</option>
                  {visiblePaymentMethods.map((method) => (
                    <option key={method} value={method}>{method}</option>
                  ))}
                </select>
              )}
              {activeTab === 'membership' && (
                <select
                  className="payp-select"
                  aria-label="Filter payment status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="All">All Status</option>
                  {visiblePaymentStatuses.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              )}
              {!isPromoMode && (selectedDate !== '' || monthFilter !== '') && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setSelectedVerificationIds([]);
                    setSelectedDate('');
                    setMonthFilter('');
                  }}
                >
                  All Dates
                </button>
              )}
              <button
                type="button"
                className={`dp-filter-reset-btn ${hasActiveFilters ? 'is-dirty' : ''}`}
                onClick={handleResetFilters}
                title="Reset all payment filters"
                aria-label="Reset all payment filters"
              >
                <span className="dp-reset-icon" aria-hidden="true">
                  ↻
                </span>
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
          <div
            className={`payp-filter-card table-filter-bar${isAdmin ? ' payp-admin-filter-card' : ''}`}
            aria-label="Payment filters"
          >
          <div className="payp-filter-top">
            <div className="search-box">
              <Icon name="search" size={16} />
              <input
                type="text"
                aria-label="Search payments"
                placeholder="Search receipt, name, phone, member code, promo…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="payp-date-group">
              <input
                type="date"
                className="payp-date-input"
                aria-label="Filter by payment date"
                disabled={isPromoMode}
                value={selectedDate}
                onChange={(e) => handleDateChange(e.target.value)}
              />
              <label className={`payp-month-filter${monthFilter ? '' : ' is-empty'}`}>
                <span>{monthFilter ? `${monthFilter.slice(5, 7)}/${monthFilter.slice(0, 4)}` : 'Month'}</span>
                <input
                  type="month"
                  className="payp-date-input"
                  aria-label="Filter by month"
                  disabled={isPromoMode}
                  value={monthFilter}
                  onChange={(e) => handleMonthChange(e.target.value)}
                />
              </label>
            </div>
          </div>
          <div className="payp-filter-bottom">
            <div className="payp-select-group">
              {activeTab === 'membership' && (
                <select
                  className="payp-select"
                  aria-label="Filter membership billing type"
                  value={billingFilter}
                  onChange={(e) => handleBillingFilterChange(e.target.value)}
                >
                  <option value="ALL">
                    All Membership ({membershipBillingCounts.all})
                  </option>
                  <option value="one_time">
                    One-Time ({membershipBillingCounts.oneTime})
                  </option>
                  <option value="auto_recurring">
                    Auto-Recurring ({membershipBillingCounts.autoRecurring})
                  </option>
                </select>
              )}
              <select
                className="payp-select"
                aria-label="Filter by promotion code"
                value={promoFilter}
                onChange={(e) => handlePromoChange(e.target.value)}
              >
                <option value="ALL">All Promotions</option>
                {promoOptions.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
              {isAdmin && (
                <select
                  className="payp-select"
                  aria-label="Filter verification status"
                  value={verificationFilter}
                  onChange={(e) => setVerificationFilter(e.target.value)}
                >
                  <option value="All">All verification states</option>
                  <option value="pending">Pending review</option>
                  <option value="flagged">Flagged</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
                </select>
              )}
              {showPaymentMethodFilter && (
                <select
                  className="payp-select"
                  aria-label="Filter payment method"
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value)}
                >
                  <option value="All">All Methods</option>
                  {visiblePaymentMethods.map((method) => (
                    <option key={method} value={method}>{method}</option>
                  ))}
                </select>
              )}
              {activeTab === 'membership' && (
                <select
                  className="payp-select"
                  aria-label="Filter payment status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="All">All Status</option>
                  {visiblePaymentStatuses.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              )}
            </div>
            <button
              type="button"
              className={`dp-filter-reset-btn ${hasActiveFilters ? 'is-dirty' : ''}`}
              onClick={handleResetFilters}
              title="Reset all payment filters"
              aria-label="Reset all payment filters"
            >
              <span className="dp-reset-icon" aria-hidden="true">
                ↻
              </span>
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}

      <PaymentCategoryTable
        activeTab={activeTab}
        billingFilter={billingFilter}
        rows={tabPayments}
        loading={loadingSync}
        loadError={syncError}
        allPayments={allPayments}
        isAdmin={isAdmin || reviewView}
        role={userRole}
        reviewView={reviewView}
        verificationBusy={verificationBusy || loadingSync}
        selectedVerificationIds={selectedVerificationIds}
        onToggleVerification={(id) =>
          setSelectedVerificationIds((current) =>
            current.includes(String(id))
              ? current.filter((value) => value !== String(id))
              : current.length < 100 ? [...current, String(id)] : current
          )
        }
        onVerify={(row) =>
          submitVerificationAction(getPaymentRowKey(row), 'verify')
        }
        onReject={(row) => openVerificationReason(row, 'reject')}
        onFlag={(row) => openVerificationReason(row, 'flag')}
        onSelect={setSelected}
        onSettleRemaining={handleSettleRemaining}
        onNavigateGuest={handleNavigateGuest}
        onNavigateMember={handleNavigateMember}
        onNavigateSubscription={handleNavigateSubscription}
        onNavigatePromo={handleNavigatePromo}
        onViewProof={(row) => setProofPreviewRow(row)}
      />
      </section>

      <PaymentReceiptModal
        key={selected?.receipt_no || 'none'}
        item={selected}
        allPayments={allPayments}
        onClose={() => setSelected(null)}
        onPrint={reviewView ? undefined : handlePrintReceipt}
        hidePrintShare={reviewView || isAdmin}
      />

      {proofPreviewRow && (() => {
        const proofUrl = getProofPreviewUrl(proofPreviewRow);
        return (
          <Modal
            title={`Payment Proof · ${proofPreviewRow.receipt_no || ''}`}
            onClose={() => setProofPreviewRow(null)}
          >
            <div className="payp-proof-modal">
              {proofUrl ? (
                <>
                  <img
                    src={proofUrl}
                    alt="Customer payment proof"
                    className="payp-proof-modal__img"
                  />
                  <div className="payp-proof-modal__actions">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        setSelected(proofPreviewRow);
                      }}
                    >
                      System Receipt
                    </button>
                  </div>
                </>
              ) : (
                <p className="muted">No customer proof image uploaded.</p>
              )}
            </div>
          </Modal>
        );
      })()}

      {verificationPrompt && (
        <Modal
          title={`${verificationPrompt.action === 'flag' ? 'Flag' : 'Reject'} payment`}
          onClose={() => {
            setVerificationPrompt(null);
            setVerificationNote('');
          }}
        >
          <form className="payp-review-reason-form" onSubmit={submitVerificationReason}>
            <label htmlFor="payment-review-reason">
              Reason for {verificationPrompt.action === 'flag' ? 'flagging' : 'rejecting'} this payment
              <textarea
                id="payment-review-reason"
                autoFocus
                required
                maxLength={500}
                value={verificationNote}
                onChange={(event) => setVerificationNote(event.target.value)}
                placeholder="Add a short reason..."
              />
            </label>
            <div className="form-actions">
              <button
                type="reset"
                className="button secondary"
                disabled={verificationBusy}
                onClick={() => setVerificationNote('')}
              >
                Reset
              </button>
              <button type="submit" className="button primary" disabled={verificationBusy || !verificationNote.trim()}>
                {verificationPrompt.action === 'flag' ? 'Flag payment' : 'Reject payment'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
