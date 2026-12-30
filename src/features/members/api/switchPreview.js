import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';

export async function fetchSwitchPreview({ memberId, planId, startDate, promoCode }, request = authenticatedApiRequest) {
  const query = new URLSearchParams({ plan_id: String(planId) });
  if (startDate) query.set('start_date', startDate);
  if (promoCode) query.set('promo_code', promoCode);
  const result = await request('get', `/members/${encodeURIComponent(memberId)}/switch-preview?${query}`);
  const amount = (value) => {
    if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) return NaN;
    return Number(value);
  };
  const payable = amount(result?.payable_after_credit);
  const appliedCredit = amount(result?.credit?.applied_credit);
  if (!Number.isFinite(payable) || payable < 0 || !Number.isFinite(appliedCredit) || appliedCredit < 0) {
    throw new Error('The server returned an invalid plan switch preview.');
  }
  const credit = result.credit || {};
  const availableCredit = amount(
    credit.available_credit ?? credit.current_balance ?? credit.credit_balance ??
    credit.balance_before ?? credit.balance
  );
  const remainingCredit = amount(
    credit.remaining_credit ?? credit.remaining_balance ?? credit.balance_after
  );
  return {
    payable,
    appliedCredit,
    availableCredit: Number.isFinite(availableCredit) ? availableCredit : null,
    remainingCredit: Number.isFinite(remainingCredit) ? remainingCredit : null,
    pricing: result.pricing,
  };
}

export function createSwitchPreviewLoader(fetchPreview, onChange) {
  let generation = 0;
  return {
    async load(key, args) {
      const current = ++generation;
      onChange({ key, preview: null, error: '' });
      try {
        const preview = await fetchPreview(args);
        if (current === generation) onChange({ key, preview, error: '' });
      } catch (error) {
        if (current === generation) onChange({ key, preview: null, error: error?.message || 'Unable to load plan switch pricing.' });
      }
    },
    invalidate() { generation += 1; },
  };
}
