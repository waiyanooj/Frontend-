import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  buildDailyPassPlanUpdatePayload,
  isDailyPassPlanActive,
  mergeDailyPassPlanUpdate,
} from '../src/features/dailyPass/utils/dailyPassPlanUpdate.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('persisted backend status overrides stale active fields after daily pass updates', () => {
  const stalePlan = {
    id: 1,
    plan_id: 1,
    tier: 'express',
    price: '2335.67',
    status: 'inactive',
    active: true,
    is_active: true,
  };

  assert.equal(isDailyPassPlanActive(stalePlan), false);
  assert.deepEqual(
    buildDailyPassPlanUpdatePayload(stalePlan, { price: '2400.00' }),
    {
      tier: 'express',
      price: '2400.00',
      status: 'inactive',
    }
  );

  const merged = mergeDailyPassPlanUpdate(
    stalePlan,
    { status: 'inactive' },
    { status: 'inactive', price: '2335.67' }
  );

  assert.equal(merged.active, undefined);
  assert.equal(merged.is_active, undefined);
  assert.equal(merged.status, 'inactive');
  assert.equal(isDailyPassPlanActive(merged), false);

  assert.equal(
    isDailyPassPlanActive({ status: 'active', active: false, is_active: false }),
    true
  );
  assert.equal(isDailyPassPlanActive({ active: false }), false);
});

test('routed daily pass plan page restores Baka announcement workflow and keeps existing actions', () => {
  const source = read('../src/features/dailyPass/pages/DailyPassPlanPage.jsx');

  assert.match(
    source,
    /import \{ canCreate, canUpdate \} from '\.\.\/\.\.\/\.\.\/config\/permissions\.js'/
  );
  assert.match(source, /canUpdate\(role, 'daily-package'\)/);
  assert.match(
    source,
    /async function handleAnnounce\(plan\)[\s\S]*?await plansApi\.announceDailyPassPlan\(targetId\);[\s\S]*?const reloaded = await loadPlansFromApi\(\);[\s\S]*?setNotice/
  );
  assert.match(source, /\{plan\.announced \? 'Announced' : 'Draft'\}/);
  assert.match(source, /canAnnouncePlan && !plan\.announced/);
  assert.match(source, /onClick=\{\(\) => handleAnnounce\(plan\)\}/);
  assert.match(source, /mergeDailyPassPlanUpdate\(targetPlan, payload, savedRecord\)/);
  assert.match(source, /\+ Add Pass/);
  assert.match(source, /\{active \? 'Disable' : 'Enable'\}/);
  assert.match(source, /Edit Plan/);
  assert.match(source, /Sell Daily Pass/);
});
