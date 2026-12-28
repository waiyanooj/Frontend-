import money from '../../utils/formatCurrency';

export default function PaymentSuccessBanner({
  variant = 'success',
  status,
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

  const isPartial = status === 'partial' || safeRemaining > 0;
  const isWarning = variant === 'warning' || isPartial;

  return (
    <div className="mrf-success-backdrop" role="dialog" aria-modal="true" aria-label={title}>
    <div
      className={isWarning ? 'mrf-success-modal mrf-success-modal--partial' : 'mrf-success-modal mrf-success-modal--paid'}
      role="status"
    >
      <div className="mrf-success-modal__body">
        <div className="mrf-success-modal__top">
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

      <div className="mrf-success-modal__actions">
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
    </div>
  );
}
