import { useMemo } from 'react';
import { PHOTO_HINT, PHOTO_TYPES } from '../api/memberPhoto';

function normalizePhoneDigits(val = '') {
  return String(val).replace(/\D/g, '');
}

export function formatPromoOptionLabel(promo) {
  const code = String(promo?.code || '').trim();
  const type = String(
    promo?.discount_type ??
      promo?.discountType ??
      promo?.benefit_type ??
      promo?.benefitType ??
      promo?.promo_type ??
      promo?.type ??
      ''
  )
    .trim()
    .toLowerCase();

  const rawValue =
    promo?.discount_percent ??
    promo?.discount_amount ??
    promo?.bonus_days ??
    promo?.discount_value ??
    promo?.discountValue ??
    promo?.value ??
    promo?.amount ??
    0;
  const value = Number(rawValue) || 0;

  const bonusDays =
    Number(
      promo?.bonus_days ??
        promo?.bonusDays ??
        promo?.extra_days ??
        promo?.days ??
        0
    ) || 0;

  let bonus;

  if (
    type === 'percentage' ||
    type === 'percent' ||
    type === 'pct' ||
    promo?.discount_percent != null
  ) {
    const pct = promo?.discount_percent != null ? Number(promo.discount_percent) : value;
    const formattedPct = Number.isInteger(pct) ? String(pct) : pct.toFixed(2);
    bonus = `${formattedPct}% OFF`;
  } else if (
    type === 'fixed' ||
    type === 'fixed_amount' ||
    type === 'amount' ||
    type === 'flat' ||
    type === 'discount_amount' ||
    promo?.discount_amount != null
  ) {
    const amount = Number(promo?.discount_amount ?? value) || 0;
    bonus = `${amount.toLocaleString()} MMK OFF`;
  } else if (
    type === 'bonus_days' ||
    type === 'bonus_day' ||
    type === 'days' ||
    bonusDays > 0 ||
    type === 'bonus_days'
  ) {
    const days = bonusDays > 0 ? bonusDays : value;
    bonus = `+${days} Bonus Day${days === 1 ? '' : 's'}`;
  } else {
    bonus = String(
      promo?.bonus_label || promo?.benefit || promo?.title || promo?.name || ''
    ).trim();
  }

  if (code && bonus) return `${code} — ${bonus}`;
  return code || bonus;
}

export default function MemberFormStep({
  form,
  photoUrl,
  errors = {},
  submitError = '',
  activePromos = [],
  existingMembers = [],
  isRenewalMode = false,
  canProceed = true,
  fileInputRef,
  onTextChange,
  onPromoChange,
  onImageFile,
  onReplaceImage,
  onRemoveImage,
  onBack,
  onSubmit,
}) {
  const safePromos = Array.isArray(activePromos) ? activePromos : [];
  const safeErrors = errors && typeof errors === 'object' ? errors : {};

  const matchedExistingMember = useMemo(() => {
    if (isRenewalMode) return null;
    const list = Array.isArray(existingMembers) ? existingMembers : [];
    const digitsPhone = normalizePhoneDigits(form?.phone || '');
    const cleanEmail = String(form?.email || '').trim().toLowerCase();

    const hasValidPhone = digitsPhone.length >= 10 && digitsPhone !== '09';
    const hasEmail = cleanEmail.length > 0;
    if (!hasValidPhone && !hasEmail) return null;

    return (
      list.find((m) => {
        if (!m || typeof m !== 'object') return false;
        const mPhone = normalizePhoneDigits(m.phone || '');
        const mEmail = String(m.email || '').trim().toLowerCase();
        const phoneMatch = hasValidPhone && mPhone && mPhone === digitsPhone;
        const emailMatch = hasEmail && mEmail && mEmail === cleanEmail;
        return phoneMatch || emailMatch;
      }) || null
    );
  }, [existingMembers, form?.phone, form?.email, isRenewalMode]);

  function handleBackClick(e) {
    if (typeof onBack === 'function') {
      onBack(e);
      return;
    }
    if (typeof window !== 'undefined') {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.hash = '#/plans';
      }
    }
  }

  return (
    <form
      className="panel mrf-card mrf-register-form"
      onSubmit={onSubmit}
      noValidate
    >
      <h3>Member Registration Form</h3>

      {submitError && (
        <div className="mrf-notice is-error" role="alert">
          {submitError}
        </div>
      )}

      <div className="mrf-photo-box">
        <div className="mrf-photo-preview">
          {photoUrl ? (
            <img src={photoUrl} alt="Member preview" />
          ) : (
            <span>No Photo</span>
          )}
        </div>

        <div className="mrf-photo-controls">
          <strong>Member Photo</strong>
          <small className="muted">
            {PHOTO_HINT} For a partial registration, add the photo after settlement.
          </small>
          <input
            ref={fileInputRef}
            type="file"
            accept={PHOTO_TYPES}
            onChange={onImageFile}
            className="mrf-file-input"
          />
          <div className="mrf-photo-btns">
            <button
              type="button"
              className="button secondary"
              onClick={onReplaceImage}
            >
              {photoUrl ? 'Change Photo' : 'Upload Photo'}
            </button>
            {photoUrl && (
              <button
                type="button"
                className="button secondary"
                onClick={onRemoveImage}
              >
                Remove Photo
              </button>
            )}
          </div>
          {safeErrors.image && (
            <small className="field-error" role="alert">
              {safeErrors.image}
            </small>
          )}
        </div>
      </div>

      <div className="mrf-form-grid">
        <label className={safeErrors.full_name ? 'has-error' : ''}>
          <span>Full Name *</span>
          <input
            type="text"
            name="full_name"
            value={form?.full_name || ''}
            onChange={onTextChange}
            placeholder="Enter name"
            aria-invalid={Boolean(safeErrors.full_name)}
          />
          {safeErrors.full_name && (
            <small className="field-error" role="alert">
              {safeErrors.full_name}
            </small>
          )}
        </label>

        <label className={safeErrors.phone ? 'has-error' : ''}>
          <span>Phone Number *</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={11}
            name="phone"
            value={form?.phone || '09'}
            onChange={onTextChange}
            placeholder="09770000000"
            aria-invalid={Boolean(safeErrors.phone)}
          />
          {safeErrors.phone && (
            <small className="field-error" role="alert">
              {safeErrors.phone}
            </small>
          )}
        </label>

        <label className={safeErrors.email ? 'has-error' : ''}>
          <span>Email</span>
          <input
            type="email"
            name="email"
            value={form?.email || ''}
            onChange={onTextChange}
            placeholder="member@gmail.com"
            aria-invalid={Boolean(safeErrors.email)}
          />
          {safeErrors.email && (
            <small className="field-error" role="alert">
              {safeErrors.email}
            </small>
          )}
        </label>

        <label className={safeErrors.start_date ? 'has-error' : ''}>
          <span>Start Date</span>
          <input
            type="date"
            name="start_date"
            value={form?.start_date || ''}
            onChange={onTextChange}
            disabled={!isRenewalMode}
            aria-invalid={Boolean(safeErrors.start_date)}
          />
          {safeErrors.start_date && (
            <small className="field-error" role="alert">
              {safeErrors.start_date}
            </small>
          )}
        </label>

        <label className={safeErrors.promotion_id ? 'has-error' : ''}>
          <span>Promotion</span>
          <select
            name="promotion_id"
            value={form?.promotion_id ?? ''}
            onChange={onPromoChange}
            aria-invalid={Boolean(safeErrors.promotion_id)}
          >
            <option value="">No promotion</option>
            {safePromos.map((promo, idx) => {
              const promoId = promo?.promotion_id ?? promo?.id ?? `promo-${idx}`;
              return (
                <option key={String(promoId)} value={String(promoId)}>
                  {formatPromoOptionLabel(promo)}
                </option>
              );
            })}
          </select>
          {safeErrors.promotion_id && (
            <small className="field-error" role="alert">
              {safeErrors.promotion_id}
            </small>
          )}
        </label>
      </div>

      {matchedExistingMember && (
        <div className="mrf-notice is-warning" role="status">
          <strong>Existing Member Found</strong>
          <p>
            A member with this phone number or email is already registered:{' '}
            <strong>{matchedExistingMember.full_name}</strong> (Code:{' '}
            <strong>{matchedExistingMember.member_code || 'N/A'}</strong>). Please
            use Plan Switch or Renewal instead of creating a new member.
          </p>
        </div>
      )}

      <div className="mrf-bar-between">
        <button
          type="button"
          className="button secondary"
          onClick={handleBackClick}
        >
          Back
        </button>
        <button
          type="submit"
          className="button primary"
          disabled={!canProceed}
        >
          Proceed to Payment
        </button>
      </div>
    </form>
  );
}
