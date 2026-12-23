import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { canCreate, canUpdate } from '../src/config/permissions.js';
import { createPlansApi } from '../src/features/plans/api/plansApi.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('daily pass creation is restricted to the backend Admin create permission', () => {
  assert.equal(canCreate('Admin', 'daily-package'), true);
  assert.equal(canCreate('Receptionist', 'daily-package'), false);
  assert.equal(canCreate('Trainer', 'daily-package'), false);
  assert.equal(canCreate('Accountant', 'daily-package'), false);
  assert.equal(canUpdate('Admin', 'daily-package'), true);
});

test('plans API creates daily pass plans through the persisted endpoint', async () => {
  const calls = [];
  const api = createPlansApi(async (method, path, options) => {
    calls.push({ method, path, options });
    return { data: { id: 3, tier: 'express', price: '8000.00' } };
  });

  const created = await api.createDailyPassPlan({
    tier: 'Express',
    price: 8000,
    facilities: ['Gym floor'],
    status: 'active',
    announced: false
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'post');
  assert.equal(calls[0].path, '/daily-pass-plans');
  assert.deepEqual(calls[0].options.json, {
    tier: 'express',
    price: '8000',
    facilities: ['Gym floor'],
    status: 'active',
    announced: false
  });
  assert.equal(created.id, 3);
});

test('active daily pass plan page integrates Admin-only creation using DailyPassForm and persisted reload', () => {
  const source = read('../src/features/dailyPass/pages/DailyPassPlanPage.jsx');

  assert.match(source, /import DailyPassForm from '\.\.\/\.\.\/plans\/components\/DailyPassForm'/);
  assert.match(source, /import \{ plansApi \} from '\.\.\/\.\.\/plans\/api\/plansApi'/);
  assert.match(source, /import \{ canCreate, canUpdate \} from '\.\.\/\.\.\/\.\.\/config\/permissions\.js'/);
  assert.match(source, /const canCreatePlan = canCreate\(role, 'daily-package'\)/);
  assert.match(source, /\+ Add Pass/);
  assert.match(source, /editingPass=\{null\}/);
  assert.match(source, /onSubmit=\{handleCreate\}/);
  assert.match(
    source,
    /await plansApi\.createDailyPassPlan\(payload\);[\s\S]*await loadPlansFromApi\(\);/
  );
  assert.doesNotMatch(source, /Date\.now\(\)/);
  assert.doesNotMatch(source, /day-\$\{/);
  assert.doesNotMatch(source, /setPlans\(\(prev\) => \[/);
});
