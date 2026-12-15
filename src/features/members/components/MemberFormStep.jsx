import money from '../../../utils/formatCurrency';

export default function MemberFormStep({
  form,
  pricing,
  activePromos = [],
  isRenewalMode = false,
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

  return (
    <form className="panel mrf-card mrf-register-form" onSubmit={onSubmit} noValidate>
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
          <span>Register Fee</span>
          <input
            type="text"
            readOnly
            value={money(pricing?.registerFee ?? 0)}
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
              const promoLabel = promo?.title || promo?.name || '';
              return (
                <option key={String(promoId)} value={String(promoId)}>
                  {promo?.code ? `${promo.code} — ${promoLabel}` : promoLabel}
                </option>
              );
            })}
          </select>
        </label>
      </div>

      <div className="mrf-bar-between">
        <button type="button" className="button secondary" onClick={onBack}>
          Back
        </button>
        <button type="submit" className="button primary">
          Preview
        </button>
      </div>
    </form>
  );
}
