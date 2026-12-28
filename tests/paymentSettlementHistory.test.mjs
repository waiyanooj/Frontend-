import { test } from 'node:test';
import {
  fetchVerificationQueue,
  reviewPayment,
  verifyPayments,
} from '../src/features/payments/api/verificationApi.js';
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

test('a live remaining balance from the server already reflects its paid installments', () => {
  const original = normalizePaymentRecord({
    payment_id: 41, receipt_no: 'REG-41', paid_amount_snapshot: 40000,
    base_amount_snapshot: 50000, remaining_amount: 7500, status: 'partial',
  });
  const installment = {
    payment_id: 42, settled_from_payment_id: 41, amount: 2500,
    status: 'paid', remaining_amount: 0,
  };
  const history = [original, installment];
  assert.equal(getOutstandingBalance(original, history), 7500);
  assert.equal(canManualSettleRow(original, history), true);
  assert.equal(canManualSettleRow(installment, history), false);
  assert.equal(original.paid_amount, 40000);
});

test('review queue loads every authenticated page and includes settlements', async () => {
  const calls = [];
  const result = await fetchVerificationQueue(async (method, path) => {
    calls.push({ method, path });
    return { data: [{ payment_id: calls.length }], total_pages: 2 };
  });
  assert.deepEqual(result.map((row) => row.payment_id), [1, 2]);
  assert.equal(calls[0].method, 'get');
  assert.match(calls[0].path, /^\/verifications\/queue\?verification_status=pending,flagged&include_settlements=true&limit=100&page=1$/);
  assert.match(calls[1].path, /page=2$/);
  await assert.rejects(fetchVerificationQueue(async () => ({})), /Invalid/);
});

test('reviews send authenticated mutations with a reason and enforce bulk limits', async () => {
  const calls = [];
  const request = async (...args) => calls.push(args);
  await reviewPayment('R/24', 'flag', '  Ask the cashier  ', request);
  await reviewPayment(24, 'verify', null, request);
  await verifyPayments([42, 42, 43], request);
  assert.deepEqual(calls, [
    ['post', '/verifications/payments/R%2F24/flag', { json: { verification_note: 'Ask the cashier' }, csrf: true }],
    ['post', '/verifications/payments/24/verify', { json: {}, csrf: true }],
    ['post', '/verifications/payments/bulk-verify', { json: { payment_ids: ['42', '43'] }, csrf: true }],
  ]);
  assert.throws(() => reviewPayment(24, 'reject', ' ', request), /reason/);
  assert.throws(() => verifyPayments(Array.from({ length: 101 }, (_, i) => i + 1), request), /100/);
  assert.equal(calls.length, 3);
});
