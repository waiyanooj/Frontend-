export function isDailyPassPlanAvailable(plan) {
  if (!plan || typeof plan !== 'object') return false;
  if (plan.active === false || plan.is_active === false) return false;
  return String(plan.status || '').trim().toLowerCase() === 'active' &&
    [true, 1, '1'].includes(plan.announced);
}
