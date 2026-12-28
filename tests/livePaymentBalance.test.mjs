import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canManualSettleRow,
  getOutstandingBalance,
  normalizePaymentRecord,
} from '../src/features/payments/api/paymentsApi.js';

const payment = {
  payment_id: 41,
  base_amount_snapshot: '50000.00',
  paid_amount_snapshot: '40000.00',
  remaining_amount: '7500.00',
  status: 'partial',
};
const settlement = { settled_from_payment_id: 41, amount: 2500, status: 'paid' };

test('the server balance already includes linked settlements', () => {
  for (const row of [payment, normalizePaymentRecord(payment)]) {
    assert.equal(getOutstandingBalance(row, [settlement]), 7500);
    assert.equal(canManualSettleRow(row, [settlement]), true);
  }
  const paid = normalizePaymentRecord({ ...payment, remaining_amount: 0, status: 'paid' });
  assert.equal(getOutstandingBalance(paid, [settlement]), 0);
  assert.equal(canManualSettleRow(paid), false);
});

test('only completed payments count towards historical receipt balances', () => {
  const receipt = { payment_id: 41, original_remaining_amount_snapshot: 10000 };
  const history = ['failed', 'pending', 'refunded', 'void'].map(status => ({ ...settlement, status }));
  assert.equal(getOutstandingBalance(receipt, [settlement, ...history]), 7500);
  assert.equal(canManualSettleRow({ ...payment, status: 'failed' }), false);
});
