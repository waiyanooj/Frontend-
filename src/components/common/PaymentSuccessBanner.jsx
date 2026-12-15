import money from '../../utils/formatCurrency';

export default function PaymentSuccessBanner({
  badgeText,
  codeLabel,
  title = 'ငွေပေးချေမှု အောင်မြင်ပါသည်',
  summaryText,
  paidAmount = 0,
  onViewSlip,
  onDone,
}) {
  const safePaid = Math.max(0, Number(paidAmount) || 0);

  return (
    <div className="mrf-success-banner" role="status">
      <div className="mrf-success-banner__body">
        <div className="mrf-success-banner__top">
          {badgeText && <span className="mrf-success-chip">{badgeText}</span>}
          {codeLabel && <span className="mrf-success-code">{codeLabel}</span>}
        </div>

        <h3>{title}</h3>
        <p>
          {summaryText ? `${summaryText} · ` : ''}Paid:{' '}
          <strong>{money(safePaid)}</strong>
        </p>
      </div>

      <div className="mrf-success-banner__actions">
        <button
          type="button"
          className="button primary"
          onClick={onViewSlip}
        >
          View Slip
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={onDone}
        >
          Done
        </button>
      </div>
    </div>
  );
}