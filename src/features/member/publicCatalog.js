import { httpClient } from '../../lib/httpClient.js';
import formatCurrency from '../../utils/formatCurrency.js';

const sections = {
  plans: 'membership-plans',
  passes: 'daily-pass-plans',
  promotions: 'promotions',
  trainers: 'trainers',
  classes: 'classes',
};

function validCatalogRow(section, row) {
  if (row?.id == null) return false;
  if (section === 'plans' || section === 'passes') {
    return Array.isArray(row.facilities) && row.price != null && Number.isFinite(Number(row.price));
  }
  if (section === 'promotions') {
    return (row.description == null || Array.isArray(row.description))
      && (!row.end_date || Number.isFinite(Date.parse(row.end_date)));
  }
  if (section === 'classes') {
    return typeof row.trainer?.name === 'string' && Date.parse(row.starts_at) < Date.parse(row.ends_at);
  }
  return row.session_rate != null && Number.isFinite(Number(row.session_rate));
}

export async function getPublicCatalog(section, signal, client = httpClient) {
  if (!Object.hasOwn(sections, section)) throw new Error('Unknown catalog section.');
  const response = await client.get('/public/' + sections[section], { signal, credentials: 'omit' });
  if (!Array.isArray(response?.data) || !response.data.every(row => validCatalogRow(section, row))) {
    throw new Error('Unexpected catalog response.');
  }
  return response.data;
}

export function offerBenefit(offer) {
  switch (offer.benefit_type) {
    case 'discount_percent': return Number(offer.discount_percent) + '% off';
    case 'discount_amount': return formatCurrency(offer.discount_amount) + ' off';
    case 'bonus_days': return offer.bonus_days + (offer.bonus_days === 1 ? ' bonus day' : ' bonus days');
    default: return 'Special offer';
  }
}

export const offerTargets = {
  membership: 'Memberships',
  daily_pass: 'Daily passes',
  both: 'Memberships and daily passes',
};

const schedule = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Rangoon', weekday: 'short', day: 'numeric', month: 'short',
  hour: '2-digit', minute: '2-digit',
});

export function classTime(session) {
  return schedule.formatRange(new Date(session.starts_at), new Date(session.ends_at));
}
