import { formatMMK, sanitizePhoneInput } from '../api/dailyPassApi';

function formatPromoOption(promo) {
  const code = promo.code || promo.promo_code || 'PROMO';
  const type = promo.benefit_type || promo.benefitType;
  const discountPercent = promo.discount_percent ?? promo.discountPercent;
  const discountAmount = promo.discount_amount ?? promo.discountAmount;
  const bonusDaysRaw = promo.bonus_days ?? promo.bonusDays;

  if (type === 'discount_percent' && discountPercent != null) {
    return `${code} — ${discountPercent}% OFF`;
  }
  if (type === 'discount_amount' && discountAmount != null) {
    return `${code} — ${formatMMK(discountAmount)} OFF`;
  }
  if (type === 'bonus_days' && bonusDaysRaw != null) {
    const days = Math.max(1, Number(bonusDaysRaw) || 1);
    return `${code} — +${days} Bonus Day${days > 1 ? 's' : ''}`;
  }
  return `${code} — ${promo.title || promo.name || ''}`.trim();
}

export default function GuestRegisterStep({
  fullName,
  onChangeFullName,
  phone,
  onChangePhone,
  joinedDate,
  onChangeJoinedDate,
  promotions,
  loadingPromos,
  selectedPromoId,
  onSelectPromo,
  fieldErrors = {},
  pricing,
  error,
  onBack,
  onNext,
}) {
  const promoList = Array.isArray(promotions) ? promotions : [];
  const hasPromos = promoList.length > 0;
  const bonusDays = Math.max(
    0,
    Number(pricing?.bonusDays ?? pricing?.bonus_days ?? 0) || 0
  );
  const startLabel =
    pricing?.effectiveJoinedDate || pricing?.visit_date || joinedDate || '';
  const endLabel = pricing?.validUntilDate || pricing?.end_date || '';

  function handlePhoneChange(e) {
    onChangePhone(sanitizePhoneInput(e.target.value));
  }

  function handleFormSubmit(e) {
    if (typeof onNext === 'function') {
      onNext(e);
    }
  }

  return (
    <form className="dp-step-form" onSubmit={handleFormSubmit} noValidate>
      <h2>Guest Details</h2>

      <div className="dp-form-grid">
        <label htmlFor="dp-guest-name">
          <span>Name *</span>
          <input
            id="dp-guest-name"
            name="guest_name"
            type="text"
            placeholder="Guest full name"
            value={fullName ?? ''}
            onChange={(e) => onChangeFullName(e.target.value)}
            required
          />
          {fieldErrors.fullName && <small className="field-error" role="alert">{fieldErrors.fullName}</small>}
        </label>

        <label htmlFor="dp-guest-phone">
          <span>Phone No *</span>
          <input
            id="dp-guest-phone"
            name="guest_phone"
            type="tel"
            inputMode="numeric"
            maxLength={11}
            value={phone || '09'}
            onChange={handlePhoneChange}
            required
          />
          {fieldErrors.phone && <small className="field-error" role="alert">{fieldErrors.phone}</small>}
        </label>
      </div>

      <div className="dp-form-grid">
        <label htmlFor="dp-visit-date">
          <span>Visit Date</span>
          <input
            id="dp-visit-date"
            name="visit_date"
            type="date"
            value={joinedDate ?? ''}
            onChange={(e) => onChangeJoinedDate(e.target.value)}
          />
        </label>

        {hasPromos ? (
          <label htmlFor="dp-promotion-id">
            <span>Promotion {loadingPromos ? <small>(Loading…)</small> : null}</span>
            <select
              id="dp-promotion-id"
              name="promotion_id"
              value={selectedPromoId ?? ''}
              onChange={(e) => onSelectPromo(e.target.value)}
              disabled={loadingPromos}
            >
              <option value="">None</option>
              {promoList.map((promo, index) => {
                const id = promo.promotion_id ?? promo.id ?? index;
                return (
                  <option key={id} value={String(id)}>
                    {formatPromoOption(promo)}
                  </option>
                );
              })}
            </select>
          </label>
        ) : (
          <div className="dp-info-box">
            <span className="muted">Promotion</span>
            <strong>{loadingPromos ? 'Loading…' : 'None'}</strong>
          </div>
        )}
      </div>

      {bonusDays > 0 && startLabel && endLabel && (
        <p className="muted" style={{ marginBottom: 0 }}>
          Valid period:{' '}
          <strong>
            {startLabel} → {endLabel}
          </strong>{' '}
          (+{bonusDays} day{bonusDays > 1 ? 's' : ''})
        </p>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="dp-step-actions">
        <button type="button" className="button secondary" onClick={onBack}>
          Back
        </button>
        <button type="submit" className="button primary">
          Next: Preview
        </button>
      </div>
    </form>
  );
}
