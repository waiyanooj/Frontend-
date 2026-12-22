import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button';

const TIER_OPTIONS = [
  { value: 'express', label: 'Express' },
  { value: 'standard', label: 'Standard' },
  { value: 'premium', label: 'Premium' }
];

const ALLOWED_TIERS = new Set(TIER_OPTIONS.map((item) => item.value));
const BENEFITS_REGEX = /^[A-Za-z0-9\s,&%()./+-]+$/;

function normalizeTierValue(rawTier) {
  if (rawTier === undefined || rawTier === null) return '';
  const cleaned = String(rawTier).trim().toLowerCase();
  return ALLOWED_TIERS.has(cleaned) ? cleaned : '';
}

function sanitizePositiveNumber(value) {
  return value.replace(/[^0-9]/g, '').replace(/^0+/, '');
}

function normalizePriceForInput(rawPrice) {
  if (rawPrice === undefined || rawPrice === null || rawPrice === '') {
    return '';
  }
  const str = String(rawPrice).trim();
  const num = Number(str);
  if (Number.isFinite(num)) {
    const integerPart = Math.trunc(num);
    return integerPart > 0 ? String(integerPart) : '';
  }
  const beforeDot = str.split('.')[0] || '';
  return sanitizePositiveNumber(beforeDot);
}

function buildInitialState(defaultDuration = 1) {
  return {
    name: '',
    tier: '',
    duration: String(Math.max(1, Number(defaultDuration) || 1)),
    price: '',
    status: 'active',
    benefitsText: ''
  };
}

export default function PlanForm({
  title = 'Plan',
  durationLabel = 'Duration',
  defaultDuration = 1,
  editingPlan,
  onSubmit,
  onCancel
}) {
  const isEdit = Boolean(editingPlan);
  const [form, setForm] = useState(() => buildInitialState(defaultDuration));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setErrors({});
    if (editingPlan) {
      const normalizedTier = normalizeTierValue(editingPlan.tier);
      const fallbackTier = String(editingPlan.tier || '').trim().toLowerCase();

      setForm({
        name: editingPlan.name || '',
        tier: normalizedTier || fallbackTier || '',
        duration:
          sanitizePositiveNumber(String(editingPlan.duration ?? defaultDuration)) || '1',
        price:
          editingPlan.price !== undefined
            ? normalizePriceForInput(editingPlan.price)
            : '',
        status: editingPlan.status === 'inactive' ? 'inactive' : 'active',
        benefitsText: Array.isArray(editingPlan.benefits)
          ? editingPlan.benefits.join(', ')
          : ''
      });
    } else {
      setForm(buildInitialState(defaultDuration));
    }
  }, [editingPlan, defaultDuration]);

  // ရှေ့ဆုံးမှာ 0 နဲ့ spacebar ပဲ ပိတ်ပြီး နောက်နေရာတွေမှာ 0 ရိုက်လို့ရမယ်
  function handleStrictNumberKeyDown(e) {
    const isAtStartWithNoValue =
      e.key === '0' &&
      e.currentTarget.selectionStart === 0 &&
      e.currentTarget.selectionEnd === 0;

    if (
      e.key === ' ' ||
      isAtStartWithNoValue ||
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
      nextValue = value.trim().toLowerCase();
    } else if (['duration', 'price'].includes(name)) {
      nextValue = sanitizePositiveNumber(value);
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
    const normalizedTier = normalizeTierValue(form.tier);
    const cleanDuration = sanitizePositiveNumber(form.duration);
    const cleanPrice = sanitizePositiveNumber(form.price);

    if (!trimmedName || trimmedName.length < 2) {
      nextErrors.name = 'Plan name must be at least 2 characters.';
    }

    if (!normalizedTier) {
      nextErrors.tier = 'Please select a tier (Express, Standard, or Premium).';
    }

    if (!cleanDuration || Number.isNaN(Number(cleanDuration)) || Number(cleanDuration) < 1) {
      nextErrors.duration = `${durationLabel} cannot be empty, space, or start with 0.`;
    }

    if (!cleanPrice || Number.isNaN(Number(cleanPrice)) || Number(cleanPrice) < 1) {
      nextErrors.price = 'Price cannot be empty, space, or start with 0.';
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

    const payload = {
      name: form.name.trim(),
      tier: normalizeTierValue(form.tier),
      duration: Number(sanitizePositiveNumber(form.duration)),
      price: sanitizePositiveNumber(form.price),
      facilities: benefits,
      status: isEdit ? form.status : 'active'
    };

    onSubmit(payload);
  }

  const hasCustomLegacyTier = form.tier && !ALLOWED_TIERS.has(form.tier);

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
          <select name="tier" value={form.tier} onChange={handleChange}>
            <option value="">Select tier</option>
            {hasCustomLegacyTier && (
              <option value={form.tier}>{form.tier} (Legacy)</option>
            )}
            {TIER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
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
          <span>Price (MMK) *</span>
          <input
            type="text"
            inputMode="numeric"
            name="price"
            value={form.price}
            onKeyDown={handleStrictNumberKeyDown}
            onChange={handleChange}
            placeholder="65000"
          />
          {errors.price && <small className="pl-error">{errors.price}</small>}
        </label>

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

      <p className="muted">
        Registration fee is managed in Membership Settings and applies to all new members.
      </p>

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