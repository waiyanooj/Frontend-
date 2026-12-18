import { useMemo } from 'react';

function normalizePhoneDigits(val = '') {
  return String(val).replace(/\D/g, '');
}

function formatPromoOptionLabel(promo) {
  const code = String(promo?.code || '').trim();
  const type = String(
    promo?.discount_type ?? promo?.discountType ?? promo?.type ?? ''
  )
    .trim()
    .toLowerCase();
  const value = Number(
    promo?.discount_value ?? promo?.discountValue ?? promo?.value ?? 0
  );
  const bonusDays = Number(promo?.bonus_days ?? promo?.bonusDays ?? 0);

  let detail = '';
  if (type === 'percentage' || type === 'percent') {
    detail = `${value.toFixed(2)}% OFF`;
  } else if (type === 'fixed' || type === 'fixed_amount' || type === 'amount') {
    detail = `${value.toLocaleString()} MMK OFF`;
  } else if (type === 'bonus_days' || type === 'days' || bonusDays > 0) {
    const days = bonusDays > 0 ? bonusDays : value;
    detail = `+${days} Bonus Day${days > 1 ? 's' : ''}`;
  } else {
    detail = String(promo?.title || promo?.name || '').trim();
  }

  if (code && detail) return `${code} — ${detail}`;
  return code || detail;
}

export default function MemberFormStep({
  form,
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

      <div className="mrf-photo-box">
        <div className="mrf-photo-preview">
          {form?.image ? (
            <img src={form.image} alt="Member preview" />
          ) : (
            <span>No Photo</span>
          )}
        </div>

        <div className="mrf-photo-controls">
          <strong>Member Photo</strong>
          <small className="muted">
            Choose an image file. Remove or replace anytime before saving.
          </small>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={onImageFile}
            className="mrf-file-input"
          />
          <div className="mrf-photo-btns">
            <button
              type="button"
              className="button secondary"
              onClick={onReplaceImage}
            >
              {form?.image ? 'Change Photo' : 'Upload Photo'}
            </button>
            {form?.image && (
              <button
                type="button"
                className="button secondary"
                onClick={onRemoveImage}
              >
                Remove Photo
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mrf-form-grid">
        <label>
          <span>Full Name *</span>
          <input
            type="text"
            name="full_name"
            value={form?.full_name || ''}
            onChange={onTextChange}
            placeholder="Enter name"
          />
        </label>

        <label>
          <span>Phone Number *</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={11}
            name="phone"
            value={form?.phone || '09'}
            onChange={onTextChange}
            placeholder="09770000000"
          />
        </label>

        <label>
          <span>Email</span>
          <input
            type="email"
            name="email"
            value={form?.email || ''}
            onChange={onTextChange}
            placeholder="member@gmail.com"
          />
        </label>

        <label>
          <span>Start Date</span>
          <input
            type="date"
            name="start_date"
            value={form?.start_date || ''}
            onChange={onTextChange}
            disabled={!isRenewalMode}
          />
        </label>

        <label>
          <span>Promotion</span>
          <select
            name="promotion_id"
            value={form?.promotion_id ?? ''}
            onChange={onPromoChange}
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
        </label>
      </div>

      {matchedExistingMember && (
        <div className="mrf-notice is-warning" role="status">
          <strong>Existing Member Found</strong>
          <p>
            ဤဖုန်းနံပါတ် / Email ဖြင့်{' '}
            <strong>{matchedExistingMember.full_name}</strong> (Code:{' '}
            <strong>{matchedExistingMember.member_code || 'N/A'}</strong>) သည်
            Member စာရင်းထဲ ရှိပြီးသား ဖြစ်နေပါသည်။ New Member အသစ်အဖြစ်
            မတင်မီ Plan Switch သို့မဟုတ် Renewal ဖြစ်မဖြစ် စစ်ဆေးပါ။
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