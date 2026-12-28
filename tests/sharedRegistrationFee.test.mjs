import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subscriptionSnapshot } from '../src/lib/subscriptionRules.js';

const plan = {
  id: 'PLAN-1',
  name: 'Monthly',
  duration_months: 1,
  price: 150000,
  currency: 'MMK',
  status: 'Active',
  registration_fee: 10000,
};

test('subscription snapshots use the shared registration fee, not plan fees', () => {
  const defaultFeeSnapshot = subscriptionSnapshot(
    plan,
    null,
    '2026-12-03'
  );
  const updatedFeeSnapshot = subscriptionSnapshot(
    plan,
    null,
    '2026-12-03',
    { registrationFee: 42000 }
  );

  assert.equal(defaultFeeSnapshot.registration_fee_snapshot, 30000);
  assert.equal(defaultFeeSnapshot.final_price, 180000);
  assert.equal(updatedFeeSnapshot.registration_fee_snapshot, 42000);
  assert.equal(updatedFeeSnapshot.final_price, 192000);
});

test('renewal snapshots do not charge the shared registration fee', () => {
  const renewalSnapshot = subscriptionSnapshot(
    plan,
    null,
    '2026-12-03',
    { renewal: true, registrationFee: 42000 }
  );

  assert.equal(renewalSnapshot.registration_fee_snapshot, 0);
  assert.equal(renewalSnapshot.final_price, 150000);
});
