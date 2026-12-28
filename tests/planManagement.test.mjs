import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import {
  buildDailyPassPlanPayload,
  buildMembershipPlanPayload,
  sanitizeMoneyInput,
  toMembershipPlanFormValues,
  toMoneyInput,
  validateMoneyInput
} from '../src/lib/planInput.js';
import { createPlansApi } from '../src/features/plans/api/plansApi.js';
import { createDailyPassPlanUpdater } from '../src/features/dailyPass/api/dailyPassApi.js';
import {
  buildDailyPassPlanUpdatePayload,
  persistDailyPassPlanUpdate
} from '../src/features/dailyPass/utils/dailyPassPlanUpdate.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('membership cards display the configured fee and never treat an unavailable fee as free', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  try {
    const { default: PlanCard } = await server.ssrLoadModule('/src/features/plans/components/PlanCard.jsx');
    const plan = { id: 1, name: 'Standard', price: 50000, registrationFee: 0 };
    const render = (registrationFee) => renderToStaticMarkup(React.createElement(PlanCard, { plan, registrationFee }));
    assert.match(render(30000), /Registration fee:.*30,000 MMK/);
    assert.match(render(0), /Registration fee:.*Free/);
    assert.doesNotMatch(render(null), /Registration fee:.*Free/);
  } finally {
    await server.close();
  }
});

test('membership plan page loads the authenticated setting and supplies it to cards', () => {
  const source = read('../src/features/plans/pages/MembershipPlansPage.jsx');
  assert.match(source, /fetchMembershipSettings\(\)/);
  assert.match(source, /registrationFee=\{registrationFee\}/);
});

test('membership edit form preserves stored decimal prices and rejects invalid amounts', () => {
  const values = toMembershipPlanFormValues({
    name: 'Monthly Standard',
    tier: 'Standard',
    duration: 1,
    price: '50000.00',
    status: 'active',
    facilities: ['Gym floor', 'Locker']
  });

  assert.equal(values.price, '50000.00');
  assert.equal(values.duration, '1');
  assert.equal(values.benefitsText, 'Gym floor, Locker');
  assert.equal(toMoneyInput('50000.00'), '50000.00');
  assert.equal(sanitizeMoneyInput('50000.00'), '50000.00');
  assert.deepEqual(validateMoneyInput('50000.00'), {
    ok: true,
    value: '50000.00',
    error: ''
  });

  for (const invalid of ['', 'abc', '-1', '50000.', '50000.123', '1.2.3', '0', '10000000000.00']) {
    assert.equal(validateMoneyInput(invalid).ok, false, `expected invalid amount: ${invalid}`);
  }
});

test('malformed monetary input is preserved during editing and rejected before submission', () => {
  for (const malformed of ['-50000', '50000.123', '1.2.3', '1e5']) {
    const edited = sanitizeMoneyInput(malformed);
    assert.equal(edited, malformed);
    const validation = validateMoneyInput(edited);
    assert.equal(validation.ok, false, `expected invalid amount: ${malformed}`);
    assert.equal(validation.value, '');
  }

  const stored = toMoneyInput('50000.00');
  assert.equal(stored, '50000.00');
  assert.equal(sanitizeMoneyInput(stored), '50000.00');
  assert.deepEqual(validateMoneyInput(sanitizeMoneyInput(stored)), {
    ok: true,
    value: '50000.00',
    error: ''
  });
});

test('membership and daily pass forms preserve raw price input and validate before submitting', () => {
  for (const path of [
    '../src/features/plans/components/PlanForm.jsx',
    '../src/features/plans/components/DailyPassForm.jsx'
  ]) {
    const source = read(path);
    const priceInput = source.match(/name="price"[\s\S]*?\/>/)?.[0] || '';
    assert.ok(priceInput, `${path} should render a price input`);
    assert.doesNotMatch(priceInput, /onKeyDown=/, path);
    assert.match(source, /if \(name === 'price'\)[\s\S]*sanitizeMoneyInput/, path);
    assert.match(source, /validateMoneyInput\(form\.price/, path);
    assert.match(
      source,
      /const validationErrors = validateForm\(\);[\s\S]*if \(Object\.keys\(validationErrors\)\.length > 0\)[\s\S]*return;/,
      path
    );
  }
});

test('membership form is wired to decimal parsing and omits unsupported fields', () => {
  const source = read('../src/features/plans/components/PlanForm.jsx');
  assert.match(source, /toMembershipPlanFormValues/);
  assert.match(source, /validateMoneyInput/);
  assert.doesNotMatch(source, /sanitizePositiveNumber/);
  assert.doesNotMatch(source, /name="currency"/);
  assert.doesNotMatch(source, /name="registrationFee"/);
});

test('membership plan API strips unsupported currency and registration fee fields', async () => {
  const input = {
    name: 'Monthly Standard',
    tier: 'Standard',
    duration: 1,
    price: '50000.00',
    registrationFee: '25000',
    currency: 'MMK',
    facilities: ['Gym'],
    status: 'active'
  };
  const expected = {
    name: 'Monthly Standard',
    tier: 'Standard',
    duration: 1,
    price: '50000.00',
    facilities: ['Gym'],
    status: 'active'
  };

  assert.deepEqual(buildMembershipPlanPayload(input), expected);

  const calls = [];
  const api = createPlansApi(async (method, path, options) => {
    calls.push({ method, path, options });
    return { data: { id: '7' } };
  });

  await api.createMembershipPlan(input);
  await api.updateMembershipPlan('7', {
    ...input,
    price: '52000.50',
    status: 'inactive'
  });

  assert.equal(calls[0].method, 'post');
  assert.equal(calls[0].path, '/membership-plans');
  assert.deepEqual(calls[0].options.json, expected);

  assert.equal(calls[1].method, 'patch');
  assert.equal(calls[1].path, '/membership-plans/7');
  assert.deepEqual(calls[1].options.json, {
    ...expected,
    price: '52000.50',
    status: 'inactive'
  });
  assert.equal('currency' in calls[1].options.json, false);
  assert.equal('registrationFee' in calls[1].options.json, false);
});

test('daily pass plan edits send only supported decimal payload fields', async () => {
  const plan = {
    id: 12,
    plan_id: 12,
    tier: 'standard',
    name: 'standard',
    price: '10000.00',
    facilities: ['Gym'],
    status: 'active',
    subtitle: 'Old description',
    durationDays: 3
  };

  const payload = buildDailyPassPlanUpdatePayload(plan, {
    name: 'standard',
    subtitle: 'ignored',
    price: '12000.00',
    durationDays: 5
  });

  assert.deepEqual(payload, {
    tier: 'standard',
    price: '12000.00',
    status: 'active'
  });
  assert.deepEqual(buildDailyPassPlanUpdatePayload(plan, { active: false }), {
    tier: 'standard',
    price: '10000.00',
    status: 'inactive'
  });

  const requests = [];
  const update = createDailyPassPlanUpdater(async (path, options) => {
    requests.push({ path, options });
    return {
      data: {
        id: 12,
        plan_id: 12,
        tier: 'standard',
        name: 'standard',
        price: '12000.00',
        facilities: ['Gym'],
        status: 'active',
        announced: false
      }
    };
  });

  const saved = await update(12, {
    name: 'standard',
    subtitle: 'ignored',
    description: 'ignored',
    price: '12000.00',
    duration_days: 5,
    durationDays: 5,
    active: true,
    is_active: true,
    status: 'active',
    currency: 'MMK'
  });

  assert.equal(requests[0].path, '/daily-pass-plans/12');
  assert.equal(requests[0].options.method, 'PATCH');
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    tier: 'standard',
    price: '12000.00',
    status: 'active'
  });
  assert.equal(saved.price, '12000.00');
  assert.deepEqual(buildDailyPassPlanPayload({ name: 'Standard', price: 12000 }), {
    tier: 'standard',
    price: '12000'
  });
});

test('daily pass plan save failures propagate without returning a local success record', async () => {
  const plan = {
    id: 12,
    plan_id: 12,
    tier: 'standard',
    name: 'standard',
    price: '10000.00',
    status: 'active'
  };
  const failure = new Error('Request body contains unsupported fields.');
  let received = null;

  await assert.rejects(
    () => persistDailyPassPlanUpdate({
      targetPlan: plan,
      patchFields: { price: '12000.00' },
      updatePlan: async (id, payload) => {
        received = { id, payload };
        throw failure;
      }
    }),
    (error) => error === failure
  );

  assert.equal(received.id, 12);
  assert.deepEqual(received.payload, {
    tier: 'standard',
    price: '12000.00',
    status: 'active'
  });

  const success = await persistDailyPassPlanUpdate({
    targetPlan: plan,
    patchFields: { price: '12000.00' },
    updatePlan: async () => ({
      data: { id: 12, price: '12000.00', status: 'active' }
    })
  });
  assert.equal(success.savedRecord.price, '12000.00');
});

test('daily pass plan page has no offline fallback that reports unsaved edits as saved', () => {
  const source = read('../src/features/dailyPass/pages/DailyPassPlanPage.jsx');
  assert.doesNotMatch(source, /Fallback to local state/);
  assert.match(source, /persistDailyPassPlanUpdate/);
  assert.match(source, /await persistPlanUpdate\(currentPlan/);
});

test('membership settings requests use the authenticated client and validate before saving', async () => {
  const calls = [];
  const api = createPlansApi(async (method, path, options) => {
    calls.push([method, path, options?.json]);
    return { data: { registration_fee: '35000.00' } };
  });
  assert.equal((await api.getMembershipSettings()).registrationFee, 35000);
  await api.updateMembershipSettings(0);
  await assert.rejects(() => api.updateMembershipSettings(-1));
  assert.deepEqual(calls, [
    ['get', '/membership-settings', undefined],
    ['patch', '/membership-settings', { registration_fee: '0' }],
  ]);
});
