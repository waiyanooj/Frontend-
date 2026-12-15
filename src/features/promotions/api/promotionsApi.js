import { authenticatedFetch } from '../../auth/api/backendAuth';

const VALID_APPLICABLE_TO = new Set(['membership', 'daily_pass', 'both']);
const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';

function toSafeString(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return 'Unexpected error object';
  }
}

function extractErrorMessage(payload, status) {
  const raw = payload?.message ?? payload?.error;
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim();
  }
  if (raw && typeof raw === 'object') {
    if (typeof raw.message === 'string' && raw.message.trim()) {
      return raw.message.trim();
    }
    return toSafeString(raw);
  }
  return `Request failed (${status})`;
}

function resolveId(idOrObj) {
  const rawId =
    typeof idOrObj === 'object' && idOrObj !== null
      ? idOrObj.promotion_id ?? idOrObj.id
      : idOrObj;

  if (rawId === undefined || rawId === null || rawId === '') {
    throw new Error('Invalid promotion id');
  }
  return encodeURIComponent(String(rawId));
}

export function normalizeApplicableTo(rawTarget) {
  const val = String(rawTarget || '')
    .trim()
    .toLowerCase();
  return VALID_APPLICABLE_TO.has(val) ? val : 'membership';
}

export function normalizeDescriptionJson(rawDescription) {
  if (rawDescription === undefined || rawDescription === null) return null;

  if (Array.isArray(rawDescription)) {
    const cleaned = rawDescription
      .flatMap((item) =>
        typeof item === 'object' && item !== null
          ? toSafeString(item).split(/[\r\n,]+/)
          : String(item).split(/[\r\n,]+/)
      )
      .map((part) => part.trim())
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : null;
  }

  if (typeof rawDescription === 'string') {
    const trimmed = rawDescription.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          const cleaned = parsed
            .flatMap((item) =>
              typeof item === 'object' && item !== null
                ? toSafeString(item).split(/[\r\n,]+/)
                : String(item).split(/[\r\n,]+/)
            )
            .map((part) => part.trim())
            .filter(Boolean);
          return cleaned.length > 0 ? cleaned : null;
        }
      } catch {
        // fallback to comma / newline split
      }
    }

    const cleaned = trimmed
      .split(/[\r\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : null;
  }

  if (typeof rawDescription === 'object') {
    return rawDescription;
  }

  return null;
}

function toNullableNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function normalizePromotion(item) {
  if (!item || typeof item !== 'object') return item;
  const id = item.promotion_id ?? item.id;
  return {
    ...item,
    id,
    promotion_id: item.promotion_id ?? id,
    applicable_to: normalizeApplicableTo(item.applicable_to),
    discount_percent: toNullableNumber(item.discount_percent),
    discount_amount: toNullableNumber(item.discount_amount),
    bonus_days: toNullableNumber(item.bonus_days),
    description: normalizeDescriptionJson(item.description),
  };
}

function buildPromotionPayload(data = {}) {
  return {
    ...data,
    code:
      data?.code !== undefined
        ? String(data.code).trim().toUpperCase()
        : undefined,
    applicable_to: normalizeApplicableTo(data?.applicable_to),
    discount_percent: toNullableNumber(data?.discount_percent),
    discount_amount: toNullableNumber(data?.discount_amount),
    bonus_days: toNullableNumber(data?.bonus_days),
    description: normalizeDescriptionJson(data?.description),
  };
}

async function request(url, options = {}) {
  const res = await authenticatedFetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  let payload = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await res.json();
  }

  if (!res.ok) {
    const message = extractErrorMessage(payload, res.status);
    const err = new Error(message);
    err.status = res.status;
    err.code =
      typeof payload?.error === 'object' && payload.error?.code
        ? payload.error.code
        : typeof payload?.code === 'string'
        ? payload.code
        : undefined;
    err.payload = payload;
    throw err;
  }

  return payload;
}

function extractList(payload) {
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.promotions)
    ? payload.promotions
    : [];

  return rawList.map(normalizePromotion);
}

function extractItem(payload) {
  if (!payload) return null;
  const rawItem =
    payload?.data && !Array.isArray(payload.data)
      ? payload.data
      : payload?.promotion
      ? payload.promotion
      : payload;

  return normalizePromotion(rawItem);
}

export const promotionsApi = {
  async getPromotions(params = {}) {
    const searchParams = new URLSearchParams();
    if (params.applicable_to) {
      searchParams.set(
        'applicable_to',
        normalizeApplicableTo(params.applicable_to)
      );
    }
    if (params.status) {
      searchParams.set('status', String(params.status).trim());
    }

    const qs = searchParams.toString();
    const url = qs
      ? `${API_BASE}/promotions?${qs}`
      : `${API_BASE}/promotions`;
    const payload = await request(url, { method: 'GET' });
    return extractList(payload);
  },

  async getPromotionById(id) {
    const encodedId = resolveId(id);
    const payload = await request(`${API_BASE}/promotions/${encodedId}`, {
      method: 'GET',
    });
    return extractItem(payload);
  },

  async createPromotion(data) {
    const bodyData = buildPromotionPayload(data);
    const payload = await request(`${API_BASE}/promotions`, {
      method: 'POST',
      body: JSON.stringify(bodyData),
    });
    return extractItem(payload);
  },

  async updatePromotion(id, data) {
    const encodedId = resolveId(id);
    const bodyData = buildPromotionPayload(data);
    const payload = await request(`${API_BASE}/promotions/${encodedId}`, {
      method: 'PUT',
      body: JSON.stringify(bodyData),
    });
    return extractItem(payload);
  },

  async announcePromotion(id) {
    const encodedId = resolveId(id);
    const payload = await request(`${API_BASE}/promotions/${encodedId}/announce`, {
      method: 'PATCH',
    });
    return extractItem(payload);
  },
};