export default function CheckoutPreviewStep({
  title = 'Preview & Confirm',
  subtitle = 'Review details before proceeding to payment.',
  customerTitle = 'Customer Details',
  summaryTitle = 'Order Summary',
  customerRows = [],
  summaryRows = [],
  avatarText = '',
  avatarImage = '',
  isSubmitting = false,
  onBack,
  onNext,
  backLabel = 'Back',
  nextLabel = 'Continue to Payment',
}) {
  const safeCustomerRows = Array.isArray(customerRows) ? customerRows : [];
  const safeSummaryRows = Array.isArray(summaryRows) ? summaryRows : [];

  return (
    <div className="panel mrf-card">
      <div>
        <h3>{title}</h3>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>

      <div className="mrf-preview-sections">
        <div className="mrf-preview-card">
          <h4>{customerTitle}</h4>
          <div className="mrf-preview-user">
            {(avatarImage || avatarText) && (
              <div className="mrf-preview-avatar">
                {avatarImage ? (
                  <img src={avatarImage} alt={avatarText || 'Avatar'} />
                ) : (
                  <span>{avatarText}</span>
                )}
              </div>
            )}

            <div className="mrf-kv-list">
              {safeCustomerRows.map((row, idx) => (
                <div key={row?.id ?? row?.label ?? `cust-${idx}`}>
                  <span>{row?.label ?? '—'}</span>
                  <strong>{row?.value || '—'}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mrf-preview-card">
          <h4>{summaryTitle}</h4>
          <div className="mrf-kv-list">
            {safeSummaryRows.map((row, idx) => (
              <div key={row?.id ?? row?.label ?? `sum-${idx}`}>
                <span>{row?.label ?? '—'}</span>
                <strong>{row?.value || '—'}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mrf-bar-between">
        <button
          type="button"
          className="button secondary"
          disabled={Boolean(isSubmitting)}
          onClick={onBack}
        >
          {backLabel}
        </button>
        <button
          type="button"
          className="button primary"
          disabled={Boolean(isSubmitting)}
          onClick={onNext}
        >
          {nextLabel}
        </button>
      </div>
    </div>
  );
}