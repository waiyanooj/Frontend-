import Badge from '../../../components/ui/Badge';
import Modal from '../../../components/ui/Modal';
import money from '../../../utils/formatCurrency';
import { formatDateOnly } from '../api/subscriptionsApi';

function toSafeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export default function SubscriptionDetailModal({
  subscription,
  onClose,
  onOpenPayments,
}) {
  if (!subscription) return null;

  const subId = subscription.subscription_code || '—';
  const memberName = subscription.member_name || subscription.full_name || '—';
  const status = subscription.is_switched
    ? 'switched'
    : String(subscription.status || 'active').toLowerCase();
  const billingProvider = subscription.billing_provider ||
    (subscription.stripe_subscription_id ? 'stripe' : 'manual');
  const paymentTarget = subscription.open_balance_receipt_no ||
    subscription.latest_receipt_no || subscription.last_receipt_no ||
    subscription.subscription_code || subId;
  const paymentHistory = Array.isArray(subscription.payment_history)
    ? subscription.payment_history
    : Array.isArray(subscription.payments)
      ? subscription.payments
      : [];
  const totalPaidAmount = paymentHistory
    .filter((payment) => ![
      'failed', 'void', 'cancelled', 'canceled', 'refunded', 'pending', 'unpaid',
    ].includes(String(payment?.status || '').toLowerCase()))
    .reduce((sum, payment) => sum + toSafeNumber(
      payment?.paid_amount_snapshot ?? payment?.paid_amount ?? payment?.amount,
      0
    ), 0);
  const updatedRaw = subscription.updated_at || subscription.last_renewed_at || subscription.created_at;
  const lastPaidRaw = subscription.last_paid_date || paymentHistory[0]?.paid_at || paymentHistory[0]?.created_at;

  return (
    <Modal title="Subscription Detail" onClose={onClose}>
      <div className="subp-detail-wide">
        <div className="subp-detail-header">
          <div className="subp-detail-identity">
            <div className="subp-detail-code-row">
              <span className="subp-detail-code">{subId}</span>
              <Badge>{status}</Badge>
            </div>
            <h3 className="subp-detail-title">{memberName}</h3>
          </div>
          <button
            type="button"
            className="subp-link-pill subp-detail-payment-link"
            onClick={() => onOpenPayments?.(subscription)}
          >
            <span>Payments · {paymentTarget}</span>
            <span className="subp-link-arrow">↗</span>
          </button>
        </div>

        <div className="subp-wide-kpis subp-wide-kpis-3">
          <div className="subp-detail-kpi">
            <span>Last Updated</span>
            <strong>{updatedRaw ? formatDateOnly(updatedRaw) : '—'}</strong>
          </div>
          <div className="subp-detail-kpi">
            <span>Total Paid</span>
            <strong>{paymentHistory.length ? money(totalPaidAmount) : '—'}</strong>
          </div>
          <div className="subp-detail-kpi">
            <span>Last Paid Date</span>
            <strong>{lastPaidRaw ? formatDateOnly(lastPaidRaw) : '—'}</strong>
          </div>
        </div>

        <section className="subp-history-section">
          <div className="subp-history-heading">Payments ({paymentHistory.length})</div>
          {paymentHistory.length ? (
            <div className="subp-history-list">
              {paymentHistory.map((payment, index) => {
                const receipt = payment?.receipt_no || payment?.receiptNo || `TXN-${index + 1}`;
                const paidAmount = toSafeNumber(
                  payment?.paid_amount_snapshot ?? payment?.paid_amount ?? payment?.amount,
                  0
                );
                const remaining = toSafeNumber(payment?.remaining_amount ?? payment?.balance_due, 0);
                const date = payment?.paid_at || payment?.created_at || subscription.last_paid_date;
                return (
                  <div key={`${receipt}-${index}`} className="subp-history-card is-compact">
                    <div className="subp-history-row-top">
                      <strong className="mono">{date ? formatDateOnly(date) : '—'}</strong>
                      <span className="mono">{money(paidAmount)}</span>
                    </div>
                    <div className="subp-history-row-sub">
                      <span>{receipt} · {payment?.payment_method || billingProvider}</span>
                      <span className={remaining > 0 ? 'subp-pay-meta is-partial' : ''}>
                        {remaining > 0 ? `Due ${money(remaining)}` : 'Cleared'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="subp-history-empty">No payment records yet.</p>
          )}
        </section>

      </div>
    </Modal>
  );
}
