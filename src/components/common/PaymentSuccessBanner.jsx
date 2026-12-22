import money from '../../utils/formatCurrency';

export default function PaymentSuccessBanner({
  badgeText,
  codeLabel,
  title,
  summaryText,
  paidAmount = 0,
  remainingAmount = 0,
  status,
  onViewSlip,
  onDone,
}) {
  const safePaid = Math.max(0, Number(paidAmount) || 0);
  const safeRemaining = Math.max(0, Number(remainingAmount) || 0);
  const isPartial =
    String(status || '').toLowerCase() === 'partial' || safeRemaining > 0;

  const resolvedTitle =
    title ||
    (isPartial
      ? 'Partial Payment Recorded'
      : 'Member Registered & Payment Recorded');

  const resolvedDesc = isPartial
    ? 'Member record created with a partial payment. Remaining balance must be settled to complete registration.'
    : 'Member registration and payment have been saved to the records.';

  return (
    <div className="mrf-success-backdrop" role="dialog" aria-modal="true">
      <div
        className={`mrf-success-modal ${
          isPartial ? 'mrf-success-modal--partial' : 'mrf-success-modal--paid'
        }`}
        role="status"
      >
        <div className="mrf-success-modal__top">
          {badgeText && <span className="mrf-success-chip">{badgeText}</span>}
          {codeLabel && <span className="mrf-success-code">{codeLabel}</span>}
        </div>

        <h3>{resolvedTitle}</h3>
        <p className="mrf-success-modal__desc">{resolvedDesc}</p>

        <p className="mrf-success-modal__summary">
          {summaryText ? `${summaryText} · ` : ''}Paid:{' '}
          <strong>{money(safePaid)}</strong>
          {isPartial && (
            <>
              {' '}· Due: <strong>{money(safeRemaining)}</strong>
            </>
          )}
        </p>

        <div className="mrf-success-modal__actions">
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
    </div>
  );
}