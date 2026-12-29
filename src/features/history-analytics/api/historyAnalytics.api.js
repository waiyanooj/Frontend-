import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';

export async function fetchHistoryAnalytics({ category, fromDate, toDate, search, signal } = {}, request = authenticatedApiRequest) {
  if (fromDate && toDate && fromDate > toDate) throw new Error('End date must be on or after start date.');
  const params = new URLSearchParams();
  if (category && category !== 'all') params.set('category', category);
  if (search?.trim()) params.set('search', search.trim());
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  const path = '/history-analytics' + (params.size ? '?' + params : '');
  const { data } = await request('get', path, { signal });
  if (!data?.summary?.currencySummaries || !Array.isArray(data.changeLogs) || !Array.isArray(data.salesSnapshots)) {
    throw new Error('Invalid history response.');
  }
  return data;
}

const monthInYangon = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Rangoon', month: 'numeric' });

export async function fetchVerifiedIncome(year, signal, request = authenticatedApiRequest) {
  if (!/^\d{4}$/.test(year) || year < 2000 || year > 2100) throw new Error('Choose a year from 2000 to 2100.');
  const { data } = await request('get', '/income-analytics/payments?year=' + year, { signal });
  if (!Array.isArray(data?.payments)) throw new Error('Invalid income response.');
  const months = Array.from({ length: 12 }, () => ({ count: 0, cents: 0 }));
  for (const payment of data.payments) {
    const date = Date.parse(payment.paid_at);
    const cents = Math.round(Number(payment.amount) * 100);
    if (!Number.isFinite(date) || !Number.isSafeInteger(cents) || cents <= 0 ||
        payment.verification_status !== 'verified' || !['partial', 'paid'].includes(payment.status)) {
      throw new Error('Invalid verified payment.');
    }
    const month = months[Number(monthInYangon.format(date)) - 1];
    month.count++;
    month.cents += cents;
  }
  return months;
}
