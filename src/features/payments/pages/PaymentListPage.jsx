import { useCallback, useEffect, useMemo, useState } from 'react';
import { useData } from '../../../lib/useData';
import money from '../../../utils/formatCurrency';
import Icon from '../../../components/ui/Icon';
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

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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
    print_count: Number(dp?.print_count ?? dp?.payment?.print_count ?? 0),
    status: dp?.status,
    payment_history: Array.isArray(dp?.payment_history)
      ? dp.payment_history
      : [],
  };
}

export default function PaymentListPage({ onNavigate }) {
  const { save } = useData();
  const today = useMemo(() => getTodayISO(), []);

  const [apiPayments, setApiPayments] = useState(null);
  const [apiDailyPasses, setApiDailyPasses] = useState(null);
  const [apiMembers, setApiMembers] = useState(null);
  const [apiSubscriptions, setApiSubscriptions] = useState(null);
  const [loadingSync, setLoadingSync] = useState(false);
  const [syncError, setSyncError] = useState('');

  const rawPayments = apiPayments ?? [];
  const members = apiMembers ?? [];

  const [activeTab, setActiveTab] = useState('membership');
  const [billingFilter, setBillingFilter] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('');
  const [promoFilter, setPromoFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const [printedOverrides, setPrintedOverrides] = useState({});

  const syncPaymentsFromBackend = useCallback(async () => {
    setLoadingSync(true);
    setSyncError('');
    try {
      const endpoints = [
        ['Payments', `${API_BASE}/payments`, ['payments']],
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
  }, []);

  useEffect(() => {
    syncPaymentsFromBackend();
  }, [syncPaymentsFromBackend]);

  const isPromoMode = promoFilter !== 'ALL';

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedDate !== '' ||
    billingFilter !== 'ALL' ||
    promoFilter !== 'ALL' ||
    methodFilter !== 'All' ||
    statusFilter !== 'All';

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
      combinedByKey.set(key, {
        ...(combinedByKey.get(key) || {}),
        ...row,
      });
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
        print_count: override.print_count,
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
      return !selectedDate || p.paid_date === selectedDate;
    });

    return {
      all: base.length,
      oneTime: base.filter((p) => p.billing_mode !== 'auto_recurring').length,
      autoRecurring: base.filter((p) => p.billing_mode === 'auto_recurring')
        .length,
    };
  }, [allPayments, isPromoMode, promoFilter, selectedDate]);

  const tabPayments = useMemo(() => {
    const qRaw = query.trim().toLowerCase();
    const qEng = toEnglishDigits(qRaw);

    return allPayments.filter((item) => {
      if (item.payment_type !== activeTab) return false;
      if (isPromoMode) {
        if (String(item.promo_code || '').trim() !== promoFilter) return false;
      } else {
        if (selectedDate && item.paid_date !== selectedDate) return false;
      }

      if (activeTab === 'membership' && billingFilter !== 'ALL') {
        if (item.billing_mode !== billingFilter) return false;
      }

      if (methodFilter !== 'All' && item.payment_method !== methodFilter) {
        return false;
      }
      if (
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
      ]
        .filter(Boolean)
        .some((v) => {
          const norm = toEnglishDigits(String(v).toLowerCase());
          return norm.includes(qEng) || String(v).toLowerCase().includes(qRaw);
        });
    });
  }, [
    allPayments,
    isPromoMode,
    promoFilter,
    activeTab,
    billingFilter,
    selectedDate,
    methodFilter,
    statusFilter,
    query,
  ]);

  const tabCounts = useMemo(() => {
    const dateFiltered = isPromoMode
      ? allPayments
      : allPayments.filter((p) => !selectedDate || p.paid_date === selectedDate);
    return {
      membership: dateFiltered.filter((p) => p.payment_type === 'membership')
        .length,
      daily: dateFiltered.filter((p) => p.payment_type === 'daily').length,
      class: dateFiltered.filter((p) => p.payment_type === 'class').length,
    };
  }, [allPayments, isPromoMode, selectedDate]);

  function handleResetFilters() {
    setActiveTab('membership');
    setQuery('');
    setSelectedDate('');
    setBillingFilter('ALL');
    setPromoFilter('ALL');
    setMethodFilter('All');
    setStatusFilter('All');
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
  }

  function handleDateChange(value) {
    if (promoFilter !== 'ALL') {
      setPromoFilter('ALL');
    }
    setSelectedDate(value);
  }

  function handlePrintReceipt(item) {
    let nextCount = Math.max(1, Number(item.print_count) || 0);
    const pid = getPaymentRowKey(item);
    const receiptKey = item.receipt_no || pid;
    if (
      item.payment_type === 'daily' &&
      receiptKey &&
      receiptKey !== EM_DASH
    ) {
      const localRecord = recordDailyPassSlipPrint(String(receiptKey));
      if (localRecord) {
        nextCount = Math.max(nextCount, Number(localRecord.print_count) || 0);
      }
    }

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
    setNotice(`Receipt ${item.receipt_no} slip printed (${nextCount}x).`);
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

  return (
    <section className="payp-page">
      <div className="page-heading">
        <div>
          <h2>Payments</h2>
          <p className="muted">
            {isPromoMode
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

            {!isPromoMode && selectedDate !== today && (
              <button
                type="button"
                className="button secondary"
                onClick={() => setSelectedDate(today)}
              >
                Today
              </button>
            )}

            {!isPromoMode && selectedDate !== '' && (
              <button
                type="button"
                className="button secondary"
                onClick={() => setSelectedDate('')}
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

      <PaymentCategoryTable
        activeTab={activeTab}
        billingFilter={billingFilter}
        rows={tabPayments}
        allPayments={allPayments}
        onSelect={setSelected}
        onSettleRemaining={handleSettleRemaining}
        onNavigateGuest={handleNavigateGuest}
        onNavigateMember={handleNavigateMember}
        onNavigateSubscription={handleNavigateSubscription}
        onNavigatePromo={handleNavigatePromo}
      />

      <PaymentReceiptModal
        item={selected}
        allPayments={allPayments}
        onClose={() => setSelected(null)}
        onPrint={handlePrintReceipt}
        onShare={handleShareReceipt}
      />
    </section>
  );
}