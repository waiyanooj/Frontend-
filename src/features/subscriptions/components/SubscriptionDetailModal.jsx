import Badge from '../../../components/ui/Badge';
import Modal from '../../../components/ui/Modal';
import money from '../../../utils/formatCurrency';
import {
  computeNextSubscriptionPeriod,
  formatDateOnly,
} from '../api/subscriptionsApi';

function toSafeNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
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

  const canUpdateManual = isManual && !isCanceled;

  const canChangePlan =
    typeof subscription.can_change_plan === 'boolean'
      ? subscription.can_change_plan
      : isCanceled;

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
    subscription.last_receipt_no ||
    subscription.subscription_code ||
    (subId !== '—' ? String(subId) : '');

  const historyList = Array.isArray(subscription.renewal_history)
    ? subscription.renewal_history
    : [];

  return (
    <Modal title="Subscription Detail" onClose={onClose}>
      <div className="subp-detail-wrap">
        <div className="subp-detail-top">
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
            <Badge>{status}</Badge>
            <span
              className={`subp-provider-tag ${
                billingProvider === 'stripe' ? 'is-stripe' : 'is-manual'
              }`}
            >
              {billingProvider === 'stripe' ? 'Auto / Stripe UI' : 'Manual'}
            </span>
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
              {planName} ({durationMonths} mo · 30d/mo)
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