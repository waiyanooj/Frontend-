import { useMemo, useState } from 'react';
import Icon from '../../../components/ui/Icon';
import Badge from '../../../components/ui/Badge';
import MemberFilterBar from '../components/MemberFilterBar';
import {
  toEnglishDigits,
  normalizePhoneSearch,
  formatJoinedDate,
  getTodayIso,
  getDaysRemaining,
} from '../utils/memberHelpers';
import { getMemberId, useMemberRecords } from '../hooks/useMemberRecords';
import './MemberListPage.css';

const PAGE_SIZE = 8;

export default function MemberListPage() {
  const {
    isAdmin,
    hasAccess,
    loadingSync,
    syncError,
    actionNotice,
    syncFromBackend,
    plans,
    promotions,
    enrichedMembers,
    toggleActiveInactive,
    adminBlockToggle,
  } = useMemberRecords();

  const todayIso = useMemo(() => getTodayIso(), []);
  const [query, setQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [dateMode, setDateMode] = useState('all'); // 'all' | 'today' | 'custom'
  const [planFilter, setPlanFilter] = useState('All');
  const [promoFilter, setPromoFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);

  const planOptions = useMemo(() => {
    const set = new Set();
    plans.forEach((p) => {
      if (p?.name) set.add(String(p.name));
    });
    enrichedMembers.forEach((m) => {
      if (m.plan_name && m.plan_name !== '—') set.add(String(m.plan_name));
    });
    return Array.from(set);
  }, [plans, enrichedMembers]);

  const promoOptions = useMemo(() => {
    const set = new Set();
    promotions.forEach((pr) => {
      if (pr?.code) set.add(String(pr.code));
    });
    enrichedMembers.forEach((m) => {
      if (m.promo_code_resolved) set.add(String(m.promo_code_resolved));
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
      if (activeDateTarget && m.joined_on !== activeDateTarget) return false;
      if (planFilter !== 'All' && String(m.plan_name || '') !== planFilter) {
        return false;
      }
      if (
        promoFilter !== 'All' &&
        String(m.promo_code_resolved || '').toLowerCase() !==
          promoFilter.toLowerCase()
      ) {
        return false;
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

      if (
        textFields.some((val) => val.includes(qEng)) ||
        textFields.some((val) => val.includes(qRaw))
      ) {
        return true;
      }

      if (qDigits) {
        const allPhones = [m.phone, ...m.previous_phones]
          .filter(Boolean)
          .map((ph) => normalizePhoneSearch(ph));
        if (allPhones.some((ph) => ph.includes(qDigits))) return true;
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

  function handleResetFilters() {
    setQuery('');
    setSelectedDate('');
    setDateMode('all');
    setPlanFilter('All');
    setPromoFilter('All');
    setStatusFilter('All');
    setPage(1);
    syncFromBackend();
  }

  function goToProfile(row, openEdit = false) {
    const key = encodeURIComponent(String(row.member_code || getMemberId(row)));
    window.location.hash = openEdit
      ? `#/members/${key}?edit=1`
      : `#/members/${key}`;
  }

  function goToSubscriptionById(subId) {
    if (!subId) return;
    window.location.hash = `#/subscriptions?q=${encodeURIComponent(subId)}`;
  }

  function goToPromotionCard(promoCode) {
    if (!promoCode) return;
    try {
      sessionStorage.setItem('promotions_preset_code', String(promoCode).trim());
    } catch {
      // ignore storage error
    }
    window.location.hash = '#/promotions';
  }

  const dateSummaryLabel =
    dateMode === 'today'
      ? `Today (${todayIso})`
      : dateMode === 'custom' && selectedDate
        ? selectedDate
        : 'All Dates';
  const dateInputValue =
    dateMode === 'today' ? todayIso : dateMode === 'custom' ? selectedDate : '';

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
          onSelectToday={() => {
            setDateMode('today');
            setSelectedDate(todayIso);
            setPage(1);
          }}
          onSelectAllDates={() => {
            setDateMode('all');
            setSelectedDate('');
            setPage(1);
          }}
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
          <table className="mlp-table mlp-table-5col">
            <thead>
              <tr>
                <th className="mlp-col-5-member">Member</th>
                <th className="mlp-col-5-plan-promo">Plan &amp; Promotion</th>
                <th className="mlp-col-5-sub">Subscription</th>
                <th className="mlp-col-5-status">Status</th>
                <th className="mlp-col-5-profile">Action</th>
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
                    <td>
                      <div className="mlp-member-stack">
                        <span className="mlp-code-text" title={memberCodeLabel}>
                          {memberCodeLabel}
                        </span>
                        <strong className="mlp-member-name">
                          {row.full_name || '—'}
                        </strong>
                        <span className="mlp-sub-text">
                          {row.phone || '—'}
                        </span>
                      </div>
                    </td>

                    <td>
                      <div className="mlp-stack-cell">
                        <span className="mlp-plan-cell">
                          {row.plan_name && row.plan_name !== '—'
                            ? row.plan_name
                            : '—'}
                        </span>
                        {row.promo_code_resolved ? (
                          <button
                            type="button"
                            className="mlp-promo-pill"
                            onClick={() =>
                              goToPromotionCard(row.promo_code_resolved)
                            }
                          >
                            <span>{row.promo_code_resolved}</span>
                            <span className="mlp-link-arrow">↗</span>
                          </button>
                        ) : (
                          <span className="mlp-sub-text">No promo</span>
                        )}
                      </div>
                    </td>

                    <td>
                      <div className="mlp-sub-cell">
                        {row.subscription_id ? (
                          <button
                            type="button"
                            className="mlp-sub-link"
                            onClick={() =>
                              goToSubscriptionById(row.subscription_id)
                            }
                          >
                            <span>
                              {row.subscription_code || row.subscription_id}
                            </span>
                            <span className="mlp-link-arrow">↗</span>
                          </button>
                        ) : (
                          <span className="mlp-sub-text">—</span>
                        )}
                        {row.expiry_date ? (
                          <span className="mlp-sub-text mlp-mono">
                            End {formatJoinedDate(row.expiry_date)}
                            {typeof daysLeft === 'number'
                              ? daysLeft < 0
                                ? ' · Expired'
                                : ` · ${daysLeft}d left`
                              : ''}
                          </span>
                        ) : (
                          <span className="mlp-sub-text">No subscription</span>
                        )}
                      </div>
                    </td>

                    <td>
                      <div className="mlp-status-stack">
                        <Badge>{row.status || 'active'}</Badge>
                        <div className="mlp-status-actions">
                          {!isBlocked && (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isActive}
                              className={`mlp-switch ${
                                isActive ? 'is-on' : 'is-off'
                              }`}
                              onClick={() => toggleActiveInactive(row)}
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
                              className="mlp-block-btn"
                              onClick={() => adminBlockToggle(row)}
                            >
                              {isBlocked ? 'Unblock' : 'Block'}
                            </button>
                          )}
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="mlp-actions-inline">
                        <button
                          type="button"
                          className="button primary mlp-mini-btn"
                          onClick={() => goToProfile(row, false)}
                        >
                          Profile ({row.payment_count}x)
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!visibleRows.length && (
            <div className="empty-state">
              <Icon name="search" size={32} />
              <h3>No matching members</h3>
              <p>Try another search or filter option.</p>
            </div>
          )}
        </div>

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
    </section>
  );
}