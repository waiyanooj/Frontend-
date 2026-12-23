import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button';
import {
  DAILY_PASS_TIERS,
  buildDailyPassPlanPayload,
  isDailyPassTier,
  sanitizeMoneyInput,
  toMoneyInput,
  validateMoneyInput
} from '../../../lib/planInput.js';

function toSafePrimitiveText(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return '';
  return String(val);
}

function splitFacilitiesText(value) {
  return toSafePrimitiveText(value)
    .split(/[,،，၊\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseFacilitiesToText(source) {
  if (!source) return '';

  if (Array.isArray(source)) {
    return source
      .map((item) => toSafePrimitiveText(item).trim())
      .filter(Boolean)
      .join(', ');
  }

  if (typeof source === 'string') {
    const trimmed = source.trim();
    if (!trimmed) return '';

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => toSafePrimitiveText(item).trim())
            .filter(Boolean)
            .join(', ');
        }
      } catch {
        // JSON string မဟုတ်ရင် comma-separated string အတိုင်း ဆက်စစ်မယ်
      }
    }

    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .join(', ');
  }

  return '';
}

const EMPTY_DAILY_PASS = {
  tier: '',
  price: '',
  facilitiesText: '',
  status: 'active'
};

export default function DailyPassForm({
  editingPass,
  onSubmit,
  onCancel
}) {
  const isEdit = Boolean(editingPass);
  const [form, setForm] = useState(EMPTY_DAILY_PASS);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setErrors({});
    if (editingPass && typeof editingPass === 'object') {
      const rawFacilities = editingPass.facilities ?? editingPass.benefits ?? [];

      setForm({
        tier: toSafePrimitiveText(editingPass.tier || editingPass.name || '')
          .trim()
          .toLowerCase(),
        price: toMoneyInput(editingPass.price),
        facilitiesText: parseFacilitiesToText(rawFacilities),
        status: editingPass.status === 'inactive' ? 'inactive' : 'active'
      });
    } else {
      setForm(EMPTY_DAILY_PASS);
    }
  }, [editingPass]);

  function handleChange(e) {
    const { name, value } = e.target;

    let nextValue = toSafePrimitiveText(value);
    if (name === 'price') {
      nextValue = sanitizeMoneyInput(nextValue);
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
    const cleanTier = toSafePrimitiveText(form.tier).trim().toLowerCase();
    const priceResult = validateMoneyInput(form.price, { allowZero: false });
    const trimmedFacilities = toSafePrimitiveText(form.facilitiesText).trim();
    const facilityItems = splitFacilitiesText(trimmedFacilities);

    if (!isDailyPassTier(cleanTier)) {
      nextErrors.tier = 'Please select Express, Standard, or Premium.';
    }

    if (!priceResult.ok) {
      nextErrors.price = priceResult.error;
    }

    if (facilityItems.length === 0) {
      nextErrors.facilitiesText = 'Please enter at least one facility.';
    }

    return nextErrors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const cleanTier = toSafePrimitiveText(form.tier).trim().toLowerCase();
    const facilities = splitFacilitiesText(form.facilitiesText);
    const priceResult = validateMoneyInput(form.price, { allowZero: false });

    const payload = buildDailyPassPlanPayload({
      tier: cleanTier,
      price: priceResult.value,
      facilities,
      status: isEdit ? form.status : 'active',
      ...(isEdit ? {} : { announced: false })
    });

    try {
      await onSubmit(payload);
    } catch (err) {
      const message =
        typeof err === 'string'
          ? err
          : typeof err?.message === 'string' && err.message
            ? err.message
            : 'Failed to save daily pass plan.';
      setErrors((prev) => ({ ...prev, form: message }));
    }
  }

  return (
    <form className="panel pl-form" onSubmit={handleSubmit} noValidate>
      <div className="pl-form__top">
        <h3>{isEdit ? 'Edit Daily Pass Plan' : 'New Daily Pass Plan'}</h3>
        <span className="badge green">Admin</span>
      </div>

      {errors.form && <small className="pl-error">{toSafePrimitiveText(errors.form)}</small>}

      <div className="pl-form__grid">
        <label>
          <span>Tier *</span>
          <select
            name="tier"
            value={toSafePrimitiveText(form.tier)}
            onChange={handleChange}
            required
          >
            <option value="">Select tier</option>
            {DAILY_PASS_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {tier.charAt(0).toUpperCase() + tier.slice(1)}
              </option>
            ))}
          </select>
          {errors.tier && <small className="pl-error">{toSafePrimitiveText(errors.tier)}</small>}
        </label>

        <label>
          <span>Price *</span>
          <input
            type="text"
            inputMode="decimal"
            name="price"
            value={toSafePrimitiveText(form.price)}
            onChange={handleChange}
            placeholder="8000.00"
          />
          {errors.price && <small className="pl-error">{toSafePrimitiveText(errors.price)}</small>}
        </label>

        <p className="muted pl-field--full">
          Daily pass prices are stored in MMK; currency is not stored per plan.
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
          <span>Facilities (comma separated) *</span>
          <input
            type="text"
            name="facilitiesText"
            value={toSafePrimitiveText(form.facilitiesText)}
            onChange={handleChange}
            placeholder="Gym floor, Locker, Shower"
          />
          {errors.facilitiesText && (
            <small className="pl-error">{toSafePrimitiveText(errors.facilitiesText)}</small>
          )}
        </label>
      </div>

      <div className="form-actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary">
          {isEdit ? 'Save Changes' : 'Create Pass'}
        </Button>
      </div>
    </form>
  );
}
