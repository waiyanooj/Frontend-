import { useMemo } from 'react';
import Modal from '../../../components/ui/Modal';
import {
  getInitials,
  normalizePhoneSearch,
  formatMoneyAmount,
} from '../utils/memberHelpers';

export default function MemberHistoryModal({
  member,
  payments = [],
  planMap,
  promoMap,
  onClose,
  onOpenPayments,
}) {
  const historyDetails = useMemo(() => {
    if (!member) return null;

    const safePayments = Array.isArray(payments) ? payments : [];
    const safePlanMap = planMap instanceof Map ? planMap : new Map();
    const safePromoMap = promoMap instanceof Map ? promoMap : new Map();

    const memberIdLower = String(member.member_id ?? member.id ?? '')
      .trim()
      .toLowerCase();
    const memberCodeLower = String(member.member_code || '')
      .trim()
      .toLowerCase();
    const memberPhoneDigits = normalizePhoneSearch(member.phone || '');

    const matchedPayments = safePayments.filter((p) => {
      const pMemberId = String(p?.member_id ?? '').trim().toLowerCase();
      const pMemberCode = String(p?.member_code || '').trim().toLowerCase();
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
    });

    const sortedPayments = [...matchedPayments].sort((a, b) => {
      const dateA = String(a?.paid_at || a?.paid_date || a?.created_at || '');
      const dateB = String(b?.paid_at || b?.paid_date || b?.created_at || '');
      return dateB.localeCompare(dateA);
    });

    const planCounts = new Map();
    const promoSet = new Set();

    sortedPayments.forEach((p) => {
      const planKey = String(p?.plan_id ?? '');
      const plan = safePlanMap.get(planKey);
      const label =
        p?.item_name_snapshot ||
        p?.plan_name ||
        plan?.name ||
        plan?.plan_name ||
        member.plan_name ||
        'Membership Plan';
      planCounts.set(label, (planCounts.get(label) || 0) + 1);

      const promoKey = String(p?.promotion_id ?? '');
      const promoCode =
        p?.promo_code_snapshot ||
        safePromoMap.get(promoKey)?.code ||
        (p?.promotion_id ? String(p.promotion_id) : '');
      if (promoCode) {
        promoSet.add(promoCode);
      }
    });

    if (
      sortedPayments.length === 0 &&
      member.plan_name &&
      member.plan_name !== '—'
    ) {
      planCounts.set(member.plan_name, 1);
    }

    if (member.promo_code_resolved) {
      promoSet.add(member.promo_code_resolved);
    }

    const timeline = sortedPayments.map((p, index) => {
      const planKey = String(p?.plan_id ?? '');
      const plan = safePlanMap.get(planKey);
      const planLabel =
        p?.item_name_snapshot ||
        p?.plan_name ||
        plan?.name ||
        plan?.plan_name ||
        member.plan_name ||
        'Membership Plan';
      const methodLabel =
        p?.method || p?.payment_method || p?.provider || 'Payment';
      const dateLabel = String(
        p?.paid_date || (p?.paid_at ? String(p.paid_at).slice(0, 10) : '—')
      );
      const receiptLabel =
        p?.receipt_no || p?.payment_id || p?.id || 'View Receipt';
      const amountLabel = formatMoneyAmount(
        p?.paid_amount_snapshot ?? p?.amount ?? p?.paid_amount ?? 0,
        p?.currency || 'MMK'
      );
      const statusLabel = String(p?.status || 'paid').toLowerCase();

      return {
        key: p?.payment_id ?? p?.id ?? `${receiptLabel}-${index}`,
        orderNumber: sortedPayments.length - index,
        planLabel,
        methodLabel,
        dateLabel,
        receiptLabel,
        amountLabel,
        statusLabel,
      };
    });

    return {
      totalPayments: sortedPayments.length,
      plansPurchased: Array.from(planCounts.entries()),
      promotionsUsed: Array.from(promoSet),
      timeline,
    };
  }, [member, payments, planMap, promoMap]);

  if (!member || !historyDetails) return null;

  return (
    <Modal title="Member Payment History" onClose={onClose}>
      <div className="mlp-history-modal">
        <div className="mlp-history-profile">
          <div className="mlp-history-identity">
            <div className="mlp-history-avatar">
              {member.image ? (
                <img src={member.image} alt={member.full_name || 'Member'} />
              ) : (
                <span>{getInitials(member.full_name)}</span>
              )}
            </div>
            <div>
              <strong className="mlp-history-name">
                {member.full_name || '—'}
              </strong>
              <div className="mlp-history-meta">
                <span>{member.phone || '—'}</span>
                {member.member_code && (
                  <>
                    <span>·</span>
                    <span className="mlp-mono">{member.member_code}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mlp-history-stat">
            <span className="mlp-history-stat-num">
              {historyDetails.totalPayments}
            </span>
            <span className="mlp-history-stat-label">Total Payments</span>
          </div>
        </div>

        <div className="mlp-history-grid">
          <div className="mlp-history-box">
            <div className="mlp-history-box-title">
              PLANS PURCHASED (COUNT BY PLAN)
            </div>
            {historyDetails.plansPurchased.length > 0 ? (
              <div className="mlp-history-pills">
                {historyDetails.plansPurchased.map(([planLabel, count]) => (
                  <span key={planLabel} className="mlp-history-chip">
                    {planLabel} · {count}x
                  </span>
                ))}
              </div>
            ) : (
              <p className="mlp-history-empty-note">No plan records yet</p>
            )}
          </div>

          <div className="mlp-history-box">
            <div className="mlp-history-box-title">PROMOTIONS USED</div>
            {historyDetails.promotionsUsed.length > 0 ? (
              <div className="mlp-history-pills">
                {historyDetails.promotionsUsed.map((code) => (
                  <span key={code} className="mlp-history-chip is-promo">
                    {code}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mlp-history-empty-note">No promotion used</p>
            )}
          </div>
        </div>

        <div className="mlp-history-timeline-wrap">
          <div className="mlp-history-timeline-title">
            Payment Timeline ({historyDetails.timeline.length})
          </div>

          {historyDetails.timeline.length > 0 ? (
            <div className="mlp-history-timeline">
              {historyDetails.timeline.map((item) => (
                <div key={item.key} className="mlp-timeline-item">
                  <div className="mlp-timeline-left">
                    <span className="mlp-timeline-index">
                      #{item.orderNumber}
                    </span>
                    <div>
                      <div className="mlp-timeline-plan">{item.planLabel}</div>
                      <div className="mlp-timeline-sub">
                        {item.methodLabel} · {item.amountLabel} ·{' '}
                        <span className="mlp-timeline-status">
                          {item.statusLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mlp-timeline-right">
                    <span className="mlp-timeline-date">{item.dateLabel}</span>
                    <button
                      type="button"
                      className="mlp-pay-pill mlp-timeline-pill"
                      onClick={() =>
                        onOpenPayments?.(
                          member,
                          item.receiptLabel || member.member_code
                        )
                      }
                    >
                      <span>{item.receiptLabel}</span>
                      <span className="mlp-link-arrow">↗</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mlp-timeline-empty">
              <span>No payment history found for this member yet.</span>
              <button
                type="button"
                className="mlp-pay-pill"
                onClick={() => onOpenPayments?.(member)}
              >
                <span>Open Payments</span>
                <span className="mlp-link-arrow">↗</span>
              </button>
            </div>
          )}
        </div>

      </div>
    </Modal>
  );
}