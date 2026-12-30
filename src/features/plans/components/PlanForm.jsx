import { useState } from 'react';
import Button from '../../../components/ui/Button';
import {
  buildMembershipPlanPayload,
  sanitizeEnglishTier,
  sanitizeMoneyInput,
  sanitizePositiveInteger,
  toMembershipPlanFormValues,
  validateMoneyInput
} from '../../../lib/planInput.js';

const ENGLISH_TIER_REGEX = /^[A-Za-z\s-]+$/;
const BENEFITS_REGEX = /^[A-Za-z0-9\s,&%()./+-]+$/;

export default function PlanForm({
  title = 'Plan',
  durationLabel = 'Duration',
  defaultDuration = 1,
  editingPlan,
  onSubmit,
  onCancel
}) {
  const isEdit = Boolean(editingPlan);
  const [form, setForm] = useState(() => toMembershipPlanFormValues(editingPlan, defaultDuration));
  const [errors, setErrors] = useState({});

  function handleStrictNumberKeyDown(e) {
    if (
      e.key === ' ' ||
      e.key === '-' ||
      e.key === '+' ||
      e.key === 'e' ||
      e.key === 'E'
    ) {
      e.preventDefault();
    }
  }

  function handleChange(e) {
    const { name, value } = e.target;

    let nextValue = value;
    if (name === 'tier') {
      nextValue = sanitizeEnglishTier(value);
    } else if (name === 'duration') {
      nextValue = sanitizePositiveInteger(value);
    } else if (name === 'price') {
      nextValue = sanitizeMoneyInput(value);
    }

    setForm((prev) => ({ ...prev, [name]: nextValue }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  }

  function handleToggleStatus() {
    setForm((prev) => ({
      ...prev,
      status: prev.status === 'active' ? 'inactive' : 'active'
    }));
  }

  function validateForm() {
    const nextErrors = {};
    const trimmedName = form.name.trim();
    const cleanTier = sanitizeEnglishTier(form.tier).trim();
    const cleanDuration = sanitizePositiveInteger(form.duration);
    const priceResult = validateMoneyInput(form.price, { allowZero: false });

    if (!trimmedName || trimmedName.length < 2) {
      nextErrors.name = 'Plan name must be at least 2 characters.';
    }

    if (!cleanTier || !ENGLISH_TIER_REGEX.test(cleanTier)) {
      nextErrors.tier =
        'Tier must contain English letters only (Express, Standard, Premium).';
    }

    if (
      !cleanDuration ||
      Number.isNaN(Number(cleanDuration)) ||
      Number(cleanDuration) < 1 ||
      Number(cleanDuration) > 1200
    ) {
      nextErrors.duration = `${durationLabel} must be a whole number from 1 to 1200.`;
    }

    if (!priceResult.ok) {
      nextErrors.price = priceResult.error;
    }

    if (form.benefitsText.trim() && !BENEFITS_REGEX.test(form.benefitsText.trim())) {
      nextErrors.benefitsText =
        'Benefits can include letters, numbers, spaces, commas, and common symbols (& % / + - . parentheses).';
    }

    return nextErrors;
  }

  function handleSubmit(e) {
    e.preventDefault();
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const benefits = form.benefitsText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const priceResult = validateMoneyInput(form.price, { allowZero: false });
    const payload = buildMembershipPlanPayload({
      name: form.name.trim(),
      tier: sanitizeEnglishTier(form.tier).trim(),
      duration: Number(sanitizePositiveInteger(form.duration)),
      price: priceResult.value,
      facilities: benefits,
      status: isEdit ? form.status : 'active'
    });

    onSubmit(payload);
  }

  return (
    <form className="panel pl-form" onSubmit={handleSubmit} noValidate>
      <div className="pl-form__top">
        <h3>{isEdit ? `Edit ${title}` : `New ${title}`}</h3>
        <span className="badge green">Admin</span>
      </div>

      <div className="pl-form__grid">
        <label>
          <span>Plan Name *</span>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="e.g. Monthly Standard"
          />
          {errors.name && <small className="pl-error">{errors.name}</small>}
        </label>

        <label>
          <span>Tier *</span>
          <select
            name="tier"
            value={form.tier}
            onChange={handleChange}
            required
          >
            <option value="">Select tier</option>
            {[...new Set(['Express', 'Standard', 'Premium', form.tier].filter(Boolean))].map((tier) => (
              <option key={tier} value={tier}>{tier}</option>
            ))}
          </select>
          {errors.tier && <small className="pl-error">{errors.tier}</small>}
        </label>

        <label>
          <span>{durationLabel} *</span>
          <input
            type="text"
            inputMode="numeric"
            name="duration"
            value={form.duration}
            onKeyDown={handleStrictNumberKeyDown}
            onChange={handleChange}
            placeholder="1"
          />
          {errors.duration && <small className="pl-error">{errors.duration}</small>}
        </label>

        <label>
          <span>Price *</span>
          <input
            type="text"
            inputMode="decimal"
            name="price"
            value={form.price}
            onChange={handleChange}
            placeholder="65000.00"
          />
          {errors.price && <small className="pl-error">{errors.price}</small>}
        </label>

        <p className="muted pl-field--full">
          Registration fees are configured centrally in Membership Settings and are not
          stored on individual plans. Plan currency is displayed as MMK.
        </p>

        {isEdit && (
          <div className="pl-field-inline">
            <span>Status Switch</span>
            <button
              type="button"
              role="switch"
              aria-checked={form.status === 'active'}
              className={`pl-switch ${form.status === 'active' ? 'is-on' : 'is-off'}`}
              onClick={handleToggleStatus}
            >
              <span className="pl-switch__thumb" />
              <span className="pl-switch__label">
                {form.status === 'active' ? 'Active' : 'Inactive'}
              </span>
            </button>
          </div>
        )}

        <label className="pl-field--full">
          <span>Benefits / Included Items (comma separated)</span>
          <input
            type="text"
            name="benefitsText"
            value={form.benefitsText}
            onChange={handleChange}
            placeholder="Gym floor access, Locker & shower"
          />
          {errors.benefitsText && (
            <small className="pl-error">{errors.benefitsText}</small>
          )}
        </label>
      </div>

      <div className="form-actions">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary">
          {isEdit ? 'Save Changes' : 'Create Plan'}
        </Button>
      </div>
    </form>
  );
}
