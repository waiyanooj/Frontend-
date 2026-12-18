import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canManualSettleRow,
  getOutstandingBalance,
  normalizePaymentRecord,
} from '../src/features/payments/api/paymentsApi.js';

test('a completed settlement leaves the original receipt values historical', () => {
  const original = normalizePaymentRecord({
    payment_id: 41,
    receipt_no: 'REG-41',
    payment_type: 'registration',
    paid_amount: 40000,
    remaining_amount: 10000,
    status: 'partial',
  });
  const settlement = {
    payment_id: 42,
    receipt_no: 'REG-42',
    settled_from_payment_id: 41,
    amount: 10000,
    paid_amount: 10000,
    remaining_amount: 0,
    status: 'paid',
  };
  const history = [original, settlement];

  assert.equal(original.paid_amount, 40000);
  assert.equal(original.remaining_amount, 10000);
  assert.equal(getOutstandingBalance(original, history), 0);
  assert.equal(canManualSettleRow(original, history), false);
});

test('partial settlements reduce outstanding balance without changing original receipt', () => {
  const original = {
    payment_id: 41,
    receipt_no: 'REG-41',
    payment_type: 'registration',
    paid_amount: 40000,
    remaining_amount: 10000,
    status: 'partial',
  };
  const settlement = {
    payment_id: 42,
    settled_from_payment_id: 41,
    amount: 2500,
    remaining_amount: 0,
    status: 'paid',
  };

  assert.equal(getOutstandingBalance(original, [original, settlement]), 7500);
  assert.equal(canManualSettleRow(original, [original, settlement]), true);
  assert.equal(original.paid_amount, 40000);
  assert.equal(original.remaining_amount, 10000);
});
