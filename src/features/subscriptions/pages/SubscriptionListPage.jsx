import { useCallback, useEffect, useMemo, useState } from 'react';
import { useData } from '../../../lib/useData';
import { authenticatedFetch } from '../../auth/api/backendAuth';
import Icon from '../../../components/ui/Icon';
import SubscriptionTable from '../components/SubscriptionTable';
import SubscriptionDetailModal from '../components/SubscriptionDetailModal';
import {
  addDaysIso,
  buildSubscriptionPaymentSummary,
  computeEndDateIso,
  computeNextSubscriptionPeriod,
  formatDateOnly,
  getDaysRemaining,
  getTodayISO,
  isStripeBilling,
  normalizeSubscriptionStatus,
  resolveEndDateIso,
  savePendingSubscriptionUpdate,
  toEnglishDigits,
} from '../api/subscriptionsApi';
import './SubscriptionListPage.css';

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';

const PAGE_SIZE = 8;
const EXPIRY_REMINDER_DAYS = 5;
const ALLOWED_STATUSES = ['active', 'inactive', 'cancel', 'switched'];
const TERMINAL_STATUSES = ['cancel', 'switched'];

function getQueryFromHash() {
  try {
    const hash = window.location.hash || '';
    const qIndex = hash.indexOf('?');
    if (qIndex === -1) return '';
    const params = new URLSearchParams(hash.slice(qIndex + 1));
    return params.get('q') || '';
  } catch {
    return '';
  }
}

function getPaymentRemaining(payment = {}) {
  const candidates = [
    payment?.remaining_amount,
    payment?.due_amount,
    payment?.balance_due,
    payment?.unpaid_amount,
  ];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      return num;
    }
  }
  return 0;
}

export default function SubscriptionListPage({ onNavigate }) {
  const { save } = useData();
  const today = useMemo(() => getTodayISO(), []);

  const [apiSubscriptions, setApiSubscriptions] = useState(null);
  const [apiMembers, setApiMembers] = useState(null);
  const [apiPlans, setApiPlans] = useState(null);
  const [apiPayments, setApiPayments] = useState(null);
  const [loadingSync, setLoadingSync] = useState(false);

  const syncSubscriptionsFromBackend = useCallback(async () => {
    setLoadingSync(true);
    try {
      const [subRes, memRes, planRes, payRes] = await Promise.all([
        authenticatedFetch(`${API_BASE}/subscriptions`),
        authenticatedFetch(`${API_BASE}/members`),
        authenticatedFetch(`${API_BASE}/plans`),
        authenticatedFetch(`${API_BASE}/payments`),
      ]);

      if (subRes.ok) {
        const subJson = await subRes.json();
        const list = Array.isArray(subJson)
          ? subJson
          : subJson?.data || subJson?.subscriptions || null;
        if (Array.isArray(list)) setApiSubscriptions(list);
      }

      if (memRes.ok) {
        const memJson = await memRes.json();
        const list = Array.isArray(memJson)
          ? memJson
          : memJson?.data || memJson?.members || null;
        if (Array.isArray(list)) setApiMembers(list);
      }

      if (planRes.ok) {
        const planJson = await planRes.json();
        const list = Array.isArray(planJson)
          ? planJson
          : planJson?.data || planJson?.plans || null;
        if (Array.isArray(list)) setApiPlans(list);
      }

      if (payRes.ok) {
        const payJson = await payRes.json();
        const list = Array.isArray(payJson)
          ? payJson
          : payJson?.data || payJson?.payments || null;
        if (Array.isArray(list)) setApiPayments(list);
      }
    } catch {
      // Fallback to local context when backend is offline
    } finally {
      setLoadingSync(false);
    }
  }, []);

  useEffect(() => {
    syncSubscriptionsFromBackend();
  }, [syncSubscriptionsFromBackend]);

  const subscriptions = apiSubscriptions ?? [];
  const members = apiMembers ?? [];
  const plans = apiPlans ?? [];
  const payments = apiPayments ?? [];

  const [billingMode, setBillingMode] = useState('all'); // 'all' | 'manual' | 'auto'
  const [query, setQuery] = useState(() => getQueryFromHash());
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [selectedSub, setSelectedSub] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    function handleHashChange() {
      const incoming = getQueryFromHash();
      if (incoming) {
        setQuery(incoming);
        setPage(1);
      }
      if ((window.location.hash || '').startsWith('#/subscriptions')) {
        syncSubscriptionsFromBackend();
      }
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [syncSubscriptionsFromBackend]);

  const memberMap = useMemo(() => {
    const map = new Map();
    members.forEach((m) => {
      const mId = m.member_id ?? m.id;
      if (mId != null) map.set(String(mId), m);
      if (m.member_code) map.set(String(m.member_code), m);
    });
    return map;
  }, [members]);

  const planMap = useMemo(() => {
    const map = new Map();
    plans.forEach((p) => {
      const pId = p.plan_id ?? p.id;
      if (pId != null) map.set(String(pId), p);
    });
    return map;
  }, [plans]);

  const { partialBySubId, partialByMember } = useMemo(() => {
    const subMap = new Map();
    const memMap = new Map();

    payments.forEach((pay) => {
      const status = String(pay?.status || '').toLowerCase();
      const rem = getPaymentRemaining(pay);
      const isPartial =
        status === 'partial' || status === 'pending' || rem > 0;
      if (!isPartial) return;

      const receiptNo = String(pay?.receipt_no || pay?.receiptNo || '').trim();
      const subKey =
        pay?.subscription_id != null ? String(pay.subscription_id).trim() : '';
      if (subKey) {
        const prev = subMap.get(subKey) || {
          remaining_amount: 0,
          receipt_no: '',
        };
        subMap.set(subKey, {
          remaining_amount: Math.max(prev.remaining_amount, rem),
          receipt_no: receiptNo || prev.receipt_no,
        });
      }

      const memKeys = [
        pay?.member_id != null ? String(pay.member_id).trim() : '',
        pay?.member_code ? String(pay.member_code).trim() : '',
        pay?.payer_code ? String(pay.payer_code).trim() : '',
      ].filter(Boolean);

      memKeys.forEach((mKey) => {
        const prev = memMap.get(mKey) || {
          remaining_amount: 0,
          receipt_no: '',
        };
        memMap.set(mKey, {
          remaining_amount: Math.max(prev.remaining_amount, rem),
          receipt_no: receiptNo || prev.receipt_no,
        });
      });
    });

    return { partialBySubId: subMap, partialByMember: memMap };
  }, [payments]);

  const enrichedRows = useMemo(() => {
    const baseRows = subscriptions.map((sub, idx) => {
      const subId = sub.subscription_id ?? sub.id ?? idx + 1;
      const member =
        memberMap.get(String(sub.member_id || '')) ||
        memberMap.get(String(sub.member_code || '')) ||
        null;
      const plan = planMap.get(String(sub.plan_id || '')) || null;
      const durationMonths =
        sub.duration_months_snapshot ??
        plan?.duration_months ??
        sub.duration_months ??
        1;
      const resolvedEndIso = resolveEndDateIso(sub, durationMonths);
      const currentStatus = normalizeSubscriptionStatus(sub, resolvedEndIso);
      const daysLeft = getDaysRemaining(resolvedEndIso);
      const isStripe = isStripeBilling(sub);

      const resolvedMemberId =
        member?.member_id ?? member?.id ?? sub.member_id ?? null;
      const resolvedMemberCode =
        member?.member_code ||
        sub.member_code ||
        (sub.member_id ? `MEM-${sub.member_id}` : '—');

      const partialInfo =
        partialBySubId.get(String(subId)) ||
        partialByMember.get(String(resolvedMemberId || '')) ||
        partialByMember.get(String(resolvedMemberCode || '')) ||
        null;

      const paymentSummary = buildSubscriptionPaymentSummary(payments, {
        ...sub,
        subscription_id: subId,
        member_id: resolvedMemberId,
        member_code: resolvedMemberCode,
      });

      const rowRemaining = Math.max(
        getPaymentRemaining(sub),
        partialInfo?.remaining_amount || 0
      );
      const hasPartial =
        Boolean(partialInfo) ||
        ['partial', 'pending'].includes(
          String(sub?.payment_status || '').toLowerCase()
        ) ||
        rowRemaining > 0;

      const isExpiryRedAlert =
        currentStatus === 'active' &&
        typeof daysLeft === 'number' &&
        daysLeft >= 0 &&
        daysLeft <= EXPIRY_REMINDER_DAYS;

      const isManualExpiringSoon = !isStripe && isExpiryRedAlert;
      const isStripePaymentIssue = isStripe && currentStatus === 'inactive';

      const finalAmount = Number(
        sub.final_amount_snapshot ??
          sub.final_price ??
          sub.base_price_snapshot ??
          plan?.price ??
          0
      );

      const paymentHistory = Array.isArray(sub.payment_history)
        ? sub.payment_history
        : paymentSummary.payment_history;

      return {
        ...sub,
        id: sub.id ?? subId,
        subscription_id: subId,
        subscription_code: sub.subscription_code || String(subId),
        member_id: resolvedMemberId,
        member_name: member?.full_name || sub.member_name || '—',
        member_code: resolvedMemberCode,
        member_phone: member?.phone || sub.phone || '—',
        plan_name:
          sub.plan_name_snapshot || plan?.name || sub.plan_name || '—',
        duration_months: durationMonths,
        billing_provider: isStripe ? 'stripe' : 'manual',
        end_date: resolvedEndIso,
        start_date_label: formatDateOnly(sub.start_date),
        end_date_label: formatDateOnly(resolvedEndIso),
        final_amount_label: finalAmount,
        remaining_amount: rowRemaining,
        payment_status: hasPartial ? 'partial' : sub?.payment_status || 'paid',
        has_partial_payment: hasPartial,
        payment_count: paymentSummary.payment_count || paymentHistory.length,
        open_payment_count:
          paymentSummary.open_payment_count || (rowRemaining > 0 ? 1 : 0),
        payment_history: paymentHistory,
        partial_receipt_no: partialInfo?.receipt_no || '',
        open_balance_receipt_no: partialInfo?.receipt_no || '',
        latest_receipt_no:
          partialInfo?.receipt_no ||
          sub?.latest_receipt_no ||
          sub?.last_receipt_no ||
          sub?.receipt_no ||
          '',
        status: currentStatus,
        days_left: daysLeft,
        is_expiry_red_alert: isExpiryRedAlert,
        is_manual_expiring_soon: isManualExpiringSoon,
        is_stripe_payment_issue: isStripePaymentIssue,
        renewal_history: Array.isArray(sub.renewal_history)
          ? sub.renewal_history
          : [],
      };
    });

    const switchedFromSubIds = new Set();
    baseRows.forEach((r) => {
      const switchedFrom =
        r.switched_from_subscription_id ?? r.switch_from_subscription_id ?? null;
      if (switchedFrom != null && String(switchedFrom).trim() !== '') {
        switchedFromSubIds.add(String(switchedFrom).trim());
      }
    });

    const latestSubIdByMember = new Map();
    baseRows.forEach((r) => {
      const memberKey = String(
        r.member_id || r.member_code || r.member_name || ''
      ).trim();
      if (!memberKey) return;
      const currentLatest = latestSubIdByMember.get(memberKey);
      const currentNum = Number(
        currentLatest?.subscription_id ?? currentLatest?.id ?? 0
      );
      const nextNum = Number(r.subscription_id ?? r.id ?? 0);
      if (!currentLatest || nextNum >= currentNum) {
        latestSubIdByMember.set(memberKey, r);
      }
    });

    return baseRows.map((r) => {
      const hasTargetSwitchId = Boolean(
        r.switched_to_subscription_id &&
          String(r.switched_to_subscription_id).trim() !== ''
      );
      const alreadySwitchedToNewSub =
        hasTargetSwitchId || switchedFromSubIds.has(String(r.subscription_id));

      const memberKey = String(
        r.member_id || r.member_code || r.member_name || ''
      ).trim();
      const latestSub = memberKey ? latestSubIdByMember.get(memberKey) : null;
      const isLatestForMember =
        !latestSub ||
        String(latestSub.subscription_id) === String(r.subscription_id);

      const canChangePlan =
        r.status === 'cancel' &&
        !alreadySwitchedToNewSub &&
        isLatestForMember &&
        !r.has_partial_payment;

      return {
        ...r,
        already_switched_plan: alreadySwitchedToNewSub,
        can_change_plan: canChangePlan,
      };
    });
  }, [subscriptions, memberMap, planMap, payments, partialBySubId, partialByMember]);

  const modeScopedRows = useMemo(() => {
    if (billingMode === 'manual') {
      return enrichedRows.filter((r) => r.billing_provider === 'manual');
    }
    if (billingMode === 'auto') {
      return enrichedRows.filter((r) => r.billing_provider === 'stripe');
    }
    return enrichedRows;
  }, [enrichedRows, billingMode]);

  const alertRows = useMemo(
    () =>
      modeScopedRows.filter(
        (r) => r.is_stripe_payment_issue || r.is_manual_expiring_soon
      ),
    [modeScopedRows]
  );

  const filteredRows = useMemo(() => {
    const qRaw = query.trim().toLowerCase();
    const qEng = toEnglishDigits(qRaw);

    return modeScopedRows.filter((row) => {
      const matchesStatus =
        statusFilter === 'All' || row.status === statusFilter.toLowerCase();
      if (!matchesStatus) return false;
      if (!qRaw) return true;

      return [
        row.subscription_id,
        row.subscription_code,
        row.member_id,
        row.member_code,
        row.member_name,
        row.member_phone,
        row.plan_name,
        row.promo_code_snapshot,
        row.stripe_subscription_id,
        row.stripe_customer_id,
        row.switched_to_subscription_id,
        row.billing_provider,
        row.start_date_label,
        row.end_date_label,
        row.status,
      ]
        .filter(Boolean)
        .some((val) => {
          const norm = toEnglishDigits(String(val).toLowerCase());
          return (
            norm.includes(qEng) || String(val).toLowerCase().includes(qRaw)
          );
        });
    });
  }, [modeScopedRows, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(
    () =>
      filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRows, safePage]
  );

  function persistSubscription(updatedRow) {
    if (typeof save === 'function') {
      save('subscriptions', updatedRow);
    }
    if (Array.isArray(apiSubscriptions)) {
      setApiSubscriptions((prev) =>
        (prev || []).map((item) =>
          String(item.subscription_id ?? item.id) ===
          String(updatedRow.subscription_id)
            ? { ...item, ...updatedRow }
            : item
        )
      );
    }
    if (selectedSub?.subscription_id === updatedRow.subscription_id) {
      const nextEndIso = resolveEndDateIso(
        updatedRow,
        updatedRow.duration_months
      );
      setSelectedSub({
        ...updatedRow,
        end_date: nextEndIso,
        end_date_label: formatDateOnly(nextEndIso),
        status: normalizeSubscriptionStatus(updatedRow, nextEndIso),
      });
    }
  }

  async function handleSelectStatus(row, nextStatus) {
    if (TERMINAL_STATUSES.includes(row.status)) {
      setNotice(
        `Subscription #${row.subscription_id} သည် "${row.status}" ဖြစ်ပြီးသားဖြစ်၍ status ပြန်ပြောင်း၍ မရပါ။`
      );
      return;
    }
    if (!ALLOWED_STATUSES.includes(nextStatus) || nextStatus === 'switched')
      return;

    const now = new Date();
    const nowIso = now.toISOString();
    const months = Number(row.duration_months || 1);
    const cycleDays = Math.max(30, months * 30);
    const currentToday = getTodayISO();

    let nextStart = row.start_date || nowIso;
    let nextEnd = row.end_date || computeEndDateIso(nextStart, months);
    let nextHistory = Array.isArray(row.renewal_history)
      ? row.renewal_history
      : [];

    if (nextStatus === 'active' && row.status === 'inactive') {
      const prevEnd = row.end_date ? new Date(row.end_date) : now;
      const safePrevEnd = Number.isNaN(prevEnd.getTime()) ? now : prevEnd;
      nextStart = addDaysIso(safePrevEnd, 1);
      nextEnd = addDaysIso(nextStart, cycleDays - 1);

      nextHistory = [
        {
          renewed_at: nowIso,
          paid_date: currentToday,
          payment_method: 'status_reactivation',
          receipt_no: row.last_receipt_no || '',
          amount: Number(row.final_amount_label || 0),
          previous_start_date: formatDateOnly(row.start_date),
          previous_end_date: formatDateOnly(safePrevEnd),
          new_start_date: formatDateOnly(nextStart),
          new_end_date: formatDateOnly(nextEnd),
          duration_months: months,
        },
        ...nextHistory,
      ];
    }

    const updated = {
      ...row,
      status: nextStatus,
      start_date: nextStart,
      end_date: nextEnd,
      renewal_history: nextHistory,
      canceled_at: nextStatus === 'cancel' ? nowIso : null,
      updated_at: nowIso,
    };

    try {
      await authenticatedFetch(
        `${API_BASE}/subscriptions/${encodeURIComponent(
          String(row.subscription_id)
        )}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: nextStatus,
            start_date: nextStart,
            end_date: nextEnd,
          }),
        }
      );
    } catch {
      // Fallback to local state when backend is offline
    }

    persistSubscription(updated);
    setNotice(
      nextStatus === 'active' && row.status === 'inactive'
        ? `Subscription #${row.subscription_id} (${row.member_name}) ကို active ပြောင်းပြီး Start Date (${formatDateOnly(
            nextStart
          )}) နှင့် End Date (${formatDateOnly(
            nextEnd
          )}) ကို သက်တမ်းပြည့် နောက်ရက်မှ စတင်ရေတွက်ထားပါသည်။`
        : `Subscription #${row.subscription_id} (${row.member_name}) status ကို "${nextStatus}" သို့ ပြောင်းလဲပြီးပါပြီ။`
    );
  }

  function handleUpdateManualPayment(row) {
    if (!row || row.billing_provider === 'stripe') return;

    if (row.has_partial_payment || Number(row.remaining_amount || 0) > 0) {
      const remText =
        Number(row.remaining_amount || 0) > 0
          ? ` (${Number(row.remaining_amount).toLocaleString()} MMK)`
          : '';
      setNotice(
        `Subscription ${row.subscription_code} (${row.member_name}) တွင် ကျန်ငွေ${remText} ကျန်ရှိနေသေး၍ Update မလုပ်နိုင်ပါ။ Payments တွင် Settle အရင်ပြုလုပ်ပါ။`
      );
      return;
    }

    const liveToday = getTodayISO();
    const period = computeNextSubscriptionPeriod(row, liveToday);
    savePendingSubscriptionUpdate({
      mode: 'subscription_update',
      subscription_id: row.subscription_id,
      member_id: row.member_id,
      member_code: row.member_code,
      member_name: row.member_name,
      member_phone: row.member_phone,
      plan_id: row.plan_id ?? null,
      plan_name: row.plan_name,
      duration_months: period.duration_months,
      duration_days: period.cycle_days,
      amount: Number(row.final_amount_label || 0),
      paid_date: period.paid_date,
      previous_start_date: formatDateOnly(row.start_date),
      previous_end_date: period.previous_end_date,
      next_start_date: period.next_start_date,
      next_end_date: period.next_end_date,
    });

    setSelectedSub(null);
    if (typeof onNavigate === 'function') {
      onNavigate('member-register');
    }
    if (typeof window !== 'undefined') {
      window.location.hash = '#/member-register';
    }
  }

  function goToPlanSwitchFlow(row) {
    if (!row) return;

    if (row.has_partial_payment || Number(row.remaining_amount || 0) > 0) {
      setNotice(
        `Subscription ${row.subscription_code} (${row.member_name}) တွင် ကျန်ငွေရှိနေသေး၍ Plan Change ထပ်လုပ်၍ မရပါ။ Payments တွင် Settle အရင်ပြုလုပ်ပါ။`
      );
      return;
    }

    if (row.status !== 'cancel') {
      setNotice(
        `Subscription #${row.subscription_id} ကို အရင် "cancel" လုပ်ပြီးမှ Plan Change လုပ်နိုင်ပါမည်။`
      );
      return;
    }

    if (row.already_switched_plan || row.can_change_plan === false) {
      setNotice(
        `Subscription #${row.subscription_id} ကို Plan Change လုပ်ပြီးသားဖြစ်၍ ထပ်မံ Change Plan လုပ်ရန် မလိုအပ်ပါ။`
      );
      return;
    }

    try {
      sessionStorage.setItem(
        'planSwitchContext',
        JSON.stringify({
          mode: 'plan_switch',
          switch_from_subscription_id: row.subscription_id,
          member_id: row.member_id,
          member_code: row.member_code,
          full_name: row.member_name,
          phone: row.member_phone,
          registration_fee: 0,
          skip_member_form: true,
        })
      );
      sessionStorage.setItem('member_register_step', 'summary');
      sessionStorage.removeItem('selectedPlanId');
    } catch {
      // ignore storage error
    }

    setSelectedSub(null);
    if (typeof onNavigate === 'function') {
      onNavigate('plans');
    }
    if (typeof window !== 'undefined') {
      window.location.hash = '#/plans';
    }
  }

  function goToMemberPage(row) {
    const key = String(
      (row?.member_code && row.member_code !== '—' ? row.member_code : '') ||
        (row?.member_name && row.member_name !== '—' ? row.member_name : '') ||
        ''
    ).trim();
    setSelectedSub(null);
    window.location.hash = key
      ? `#/members?q=${encodeURIComponent(key)}`
      : '#/members';
  }

  function goToPaymentsPage(row) {
    const key = String(
      row?.open_balance_receipt_no ||
        row?.partial_receipt_no ||
        row?.last_receipt_no ||
        row?.subscription_code ||
        row?.subscription_id ||
        (row?.member_name && row.member_name !== '—' ? row.member_name : '') ||
        ''
    ).trim();
    try {
      if (typeof window !== 'undefined' && window.sessionStorage && key) {
        window.sessionStorage.setItem('payments_preset_query', key);
      }
    } catch {
      // ignore storage error
    }
    setSelectedSub(null);
    window.location.hash = key
      ? `#/payments?q=${encodeURIComponent(key)}`
      : '#/payments';
  }

  return (
    <section className="subp-page">
      <div className="page-heading">
        <div>
          <h2>Subscriptions</h2>
          <p className="muted">
            Manual &amp; Stripe auto-billing UI ({subscriptions.length} total)
            {loadingSync ? ' · Syncing…' : ''}
          </p>
        </div>
      </div>

      <div
        className="subp-mode-bar"
        role="tablist"
        aria-label="Billing mode filter"
      >
        <button
          type="button"
          role="tab"
          aria-selected={billingMode === 'all'}
          className={`subp-mode-btn ${billingMode === 'all' ? 'is-active' : ''}`}
          onClick={() => {
            setBillingMode('all');
            setPage(1);
          }}
        >
          All ({enrichedRows.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={billingMode === 'manual'}
          className={`subp-mode-btn ${
            billingMode === 'manual' ? 'is-active' : ''
          }`}
          onClick={() => {
            setBillingMode('manual');
            setPage(1);
          }}
        >
          Manual (
          {enrichedRows.filter((r) => r.billing_provider === 'manual').length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={billingMode === 'auto'}
          className={`subp-mode-btn ${billingMode === 'auto' ? 'is-active' : ''}`}
          onClick={() => {
            setBillingMode('auto');
            setPage(1);
          }}
        >
          Auto / Stripe (
          {enrichedRows.filter((r) => r.billing_provider === 'stripe').length})
        </button>
      </div>

      {alertRows.length > 0 && (
        <div className="subp-alert-banner" role="alert">
          <strong>Receptionist Notifications ({alertRows.length})</strong>
          <ul className="subp-alert-list">
            {alertRows.map((item) => (
              <li key={item.subscription_id}>
                {item.is_stripe_payment_issue
                  ? `Stripe Auto Notification — ${item.member_name} (${item.member_code}) · Sub ${item.subscription_code} status ကို Stripe ဘက်မှ inactive ပြောင်းထားပါသည်။`
                  : `Manual Plan သက်တမ်းကုန်ခါနီး (${item.days_left} ရက်လို) — ${item.member_name} (${item.member_code}) · Sub ${item.subscription_code} (${item.end_date_label})။ ငွေမပေးမချင်း End Date အနီရောင်ပြထားပါသည်။`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {notice && (
        <div className="subp-notice" role="status">
          {notice}
        </div>
      )}

      <div className="table-toolbar">
        <div className="search-box">
          <Icon name="search" size={18} />
          <input
            aria-label="Search subscriptions"
            placeholder="Search member, code, plan, start or expiry date…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <select
          aria-label="Filter subscription status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="All">All Status</option>
          <option value="active">active</option>
          <option value="inactive">inactive</option>
          <option value="cancel">cancel</option>
          <option value="switched">switched</option>
        </select>

        <span className="muted">{filteredRows.length} records</span>
      </div>

      <SubscriptionTable
        rows={visibleRows}
        today={today}
        totalCount={filteredRows.length}
        page={safePage}
        totalPages={totalPages}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        onSelectStatus={handleSelectStatus}
        onUpdateManual={handleUpdateManualPayment}
        onSelectDetail={setSelectedSub}
        onChangePlan={goToPlanSwitchFlow}
        onOpenMember={goToMemberPage}
        onOpenPayments={goToPaymentsPage}
      />

      <SubscriptionDetailModal
        subscription={selectedSub}
        today={today}
        onClose={() => setSelectedSub(null)}
        onUpdateManual={handleUpdateManualPayment}
        onChangePlan={goToPlanSwitchFlow}
        onOpenMember={goToMemberPage}
        onOpenPayments={goToPaymentsPage}
      />
    </section>
  );
}