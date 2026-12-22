const MONEY_PATTERN = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;
const STORED_MONEY_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/;

export const DAILY_PASS_TIERS = ['express', 'standard', 'premium'];

function toText(value) {
  if (value === null || value === undefined || typeof value === 'object') return '';
  return String(value);
}

export function sanitizeEnglishTier(value) {
  return toText(value).replace(/[^A-Za-z\s-]/g, '');
}

export function sanitizePositiveInteger(value) {
  return toText(value).replace(/[^0-9]/g, '').replace(/^0+/, '');
}

export function sanitizeMoneyInput(value) {
  return toText(value);
}

export function toMoneyInput(value) {
  if (value === null || value === undefined || typeof value === 'object') return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? String(value) : '';
  }
  const text = String(value).trim();
  if (!STORED_MONEY_PATTERN.test(text)) return '';
  return text.replace(/^0+(?=\d)/, '');
}

export function validateMoneyInput(value, { allowZero = false } = {}) {
  const text = toText(value).trim();
  if (!text) {
    return { ok: false, value: '', error: 'Amount is required.' };
  }
  if (!MONEY_PATTERN.test(text)) {
    return {
      ok: false,
      value: '',
      error: 'Amount must be a non-negative decimal with up to 10 integer digits and 2 decimal places.'
    };
  }
  if (!allowZero && !(Number(text) > 0)) {
    return { ok: false, value: '', error: 'Amount must be greater than 0.' };
  }
  return { ok: true, value: text, error: '' };
}

export function isDailyPassTier(value) {
  return DAILY_PASS_TIERS.includes(toText(value).trim().toLowerCase());
}

function parseListText(value) {
  if (Array.isArray(value)) {
    return value.map((item) => toText(item).trim()).filter(Boolean).join(', ');
  }
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => toText(item).trim()).filter(Boolean).join(', ');
      }
    } catch {
      // Fall back to comma-separated text below.
    }
  }
  return trimmed
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .join(', ');
}

export function toMembershipPlanFormValues(editingPlan, defaultDuration = 1) {
  const fallbackDuration = String(Math.max(1, Number(defaultDuration) || 1));
  if (!editingPlan || typeof editingPlan !== 'object') {
    return {
      name: '',
      tier: '',
      duration: fallbackDuration,
      price: '',
      status: 'active',
      benefitsText: ''
    };
  }

  const rawDuration =
    editingPlan.duration ??
    editingPlan.durationMonths ??
    editingPlan.duration_months ??
    defaultDuration;
  const tier = sanitizeEnglishTier(editingPlan.tier || 'Standard') || 'Standard';

  return {
    name: toText(editingPlan.name || ''),
    tier,
    duration: sanitizePositiveInteger(rawDuration) || '1',
    price: toMoneyInput(editingPlan.price),
    status: editingPlan.status === 'inactive' ? 'inactive' : 'active',
    benefitsText: parseListText(editingPlan.benefits ?? editingPlan.facilities)
  };
}

function toDecimalPayload(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : value;
  }
  if (typeof value === 'string') return value.trim();
  return value;
}

export function buildMembershipPlanPayload(payload = {}) {
  const source = payload && typeof payload === 'object' ? payload : {};
  const result = {};

  if (source.name !== undefined) result.name = source.name;
  if (source.tier !== undefined) result.tier = source.tier;

  const durationKey = ['durationMonths', 'duration_months', 'duration']
    .find((key) => source[key] !== undefined);
  if (durationKey) result[durationKey] = source[durationKey];

  if (source.price !== undefined) result.price = toDecimalPayload(source.price);
  if (source.facilities !== undefined) result.facilities = source.facilities;
  if (source.stripePriceId !== undefined) result.stripePriceId = source.stripePriceId;

  const effectiveFromKey = ['effectiveFrom', 'effective_from']
    .find((key) => source[key] !== undefined);
  if (effectiveFromKey) result[effectiveFromKey] = source[effectiveFromKey];

  const effectiveToKey = ['effectiveTo', 'effective_to']
    .find((key) => source[key] !== undefined);
  if (effectiveToKey) result[effectiveToKey] = source[effectiveToKey];

  if (source.status !== undefined) result.status = source.status;
  return result;
}

export function buildDailyPassPlanPayload(payload = {}) {
  const source = payload && typeof payload === 'object' ? payload : {};
  const result = {};
  const tierSource =
    source.tier !== undefined && source.tier !== null && String(source.tier).trim() !== ''
      ? source.tier
      : source.name;

  if (tierSource !== undefined && tierSource !== null && String(tierSource).trim() !== '') {
    result.tier = String(tierSource).trim().toLowerCase();
  }

  if (source.price !== undefined) result.price = toDecimalPayload(source.price);
  if (source.facilities !== undefined) result.facilities = source.facilities;
  if (source.status !== undefined) result.status = source.status;
  if (source.announced !== undefined) result.announced = source.announced;

  return result;
}
