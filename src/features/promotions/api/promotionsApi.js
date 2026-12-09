function getAuthToken() {
  try {
    return (
      localStorage.getItem('token') ||
      localStorage.getItem('accessToken') ||
      sessionStorage.getItem('token') ||
      sessionStorage.getItem('accessToken') ||
      ''
    );
  } catch {
    return '';
  }
}

export function normalizeDescriptionJson(rawDescription) {
  if (rawDescription === undefined || rawDescription === null) return null;

  if (Array.isArray(rawDescription)) {
    const cleaned = rawDescription
      .map((item) => String(item).trim())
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
            .map((item) => String(item).trim())
            .filter(Boolean);
          return cleaned.length > 0 ? cleaned : null;
        }
      } catch {
        // fallback to line split
      }
    }

    const cleaned = trimmed
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : null;
  }

  return null;
}

function normalizePromotion(item) {
  if (!item || typeof item !== 'object') return item;
  const id = item.promotion_id ?? item.id;
  return {
    ...item,
    id,
    promotion_id: item.promotion_id ?? id,
    description: normalizeDescriptionJson(item.description),
  };
}

async function request(url, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(url, {
    ...options,
    headers,
  });

  let payload = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await res.json();
  }

  if (!res.ok) {
    const message =
      payload?.message ||
      payload?.error ||
      `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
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
  async getPromotions() {
    const payload = await request('/api/promotions', { method: 'GET' });
    return extractList(payload);
  },

  async getPromotionById(id) {
    const payload = await request(`/api/promotions/${encodeURIComponent(id)}`, {
      method: 'GET',
    });
    return extractItem(payload);
  },

  async createPromotion(data) {
    const bodyData = {
      ...data,
      description: normalizeDescriptionJson(data?.description),
    };
    const payload = await request('/api/promotions', {
      method: 'POST',
      body: JSON.stringify(bodyData),
    });
    return extractItem(payload);
  },

  async updatePromotion(id, data) {
    const bodyData = {
      ...data,
      description: normalizeDescriptionJson(data?.description),
    };
    const payload = await request(`/api/promotions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(bodyData),
    });
    return extractItem(payload);
  },

  async announcePromotion(id) {
    const payload = await request(
      `/api/promotions/${encodeURIComponent(id)}/announce`,
      { method: 'PATCH' }
    );
    return extractItem(payload);
  },
};