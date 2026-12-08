import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button';

const ENGLISH_TIER_REGEX = /^[A-Za-z\s-]+$/;
const BENEFITS_REGEX = /^[A-Za-z0-9\s,&()./+-]+$/;

function sanitizeEnglishTier(value) {
  return value.replace(/[^A-Za-z\s-]/g, '');
}

// ရှေ့ဆုံး (leading) 0 တွေကိုပဲ ဖြုတ်ပြီး နောက်ပိုင်း 0 တွေကို ရိုက်လို့ရအောင် ထားမယ်
function sanitizePositiveNumber(value) {
  return value.replace(/[^0-9]/g, '').replace(/^0+/, '');
}

function buildInitialState(defaultDuration = 1, defaultCurrency = 'MMK') {
  return {
    name: '',
    tier: '',
    duration: String(Math.max(1, Number(defaultDuration) || 1)),
    price: '',
    registrationFee: '50000',
    currency: defaultCurrency,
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
      setForm({
        name: editingPlan.name || '',
        tier: sanitizeEnglishTier(editingPlan.tier || 'Standard') || 'Standard',
        duration:
          sanitizePositiveNumber(String(editingPlan.duration ?? defaultDuration)) || '1',
        price:
          editingPlan.price !== undefined
            ? sanitizePositiveNumber(String(editingPlan.price))
            : '',
        registrationFee:
          editingPlan.registrationFee !== undefined
            ? sanitizePositiveNumber(String(editingPlan.registrationFee)) || '50000'
            : '50000',
        currency: editingPlan.currency || 'MMK',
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
      nextValue = sanitizeEnglishTier(value);
    } else if (['duration', 'price', 'registrationFee'].includes(name)) {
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
    const cleanTier = sanitizeEnglishTier(form.tier).trim();
    const cleanDuration = sanitizePositiveNumber(form.duration);
    const cleanPrice = sanitizePositiveNumber(form.price);
    const cleanRegFee = sanitizePositiveNumber(form.registrationFee);

    if (!trimmedName || trimmedName.length < 2) {
      nextErrors.name = 'Plan name must be at least 2 characters.';
    }

    if (!cleanTier || !ENGLISH_TIER_REGEX.test(cleanTier)) {
      nextErrors.tier =
        'Tier must contain English letters only (Express, Standard, Premium).';
    }

    if (!cleanDuration || Number.isNaN(Number(cleanDuration)) || Number(cleanDuration) < 1) {
      nextErrors.duration = `${durationLabel} cannot be empty, space, or start with 0.`;
    }

    if (!cleanPrice || Number.isNaN(Number(cleanPrice)) || Number(cleanPrice) < 1) {
      nextErrors.price = 'Price cannot be empty, space, or start with 0.';
    }

    if (!cleanRegFee || Number.isNaN(Number(cleanRegFee)) || Number(cleanRegFee) < 1) {
      nextErrors.registrationFee =
        'Registration fee cannot be empty, space, or start with 0.';
    }

    if (form.benefitsText.trim() && !BENEFITS_REGEX.test(form.benefitsText.trim())) {
      nextErrors.benefitsText =
        'Benefits can include letters, numbers, spaces, and commas.';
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
      tier: sanitizeEnglishTier(form.tier).trim(),
      duration: Number(sanitizePositiveNumber(form.duration)),
      price: Number(sanitizePositiveNumber(form.price)),
      registrationFee: Number(sanitizePositiveNumber(form.registrationFee)),
      currency: (form.currency || 'MMK').trim().toUpperCase(),
      benefits
    };

    if (isEdit) {
      payload.status = form.status;
    } else {
      payload.status = 'active';
      payload.announced = false;
    }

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
          <input
            type="text"
            name="tier"
            value={form.tier}
            onChange={handleChange}
            placeholder="Express, Standard, Premium"
          />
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
            inputMode="numeric"
            name="price"
            value={form.price}
            onKeyDown={handleStrictNumberKeyDown}
            onChange={handleChange}
            placeholder="65000"
          />
          {errors.price && <small className="pl-error">{errors.price}</small>}
        </label>

        <label>
          <span>Registration Fee *</span>
          <input
            type="text"
            inputMode="numeric"
            name="registrationFee"
            value={form.registrationFee}
            onKeyDown={handleStrictNumberKeyDown}
            onChange={handleChange}
            placeholder="50000"
          />
          {errors.registrationFee && (
            <small className="pl-error">{errors.registrationFee}</small>
          )}
        </label>

        <label>
          <span>Currency</span>
          <input
            type="text"
            name="currency"
            value={form.currency}
            onChange={handleChange}
          />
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