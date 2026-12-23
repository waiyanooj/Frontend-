import money from '../../utils/formatCurrency';

export default function PaymentSuccessBanner({
  variant = 'success',
  badgeText,
  codeLabel,
  title = 'ငွေပေးချေမှု အောင်မြင်ပါသည်',
  summaryText,
  paidAmount = 0,
  remainingAmount = 0,
  onViewSlip,
  onDone,
}) {
  const paidNumber =
    paidAmount === undefined || paidAmount === null || paidAmount === ''
      ? null
      : Number(paidAmount);
  const remainingNumber =
    remainingAmount === undefined ||
    remainingAmount === null ||
    remainingAmount === ''
      ? null
      : Number(remainingAmount);
  const safePaid =
    paidNumber !== null && Number.isFinite(paidNumber)
      ? Math.max(0, paidNumber)
      : null;
  const safeRemaining =
    remainingNumber !== null && Number.isFinite(remainingNumber)
      ? Math.max(0, remainingNumber)
      : null;

  const isWarning = variant === 'warning';

  return (
    <div
      className={`mrf-success-banner${isWarning ? ' is-warning' : ''}`}
      role="status"
    >
      <div className="mrf-success-banner__body">
        <div className="mrf-success-banner__top">
          {badgeText && <span className="mrf-success-chip">{badgeText}</span>}
          {codeLabel && <span className="mrf-success-code">{codeLabel}</span>}
        </div>

        <h3>{title}</h3>
        <p>
          {summaryText ? `${summaryText} · ` : ''}
          {safePaid !== null ? (
            <>
              Paid: <strong>{money(safePaid)}</strong>
            </>
          ) : (
            'Payment amount unconfirmed'
          )}
          {safeRemaining !== null && safeRemaining > 0 ? (
            <>
              {' · '}Remaining: <strong>{money(safeRemaining)}</strong>
            </>
          ) : null}
        </p>
      </div>

      <div className="mrf-success-banner__actions">
        {onViewSlip ? (
          <button
            type="button"
            className="button primary"
            onClick={onViewSlip}
          >
            View Slip
          </button>
        ) : null}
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