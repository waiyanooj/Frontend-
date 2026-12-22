import Badge from '../../../components/ui/Badge';
import Modal from '../../../components/ui/Modal';
import money from '../../../utils/formatCurrency';
import { formatDateOnly } from '../api/subscriptionsApi';

function toSafeNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
}

export default function SubscriptionDetailModal({
  subscription,
  onClose,
  onOpenPayments,
}) {
  if (!subscription) return null;

  const subId = subscription.subscription_id ?? subscription.id ?? '—';
  const status = String(subscription.status || 'active').toLowerCase();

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

  const totalPaidAmount = paymentHistory.reduce(
    (sum, pay) => sum + toSafeNumber(pay?.paid_amount ?? pay?.amount, 0),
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

  const paymentTarget =
    subscription.open_balance_receipt_no ||
    subscription.latest_receipt_no ||
    subscription.last_receipt_no ||
    subscription.subscription_code ||
    (subId !== '—' ? String(subId) : '');

  return (
    <Modal title="Subscription Detail" onClose={onClose}>
      <div className="subp-detail-wide">
        <div className="subp-wide-header">
          <div className="subp-wide-identity">
            <div className="subp-detail-code-row">
              <span className="subp-detail-code">
                {subscription.subscription_code || subId}
              </span>
              <Badge>{status}</Badge>
            </div>
            <h3 className="subp-detail-title">
              {subscription.member_name || subscription.full_name || '—'}
            </h3>
          </div>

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

        <div className="subp-wide-kpis subp-wide-kpis-3">
          <div className="subp-detail-kpi">
            <span>Last Updated</span>
            <strong>{updatedDateLabel}</strong>
          </div>
          <div className="subp-detail-kpi">
            <span>Total Paid</span>
            <strong>
              {totalPaidAmount > 0 ? money(totalPaidAmount) : '—'}
            </strong>
          </div>
          <div className="subp-detail-kpi">
            <span>Last Paid Date</span>
            <strong>{latestPaidDateLabel}</strong>
          </div>
        </div>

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
                  pay?.paid_amount ?? pay?.amount,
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
      </div>
    </Modal>
  );
}