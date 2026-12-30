import { useRef, useState } from 'react';
import money from '../../utils/formatCurrency';
import { checkoutMethods, preparePaymentProof } from '../../features/payments/api/checkout.js';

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
  renewalPlanPrice = 0,
  renewalCreditBalance = 0,
  renewalCreditApplied = 0,
  renewalCreditRemaining = 0,
  creditOnly = false,
  allowPartialPayment = true,
  billingMode = 'one_time',
  showBillingType = false,
  includeStripe = false,
  referenceError = '',
  slipValidationError = '',
  error = '',
  onSelectPaymentMethod,
  onSelectWallet,
  onTextChange,
  onChangeSlipImage,
  onBack,
  onSubmit,
  submitLabel = 'Pay & Complete',
}) {
  const fileInputRef = useRef(null);

  const [readingSlip, setReadingSlip] = useState(false);
  const [slipError, setSlipError] = useState('');
  const isBusy = Boolean(isSubmitting || readingSlip);
  const currentMethod = form.payment_method || '';
  const methods = billingMode === 'auto_recurring'
    ? checkoutMethods.filter((method) => method.id === 'stripe')
    : includeStripe
      ? checkoutMethods
      : checkoutMethods.filter((method) => method.id !== 'stripe');
  const isMobileBanking = currentMethod === 'mobile_banking';
  const canPartial = allowPartialPayment && billingMode !== 'auto_recurring' && currentMethod !== 'stripe';
  const isPartialNow = canPartial && Boolean(form.allow_partial);

  const maxPayable = Math.max(
    0,
    toSafeNumber(pricing?.finalPrice ?? pricing?.finalAmount ?? 0, 0)
  );

  const computedPaid = effectivePaidAmount !== undefined && effectivePaidAmount !== null
      ? Math.max(0, toSafeNumber(effectivePaidAmount, 0))
      : isPartialNow
        ? Math.min(
            maxPayable,
            Math.max(0, toSafeNumber(form.paid_amount_input, 0))
          )
        : maxPayable;

  const computedRemaining = remainingBalance !== undefined && remainingBalance !== null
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

  async function handleFileChange(e) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setReadingSlip(true);
    setSlipError('');
    onChangeSlipImage?.({ name: '', dataUrl: '' });
    try {
      const dataUrl = await preparePaymentProof(file);
      if (input === fileInputRef.current) onChangeSlipImage?.({ name: file.name, dataUrl });
    } catch (err) {
      input.value = '';
      setSlipError(err.message || 'Could not prepare this payment slip.');
    } finally {
      setReadingSlip(false);
    }
  }

  function handleRemoveSlipImage() {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onChangeSlipImage?.({ name: '', dataUrl: '' });
    setSlipError('');
  }

  return (
    <form className="panel mrf-card dp-step-form" onSubmit={onSubmit}>
      <div className="mrf-top-bar">
        <h3>{title}</h3>
        {showBillingType && (
          <div className="mrf-billing-strip">
            <span className="mrf-strip-caption">Billing Type</span>
            <div className="mrf-segmented" role="group" aria-label="Billing type">
              {[
                ['one_time', 'One Time Payment'],
                ['auto_recurring', 'Auto-Recurring'],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`mrf-seg-btn ${billingMode === value ? 'is-active' : ''}`}
                  aria-pressed={billingMode === value}
                  disabled={isBusy}
                  onClick={() => emitFieldChange('billing_mode', value)}
                >
                  {label}
                </button>
              ))}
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
            <span>Current Credit Balance</span>
            <strong>{money(renewalCreditBalance)}</strong>
          </div>
          <div className="mrf-summary-row">
            <span>Credit Balance Used</span>
            <strong>−{money(renewalCreditApplied)}</strong>
          </div>
          <div className="mrf-summary-row">
            <span>Extra Payment Needed</span>
            <strong>{money(maxPayable)}</strong>
          </div>
          <div className="mrf-summary-row">
            <span>Credit Balance Left</span>
            <strong>{money(renewalCreditRemaining)}</strong>
          </div>
          <p className="mrf-renewal-credit-help">
            {creditOnly
              ? 'Credit covers the full renewal amount. Confirm to complete this renewal.'
              : 'Credit is applied first. Collect only the extra payment shown above.'}
          </p>
        </div>
      )}

      <div className="mrf-final-bar dp-final-bar">
        <span>{renewalCreditApplied > 0 ? 'Amount to Collect' : 'Final Price to Pay'}</span>
        <strong>{money(maxPayable)}</strong>
      </div>

      {!creditOnly && <div className="mrf-pay-section">
        <span className="mrf-group-label">PAYMENT METHOD</span>
        <div className="mrf-pay-grid dp-pay-grid">
          {methods.map((item) => {
            const active = item.id === currentMethod;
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
        {billingMode === 'auto_recurring' && (
          <p className="mrf-pay-panel-note">Your membership will renew automatically. Stripe card billing is required; partial payment is unavailable.</p>
        )}
      </div>}

      {!creditOnly && <div className="mrf-pay-split dp-form-grid">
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
      }

      {!creditOnly && isMobileBanking && (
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
                maxLength={120}
                placeholder="e.g. KP-9823741 / WV-441209"
                disabled={isBusy}
                value={referenceId}
                onChange={onTextChange}
              />
              {referenceError && <small className="field-error" role="alert">{referenceError}</small>}
            </label>
          </div>

          <div className="mrf-pay-split dp-form-grid">
            <label>
              <span>Payment Slip Screenshot *</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={isBusy}
                onChange={handleFileChange}
              />
              {readingSlip && <small role="status">Preparing payment slip…</small>}
              {slipError && <small role="alert">{slipError}</small>}
              {slipValidationError && <small className="field-error" role="alert">{slipValidationError}</small>}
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
          {isSubmitting ? 'Processing...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
