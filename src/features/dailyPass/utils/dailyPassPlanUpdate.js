import { buildDailyPassPlanPayload } from '../../../lib/planInput.js';

export function isDailyPassPlanActive(plan) {
  if (
    plan?.status !== undefined &&
    plan?.status !== null &&
    String(plan.status).trim() !== ''
  ) {
    return String(plan.status).toLowerCase() === 'active';
  }
  if (plan?.active !== undefined) return Boolean(plan.active);
  if (plan?.is_active !== undefined) return Boolean(plan.is_active);
  return true;
}

export function mergeDailyPassPlanUpdate(targetPlan, payload, savedRecord) {
  const target = targetPlan && typeof targetPlan === 'object' ? targetPlan : {};
  const nextPayload = payload && typeof payload === 'object' ? payload : {};
  const saved =
    savedRecord && typeof savedRecord === 'object' ? savedRecord : {};

  return {
    ...target,
    ...nextPayload,
    ...saved,
    active: undefined,
    is_active: undefined,
  };
}

export function buildDailyPassPlanUpdatePayload(targetPlan, patchFields = {}) {
  const target = targetPlan && typeof targetPlan === 'object' ? targetPlan : {};
  const patch = patchFields && typeof patchFields === 'object' ? patchFields : {};
  const nextActive =
    patch.active !== undefined ? Boolean(patch.active) : isDailyPassPlanActive(target);
  const status =
    patch.status !== undefined ? patch.status : nextActive ? 'active' : 'inactive';
  const tier = patch.tier ?? patch.name ?? target.tier ?? target.name ?? '';
  const price = patch.price ?? target.price ?? '';

  return buildDailyPassPlanPayload({
    tier,
    price,
    status,
    ...(patch.facilities !== undefined ? { facilities: patch.facilities } : {})
  });
}

export async function persistDailyPassPlanUpdate({
  targetPlan,
  patchFields = {},
  updatePlan
} = {}) {
  const targetId = targetPlan?.plan_id ?? targetPlan?.id;
  if (targetId === undefined || targetId === null || targetId === '') {
    throw new Error('Missing daily pass plan id for update.');
  }
  if (typeof updatePlan !== 'function') {
    throw new TypeError('A daily pass plan update function is required.');
  }

  const payload = buildDailyPassPlanUpdatePayload(targetPlan, patchFields);
  const response = await updatePlan(targetId, payload);
  const savedRecord = response?.data || response?.plan || response;
  return {
    id: targetId,
    payload,
    savedRecord: savedRecord && typeof savedRecord === 'object' ? savedRecord : null
  };
}
