import { useCallback, useEffect, useMemo, useState } from 'react';
import { useData } from '../../../lib/useData';
import { useAuth } from '../../auth/hooks/useAuth';
import money from '../../../utils/formatCurrency';
import Icon from '../../../components/ui/Icon';
import Modal from '../../../components/ui/Modal';
import {
  PAYMENT_METHODS,
  buildReceiptText,
  canManualSettleRow,
  getOutstandingBalance,
  isStripeAutoRow,
  normalizePaymentRecord,
  toEnglishDigits,
} from '../api/paymentsApi';
import PaymentCategoryTable from '../components/PaymentCategoryTable';
import PaymentReceiptModal from '../../../components/common/PaymentReceiptModal';
import { authenticatedFetch } from '../../auth/api/backendAuth';
import {
  recordSlipPrint as recordDailyPassSlipPrint,
} from '../../dailyPass/api/dailyPassApi';
import '../../dailyPass/pages/DailyPass.css';
import './PaymentListPage.css';

const EM_DASH = '\u2014';
const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';
const VERIFICATION_API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_VERIFICATION_API_BASE_URL) ||
  `${API_BASE}/verifications`;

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
  return String(row?.payment_id ?? row?.id ?? row?.receipt_no ?? '');
}

function parsePendingReg(raw) {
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
      dp?.created_by_name ?? dp?.payment?.created_by_name ?? null,
    created_by_role:
      dp?.created_by_role ?? dp?.payment?.created_by_role ?? null,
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

export default function PaymentListPage({ onNavigate }) {
  const { save } = useData();
  const { user } = useAuth();
  const today = useMemo(() => getTodayISO(), []);
  const currentMonth = useMemo(() => getCurrentMonthISO(), []);
  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin';
  const isAccountant = userRole === 'accountant';

  const [apiPayments, setApiPayments] = useState(null);
  const [apiDailyPasses, setApiDailyPasses] = useState(null);
  const [apiMembers, setApiMembers] = useState(null);
  const [apiSubscriptions, setApiSubscriptions] = useState(null);
  const [loadingSync, setLoadingSync] = useState(false);
  const [syncError, setSyncError] = useState('');

  const rawPayments = apiPayments ?? [];
  const members = apiMembers ?? [];

  const [activeTab, setActiveTab] = useState('membership');
  const [reviewScope, setReviewScope] = useState('needs_review'); // 'needs_review' | 'verified' | 'all'
  const [billingFilter, setBillingFilter] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [promoFilter, setPromoFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [verificationFilter, setVerificationFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const [printedOverrides, setPrintedOverrides] = useState({});
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [selectedVerificationIds, setSelectedVerificationIds] = useState([]);

  const syncPaymentsFromBackend = useCallback(async () => {
    setLoadingSync(true);
    setSyncError('');
    try {
      const paymentsUrl = isAccountant
        ? reviewScope === 'needs_review'
          ? `${VERIFICATION_API_BASE}/queue?verification_status=pending,flagged&include_settlements=true&page=1&limit=100`
          : `${API_BASE}/payments?limit=200`
        : `${API_BASE}/payments`;

      const endpoints = [
        ['Payments', paymentsUrl, ['payments']],
        [
          'Daily Pass payments',
          `${API_BASE}/payments?payment_type=daily`,
          ['payments', 'dailyPasses', 'daily_passes', 'records'],
        ],
        ['Members', `${API_BASE}/members`, ['members']],
        ['Subscriptions', `${API_BASE}/subscriptions`, ['subscriptions']],
      ];

      const results = await Promise.allSettled(
        endpoints.map(([, url]) => authenticatedFetch(url))
      );

      const errors = [];
      const readSettledList = async (result, [label, , keys]) => {
        if (result.status === 'rejected') {
          errors.push(
            `${label}: ${result.reason?.message || 'request failed'}`
          );
          return null;
        }
        const response = result.value;
        if (!response.ok) {
          errors.push(`${label}: request failed (${response.status})`);
          return null;
        }
        try {
          const list = readApiList(await response.json(), keys);
          if (!Array.isArray(list)) {
            errors.push(`${label}: response did not contain a record list`);
            return null;
          }
          return list;
        } catch (error) {
          errors.push(
            `${label}: ${error?.message || 'could not read response'}`
          );
          return null;
        }
      };

      const [payments, dailyPasses, members, subscriptions] = await Promise.all(
        results.map((result, index) =>
          readSettledList(result, endpoints[index])
        )
      );

      if (Array.isArray(payments)) setApiPayments(payments);
      if (Array.isArray(dailyPasses)) setApiDailyPasses(dailyPasses);
      if (Array.isArray(members)) setApiMembers(members);
      if (Array.isArray(subscriptions)) setApiSubscriptions(subscriptions);
      setSyncError(errors.join(' · '));
    } catch (error) {
      setSyncError(
        error?.message || 'Could not load payment records from the server.'
      );
    } finally {
      setLoadingSync(false);
    }
  }, [isAccountant, reviewScope]);

  useEffect(() => {
    syncPaymentsFromBackend();
  }, [syncPaymentsFromBackend]);

  const isPromoMode = promoFilter !== 'ALL';
  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedDate !== '' ||
    monthFilter !== '' ||
    billingFilter !== 'ALL' ||
    promoFilter !== 'ALL' ||
    methodFilter !== 'All' ||
    statusFilter !== 'All' ||
    verificationFilter !== 'All' ||
    (isAccountant && reviewScope !== 'needs_review');

  useEffect(() => {
    try {
      if (typeof sessionStorage === 'undefined') return;
      const presetTab = sessionStorage.getItem('payments_preset_tab');
      const presetQuery = sessionStorage.getItem('payments_preset_query');
      if (presetTab || presetQuery) {
        if (
          presetTab === 'membership' ||
          presetTab === 'daily' ||
          presetTab === 'class'
        ) {
          setActiveTab(presetTab);
        }
        if (presetQuery) {
          setQuery(presetQuery);
          setSelectedDate('');
          setMonthFilter('');
          setPromoFilter('ALL');
        }
        sessionStorage.removeItem('payments_preset_tab');
        sessionStorage.removeItem('payments_preset_query');
      }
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
        subscriptionMap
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
    apiPayments,
    rawPayments,
    memberMap,
    subscriptionMap,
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
    allPayments.forEach((p) => {
      if (p.promo_code) set.add(String(p.promo_code).trim());
    });
    return Array.from(set);
  }, [allPayments]);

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
      if (!isAccountant) return true;
      const vStatus = String(item.verification_status || 'pending').toLowerCase();
      if (reviewScope === 'needs_review') {
        return vStatus === 'pending' || vStatus === 'flagged';
      }
      if (reviewScope === 'verified') {
        return vStatus === 'verified' || vStatus === 'approved';
      }
      return true;
    },
    [isAccountant, reviewScope]
  );

  const tabPayments = useMemo(() => {
    const qRaw = query.trim().toLowerCase();
    const qEng = toEnglishDigits(qRaw);
    const sourcePayments = allPayments.filter(matchesAccountantScope);

    return sourcePayments.filter((item) => {
      const paymentTypeMatches =
        item.payment_type === activeTab ||
        (activeTab === 'membership' &&
          (isAdmin || isAccountant) &&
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

      if (!isAccountant && activeTab === 'membership' && billingFilter !== 'ALL') {
        if (item.billing_mode !== billingFilter) return false;
      }
      if (methodFilter !== 'All' && item.payment_method !== methodFilter) {
        return false;
      }
      if (
        !isAccountant &&
        statusFilter !== 'All' &&
        item.status !== statusFilter.toLowerCase()
      ) {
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
        ...(isAdmin || isAccountant
          ? [
              item.created_by_name,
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
    selectedDate,
    monthFilter,
    methodFilter,
    statusFilter,
    verificationFilter,
    query,
    isAdmin,
    isAccountant,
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
          ((isAdmin || isAccountant) && p.payment_type === 'registration')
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
    isAccountant,
  ]);

  async function submitVerificationAction(paymentId, action, note) {
    setVerificationBusy(true);
    setNotice('');
    try {
      const response = await authenticatedFetch(
        `${VERIFICATION_API_BASE}/payments/${encodeURIComponent(paymentId)}/${action}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Protection': '1' },
          ...(note ? { body: JSON.stringify({ verification_note: note }) } : {}),
        }
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          body?.error?.message || body?.message || `Request failed (${response.status})`
        );
      }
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

  async function bulkVerifySelected() {
    if (!selectedVerificationIds.length) return;
    setVerificationBusy(true);
    setNotice('');
    try {
      const response = await authenticatedFetch(
        `${VERIFICATION_API_BASE}/payments/bulk-verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Protection': '1' },
          body: JSON.stringify({ payment_ids: selectedVerificationIds }),
        }
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          body?.error?.message || body?.message || `Request failed (${response.status})`
        );
      }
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
    setActiveTab('membership');
    setReviewScope('needs_review');
    setQuery('');
    setSelectedDate('');
    setMonthFilter('');
    setBillingFilter('ALL');
    setPromoFilter('ALL');
    setMethodFilter('All');
    setStatusFilter('All');
    setVerificationFilter('All');
  }

  function handleScopeChange(nextScope) {
    setReviewScope(nextScope);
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
    const rowMember =
      members.find((member) => {
        const memberIds = [member.member_id, member.id, member.member_code]
          .filter((value) => value != null && value !== '')
          .map(String);
        return (
          (row.member_id != null &&
            memberIds.includes(String(row.member_id))) ||
          (row.member_code && memberIds.includes(String(row.member_code))) ||
          (row.payer_code && memberIds.includes(String(row.payer_code))) ||
          ((row.payer_phone || row.member_phone || row.phone) &&
            String(member.phone || '').replace(/\D/g, '') ===
              String(row.payer_phone || row.member_phone || row.phone).replace(
                /\D/g,
                ''
              ))
        );
      }) || null;
    const pendingReg =
      parsePendingReg(row.pending_registration) ||
      parsePendingReg(row.pendingRegistration) ||
      parsePendingReg(row.pending_registration_data) ||
      null;
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(
          'member_register_settle',
          JSON.stringify({
            payment_id: row.payment_id ?? row.id ?? '',
            id: row.id ?? row.payment_id ?? '',
            receipt_no: row.receipt_no || '',
            payment_type: row.payment_type || 'membership',
            member_id: row.member_id || '',
            member_code:
              row.member_code && row.member_code !== EM_DASH
                ? row.member_code
                : row.payer_code && row.payer_code !== EM_DASH
                  ? row.payer_code
                  : '',
            subscription_id: row.subscription_id || '',
            payer_name:
              pendingReg?.full_name ||
              rowMember?.full_name ||
              rowMember?.name ||
              (row.payer_name && row.payer_name !== EM_DASH
                ? row.payer_name
                : '') ||
              (row.member_name && row.member_name !== EM_DASH
                ? row.member_name
                : '') ||
              '',
            payer_phone:
              pendingReg?.phone ||
              rowMember?.phone ||
              (row.payer_phone && row.payer_phone !== EM_DASH
                ? row.payer_phone
                : '') ||
              (row.member_phone && row.member_phone !== EM_DASH
                ? row.member_phone
                : '') ||
              (row.phone && row.phone !== EM_DASH ? row.phone : '') ||
              '',
            payer_email:
              pendingReg?.email || rowMember?.email || row.email || '',
            item_name:
              pendingReg?.plan_name_snapshot ||
              row.item_name ||
              row.planName ||
              'Membership Plan',
            plan_id: pendingReg?.plan_id || row.plan_id || '',
            promotion_id: pendingReg?.promotion_id || row.promotion_id || '',
            promo_code:
              row.promo_code ||
              row.promo_code_snapshot ||
              pendingReg?.promo_code_snapshot ||
              '',
            start_date: pendingReg?.start_date || row.start_date || '',
            end_date: pendingReg?.end_date || row.end_date || '',
            final_price:
              row.final_price ||
              row.base_amount ||
              pendingReg?.final_amount_snapshot ||
              0,
            register_fee:
              row.register_fee || pendingReg?.registration_fee_snapshot || 0,
            discount_amount:
              row.discount_amount || pendingReg?.discount_amount_snapshot || 0,
            registration_pending: Boolean(
              row.registration_pending ||
                row.registrationPending ||
                pendingReg
            ),
            pending_registration: pendingReg,
            pending_registration_data: pendingReg,
            paid_amount: Number(row.paid_amount ?? row.amount ?? 0),
            remaining_amount: effectiveDue,
          })
        );
        window.sessionStorage.setItem('member_register_step', 'payment');
      }
    } catch {
      // Ignore storage errors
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
    const subIdStr = String(row.subscription_id);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('subscriptions_preset_query', subIdStr);
      }
    } catch {
      // Ignore storage errors
    }
    navigateToRoute(
      'subscriptions',
      `#/subscriptions?q=${encodeURIComponent(subIdStr)}`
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
    setMonthFilter(value);
    if (value) setSelectedDate('');
  }

  function handlePrintReceipt(item) {
    const pid = getPaymentRowKey(item);
    const receiptKey = item.receipt_no || pid;
    if (
      item.payment_type === 'daily' &&
      receiptKey &&
      receiptKey !== EM_DASH
    ) {
      recordDailyPassSlipPrint(String(receiptKey));
    }
    const nextCount = Number(item?.print_count || 0) + 1;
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
    if (typeof save === 'function') {
      save('payments', {
        ...item,
        receipt_printed: 1,
        print_count: nextCount,
      });
    }
    setNotice(`Receipt ${item.receipt_no} slip printed.`);
  }

  async function handleShareReceipt(item) {
    const receiptText = buildReceiptText(item);
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: `Receipt ${item.receipt_no}`,
          text: receiptText,
        });
        setNotice(`Receipt ${item.receipt_no} shared.`);
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(receiptText);
        setNotice(`Receipt ${item.receipt_no} copied for sharing.`);
        return;
      }
    } catch {
      // Fallback below
    }
    setNotice(
      `Receipt ready: ${item.receipt_no} · ${money(item.paid_amount)}`
    );
  }

  const [proofPreviewRow, setProofPreviewRow] = useState(null);

  function getProofPreviewUrl(row) {
    return (
      row?.payment_proof_url ||
      row?.paymentProofUrl ||
      row?.slip_image_preview ||
      row?.payment?.payment_proof_url ||
      ''
    );
  }

  function escapeHtmlAttr(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  async function openProofInNewTab(proofUrl) {
    if (!proofUrl) return;
    if (!proofUrl.startsWith('data:')) {
      window.open(proofUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const win = window.open('', '_blank');
    if (!win) return;
    try {
      const res = await fetch(proofUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const safeBlobUrl = escapeHtmlAttr(blobUrl);
      win.document.open();
      win.document.write(`
        <!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>Payment Proof Preview</title>
            <style>
              html, body {
                margin: 0;
                height: 100%;
                background: #0d0e12;
                display: flex;
                align-items: center;
                justify-content: center;
              }
              img {
                max-width: 100%;
                max-height: 100%;
                object-fit: contain;
              }
              .close-btn {
                position: fixed;
                top: 12px;
                right: 12px;
                width: 30px;
                height: 30px;
                padding: 0;
                border-radius: 8px;
                border: 1px solid rgba(255, 255, 255, 0.16);
                background: rgba(15, 17, 23, 0.85);
                color: #f3f4f6;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                line-height: 1;
              }
              .close-btn:hover {
                background: rgba(255, 255, 255, 0.14);
                color: #ffffff;
              }
            </style>
          </head>
          <body>
            <button type="button" class="close-btn" id="closeProofBtn" aria-label="Close" title="Close (Esc)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
            <img src="${safeBlobUrl}" alt="Payment proof" />
            <script>
              const closeViewer = () => window.close();
              document.getElementById('closeProofBtn')?.addEventListener('click', closeViewer);
              window.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') closeViewer();
              });
            </script>
          </body>
        </html>
      `);
      win.document.close();
      win.addEventListener('beforeunload', () => URL.revokeObjectURL(blobUrl), {
        once: true,
      });
    } catch {
      win.close();
    }
  }

  return (
    <section className="payp-page">
      <div className="page-heading">
        <div>
          <h2>Payments</h2>
          <p className="muted">
            {isAccountant
              ? reviewScope === 'needs_review'
                ? 'Accountant review queue · Pending and flagged payments'
                : reviewScope === 'verified'
                  ? `Verified payments · ${monthFilter || currentMonth} audit & reconciliation`
                  : `All payments ledger · ${monthFilter || 'All months'} reconciliation`
              : isAdmin
                ? 'Read-only payment ledger · Verification audit'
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
      </div>

      {syncError && (
        <div className="payp-stripe-banner" role="alert">
          Payment records could not be synced: {syncError}
        </div>
      )}

      <div className="payp-segmented-wrap">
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
              setActiveTab('daily');
            }}
          >
            Daily Pass ({tabCounts.daily})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'class'}
            className={`payp-seg-btn ${activeTab === 'class' ? 'is-active' : ''}`}
            onClick={() => {
              setPromoFilter('ALL');
              setBillingFilter('ALL');
              setActiveTab('class');
            }}
          >
            Class ({tabCounts.class})
          </button>
        </div>
      </div>

      {notice && (
        <div className="payp-notice" role="status">
          {notice}
        </div>
      )}

      {isAccountant ? (
        <div
          className="payp-filter-card payp-accountant-card"
          aria-label="Accountant verification and filters"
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
              <div className="payp-segmented" role="group" aria-label="Accountant review scope">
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
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="payp-date-group">
              <input
                type="month"
                className="payp-date-input"
                aria-label="Filter by reconciliation month"
                disabled={isPromoMode}
                value={monthFilter}
                onChange={(e) => handleMonthChange(e.target.value)}
              />
              <select
                className="payp-select"
                aria-label="Filter payment method"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
              >
                <option value="All">All Methods</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              {!isPromoMode && (selectedDate !== '' || monthFilter !== '') && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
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
        <div className="payp-filter-card" aria-label="Payment filters">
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
              <input
                type="month"
                className="payp-date-input"
                aria-label="Filter by reconciliation month"
                disabled={isPromoMode}
                value={monthFilter}
                onChange={(e) => handleMonthChange(e.target.value)}
              />
              {!isPromoMode && selectedDate !== today && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setMonthFilter('');
                    setSelectedDate(today);
                  }}
                >
                  Today
                </button>
              )}
              {!isPromoMode && (selectedDate !== '' || monthFilter !== '') && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setSelectedDate('');
                    setMonthFilter('');
                  }}
                >
                  All Dates
                </button>
              )}
            </div>
          </div>
          <div className="payp-filter-bottom">
            <div className="payp-select-group">
              {activeTab === 'membership' && (
                <select
                  className="payp-select"
                  aria-label="Filter membership billing type"
                  value={billingFilter}
                  onChange={(e) => setBillingFilter(e.target.value)}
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
              <select
                className="payp-select"
                aria-label="Filter payment method"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
              >
                <option value="All">All Methods</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                className="payp-select"
                aria-label="Filter payment status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Status</option>
                <option value="paid">paid</option>
                <option value="partial">partial</option>
                <option value="pending">pending</option>
                <option value="failed">failed</option>
                <option value="refunded">refunded</option>
              </select>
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
        allPayments={allPayments}
        isAdmin={isAdmin || isAccountant}
        role={userRole}
        isAccountant={isAccountant}
        verificationBusy={verificationBusy}
        selectedVerificationIds={selectedVerificationIds}
        onToggleVerification={(id) =>
          setSelectedVerificationIds((current) =>
            current.includes(String(id))
              ? current.filter((value) => value !== String(id))
              : [...current, String(id)]
          )
        }
        onVerify={(row) =>
          submitVerificationAction(getPaymentRowKey(row), 'verify')
        }
        onReject={(row) => {
          const note = window.prompt('Reason for rejecting this payment:');
          if (note?.trim()) {
            submitVerificationAction(
              getPaymentRowKey(row),
              'reject',
              note.trim()
            );
          }
        }}
        onFlag={(row) => {
          const note = window.prompt('Reason for flagging this payment:');
          if (note?.trim()) {
            submitVerificationAction(
              getPaymentRowKey(row),
              'flag',
              note.trim()
            );
          }
        }}
        onSelect={setSelected}
        onSettleRemaining={handleSettleRemaining}
        onNavigateGuest={handleNavigateGuest}
        onNavigateMember={handleNavigateMember}
        onNavigateSubscription={handleNavigateSubscription}
        onNavigatePromo={handleNavigatePromo}
        onViewProof={(row) => setProofPreviewRow(row)}
      />

      <PaymentReceiptModal
        item={selected}
        allPayments={allPayments}
        onClose={() => setSelected(null)}
        onPrint={isAccountant ? undefined : handlePrintReceipt}
        onShare={isAccountant ? undefined : handleShareReceipt}
        hidePrintShare={isAccountant || isAdmin}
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
                  <div className="form-actions">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => openProofInNewTab(proofUrl)}
                    >
                      Open Original File ↗
                    </button>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        const target = proofPreviewRow;
                        setProofPreviewRow(null);
                        setSelected?.(target);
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
    </section>
  );
}