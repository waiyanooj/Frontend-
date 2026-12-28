import Badge from '../../../components/ui/Badge';
import Modal from '../../../components/ui/Modal';
import money from '../../../utils/formatCurrency';
import {
  computeNextSubscriptionPeriod,
  formatDateOnly,
} from '../api/subscriptionsApi';

function toSafeNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

export default function SubscriptionDetailModal({
  subscription,
  today,
  onClose,
  onUpdateManual,
  onChangePlan,
  onOpenMember,
  onOpenPayments,
}) {
  if (!subscription) return null;

  const subId = subscription.subscription_id ?? subscription.id ?? '—';
  const billingProvider =
    subscription.billing_provider ||
    (subscription.stripe_subscription_id ? 'stripe' : 'manual');
  const isManual = billingProvider === 'manual';
  const status = String(subscription.status || 'active').toLowerCase();
  const isCanceled = status === 'cancel';

  const daysLeft =
    typeof subscription.days_left === 'number' ? subscription.days_left : null;

  const canUpdateManual = Boolean(onUpdateManual) && isManual && !isCanceled &&
    !subscription.is_switched && !subscription.has_partial_payment;
  const canChangePlan = Boolean(onChangePlan) && isCanceled &&
    subscription.can_change_plan && !subscription.has_partial_payment;

  const nextPeriod = computeNextSubscriptionPeriod(subscription, today);

  const memberName =
    subscription.member_name || subscription.full_name || '—';
  const memberCode = subscription.member_code || '—';
  const memberPhone =
    subscription.member_phone || subscription.phone || '—';
  const planName =
    subscription.plan_name || subscription.plan_name_snapshot || '—';
  const durationMonths = Math.max(
    1,
    toSafeNumber(
      subscription.duration_months ?? subscription.duration_months_snapshot,
      1
    )
  );

  const startDateLabel =
    subscription.start_date_label || formatDateOnly(subscription.start_date);
  const endDateLabel =
    subscription.end_date_label || formatDateOnly(subscription.end_date);

  const memberTarget =
    memberCode && memberCode !== '—'
      ? memberCode
      : memberName && memberName !== '—'
        ? memberName
        : '';
  const paymentTarget =
    subscription.open_balance_receipt_no ||
    subscription.latest_receipt_no ||
    subscription.last_receipt_no ||
    subscription.subscription_code ||
    (subId !== '—' ? String(subId) : '');

  const historyList = Array.isArray(subscription.renewal_history)
    ? subscription.renewal_history
    : [];

  const updatedRaw =
    subscription.updated_at ||
    subscription.last_renewed_at ||
    historyList[0]?.renewed_at ||
    subscription.created_at ||
    '';
  const updatedDateLabel = updatedRaw ? formatDateOnly(updatedRaw) : '—';

  const paymentHistory = Array.isArray(subscription.payment_history)
    ? subscription.payment_history
    : Array.isArray(subscription.payments)
      ? subscription.payments
      : [];

  const totalPaidAmount = paymentHistory.filter((payment) =>
    !['failed', 'void', 'cancelled', 'canceled', 'refunded', 'pending', 'unpaid'].includes(payment.status)
  ).reduce(
    (sum, pay) => sum + toSafeNumber(pay?.paid_amount_snapshot ?? pay?.paid_amount ?? pay?.amount, 0),
    0
  );
  const remainingAmount = toSafeNumber(
    subscription.remaining_amount ?? subscription.balance_due,
    0
  );

  const latestPaidDateRaw =
    subscription.last_paid_date ||
    paymentHistory[0]?.paid_at ||
    paymentHistory[0]?.created_at ||
    '';
  const latestPaidDateLabel = latestPaidDateRaw
    ? formatDateOnly(latestPaidDateRaw)
    : '—';

  return (
    <Modal title="Subscription Detail" size="wide" onClose={onClose}>
      <div className="subp-detail-wide">
        <div className="subp-wide-header">
          <div>
            <span className="subp-detail-code">{subscription.subscription_code || subId}</span>
            <h3 className="subp-detail-title">{memberName}</h3>
            <div className="subp-detail-links">
              {memberTarget && (
                <button
                  type="button"
                  className="subp-link-pill"
                  onClick={() => onOpenMember?.(subscription)}
                >
                  <span>Member · {memberTarget}</span>
                  <span className="subp-link-arrow">↗</span>
                </button>
              )}

              {paymentTarget && (
                <button
                  type="button"
                  className="subp-link-pill"
                  onClick={() => onOpenPayments?.(subscription)}
                >
                  <span>Payments · {paymentTarget}</span>
                  <span className="subp-link-arrow">↗</span>
                </button>
              )}
            </div>
          </div>

          <div className="subp-detail-badges">
            <Badge>{subscription.is_switched ? 'switched' : status}</Badge>
            <span
              className={`subp-provider-tag ${
                billingProvider === 'stripe' ? 'is-stripe' : 'is-manual'
              }`}
            >
              {billingProvider === 'stripe' ? 'Auto / Stripe UI' : 'Manual'}
            </span>
          </div>
        </div>

        <div className="subp-wide-kpis subp-wide-kpis-3">
          <div className="subp-detail-kpi">
            <span>Last Updated</span>
            <strong>{updatedDateLabel}</strong>
          </div>
          <div className="subp-detail-kpi">
            <span>Total Paid</span>
            <strong>
              {paymentHistory.length ? money(totalPaidAmount) : '—'}
            </strong>
          </div>
          <div className="subp-detail-kpi">
            <span>Last Paid Date</span>
            <strong>{latestPaidDateLabel}</strong>
          </div>
        </div>

        <dl className="detail-list">
          <div>
            <dt>Member Code</dt>
            <dd>{memberCode}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{memberPhone}</dd>
          </div>
          <div>
            <dt>Plan</dt>
            <dd>
              {planName === '—' ? 'No plan' : `${planName} (${durationMonths} mo · 30d/mo)`}
            </dd>
          </div>
          <div>
            <dt>Billing Mode</dt>
            <dd>
              {billingProvider === 'stripe'
                ? `Stripe (${
                    subscription.stripe_subscription_id || 'Auto Recurring UI'
                  })`
                : 'Manual'}
            </dd>
          </div>
          <div>
            <dt>Start Date</dt>
            <dd>{startDateLabel}</dd>
          </div>
          <div>
            <dt>Subscription End Date</dt>
            <dd
              className={
                subscription.is_expiry_red_alert ? 'subp-expiry-alert' : ''
              }
            >
              {endDateLabel}
              {daysLeft !== null && !isCanceled
                ? daysLeft < 0
                  ? ` (${Math.abs(daysLeft)}d overdue)`
                  : ` (${daysLeft}d left)`
                : ''}
            </dd>
          </div>
          <div>
            <dt>Next Period Preview</dt>
            <dd>
              {isManual && !isCanceled
                ? `${nextPeriod.next_start_date} → ${nextPeriod.next_end_date}`
                : billingProvider === 'stripe'
                  ? 'Managed by Stripe billing cycle'
                  : '—'}
            </dd>
          </div>
        </dl>

        <div className="subp-history-section">
          <div className="subp-history-heading">
            Payments ({paymentHistory.length})
          </div>

          {paymentHistory.length > 0 ? (
            <div className="subp-history-list">
              {paymentHistory.map((pay, idx) => {
                const receipt =
                  pay?.receipt_no || pay?.receiptNo || `TXN-${idx + 1}`;
                const paidAmt = toSafeNumber(
                  pay?.paid_amount_snapshot ?? pay?.paid_amount ?? pay?.amount,
                  0
                );
                const remAmt = toSafeNumber(
                  pay?.remaining_amount ?? pay?.balance_due,
                  0
                );
                const paidDate = formatDateOnly(
                  pay?.paid_at || pay?.created_at || subscription.last_paid_date
                );

                return (
                  <div
                    key={`${receipt}-${idx}`}
                    className="subp-history-card is-compact"
                  >
                    <div className="subp-history-row-top">
                      <strong className="mono">{paidDate}</strong>
                      <span className="mono">{money(paidAmt)}</span>
                    </div>
                    <div className="subp-history-row-sub">
                      <span>
                        {receipt} · {pay?.payment_method || 'manual'}
                      </span>
                      <span
                        className={
                          remAmt > 0 ? 'subp-pay-meta is-partial' : ''
                        }
                      >
                        {remAmt > 0 ? `Due ${money(remAmt)}` : 'Cleared'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="subp-history-empty">
              {remainingAmount > 0
                ? `Open balance ${money(remainingAmount)} on ${paymentTarget || 'latest receipt'}.`
                : 'No payment records yet.'}
            </p>
          )}
        </div>

        <div className="subp-history-section">
          <div className="subp-history-heading">
            Previous Period &amp; Renewal History ({historyList.length})
          </div>

          {historyList.length > 0 ? (
            <div className="subp-history-list">
              {historyList.map((item, idx) => (
                <div
                  key={`${item?.renewed_at || item?.paid_date || idx}-${idx}`}
                  className="subp-history-card"
                >
                  <div className="subp-history-row-top">
                    <strong>
                      {item?.previous_start_date || '—'} →{' '}
                      {item?.previous_end_date || '—'}
                    </strong>
                    <span>{money(toSafeNumber(item?.amount, 0))}</span>
                  </div>
                  <div className="subp-history-row-sub">
                    <span>
                      Paid: {item?.paid_date || '—'} ·{' '}
                      {item?.payment_method || 'manual'}
                    </span>
                    <span>
                      Next: {item?.new_start_date || '—'} →{' '}
                      {item?.new_end_date || '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="subp-history-empty">
              No previous renewal history recorded yet.
            </p>
          )}
        </div>

        {(canUpdateManual || canChangePlan) && (
          <div className="form-actions">
            {canUpdateManual && (
              <button
                type="button"
                className="button primary"
                onClick={() => onUpdateManual?.(subscription)}
              >
                Update Period
              </button>
            )}

            {canChangePlan && (
              <button
                type="button"
                className="button primary"
                onClick={() => onChangePlan?.(subscription)}
              >
                Change Plan (New Sub)
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
