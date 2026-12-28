import EmptyState from '../../../components/common/EmptyState';
import { useEffect, useMemo, useState } from 'react';
import { useData } from '../../../lib/useData';
import { useAuth } from '../../auth/hooks/useAuth';
import { loadMemberDirectory, saveDirectoryMember } from '../api/membersApi';
import ExportButton from '../../../components/common/ExportButton';
import Icon from '../../../components/ui/Icon';
import Badge from '../../../components/ui/Badge';
import MemberFilterBar from '../components/MemberFilterBar';
import MemberHistoryModal from '../components/MemberHistoryModal';
import MemberEditModal from '../components/MemberEditModal';
import MemberCardModal from '../components/MemberCardModal';
import {
  toEnglishDigits,
  normalizePhoneSearch,
  getInitials,
  formatJoinedDate,
  getTodayIso,
  getDaysRemaining,
} from '../utils/memberHelpers';
import './MemberListPage.css';

const PAGE_SIZE = 8;
const ALLOWED_ROLES = ['admin', 'receptionist'];
function getMemberId(m) {
  return m?.member_id ?? m?.memberId ?? m?.id ?? '';
}

function getSubId(s) {
  return s?.subscription_id ?? s?.subscriptionId ?? s?.id ?? '';
}

function getPlanId(p) {
  return p?.plan_id ?? p?.planId ?? p?.id ?? '';
}

export default function MemberListPage({ onNavigate }) {
  const { save } = useData();
  const { user, withAccessToken } = useAuth();

  const roleLower = String(user?.role || '').toLowerCase();
  const isAdmin = roleLower === 'admin';
  const isReceptionist = roleLower === 'receptionist';
  const hasAccess = ALLOWED_ROLES.includes(roleLower);

  const [members, setApiMembers] = useState([]);
  const [subscriptions, setApiSubscriptions] = useState([]);
  const [payments, setApiPayments] = useState([]);
  const [plans, setApiPlans] = useState([]);
  const [promotions, setApiPromotions] = useState([]);
  const [loadingSync, setLoadingSync] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const todayIso = useMemo(() => getTodayIso(), []);

  const [query, setQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [dateMode, setDateMode] = useState('all'); // 'all' | 'today' | 'custom'
  const [planFilter, setPlanFilter] = useState('All');
  const [promoFilter, setPromoFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [selectedMember, setSelectedMember] = useState(null);
  const [historyMember, setHistoryMember] = useState(null);
  const [editingMember, setEditingMember] = useState(null);
  const [actionNotice, setActionNotice] = useState('');

  useEffect(() => {
    if (!hasAccess) return;
    const controller = new AbortController();
    const { signal } = controller;
    loadMemberDirectory({ withAccessToken, signal }).then(({ lists, errors }) => {
      const [members, subscriptions, payments, plans, promotions] = lists;
      if (signal.aborted) return;
      if (Array.isArray(members)) {
        setApiMembers(members.map((member) => ({
          ...member,
          member_id: getMemberId(member),
          member_code: member.member_code ?? member.memberCode,
          full_name: member.full_name ?? member.fullName,
          joined_at: member.joined_at ?? member.joinedAt ?? member.createdAt,
        })));
      }
      if (Array.isArray(subscriptions)) setApiSubscriptions(subscriptions);
      if (Array.isArray(payments)) setApiPayments(payments);
      if (Array.isArray(plans)) setApiPlans(plans);
      if (Array.isArray(promotions)) setApiPromotions(promotions);
      setSyncError(errors.join(' · '));
    }).catch((error) => {
      if (!signal.aborted) setSyncError(error.message || 'Could not load records from the server.');
    }).finally(() => {
      if (!signal.aborted) setLoadingSync(false);
    });
    return () => controller.abort();
  }, [hasAccess, withAccessToken, refreshKey]);

  const planMap = useMemo(() => {
    const map = new Map();
    plans.forEach((p) => {
      const pid = getPlanId(p);
      if (pid !== undefined && pid !== null && pid !== '') {
        map.set(String(pid), p);
      }
    });
    return map;
  }, [plans]);

  const promoMap = useMemo(() => {
    const map = new Map();
    promotions.forEach((pr) => {
      const prId = pr?.promotion_id ?? pr?.promotionId ?? pr?.id;
      if (prId !== undefined && prId !== null) {
        map.set(String(prId), pr);
      }
      const code = pr?.code || pr?.promo_code || pr?.promoCode;
      if (code) {
        map.set(String(code).toUpperCase(), pr);
      }
    });
    return map;
  }, [promotions]);

  const subscriptionByMember = useMemo(() => {
    const map = new Map();

    subscriptions.forEach((sub) => {
      const currentEnd = String(sub.end_date || '');
      const plan = planMap.get(String(sub.plan_id ?? sub.planId));
      const subId = getSubId(sub);
      const normalized = {
          ...sub,
          id: subId,
          subscription_id: subId,
          subscription_code:
            sub.subscription_code || sub.subscription_id || sub.id || '',
          plan_name:
            plan?.name ||
            sub.plan_name ||
            sub.planName ||
            sub.plan_name_snapshot ||
            sub.planNameSnapshot ||
            '',
      };
      const keys = [sub.member_id ?? sub.memberId, sub.member_code ?? sub.memberCode]
        .filter((value) => value != null && value !== '')
        .map(String);
      keys.forEach((key) => {
        const existing = map.get(key);
        const prevEnd = String(existing?.end_date || '');
        if (
          !existing ||
          (String(sub.status || '').toLowerCase() === 'active' &&
            String(existing.status || '').toLowerCase() !== 'active') ||
          currentEnd > prevEnd
        ) {
          map.set(key, normalized);
        }
      });
    });

    return map;
  }, [subscriptions, planMap]);

  const paymentsByMember = useMemo(() => {
    const grouped = new Map();

    payments.forEach((p) => {
      const keys = Array.from(
        new Set(
          [p?.member_id ?? p?.memberId, p?.member_code ?? p?.memberCode]
            .filter(Boolean)
            .map((k) => String(k).trim().toLowerCase())
        )
      );
      keys.forEach((k) => {
        const arr = grouped.get(k) || [];
        if (!arr.some((item) => item === p)) {
          arr.push(p);
          grouped.set(k, arr);
        }
      });
    });

    return grouped;
  }, [payments]);

  const enrichedMembers = useMemo(
    () =>
      members.map((m) => {
        const mid = getMemberId(m);
        const sub =
          subscriptionByMember.get(String(mid)) ||
          subscriptionByMember.get(String(m.id || '')) ||
          subscriptionByMember.get(String(m.member_code || '')) ||
          null;
        const memberPayments =
          paymentsByMember.get(String(m.member_code || '').toLowerCase()) ||
          paymentsByMember.get(String(mid || '').toLowerCase()) ||
          [];
        const latestPayment = [...memberPayments].sort((a, b) => {
          const dateA = new Date(a?.paid_at || a?.paid_date || a?.created_at || 0).getTime();
          const dateB = new Date(b?.paid_at || b?.paid_date || b?.created_at || 0).getTime();
          return dateB - dateA;
        })[0] || null;
        const promoCode =
          m.promo_code ||
          m.promoCode ||
          m.promo_code_snapshot ||
          m.promoCodeSnapshot ||
          sub?.promo_code ||
          sub?.promoCode ||
          sub?.promo_code_snapshot ||
          sub?.promoCodeSnapshot ||
          latestPayment?.promo_code ||
          latestPayment?.promoCode ||
          latestPayment?.promo_code_snapshot ||
          latestPayment?.promoCodeSnapshot ||
          promoMap.get(
            String(
              sub?.promotion_id ||
                sub?.promotionId ||
                latestPayment?.promotion_id ||
                latestPayment?.promotionId ||
                m.promotion_id ||
                m.promotionId ||
                ''
            )
          )?.code ||
          '';

        return {
          ...m,
          id: mid,
          member_id: mid,
          joined_on: formatJoinedDate(m.joined_at || m.created_at),
          subscription_id: sub?.subscription_id || sub?.id || null,
          subscription_code: sub?.subscription_code || sub?.subscription_id || sub?.id || null,
          latest_payment_receipt_no:
            latestPayment?.receipt_no || latestPayment?.receiptNo || '',
          plan_name:
            sub?.plan_name ||
            sub?.planName ||
            m.plan_name ||
            m.planName ||
            m.plan_name_snapshot ||
            m.planNameSnapshot ||
            '—',
          expiry_date: sub?.end_date || null,
          subscription_status: sub?.status || null,
          promo_code_resolved: promoCode,
          payment_count: memberPayments.length,
          previous_phones: Array.isArray(m.previous_phones)
            ? m.previous_phones
            : [],
          previous_names: Array.isArray(m.previous_names)
            ? m.previous_names
            : [],
        };
      }),
    [members, subscriptionByMember, paymentsByMember, promoMap]
  );

  const planOptions = useMemo(() => {
    const set = new Set();
    plans.forEach((p) => {
      if (p?.name) set.add(String(p.name));
    });
    enrichedMembers.forEach((m) => {
      if (m.plan_name && m.plan_name !== '—') {
        set.add(String(m.plan_name));
      }
    });
    return Array.from(set);
  }, [plans, enrichedMembers]);

  const promoOptions = useMemo(() => {
    const set = new Set();
    promotions.forEach((pr) => {
      if (pr?.code) set.add(String(pr.code));
    });
    enrichedMembers.forEach((m) => {
      if (m.promo_code_resolved) {
        set.add(String(m.promo_code_resolved));
      }
    });
    return Array.from(set);
  }, [promotions, enrichedMembers]);

  const activeDateTarget =
    dateMode === 'today' ? todayIso : dateMode === 'custom' ? selectedDate : '';

  const filteredRows = useMemo(() => {
    const qRaw = query.trim().toLowerCase();
    const qEng = toEnglishDigits(qRaw);
    const qDigits = normalizePhoneSearch(qRaw);

    return enrichedMembers.filter((m) => {
      const mStatus = String(m.status || 'active').toLowerCase();
      if (statusFilter !== 'All' && mStatus !== statusFilter.toLowerCase()) {
        return false;
      }

      if (activeDateTarget && m.joined_on !== activeDateTarget) {
        return false;
      }

      if (planFilter !== 'All') {
        if (String(m.plan_name || '') !== planFilter) {
          return false;
        }
      }

      if (promoFilter !== 'All') {
        if (
          String(m.promo_code_resolved || '').toLowerCase() !==
          promoFilter.toLowerCase()
        ) {
          return false;
        }
      }

      if (!qRaw) return true;

      const textFields = [
        m.id,
        m.member_id,
        m.subscription_id,
        m.member_code,
        m.full_name,
        m.email,
        m.joined_on,
        m.plan_name,
        m.promo_code_resolved,
        m.expiry_date,
        m.stripe_customer_id,
        m.status,
        ...m.previous_names,
      ]
        .filter(Boolean)
        .map((val) => toEnglishDigits(String(val).toLowerCase()));

      const matchesText =
        textFields.some((val) => val.includes(qEng)) ||
        (qRaw && textFields.some((val) => val.includes(qRaw)));

      if (matchesText) return true;

      if (qDigits) {
        const allPhones = [m.phone, ...m.previous_phones]
          .filter(Boolean)
          .map((ph) => normalizePhoneSearch(ph));
        if (allPhones.some((ph) => ph.includes(qDigits))) {
          return true;
        }
      }

      return false;
    });
  }, [
    enrichedMembers,
    query,
    activeDateTarget,
    planFilter,
    promoFilter,
    statusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(
    () => filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRows, safePage]
  );

  function handleSelectAllDates() {
    setDateMode('all');
    setSelectedDate('');
    setPage(1);
  }

  function handleSelectToday() {
    setDateMode('today');
    setSelectedDate(todayIso);
    setPage(1);
  }

  function handleResetFilters() {
    setQuery('');
    setSelectedDate('');
    setDateMode('all');
    setPlanFilter('All');
    setPromoFilter('All');
    setStatusFilter('All');
    setPage(1);
    setLoadingSync(true);
    setSyncError('');
    setRefreshKey((key) => key + 1);
  }

  function goToRegister() {
    onNavigate('member-register');
  }

  function goToSubscriptionById(subId) {
    if (!subId) return;
    onNavigate(`subscriptions?q=${encodeURIComponent(subId)}`);
  }

  function goToPromotionCard(promoCode) {
    if (!promoCode) return;
    try {
      sessionStorage.setItem(
        'promotions_preset_code',
        String(promoCode).trim()
      );
    } catch {
      // Ignore unavailable session storage; the route still loads promotions.
    }
    onNavigate('promotions');
  }

  function goToPaymentsByMember(row, presetReceiptOrCode = '') {
    const filterKey = String(
      presetReceiptOrCode || row?.member_code || row?.full_name || ''
    ).trim();
    try {
      if (typeof window !== 'undefined' && window.sessionStorage && filterKey) {
        window.sessionStorage.setItem('payments_preset_query', filterKey);
      }
    } catch {
      // ignore storage error
    }
    setHistoryMember(null);
    onNavigate(filterKey ? 'payments?q=' + encodeURIComponent(filterKey) : 'payments');
  }

  async function saveMemberChange(member, statusOnly = false) {
    const id = getMemberId(member);
    if (!id) throw new Error('Member ID is required.');
    await saveDirectoryMember(id, member, { withAccessToken, statusOnly });
    setApiMembers((prev) => prev.map((row) =>
      String(getMemberId(row)) === String(id) ? { ...row, ...member } : row
    ));
    if (!withAccessToken) save('members', member);
    if (getMemberId(selectedMember) === id) setSelectedMember(member);
    if (getMemberId(historyMember) === id) setHistoryMember(member);
  }

  async function handleSaveEditedMember(updated) {
    setActionNotice('');
    try {
      await saveMemberChange(updated);
      setEditingMember(null);
      setActionNotice('Updated ' + (updated.member_code || updated.full_name) + ' successfully.');
    } catch (error) {
      setActionNotice(error.message || 'Could not update member.');
    }
  }

  async function applyMemberStatusUpdate(member, nextStatus, actorLabel) {
    setActionNotice('');
    try {
      await saveMemberChange({
        ...member,
        status: nextStatus,
        updated_by: actorLabel,
        updated_at: new Date().toISOString(),
      }, true);
      setActionNotice(member.full_name + ' status changed to "' + nextStatus + '" by ' + actorLabel + '.');
    } catch (error) {
      setActionNotice(error.message || 'Could not change member status.');
    }
  }

  function handleToggleActiveInactive(member) {
    const current = String(member.status || 'active').toLowerCase();
    if (current === 'blocked') {
      setActionNotice('Blocked member requires Admin action to unblock.');
      return;
    }

    const nextStatus = current === 'active' ? 'inactive' : 'active';
    const actor = user?.role || 'Receptionist';
    applyMemberStatusUpdate(member, nextStatus, actor);
  }

  function handleAdminBlockToggle(member) {
    if (!isAdmin) {
      setActionNotice('Only Admin can block or unblock members.');
      return;
    }

    const current = String(member.status || 'active').toLowerCase();
    const nextStatus = current === 'blocked' ? 'active' : 'blocked';
    applyMemberStatusUpdate(member, nextStatus, user?.role || 'Admin');
  }

  if (!hasAccess) {
    return (
      <section className="mlp-page">
        <div className="panel mlp-restricted">
          <h2>Access Restricted</h2>
          <p className="muted">
            Members list is available only for Admin and Receptionist roles.
          </p>
        </div>
      </section>
    );
  }

  const dateSummaryLabel =
    dateMode === 'today'
      ? `Today (${todayIso})`
      : dateMode === 'custom' && selectedDate
        ? selectedDate
        : 'All Dates';

  const dateInputValue =
    dateMode === 'today'
      ? todayIso
      : dateMode === 'custom'
        ? selectedDate
        : '';

  return (
    <section className="mlp-page">
      <div className="page-heading">
        <div>
          <h2>Members</h2>
          <p className="muted">
            {dateSummaryLabel} · {filteredRows.length} records
            {loadingSync ? ' · Syncing…' : ''}
          </p>
        </div>

        <div className="heading-actions">
          <ExportButton
            name="members"
            title="Members"
            rows={filteredRows.map(({ id, member_code, full_name, phone, email, status }) => ({
              id, member_code, full_name, phone, email, status,
            }))}
          />
          {(isAdmin || isReceptionist) && (
            <button
              type="button"
              className="button primary"
              onClick={goToRegister}
            >
              <Icon name="plus" size={17} />
              New Member
            </button>
          )}
        </div>
      </div>

      {syncError && (
        <div className="alert" role="alert">
          Database records could not be fully loaded: {syncError}
        </div>
      )}

      {actionNotice && (
        <div className="mlp-notice" role="status">
          {actionNotice}
        </div>
      )}

      <section className="panel">
        <MemberFilterBar
          query={query}
          onQueryChange={(val) => {
            setQuery(val);
            setPage(1);
          }}
          dateInputValue={dateInputValue}
          onDateChange={(val) => {
            setSelectedDate(val);
            setDateMode(val ? 'custom' : 'all');
            setPage(1);
          }}
          dateMode={dateMode}
          onSelectToday={handleSelectToday}
          onSelectAllDates={handleSelectAllDates}
          planFilter={planFilter}
          onPlanFilterChange={(val) => {
            setPlanFilter(val);
            setPage(1);
          }}
          planOptions={planOptions}
          promoFilter={promoFilter}
          onPromoFilterChange={(val) => {
            setPromoFilter(val);
            setPage(1);
          }}
          promoOptions={promoOptions}
          statusFilter={statusFilter}
          onStatusFilterChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
          onReset={handleResetFilters}
          totalFilteredCount={filteredRows.length}
        />

        <div className="table-scroll">
          <table className="mlp-table">
            <thead>
              <tr>
                <th className="mlp-col-code">Code</th>
                <th className="mlp-col-joined">Joined Date</th>
                <th className="mlp-col-member">Member</th>
                <th className="mlp-col-sub">Subscription</th>
                <th className="mlp-col-plan">Plan</th>
                <th className="mlp-col-promo">Promotion</th>
                <th className="mlp-col-status">Status</th>
                <th className="mlp-col-pay">Payment</th>
                <th className="mlp-col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const statusLower = String(row.status || 'active').toLowerCase();
                const isActive = statusLower === 'active';
                const isBlocked = statusLower === 'blocked';
                const daysLeft = getDaysRemaining(row.expiry_date);
                const memberCodeLabel = row.member_code || row.id;
                const rowKey = getMemberId(row) || row.member_code;

                return (
                  <tr key={rowKey}>
                    <td className="reference mlp-col-code">
                      <span className="mlp-code-text" title={memberCodeLabel}>
                        {memberCodeLabel}
                      </span>
                    </td>

                    <td className="reference mlp-col-joined">
                      {row.joined_on}
                    </td>

                    <td className="strong-cell mlp-col-member">
                      <span className="person">
                        {row.image ? (
                          <img
                            src={row.image}
                            alt={row.full_name}
                            className="mlp-photo-thumb"
                          />
                        ) : (
                          <span className="avatar">
                            {getInitials(row.full_name)}
                          </span>
                        )}
                        <span className="mlp-member-stack">
                          <strong>
                            {/^[1-9]\d*$/.test(getMemberId(row)) ? (
                              <a className="mlp-profile-link" href={'#/members/' + getMemberId(row)}>
                                {row.full_name || memberCodeLabel}
                              </a>
                            ) : (row.full_name || memberCodeLabel)}
                          </strong>
                          {row.email && (
                            <small className="mlp-sub-text">{row.email}</small>
                          )}
                          <small className="mlp-sub-text">
                            {row.phone || '—'}
                          </small>
                          {row.previous_names.length > 0 && (
                            <small className="mlp-sub-text">
                              Prev: {row.previous_names.join(', ')}
                            </small>
                          )}
                          {row.previous_phones.length > 0 && (
                            <small className="mlp-sub-text">
                              Prev phone: {row.previous_phones.join(', ')}
                            </small>
                          )}
                          <button
                            type="button"
                            className="mlp-history-link"
                            onClick={() => setHistoryMember(row)}
                          >
                            History ({row.payment_count}x) →
                          </button>
                        </span>
                      </span>
                    </td>

                    <td className="mlp-col-sub">
                      <div className="mlp-sub-cell">
                        {row.subscription_id && (
                          <button
                            type="button"
                            className="mlp-sub-link"
                            title={`Open subscription ${row.subscription_id}`}
                            onClick={() =>
                              goToSubscriptionById(row.subscription_id)
                            }
                          >
                            <span>{row.subscription_code || row.subscription_id}</span>
                            <span className="mlp-link-arrow">↗</span>
                          </button>
                        )}
                        {row.expiry_date ? (
                          <small className="mlp-sub-text">
                            End {row.expiry_date}
                            {typeof daysLeft === 'number'
                              ? daysLeft < 0
                                ? ' · Expired'
                                : ` · ${daysLeft}d left`
                              : ''}
                          </small>
                        ) : (
                          <small className="mlp-sub-text">
                            {row.subscription_id ? 'No end date' : 'No subscription'}
                          </small>
                        )}
                      </div>
                    </td>

                    <td className="mlp-col-plan">
                      {row.plan_name && row.plan_name !== '—' ? (
                        <span className="mlp-plan-cell">{row.plan_name}</span>
                      ) : (
                        <span className="mlp-sub-text">No plan</span>
                      )}
                    </td>

                    <td className="mlp-col-promo">
                      {row.promo_code_resolved ? (
                        <button
                          type="button"
                          className="mlp-promo-link"
                          title={`Open promotion ${row.promo_code_resolved}`}
                          onClick={() =>
                            goToPromotionCard(row.promo_code_resolved)
                          }
                        >
                          {row.promo_code_resolved} ↗
                        </button>
                      ) : (
                        <span className="mlp-sub-text">No promotion</span>
                      )}
                    </td>

                    <td className="mlp-col-status">
                      <div className="mlp-status-stack">
                        <Badge>{row.status || 'active'}</Badge>
                        <div className="mlp-status-actions">
                          {!isBlocked && (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isActive}
                              aria-label={`Toggle active or inactive for ${
                                row.full_name || 'member'
                              }`}
                              className={`mlp-switch ${isActive ? 'is-on' : 'is-off'}`}
                              onClick={() => handleToggleActiveInactive(row)}
                            >
                              <span className="mlp-switch-dot" />
                              <span className="mlp-switch-label">
                                {isActive ? 'Active' : 'Inactive'}
                              </span>
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => handleAdminBlockToggle(row)}
                            >
                              {isBlocked ? 'Unblock' : 'Block'}
                            </button>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="mlp-col-pay">
                      <button
                        type="button"
                        className="mlp-pay-pill"
                        title={`View payments for ${row.full_name || memberCodeLabel}`}
                        onClick={() => goToPaymentsByMember(row)}
                      >
                        <span>
                          {row.latest_payment_receipt_no || 'View payments'}
                        </span>
                        <span className="mlp-link-arrow">↗</span>
                      </button>
                    </td>

                    <td className="mlp-col-actions">
                      <div className="mlp-actions-inline">
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => setEditingMember(row)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="text-button"
                          onClick={() => setSelectedMember(row)}
                        >
                          Card
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

        </div>

        {!visibleRows.length && loadingSync && (
          <div className="empty-state" role="status">Loading members...</div>
        )}
        {!visibleRows.length && !loadingSync && !syncError && (
          <EmptyState
            icon={enrichedMembers.length ? 'search' : 'members'}
            title={enrichedMembers.length ? 'No matching members' : 'No members yet'}
            description={enrichedMembers.length
              ? 'Try another search or reset the filters.'
              : 'New members will appear here after registration.'}
          />
        )}

        <div className="table-footer">
          <span>
            {filteredRows.length
              ? `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                  safePage * PAGE_SIZE,
                  filteredRows.length
                )} of ${filteredRows.length} records`
              : '0 records'}
          </span>
          <div>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span>
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <MemberHistoryModal
        member={historyMember}
        payments={payments}
        planMap={planMap}
        promoMap={promoMap}
        onClose={() => setHistoryMember(null)}
        onOpenPayments={goToPaymentsByMember}
      />

      <MemberEditModal
        key={getMemberId(editingMember) || editingMember?.member_code || 'edit-modal'}
        member={editingMember}
        userRole={user?.role}
        onClose={() => setEditingMember(null)}
        onSaveMember={handleSaveEditedMember}
      />

      <MemberCardModal
        key={
          getMemberId(selectedMember) || selectedMember?.member_code || 'card-modal'
        }
        member={selectedMember}
        onClose={() => setSelectedMember(null)}
      />
    </section>
  );
}
