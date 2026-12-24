import { useEffect, useMemo, useState } from 'react';
import Badge from '../../../components/ui/Badge';
import MemberEditModal from '../components/MemberEditModal';
import MemberCardModal from '../components/MemberCardModal';
import { authenticatedFetch } from '../../auth/api/backendAuth';
import {
  formatJoinedDate,
  getDaysRemaining,
  normalizePhoneSearch,
  formatMoneyAmount,
} from '../utils/memberHelpers';
import { getMemberId, useMemberRecords } from '../hooks/useMemberRecords';
import './MemberListPage.css';

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';

function parseMemberRoute() {
  const rawHash = typeof window !== 'undefined' ? window.location.hash || '' : '';
  const cleaned = rawHash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = cleaned.split('?');
  const match = pathPart.match(/^members\/([^/?#]+)/);
  const memberKey = match ? decodeURIComponent(match[1]).trim() : '';
  const params = new URLSearchParams(queryPart);
  return { memberKey, openEdit: params.get('edit') === '1' };
}

function getMemberPhoto(member) {
  return (
    member?.photo_url ||
    member?.photoUrl ||
    member?.avatar_url ||
    member?.avatarUrl ||
    member?.profile_photo ||
    member?.image_url ||
    member?.photo ||
    ''
  );
}

function getCreditBalance(member) {
  const raw =
    member?.credit_balance ??
    member?.creditBalance ??
    member?.credit ??
    member?.plan_credit_balance ??
    0;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

function toIsoDateOnly(value) {
  if (!value) return '';
  const raw = String(value).trim();
  const isoMatch = raw.match(/^\d{4}-\d{2}-\d{2}/);
  if (isoMatch) return isoMatch[0];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

export default function MemberProfilePage({ memberId: propMemberId = '' }) {
  const {
    user,
    isAdmin,
    hasAccess,
    loadingSync,
    actionNotice,
    subscriptions,
    subscriptionsListByMember,
    payments,
    planMap,
    promoMap,
    enrichedMembers,
    saveEditedMember,
    adminBlockToggle,
  } = useMemberRecords();

  const [routeState, setRouteState] = useState(() => parseMemberRoute());
  const [editOpen, setEditOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('history'); // 'history' | 'payments'
  const [editError, setEditError] = useState('');
  const [livePayments, setLivePayments] = useState(null);
  const [liveSubscriptions, setLiveSubscriptions] = useState(null);

  useEffect(() => {
    const syncRoute = () => {
      const next = parseMemberRoute();
      setRouteState(next);
      setEditOpen(next.openEdit);
    };
    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, []);

  const effectiveMemberKey = String(propMemberId || routeState.memberKey || '')
    .trim()
    .toLowerCase();

  useEffect(() => {
    if (!hasAccess) return undefined;
    let cancelled = false;
    setLivePayments(null);
    setLiveSubscriptions(null);
    (async () => {
      try {
        const [paymentResponse, subscriptionResponse] = await Promise.all([
          authenticatedFetch(`${API_BASE}/payments`),
          authenticatedFetch(`${API_BASE}/subscriptions`),
        ]);
        if (paymentResponse.ok) {
          const json = await paymentResponse.json();
          const rows = Array.isArray(json)
            ? json
            : json?.data || json?.payments || [];
          if (!cancelled && Array.isArray(rows)) setLivePayments(rows);
        }
        if (subscriptionResponse.ok) {
          const json = await subscriptionResponse.json();
          const rows = Array.isArray(json)
            ? json
            : json?.data || json?.subscriptions || [];
          if (!cancelled && Array.isArray(rows)) setLiveSubscriptions(rows);
        }
      } catch {
        // Keep the locally available payments if the refresh fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [effectiveMemberKey, hasAccess]);

  const member = useMemo(() => {
    if (!effectiveMemberKey) return null;
    return (
      enrichedMembers.find(
        (m) =>
          String(m.member_code || '').trim().toLowerCase() === effectiveMemberKey ||
          String(getMemberId(m)).trim().toLowerCase() === effectiveMemberKey
      ) || null
    );
  }, [enrichedMembers, effectiveMemberKey]);

  const matchedSubscriptions = useMemo(() => {
    if (!member) return [];
    const keys = [member.member_id, member.id, member.member_code]
      .filter((v) => v != null && String(v).trim() !== '')
      .map((v) => String(v).trim().toLowerCase());

    const merged = new Map();

    keys.forEach((k) => {
      const fromMap = subscriptionsListByMember?.get(k) || [];
      fromMap.forEach((sub, idx) => {
        const subId = sub?.subscription_id ?? sub?.id;
        const key = String(subId ?? `${k}-${idx}`);
        if (!merged.has(key)) merged.set(key, sub);
      });
    });

    const sourceSubscriptions = Array.isArray(liveSubscriptions)
      ? liveSubscriptions
      : subscriptions;
    (Array.isArray(sourceSubscriptions) ? sourceSubscriptions : []).forEach((sub, idx) => {
      const subMemberId = String(sub?.member_id ?? '').trim().toLowerCase();
      const subMemberCode = String(sub?.member_code ?? '').trim().toLowerCase();
      if (
        (subMemberId && keys.includes(subMemberId)) ||
        (subMemberCode && keys.includes(subMemberCode))
      ) {
        const subId = sub?.subscription_id ?? sub?.id;
        const plan = planMap.get(String(sub?.plan_id ?? sub?.planId ?? ''));
        const key = String(subId ?? `raw-${idx}`);
        merged.set(key, {
            ...sub,
            id: subId,
            subscription_id: subId,
            subscription_code: sub?.subscription_code || subId || '',
            plan_name:
              plan?.name ||
              sub?.plan_name ||
              sub?.planName ||
              sub?.plan_name_snapshot ||
              '—',
        });
      }
    });

    return Array.from(merged.values()).sort((a, b) => {
      const dateA = String(a?.start_date || a?.created_at || a?.end_date || '');
      const dateB = String(b?.start_date || b?.created_at || b?.end_date || '');
      return dateB.localeCompare(dateA);
    });
  }, [member, subscriptions, liveSubscriptions, subscriptionsListByMember, planMap]);

  const matchedPayments = useMemo(() => {
    if (!member) return [];
    const sourcePayments = Array.isArray(livePayments) ? livePayments : payments;
    const safePayments = Array.isArray(sourcePayments) ? sourcePayments : [];
    const memberIdLower = String(member.member_id ?? member.id ?? '')
      .trim()
      .toLowerCase();
    const memberCodeLower = String(member.member_code || '')
      .trim()
      .toLowerCase();
    const memberPhoneDigits = normalizePhoneSearch(member.phone || '');

    return safePayments
      .filter((p) => {
        const pMemberId = String(p?.member_id ?? '').trim().toLowerCase();
        const pMemberCode = String(
          p?.member_code || p?.payer_code || ''
        ).trim().toLowerCase();
        const pPhoneDigits = normalizePhoneSearch(
          p?.phone || p?.payer_phone || ''
        );
        if (memberIdLower && pMemberId === memberIdLower) return true;
        if (memberCodeLower && pMemberCode === memberCodeLower) return true;
        if (
          memberPhoneDigits &&
          pPhoneDigits &&
          pPhoneDigits === memberPhoneDigits
        ) {
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        const dateA = String(a?.paid_at || a?.paid_date || a?.created_at || '');
        const dateB = String(b?.paid_at || b?.paid_date || b?.created_at || '');
        return dateB.localeCompare(dateA);
      });
  }, [member, payments, livePayments]);

  if (!hasAccess) {
    return (
      <section className="mlp-page">
        <div className="panel mlp-restricted">
          <h2>Access Restricted</h2>
          <p className="muted">
            Member profile is available only for Admin and Receptionist roles.
          </p>
        </div>
      </section>
    );
  }

  if (!member) {
    return (
      <section className="mlp-page">
        <div className="panel mlp-restricted">
          <h2>{loadingSync ? 'Loading Member Profile…' : 'Member Not Found'}</h2>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              window.location.hash = '#/members';
            }}
          >
            ← Back
          </button>
        </div>
      </section>
    );
  }

  const memberCode = member.member_code || member.member_id || member.id;
  const memberPhoto = getMemberPhoto(member);
  const creditBalance = getCreditBalance(member);
  const joinedIso =
    toIsoDateOnly(member.joined_on || member.joined_at || member.created_at) ||
    '—';
  const expiryIso =
    toIsoDateOnly(
      member.expiry_date || member.end_date || matchedSubscriptions[0]?.end_date
    ) || '—';
  const expiryLabel =
    expiryIso !== '—' ? formatJoinedDate(expiryIso) : '—';
  const daysLeft = getDaysRemaining(
    expiryIso !== '—' ? expiryIso : member.expiry_date
  );
  const statusLower = String(member.status || 'active').toLowerCase();
  const isBlocked = statusLower === 'blocked';

  const currentSubscription =
    matchedSubscriptions.find(
      (sub) =>
        String(sub?.subscription_id ?? sub?.id ?? '') ===
        String(member.subscription_id ?? '')
    ) || matchedSubscriptions[0] || null;
  const currentSubscriptionKeys = new Set(
    [
      currentSubscription?.subscription_id,
      currentSubscription?.id,
      currentSubscription?.subscription_code,
    ]
      .filter((value) => value != null && String(value).trim() !== '')
      .map((value) => String(value))
  );
  const currentSubscriptionPayments = currentSubscriptionKeys.size
    ? matchedPayments.filter(
        (payment) =>
          [payment?.subscription_id, payment?.subscription_code]
            .filter((value) => value != null)
            .some((value) => currentSubscriptionKeys.has(String(value)))
      )
    : [];
  const openPaymentCandidates = currentSubscriptionPayments.length
    ? currentSubscriptionPayments
    : matchedPayments;
  const openCurrentPayments = openPaymentCandidates
    .filter((payment) => {
      const remaining = Number(
        payment?.remaining_amount ??
          payment?.remainingAmount ??
          payment?.balance_due ??
          payment?.due_amount ??
          payment?.unpaid_amount ??
          payment?.pending_amount ??
          0
      );
      const status = String(payment?.status || '').toLowerCase();
      return remaining > 0 || ['partial', 'pending'].includes(status);
    })
    .sort((a, b) => {
      const dateA = String(a?.paid_at || a?.paid_date || a?.created_at || '');
      const dateB = String(b?.paid_at || b?.paid_date || b?.created_at || '');
      return dateB.localeCompare(dateA);
    });
  const latestPayment =
    openCurrentPayments[0] ||
    currentSubscriptionPayments[0] ||
    matchedPayments[0] ||
    null;
  const subscriptionRemaining = Number(
    currentSubscription?.remaining_amount ?? currentSubscription?.balance_due ?? 0
  );
  const paymentRemaining = Number(
    latestPayment?.remaining_amount ??
      latestPayment?.remainingAmount ??
      latestPayment?.balance_due ??
      latestPayment?.due_amount ??
      latestPayment?.unpaid_amount ??
      latestPayment?.pending_amount ??
      0
  );
  const remainingBalance = Math.max(
    0,
    Number.isFinite(subscriptionRemaining) ? subscriptionRemaining : 0,
    Number.isFinite(paymentRemaining) ? paymentRemaining : 0
  );
  const paymentStatusLabel =
    remainingBalance > 0
      ? 'partial'
      : latestPayment?.status || (matchedPayments.length ? 'paid' : '—');

  function goToPayments(receiptOrCode = '') {
    const filterKey = String(
      receiptOrCode || member.member_code || member.full_name || ''
    ).trim();
    try {
      if (filterKey) sessionStorage.setItem('payments_preset_query', filterKey);
    } catch {
      // ignore
    }
    window.location.hash = filterKey
      ? `#/payments?q=${encodeURIComponent(filterKey)}`
      : '#/payments';
  }

  return (
    <section className="mlp-page">
      <div className="page-heading">
        <div>
          <p className="muted mp-breadcrumb">
            <button
              type="button"
              className="text-button mp-inline-link"
              onClick={() => {
                window.location.hash = '#/members';
              }}
            >
              Members
            </button>{' '}
            / {member.full_name || '—'} /{' '}
            <span className="mlp-mono">{memberCode}</span>
          </p>
          <h2>Member profile</h2>
        </div>

        <div className="heading-actions">
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              window.location.hash = '#/members';
            }}
          >
            ← Back
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="mlp-notice" role="status">
          {actionNotice}
        </div>
      )}

      {editError && (
        <div className="mlp-notice" role="alert">
          {editError}
        </div>
      )}

      <div className="mp-top-grid">
        <section className="panel mp-card">
          <div className="mp-card-head">
            <div className="mp-identity-row">
              {memberPhoto ? (
                <img
                  src={memberPhoto}
                  alt={member.full_name || 'Member photo'}
                  className="mp-photo"
                />
              ) : (
                <div className="mp-photo-fallback" aria-hidden="true">
                  {member.initials || '—'}
                </div>
              )}
              <div>
                <h3>{member.full_name || '—'}</h3>
                <div className="mlp-mono muted">{memberCode}</div>
              </div>
            </div>
            <Badge>{member.status || 'active'}</Badge>
          </div>

          <div className="mp-meta-grid">
            <div>
              <span className="muted">Phone</span>
              <strong className="mlp-mono">{member.phone || '—'}</strong>
            </div>
            <div>
              <span className="muted">Email</span>
              <strong>{member.email || '—'}</strong>
            </div>
            <div>
              <span className="muted">Joined on</span>
              <strong className="mlp-mono">{joinedIso}</strong>
            </div>
            <div>
              <span className="muted">Credit balance</span>
              <strong className="mlp-mono">
                {formatMoneyAmount(creditBalance, 'MMK')}
              </strong>
            </div>
          </div>

          <div className="mp-card-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setEditError('');
                setEditOpen(true);
              }}
            >
              Edit member
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => setCardOpen(true)}
            >
              Card
            </button>
            {isAdmin && (
              <button
                type="button"
                className="mlp-block-btn"
                onClick={() => adminBlockToggle(member)}
              >
                {isBlocked ? 'Unblock' : 'Block'}
              </button>
            )}
          </div>
        </section>

        <section className="panel mp-card">
          <div className="mp-card-head">
            <div>
              <h3>Current membership</h3>
              <div className="strong-cell">{member.plan_name || '—'}</div>
              <p className="muted mlp-mono">
                {joinedIso} – {expiryLabel}
                {typeof daysLeft === 'number'
                  ? daysLeft < 0
                    ? ' · Expired'
                    : ` · ${daysLeft}d left`
                  : ''}
              </p>
            </div>
            {member.subscription_id && (
              <button
                type="button"
                className="mlp-sub-link"
                onClick={() => {
                  window.location.hash = `#/subscriptions?q=${encodeURIComponent(
                    member.subscription_id
                  )}`;
                }}
              >
                <span>{member.subscription_code || member.subscription_id}</span>
                <span className="mlp-link-arrow">↗</span>
              </button>
            )}
          </div>

          <dl className="detail-list mp-compact-dl">
            <div>
              <dt>Subscription status</dt>
              <dd>
                <Badge>
                  {currentSubscription?.status || member.subscription_status || 'active'}
                </Badge>
              </dd>
            </div>
            <div>
              <dt>Payment status</dt>
              <dd>
                <Badge>{paymentStatusLabel}</Badge>
              </dd>
            </div>
            <div>
              <dt>
                {openCurrentPayments.length > 0
                  ? 'Remaining balance (update pending)'
                  : 'Remaining balance'}
              </dt>
              <dd className="mlp-mono">
                {formatMoneyAmount(remainingBalance, 'MMK')}
              </dd>
            </div>
          </dl>

          <div className="mp-card-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => {
                window.location.hash = `#/subscriptions?q=${encodeURIComponent(
                  member.member_code || memberCode
                )}`;
              }}
            >
              Renew membership
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => goToPayments()}
            >
              Open payments
            </button>
          </div>
        </section>
      </div>

      <div className="mp-tabs">
        <button
          type="button"
          className={`mp-tab ${activeTab === 'history' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          Subscriptions ({matchedSubscriptions.length})
        </button>
        <button
          type="button"
          className={`mp-tab ${activeTab === 'payments' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('payments')}
        >
          Payments ({matchedPayments.length})
        </button>
      </div>

      <section className="panel mp-history-panel">
        <div className="panel-heading">
          <div>
            <h2>
              {activeTab === 'history'
                ? 'Subscription history'
                : 'Payment records'}
            </h2>
            <p className="muted">
              {activeTab === 'history'
                ? `${matchedSubscriptions.length} subscriptions (including cancelled/expired)`
                : `${matchedPayments.length} payments`}
              {member.promo_code_resolved
                ? ` · Promo: ${member.promo_code_resolved}`
                : ''}
            </p>
          </div>
        </div>

        {activeTab === 'history' ? (
          <div className="table-scroll">
            <table className="mlp-table">
              <thead>
                <tr>
                  <th>Subscription</th>
                  <th>Plan</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {matchedSubscriptions.map((sub, idx) => {
                  const subId = sub?.subscription_id ?? sub?.id;
                  const subCode = sub?.subscription_code || subId || '—';
                  const statusText = String(sub?.status || 'unknown');
                  return (
                    <tr key={subId ?? `${subCode}-${idx}`}>
                      <td>
                        {subId ? (
                          <button
                            type="button"
                            className="mlp-sub-link"
                            onClick={() => {
                              window.location.hash = `#/subscriptions?q=${encodeURIComponent(
                                subId
                              )}`;
                            }}
                          >
                            <span>{subCode}</span>
                            <span className="mlp-link-arrow">↗</span>
                          </button>
                        ) : (
                          <span className="mlp-mono">{subCode}</span>
                        )}
                      </td>
                      <td>{sub?.plan_name || '—'}</td>
                      <td className="reference">
                        {sub?.start_date
                          ? formatJoinedDate(sub.start_date)
                          : '—'}
                      </td>
                      <td className="reference">
                        {sub?.end_date ? formatJoinedDate(sub.end_date) : '—'}
                      </td>
                      <td>
                        <Badge>{statusText}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {!matchedSubscriptions.length && (
              <div className="empty-state">
                <p className="muted">
                  No subscription records found for this member.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="table-scroll">
            <table className="mlp-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Plan</th>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {matchedPayments.map((p, idx) => {
                  const plan = planMap.get(String(p?.plan_id ?? ''));
                  const planLabel =
                    p?.item_name_snapshot ||
                    p?.plan_name ||
                    plan?.name ||
                    member.plan_name ||
                    '—';
                  const promoCode =
                    p?.promo_code_snapshot ||
                    promoMap.get(String(p?.promotion_id ?? ''))?.code ||
                    '';
                  const refLabel = p?.receipt_no || p?.payment_id || p?.id || '—';
                  const dateLabel = String(
                    p?.paid_date ||
                      (p?.paid_at ? String(p.paid_at).slice(0, 10) : '—')
                  );
                  const amountLabel = formatMoneyAmount(
                    p?.paid_amount_snapshot ?? p?.amount ?? p?.paid_amount ?? 0,
                    p?.currency || 'MMK'
                  );

                  return (
                    <tr key={p?.payment_id ?? p?.id ?? `${refLabel}-${idx}`}>
                      <td>
                        <button
                          type="button"
                          className="mlp-pay-pill"
                          onClick={() => goToPayments(refLabel)}
                        >
                          <span>{refLabel}</span>
                          <span className="mlp-link-arrow">↗</span>
                        </button>
                      </td>
                      <td>
                        {planLabel}
                        {promoCode ? (
                          <span className="mlp-promo-inline"> · {promoCode}</span>
                        ) : null}
                      </td>
                      <td className="reference">{dateLabel}</td>
                      <td className="reference">{amountLabel}</td>
                      <td>{p?.method || p?.payment_method || '—'}</td>
                      <td>
                        <Badge>{p?.status || 'paid'}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {!matchedPayments.length && (
              <div className="empty-state">
                <p className="muted">No payment records found for this member.</p>
              </div>
            )}
          </div>
        )}
      </section>

      {editOpen && (
        <MemberEditModal
          key={getMemberId(member) || memberCode}
          member={member}
          userRole={user?.role}
          onClose={() => setEditOpen(false)}
          onSaveMember={async (updated) => {
            setEditError('');
            try {
              const mergedPayload = {
                ...member,
                ...updated,
                member_id: updated?.member_id ?? member.member_id ?? member.id,
                id: updated?.id ?? member.id ?? member.member_id,
                credit_balance:
                  updated?.credit_balance ?? creditBalance,
              };
              await saveEditedMember(mergedPayload);
              setEditOpen(false);
            } catch (err) {
              setEditError(err?.message || 'Failed to save member changes.');
            }
          }}
        />
      )}

      {cardOpen && (
        <MemberCardModal
          member={{
            ...member,
            image: memberPhoto || member.image || '',
            joined_on: joinedIso,
            expiry_date: expiryIso,
            credit_balance: creditBalance,
          }}
          onClose={() => setCardOpen(false)}
        />
      )}
    </section>
  );
}
