import { useAuth } from '../../auth/hooks/useAuth';
import { canUpdate } from '../../../config/permissions';
import { loadAllMembers } from '../../members/api/membersApi';
import { useEffect, useMemo, useState } from 'react';
import { useData } from '../../../lib/useData';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import Icon from '../../../components/ui/Icon';
import SubscriptionTable from '../components/SubscriptionTable';
import SubscriptionDetailModal from '../components/SubscriptionDetailModal';
import {
  buildSubscriptionPaymentSummary,
  computeNextSubscriptionPeriod,
  formatDateOnly,
  getDaysRemaining,
  getTodayISO,
  isStripeBilling,
  normalizeSubscriptionStatus,
  resolveEndDateIso,
  savePendingSubscriptionUpdate,
  toEnglishDigits,
  updateSubscriptionStatusViaApi,
} from '../api/subscriptionsApi';
import './SubscriptionListPage.css';

const PAGE_SIZE = 5;
const EXPIRY_REMINDER_DAYS = 5;
const ALLOWED_STATUSES = ['active', 'inactive', 'cancel'];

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

export default function SubscriptionListPage({ onNavigate }) {
  const { save } = useData();
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();
  const canManage = canUpdate(user?.role, 'subscriptions');
  const canChangeStatus = role === 'receptionist' && canManage;
  const canRenew = role === 'receptionist' && canManage;
  const [payments, setPayments] = useState([]);
  const today = useMemo(() => getTodayISO(), []);

  const [subscriptions, setSubscriptions] = useState([]);
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loadState, setLoadState] = useState('loading');

  useEffect(() => {
    if (loadState !== 'loading') return;

    const controller = new AbortController();
    const { signal } = controller;

    async function loadSubscriptions() {
      try {
        const [subRes, memRes, planRes, payRes] = await Promise.all([
          authenticatedApiRequest('get', '/subscriptions', { signal }),
          loadAllMembers({ signal }),
          authenticatedApiRequest('get', '/plans', { signal }),
          authenticatedApiRequest('get', '/payments', { signal }),
        ]);
        if (signal.aborted) return;

        const subList = Array.isArray(subRes) ? subRes : subRes?.data ?? subRes?.subscriptions;
        const memberList = Array.isArray(memRes) ? memRes : memRes?.data ?? memRes?.members;
        const planList = Array.isArray(planRes) ? planRes : planRes?.data ?? planRes?.plans;
        if (!Array.isArray(subList)) throw new Error('Invalid subscriptions response.');

        const paymentList = Array.isArray(payRes) ? payRes : payRes?.data ?? payRes?.payments;
        if (!Array.isArray(paymentList)) throw new Error('Invalid payments response.');
        setPayments(paymentList);
        setSubscriptions(subList);
        setMembers(Array.isArray(memberList) ? memberList : []);
        setPlans(Array.isArray(planList) ? planList : []);
        setLoadState('ready');
      } catch {
        if (!signal.aborted) setLoadState('error');
      }
    }

    loadSubscriptions();
    return () => controller.abort();
  }, [loadState]);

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
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (loadState !== 'ready' || !query.trim()) return;
    const searched = query.trim().toLowerCase();
    const matchingSubscription = subscriptions.find((subscription) =>
      String(subscription.subscription_id ?? subscription.id ?? '') === query.trim() ||
      String(subscription.subscription_code || '').toLowerCase() === searched
    );
    const canonicalCode = String(matchingSubscription?.subscription_code || '').trim();
    if (!canonicalCode || canonicalCode.toLowerCase() === searched) return;

    setQuery(canonicalCode);
    setPage(1);
    if (typeof window !== 'undefined') {
      window.location.hash = `#/subscriptions?q=${encodeURIComponent(canonicalCode)}`;
    }
  }, [loadState, query, subscriptions]);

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

      const summary = buildSubscriptionPaymentSummary(payments, sub);
      const balance = Math.max(summary.remaining_amount, Number(sub.remaining_amount ?? sub.balance_due) || 0);
      return {
        ...sub,
        ...summary,
        remaining_amount: balance,
        has_partial_payment: balance > 0,
        is_switched: String(sub.status || '').toLowerCase() === 'switched',
        id: sub.id ?? subId,
        subscription_id: subId,
        subscription_code: sub.subscription_code || '',
        member_id: member?.member_id ?? member?.id ?? sub.member_id ?? null,
        member_name: member?.full_name || sub.member_name || '—',
        member_code:
          member?.member_code ||
          sub.member_code ||
          (sub.member_id ? `MEM-${sub.member_id}` : '—'),
        member_phone: member?.phone || sub.phone || '—',
        plan_name:
          sub.plan_name_snapshot || plan?.name || sub.plan_name || '—',
        plan_tier:
          sub.plan_tier_snapshot || sub.plan_tier || plan?.tier || '',
        duration_months: durationMonths,
        billing_provider: isStripe ? 'stripe' : 'manual',
        end_date: resolvedEndIso,
        start_date_label: formatDateOnly(sub.start_date),
        end_date_label: formatDateOnly(resolvedEndIso),
        last_payment_date_label: formatDateOnly(
          sub.last_paid_date ||
          summary.payment_history[0]?.paid_at ||
          summary.payment_history[0]?.created_at
        ),
        final_amount_label: finalAmount,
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
    const openPlanSwitchPaymentMembers = new Set();
    (Array.isArray(payments) ? payments : []).forEach((payment) => {
      const isPlanSwitchPayment = Boolean(
        payment?.is_plan_switch ||
        payment?.isPlanSwitch ||
        /plan\s*switch/i.test(String(payment?.item_name ?? payment?.item_name_snapshot ?? ''))
      );
      const remaining = Number(payment?.remaining_amount ?? payment?.balance_due ?? 0);
      if (!isPlanSwitchPayment || !(remaining > 0)) return;
      const memberId = payment?.member_id ?? payment?.member?.member_id ?? payment?.member?.id;
      const memberCode = payment?.member_code ?? payment?.member?.member_code;
      if (memberId != null && String(memberId).trim()) {
        openPlanSwitchPaymentMembers.add(`id:${String(memberId).trim()}`);
      }
      if (memberCode && String(memberCode).trim()) {
        openPlanSwitchPaymentMembers.add(`code:${String(memberCode).trim()}`);
      }
    });

    baseRows.forEach((r) => {
      const switchedFrom =
        r.switched_from_subscription_id ?? r.switch_from_subscription_id ?? null;
      if (switchedFrom != null && String(switchedFrom).trim() !== '') {
        switchedFromSubIds.add(String(switchedFrom).trim());
      }
    });

    return baseRows.map((r) => {
      const hasTargetSwitchId = Boolean(
        r.switched_to_subscription_id &&
          String(r.switched_to_subscription_id).trim() !== ''
      );
      const alreadySwitchedToNewSub =
        hasTargetSwitchId || switchedFromSubIds.has(String(r.subscription_id));
      const switchedToSubscription = hasTargetSwitchId
        ? baseRows.find((other) =>
            String(other.subscription_id) === String(r.switched_to_subscription_id)
          )
        : null;
      const hasPendingSwitch = baseRows.some((other) =>
        other !== r && other.has_partial_payment && r.member_id != null &&
        String(other.member_id) === String(r.member_id) &&
        Number(other.subscription_id) > Number(r.subscription_id)
      );
      const hasPendingSwitchPayment =
        (r.member_id != null && openPlanSwitchPaymentMembers.has(`id:${String(r.member_id).trim()}`)) ||
        (r.member_code && openPlanSwitchPaymentMembers.has(`code:${String(r.member_code).trim()}`));
      const canChangePlan = r.status === 'cancel' && !alreadySwitchedToNewSub &&
        !r.is_switched && !r.has_partial_payment && !hasPendingSwitch && !hasPendingSwitchPayment;

      return {
        ...r,
        switched_to_subscription_code:
          switchedToSubscription?.subscription_code || r.switched_to_subscription_code || '',
        already_switched_plan: alreadySwitchedToNewSub,
        has_pending_plan_change: hasPendingSwitchPayment || hasPendingSwitch || r.has_partial_payment,
        can_change_plan: canChangePlan,
      };
    });
  }, [subscriptions, memberMap, planMap, payments]);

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
      const rowStatus = row.is_switched ? 'switched' : row.status;
      const matchesStatus =
        statusFilter === 'All' || rowStatus === statusFilter.toLowerCase();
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
        ...row.receipts,
        row.stripe_subscription_id,
        row.stripe_customer_id,
        row.billing_provider,
        row.start_date_label,
        row.end_date_label,
        row.status,
      ]
        .filter(Boolean)
        .some((val) => {
          const norm = toEnglishDigits(String(val).toLowerCase());
          return norm.includes(qEng) || String(val).toLowerCase().includes(qRaw);
        });
    });
  }, [modeScopedRows, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(
    () => filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRows, safePage]
  );

  function persistSubscription(updatedRow) {
    if (typeof save === 'function') {
      save('subscriptions', updatedRow);
    }
    setSubscriptions((prev) =>
      prev.map((item) =>
        String(item.subscription_id ?? item.id) === String(updatedRow.subscription_id)
          ? { ...item, ...updatedRow }
          : item
      )
    );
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
    if (!canChangeStatus || row.is_switched) return;
    if (row.status === 'cancel') {
      setNotice(
        `Subscription #${row.subscription_id} သည် "cancel" ဖြစ်ပြီးသားဖြစ်၍ status ပြန်ပြောင်း၍ မရပါ။`
      );
      return;
    }
    if (!ALLOWED_STATUSES.includes(nextStatus)) return;

    try {
      const serverSubscription = await updateSubscriptionStatusViaApi(row.subscription_id, nextStatus);
      persistSubscription({ ...row, ...serverSubscription });
      setNotice(`Subscription #${row.subscription_id} status updated to "${nextStatus}".`);
    } catch (error) {
      setNotice(error?.message || 'Unable to update subscription status.');
    }
  }

  function handleUpdateManualPayment(row) {
    if (!canRenew || !row || row.billing_provider === 'stripe' || row.status === 'cancel') return;
    if (row.has_partial_payment) {
      setNotice('Settle the open payment before renewing this subscription.');
      return;
    }

    const period = computeNextSubscriptionPeriod(row, today);
    savePendingSubscriptionUpdate({
      mode: 'subscription_update',
      subscription_id: row.subscription_id,
      subscription_code: row.subscription_code,
      member_id: row.member_id,
      member_code: row.member_code,
      member_name: row.member_name,
      member_phone: row.member_phone,
      plan_id: row.plan_id ?? null,
      plan_name: row.plan_name,
      duration_months: period.duration_months,
      amount: Number(row.final_amount_label || 0),
      paid_date: period.paid_date,
      previous_start_date: formatDateOnly(row.start_date),
      duration_days: period.cycle_days,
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

  function goToNewPlanSwitch(row) {
    if (
      !canManage ||
      row?.has_partial_payment ||
      row?.has_pending_plan_change ||
      row?.can_change_plan === false ||
      row?.is_switched
    ) return;
    if (!row || row.status !== 'cancel') {
      setNotice(
        `Subscription #${row?.subscription_id ?? ''} ကို အရင် "cancel" လုပ်ပြီးမှ Plan Change လုပ်နိုင်ပါမည်။`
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
          switch_from_subscription_id: row.subscription_id,
          member_id: row.member_id,
          member_code: row.member_code,
          full_name: row.member_name,
          phone: row.member_phone,
          create_new_member: false,
          pro_rata_refund: false,
        })
      );
      sessionStorage.removeItem('selectedPlanId');
    } catch {
      // ignore storage error
    }
    setSelectedSub(null);
    window.location.hash = '#/member-register';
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
      row?.latest_receipt_no ||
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

  const manualCount = enrichedRows.filter((row) => row.billing_provider === 'manual').length;
  const billingModes = [
    { value: 'all', label: 'All', count: enrichedRows.length },
    { value: 'manual', label: 'Manual', count: manualCount },
    { value: 'auto', label: 'Auto-Recurring', count: enrichedRows.length - manualCount },
  ];
  const hasActiveFilters = Boolean(
    query.trim() || statusFilter !== 'All' || billingMode !== 'all'
  );

  return (
    <section className="subp-page">
      <div className="page-heading">
        <div>
          <h1>Subscriptions</h1>
          <p className="muted">
            Manual &amp; Stripe billing{loadState === 'ready' && ` · ${subscriptions.length} total`}
          </p>
        </div>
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

      <section className="panel subp-panel" aria-busy={loadState === 'loading'}>
        {loadState === 'loading' ? (
          <div className="empty-state" role="status">Loading subscriptions…</div>
        ) : loadState === 'error' ? (
          <div className="empty-state" role="alert">
            <h3>Could not load subscriptions</h3>
            <button type="button" className="text-button" onClick={() => setLoadState('loading')}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <div className="table-toolbar subp-toolbar table-filter-bar">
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
                aria-label="Filter billing type"
                value={billingMode}
                onChange={(event) => {
                  setBillingMode(event.target.value);
                  setPage(1);
                }}
              >
                {billingModes.map(({ value, label, count }) => (
                  <option key={value} value={value}>{label} ({count})</option>
                ))}
              </select>

              <select
                aria-label="Filter subscription status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="All">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="cancel">cancel</option>
                <option value="switched">switched</option>
              </select>

              <button
                type="button"
                className={`dp-filter-reset-btn ${hasActiveFilters ? 'is-dirty' : ''}`}
                onClick={() => { setQuery(''); setStatusFilter('All'); setBillingMode('all'); setPage(1); }}
                title="Reset all subscription filters"
                aria-label="Reset all subscription filters"
              >
                <span className="dp-reset-icon" aria-hidden="true">↻</span>
                <span>Reset</span>
              </button>

            </div>

            <SubscriptionTable
              rows={visibleRows}
              hasSubscriptions={subscriptions.length > 0}
              today={today}
              totalCount={filteredRows.length}
              page={safePage}
              totalPages={totalPages}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
              onSelectStatus={canChangeStatus ? handleSelectStatus : undefined}
              onUpdateManual={canRenew ? handleUpdateManualPayment : undefined}
              onSelectDetail={setSelectedSub}
              onChangePlan={role === 'receptionist' && canManage ? goToNewPlanSwitch : undefined}
              onOpenMember={goToMemberPage}
              onOpenPayments={goToPaymentsPage}
            />
          </>
        )}
      </section>

      <SubscriptionDetailModal
        subscription={selectedSub}
        onClose={() => setSelectedSub(null)}
        onOpenPayments={goToPaymentsPage}
      />
    </section>
  );
}
