import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('plan displays distinguish empty, filtered and unavailable data', async (t) => {
  const server = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, ws: false },
  });
  t.after(() => server.close());
  const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
  const { default: EmptyPlans } = await server.ssrLoadModule('/src/features/plans/components/PlanEmptyState.jsx');
  const { default: MemberPlanStep } = await server.ssrLoadModule('/src/features/members/components/MemberPlanStep.jsx');
  const { default: PlanCard } = await server.ssrLoadModule('/src/features/plans/components/PlanCard.jsx');
  const { default: SubscriptionTable } = await server.ssrLoadModule('/src/features/subscriptions/components/SubscriptionTable.jsx');

  const empty = render(EmptyPlans, { tier: 'All', canManage: true });
  assert.match(empty, /No membership plans yet/);
  assert.match(empty, /Add Plan/);
  assert.doesNotMatch(empty, /No All|View all plans/);
  const visitor = render(EmptyPlans, { tier: 'All', dailyPass: true, canManage: false });
  assert.match(visitor, /No daily pass plans yet/);
  assert.doesNotMatch(visitor, /Add Pass/);
  const filtered = render(EmptyPlans, { tier: 'Standard' });
  assert.match(filtered, /No Standard membership plans/);
  assert.match(filtered, /View all plans/);

  assert.match(render(MemberPlanStep, { plans: [] }), /No membership plans available/);
  assert.match(render(MemberPlanStep, { loading: true }), /Loading plans/);
  assert.match(render(MemberPlanStep, { unavailable: true }), /Could not load plans/);
  assert.match(render(PlanCard, { plan: { duration: '1' } }), />1 month</);
  assert.match(render(PlanCard, { plan: { duration_months: 3 } }), />3 months</);
  assert.match(render(PlanCard, { plan: {} }), /Duration unavailable/);

  const noPlan = render(SubscriptionTable, {
    today: '2026-12-26',
    rows: [{ id: 1, plan_name: '\u2014', billing_provider: 'manual' }],
    totalCount: 1,
  });
  assert.match(noPlan, /No plan/);
  assert.doesNotMatch(noPlan, /1 mo/);
  assert.match(noPlan, /Manual/);
});
