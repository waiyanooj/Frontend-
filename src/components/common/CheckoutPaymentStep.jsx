import { useRef } from 'react';
import money from '../../utils/formatCurrency';

const PAYMENT_CARDS = [
  {
    id: 'cash',
    label: 'Cash',
    sub: 'Front desk cash settlement',
    isSelected: (method) => method === 'cash',
  },
  {
    id: 'mobile_banking',
    label: 'Mobile Banking',
    sub: 'KPay · WavePay · AyaPay',
    isSelected: (method) => method === 'mobile_banking',
  },
  {
    id: 'card',
    label: 'Card (Stripe)',
    sub: 'Pay via Stripe Checkout (Test Card)',
    isSelected: (method) =>
      method === 'card' || method === 'stripe_onetime' || method === 'visa',
  },
];

const ALLOWED_MOBILE_PROVIDERS = [
  { id: 'KPay', label: 'KBZPay (KPay)' },
  { id: 'WavePay', label: 'WavePay' },
  { id: 'AyaPay', label: 'AYA Pay' },
];

function toSafeNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
}

export default function CheckoutPaymentStep({
  title = 'Payment',
  form = {},
  pricing,
  effectivePaidAmount,
  remainingBalance,
  isSubmitting = false,
  processingStripe = false,
  renewalPlanPrice = 0,
  renewalCreditApplied = 0,
  renewalCreditRemaining = 0,
  supportsAutoRecurring = false,
  allowPartialPayment = true,
  error = '',
  onBillingModeChange,
  onSelectPaymentMethod,
  onSelectWallet,
  onTextChange,
  onChangeSlipImage,
  onBack,
  onSubmit,
  submitLabel = 'Pay & Complete',
}) {
  const fileInputRef = useRef(null);

  const isBusy = Boolean(isSubmitting || processingStripe);
  const isAutoMode =
    supportsAutoRecurring && form.billing_mode === 'auto_recurring';

  const currentMethod = form.payment_method || '';
  const isMobileBanking = currentMethod === 'mobile_banking';
  const isCardMethod =
    currentMethod === 'card' ||
    currentMethod === 'stripe_onetime' ||
    currentMethod === 'visa';

  const canPartial = !isAutoMode && !isCardMethod && allowPartialPayment;
  const isPartialNow = canPartial && Boolean(form.allow_partial);

  const maxPayable = Math.max(
    0,
    toSafeNumber(pricing?.finalPrice ?? pricing?.finalAmount ?? 0, 0)
  );

  const computedPaid = isCardMethod
    ? maxPayable
    : effectivePaidAmount !== undefined && effectivePaidAmount !== null
      ? Math.max(0, toSafeNumber(effectivePaidAmount, 0))
      : isPartialNow
        ? Math.min(
            maxPayable,
            Math.max(0, toSafeNumber(form.paid_amount_input, 0))
          )
        : maxPayable;

  const computedRemaining = isCardMethod
    ? 0
    : remainingBalance !== undefined && remainingBalance !== null
      ? Math.max(0, toSafeNumber(remainingBalance, 0))
      : Math.max(0, maxPayable - computedPaid);

  const previewStatus =
    computedPaid <= 0
      ? 'unpaid'
      : computedRemaining > 0
        ? 'partial'
        : 'paid';

  const statusLabel =
    computedPaid <= 0
      ? 'UNPAID'
      : computedRemaining > 0
        ? 'PARTIAL'
        : 'PAID';

  const mobileProvider = form.mobile_provider || form.mobile_wallet || 'KPay';
  const referenceId = form.reference_id || '';
  const slipImageName = form.slip_image_name || '';
  const slipImagePreview = form.slip_image_preview || '';

  function emitFieldChange(name, value, type = 'text', checked = false) {
    onTextChange?.({
      target: {
        name,
        value,
        type,
        checked,
      },
    });
  }

  function handlePaidInputChange(e) {
    const raw = e.target.value;
    if (raw === '') {
      emitFieldChange('paid_amount_input', '');
      return;
    }
    const parsed = Number(raw);
    if (
      !Number.isFinite(parsed) ||
      parsed < 0 ||
      parsed > maxPayable
    ) {
      return;
    }
    emitFieldChange('paid_amount_input', String(parsed));
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) {
      onChangeSlipImage?.({ name: '', dataUrl: '' });
      emitFieldChange('slip_image_name', '');
      emitFieldChange('slip_image_preview', '');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      onChangeSlipImage?.({ name: file.name, dataUrl });
      emitFieldChange('slip_image_name', file.name);
      emitFieldChange('slip_image_preview', dataUrl);
    };
    reader.readAsDataURL(file);
  }

  function handleRemoveSlipImage() {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onChangeSlipImage?.({ name: '', dataUrl: '' });
    emitFieldChange('slip_image_name', '');
    emitFieldChange('slip_image_preview', '');
  }

  return (
    <form className="panel mrf-card dp-step-form" onSubmit={onSubmit}>
      <div className="mrf-top-bar">
        <h3>{title}</h3>

        {supportsAutoRecurring && (
          <div className="mrf-billing-strip">
            <span className="mrf-strip-caption">BILLING TYPE</span>
            <div
              className="mrf-segmented"
              role="group"
              aria-label="Billing Type"
            >
              <button
                type="button"
                className={`mrf-seg-btn ${!isAutoMode ? 'is-active' : ''}`}
                disabled={isBusy}
                onClick={() => onBillingModeChange?.('one_time')}
              >
                One Time Payment
              </button>
              <button
                type="button"
                className={`mrf-seg-btn ${isAutoMode ? 'is-active' : ''}`}
                disabled={isBusy}
                onClick={() => onBillingModeChange?.('auto_recurring')}
              >
                Auto-Recurring
              </button>
            </div>
          </div>
        )}
      </div>

      {renewalCreditApplied > 0 && (
        <div className="mrf-summary-grid mrf-renewal-credit-summary">
          <div className="mrf-summary-row">
            <span>Plan Price</span>
            <strong>{money(renewalPlanPrice)}</strong>
          </div>
          <div className="mrf-summary-row">
            <span>Credit Balance Used</span>
            <strong>−{money(renewalCreditApplied)}</strong>
          </div>
          <div className="mrf-summary-row">
            <span>Extra Payment Needed</span>
            <strong>{money(maxPayable)}</strong>
          </div>
          {renewalCreditRemaining > 0 && (
            <div className="mrf-summary-row">
              <span>Credit Balance Left</span>
              <strong>{money(renewalCreditRemaining)}</strong>
            </div>
          )}
          <p className="mrf-renewal-credit-help">
            Credit is applied first. Collect only the extra payment shown above.
          </p>
        </div>
      )}

      <div className="mrf-final-bar dp-final-bar">
        <span>{renewalCreditApplied > 0 ? 'Amount to Collect' : 'Final Price to Pay'}</span>
        <strong>{money(maxPayable)}</strong>
      </div>

      <div className="mrf-pay-section">
        <span className="mrf-group-label">PAYMENT METHOD</span>
        <div className="mrf-pay-grid dp-pay-grid">
          {PAYMENT_CARDS.map((item) => {
            const active = item.isSelected(currentMethod);
            return (
              <button
                key={item.id}
                type="button"
                className={`mrf-pay-card dp-pay-card ${
                  active ? 'is-selected' : ''
                }`}
                disabled={isBusy}
                onClick={() => onSelectPaymentMethod?.(item.id)}
              >
                <strong>{item.label}</strong>
                <span>{item.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {!isCardMethod && (
        <div className="mrf-pay-split dp-form-grid">
          <div className="mrf-pay-left">
            <label>
              <span>
                Paid Amount (MMK) * (Max: {money(maxPayable)})
              </span>
              <input
                type="number"
                min={0}
                max={maxPayable}
                step={1}
                name="paid_amount_input"
                disabled={!isPartialNow || isBusy}
                value={isPartialNow ? form.paid_amount_input ?? '' : maxPayable}
                onChange={handlePaidInputChange}
              />
            </label>

            {canPartial && (
              <label className="mrf-check">
                <input
                  type="checkbox"
                  name="allow_partial"
                  disabled={isBusy}
                  checked={Boolean(form.allow_partial)}
                  onChange={onTextChange}
                />
                <span>Allow partial payment at front desk</span>
              </label>
            )}

            <small
              className={`mrf-field-hint dp-field-hint ${
                computedRemaining > 0 ? 'is-due' : 'is-clear'
              }`}
            >
              {computedPaid <= 0
                ? `No amount entered yet · Remaining / Due: ${money(computedRemaining)}`
                : computedRemaining > 0
                  ? `Partial payment · Remaining / Due: ${money(computedRemaining)}`
                  : `Full payment · Remaining: ${money(0)}`}
            </small>
          </div>

          <div className="mrf-info-box mrf-status-box dp-info-box">
            <span>Expected Status on Success</span>
            <span
              className={`mrf-status-pill dp-status-pill is-${previewStatus} ${
                computedRemaining > 0 ? 'is-partial' : 'is-paid'
              }`}
            >
              {statusLabel}
            </span>
            <small className="mrf-field-hint">
              Paid now: {money(computedPaid)}
            </small>
          </div>
        </div>
      )}

      {isMobileBanking && (
        <div className="mrf-pay-panel dp-pay-panel">
          <h4 className="mrf-pay-panel-title dp-pay-panel-title">
            Mobile Banking Verification
          </h4>

          <div className="mrf-pay-split dp-form-grid">
            <label>
              <span>Mobile Banking Provider *</span>
              <select
                name="mobile_provider"
                disabled={isBusy}
                value={mobileProvider}
                onChange={(e) => {
                  if (typeof onSelectWallet === 'function') {
                    onSelectWallet(e.target.value);
                  } else {
                    onTextChange?.(e);
                  }
                }}
              >
                {ALLOWED_MOBILE_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Transaction / Slip Reference No *</span>
              <input
                type="text"
                name="reference_id"
                placeholder="e.g. KP-9823741 / WV-441209"
                disabled={isBusy}
                value={referenceId}
                onChange={onTextChange}
              />
            </label>
          </div>

          <div className="mrf-pay-split dp-form-grid">
            <label>
              <span>Payment Slip Screenshot *</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                disabled={isBusy}
                onChange={handleFileChange}
              />
              {slipImageName && (
                <small className="mrf-field-hint dp-field-hint is-clear">
                  Attached: {slipImageName}
                </small>
              )}
              {(slipImagePreview || slipImageName) && (
                <div className="mrf-slip-preview-box dp-slip-preview-box">
                  {slipImagePreview && (
                    <img
                      src={slipImagePreview}
                      alt="Payment slip preview"
                      className="mrf-slip-preview-img dp-slip-preview-img"
                    />
                  )}
                  <button
                    type="button"
                    className="button secondary"
                    style={{ width: 'fit-content' }}
                    disabled={isBusy}
                    onClick={handleRemoveSlipImage}
                  >
                    Remove Image
                  </button>
                </div>
              )}
            </label>
          </div>
        </div>
      )}

      {isCardMethod && (
        <div className="mrf-pay-panel dp-pay-panel">
          <p className="mrf-pay-panel-note dp-pay-panel-note">
            Click <strong>Pay with Stripe</strong> to open Stripe Checkout and
            complete payment using a test card (e.g. 4242...). Payment status and
            records are updated after Stripe responds.
          </p>
        </div>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="mrf-bar-between dp-step-actions">
        <button
          type="button"
          className="button secondary"
          disabled={isBusy}
          onClick={onBack}
        >
          Back
        </button>
        <button
          type="submit"
          className="button primary"
          disabled={isBusy}
        >
          {processingStripe
            ? 'Connecting to Stripe...'
            : isSubmitting
              ? 'Processing...'
              : isCardMethod
                ? 'Pay with Stripe'
                : submitLabel}
        </button>
      </div>
    </form>
  );
}
