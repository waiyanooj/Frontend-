import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button';

const ENGLISH_TIER_REGEX = /^[A-Za-z\s-]+$/;
const FACILITIES_REGEX = /^[A-Za-z0-9\s,&()./+-]+$/;

function toSafePrimitiveText(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return '';
  return String(val);
}

function sanitizeEnglishTier(value) {
  return toSafePrimitiveText(value).replace(/[^A-Za-z\s-]/g, '');
}

// ရှေ့ဆုံး (leading) 0 တွေကိုပဲ ဖြုတ်ပြီး နောက်ပိုင်း 0 တွေကို ရိုက်လို့ရအောင် ထားမယ်
function sanitizePositiveNumber(value) {
  return toSafePrimitiveText(value).replace(/[^0-9]/g, '').replace(/^0+/, '');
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
  currency: 'MMK',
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
        tier: sanitizeEnglishTier(editingPass.tier || editingPass.name || ''),
        price:
          editingPass.price !== undefined &&
          editingPass.price !== null &&
          typeof editingPass.price !== 'object'
            ? sanitizePositiveNumber(String(editingPass.price))
            : '',
        currency: toSafePrimitiveText(editingPass.currency || 'MMK').toUpperCase(),
        facilitiesText: parseFacilitiesToText(rawFacilities),
        status: editingPass.status === 'inactive' ? 'inactive' : 'active'
      });
    } else {
      setForm(EMPTY_DAILY_PASS);
    }
  }, [editingPass]);

  // ရှေ့ဆုံးမှာ 0 နဲ့ spacebar ပဲ ပိတ်ပြီး နောက်နေရာတွေမှာ 0 ရိုက်လို့ရမယ်
  function handleStrictPriceKeyDown(e) {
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

    let nextValue = toSafePrimitiveText(value);
    if (name === 'tier') {
      nextValue = sanitizeEnglishTier(nextValue);
    } else if (name === 'price') {
      nextValue = sanitizePositiveNumber(nextValue);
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
    const cleanTier = sanitizeEnglishTier(form.tier).trim();
    const cleanPrice = sanitizePositiveNumber(form.price);
    const cleanCurrency = toSafePrimitiveText(form.currency).trim();
    const trimmedFacilities = toSafePrimitiveText(form.facilitiesText).trim();

    if (!cleanTier || !ENGLISH_TIER_REGEX.test(cleanTier)) {
      nextErrors.tier =
        'Tier must contain English letters only (Express, Standard, Premium).';
    }

    if (!cleanPrice || Number.isNaN(Number(cleanPrice)) || Number(cleanPrice) < 1) {
      nextErrors.price = 'Price cannot be empty, space, or start with 0.';
    }

    if (!cleanCurrency) {
      nextErrors.currency = 'Currency is required.';
    }

    if (!trimmedFacilities) {
      nextErrors.facilitiesText = 'Please enter at least one facility.';
    } else if (!FACILITIES_REGEX.test(trimmedFacilities)) {
      nextErrors.facilitiesText =
        'Facilities can include letters, numbers, spaces, and commas.';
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

    const cleanTier = sanitizeEnglishTier(form.tier).trim();
    const facilities = toSafePrimitiveText(form.facilitiesText)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const payload = {
      name: `${cleanTier} Pass`,
      tier: cleanTier,
      price: Number(sanitizePositiveNumber(form.price)),
      currency: toSafePrimitiveText(form.currency || 'MMK').trim().toUpperCase(),
      facilities
    };

    if (isEdit) {
      payload.status = form.status;
    } else {
      payload.status = 'active';
      payload.announced = false;
    }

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
          <input
            type="text"
            name="tier"
            value={toSafePrimitiveText(form.tier)}
            onChange={handleChange}
            placeholder="Express, Standard, Premium"
          />
          {errors.tier && <small className="pl-error">{toSafePrimitiveText(errors.tier)}</small>}
        </label>

        <label>
          <span>Price *</span>
          <input
            type="text"
            inputMode="numeric"
            name="price"
            value={toSafePrimitiveText(form.price)}
            onKeyDown={handleStrictPriceKeyDown}
            onChange={handleChange}
            placeholder="8000"
          />
          {errors.price && <small className="pl-error">{toSafePrimitiveText(errors.price)}</small>}
        </label>

        <label>
          <span>Currency *</span>
          <input
            type="text"
            name="currency"
            value={toSafePrimitiveText(form.currency)}
            onChange={handleChange}
            placeholder="MMK"
            maxLength={3}
            required
          />
          {errors.currency && <small className="pl-error">{toSafePrimitiveText(errors.currency)}</small>}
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
