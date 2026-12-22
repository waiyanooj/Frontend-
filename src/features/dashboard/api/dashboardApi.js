import { authenticatedFetch } from '../../auth/api/backendAuth';
import { promotionsApi } from '../../promotions/api/promotionsApi';

const API_BASE =
  import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL || '/api';

async function readList(path, listKeys = []) {
  const response = await authenticatedFetch(`${API_BASE}${path}`);
  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(body?.message || `Dashboard request failed (${response.status})`);
  }

  if (Array.isArray(body)) return body;
  for (const key of ['data', ...listKeys]) {
    if (Array.isArray(body?.[key])) return body[key];
  }
  return [];
}

async function readAllMembers() {
  const limit = 200;
  const firstResponse = await authenticatedFetch(`${API_BASE}/members?page=1&limit=${limit}`);
  const firstBody = await firstResponse.json().catch(() => null);
  if (!firstResponse.ok) {
    throw new Error(firstBody?.message || `Dashboard request failed (${firstResponse.status})`);
  }
  const firstPage = Array.isArray(firstBody)
    ? firstBody
    : firstBody?.data || firstBody?.members || [];
  const total = Number(firstBody?.total);

  if (!Number.isFinite(total) || firstPage.length >= total) {
    return firstPage;
  }

  const pageCount = Math.ceil(total / limit);
  const remainingPages = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) =>
      readList(`/members?page=${index + 2}&limit=${limit}`, ['members'])
    )
  );
  return [
    ...firstPage,
    ...remainingPages.flat(),
  ];
}

export async function fetchDashboardBackendData() {
  const [members, payments, subscriptions, promotionsResult] = await Promise.all([
    readAllMembers(),
    readList('/payments', ['payments']),
    readList('/subscriptions', ['subscriptions']),
    promotionsApi.getPromotions().then((rows) => ({ rows })).catch((error) => ({ error })),
  ]);

  return {
    members: members.map((member) => ({
      ...member,
      id: member?.id ?? member?.member_id,
    })),
    payments: payments.map((payment) => {
      const member = members.find(
        (row) => String(row?.member_id ?? row?.id) === String(payment?.member_id)
      );
      return {
        ...payment,
        id: payment?.id ?? payment?.payment_id,
        payer_name: payment?.payer_name ?? payment?.member_name ?? member?.full_name,
        paid_amount: payment?.paid_amount ?? payment?.paid_amount_snapshot ?? payment?.amount,
      };
    }),
    subscriptions: subscriptions.map((subscription) => ({
      ...subscription,
      id: subscription?.id ?? subscription?.subscription_id,
    })),
    promotions: promotionsResult.rows || [],
  };
}
