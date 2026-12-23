import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwitchPreviewLoader, fetchSwitchPreview } from '../src/features/members/api/switchPreview.js';

test('switch preview requests authoritative plan, date and promotion and validates money', async () => {
  const calls = [];
  const preview = await fetchSwitchPreview({ memberId: 1, planId: 2, startDate: '2026-12-23', promoCode: 'SAVE' }, async (method, path) => {
    calls.push([method, path]);
    return { payable_after_credit: 80000, credit: { applied_credit: 20000 } };
  });
  assert.equal(preview.payable, 80000);
  assert.equal(preview.appliedCredit, 20000);
  assert.deepEqual(calls, [['get', '/members/1/switch-preview?plan_id=2&start_date=2026-12-23&promo_code=SAVE']]);
  await assert.rejects(() => fetchSwitchPreview({ memberId: 1, planId: 2 }, async () => ({ payable_after_credit: false, credit: { applied_credit: 0 } })), /invalid/i);
});

test('late switch preview responses and failures cannot replace the latest result', async () => {
  const pending = [];
  const seen = [];
  const loader = createSwitchPreviewLoader((args) => new Promise((resolve, reject) => pending.push({ args, resolve, reject })), (state) => seen.push(state));
  const first = loader.load('old', { planId: 1 });
  const second = loader.load('new', { planId: 2 });
  pending[1].resolve({ payable: 80 });
  await second;
  pending[0].resolve({ payable: 100 });
  await first;
  assert.deepEqual(seen.at(-1), { key: 'new', preview: { payable: 80 }, error: '' });
  const third = loader.load('third', {});
  loader.invalidate();
  pending[2].reject(new Error('old failure'));
  await third;
  assert.equal(seen.at(-1).key, 'third');
  assert.equal(seen.at(-1).error, '');
});
