import test from 'node:test';
import assert from 'node:assert/strict';
import { recheckSettlement, resolveSettlement } from '../src/features/members/api/settlement.js';

const selection = {
  payment_id: '12', receipt_no: 'REG-12', remaining_amount: 70000,
  member_id: 8, subscription_id: 9, pending_registration: { full_name: 'Stale Name' },
};
const payment = {
  payment_id: 12, receipt_no: 'REG-12', payment_type: 'registration',
  payment_method: 'cash', status: 'pending', remaining_amount: '40000.00',
  member_id: null, subscription_id: null, paid_amount_snapshot: 0,
  pending_registration_data: JSON.stringify(JSON.stringify({ full_name: 'May', phone: '09123456789' })),
};

test('settlement uses only live payer details and leaves an unlinked registration unlinked', () => {
  const result = resolveSettlement(selection, [payment]);
  assert.equal(result.payer_name, 'May');
  assert.equal(result.payer_phone, '09123456789');
  assert.equal(result.member_id, null);
  assert.equal(result.subscription_id, null);
  assert.equal(result.remaining_amount, 40000);
});

test('settlement requires both identifiers on a current eligible original payment', () => {
  for (const rows of [null, [], [{ ...payment, receipt_no: 'OTHER' }, { ...payment, payment_id: 15 }]]) {
    assert.equal(resolveSettlement(selection, rows), null);
  }
  for (const changes of [
    { status: 'paid' }, { status: 'refunded' }, { remaining_amount: 0 },
    { payment_type: 'daily' }, { payment_method: 'stripe' },
    { settled_from_payment_id: 4 }, { pending_registration_data: null },
  ]) {
    assert.equal(resolveSettlement(selection, [{ ...payment, ...changes }]), null);
  }
});

test('settlement rechecks the displayed balance and linked customer before charging', () => {
  const membership = {
    ...payment, payment_type: 'membership', status: 'partial',
    member_id: 2, subscription_id: 3, pending_registration_data: null,
    member_name: 'Su', member_phone: '09234567890',
  };
  const displayed = resolveSettlement(selection, [membership]);
  assert.equal(recheckSettlement(displayed, [membership]).member_id, 2);
  assert.equal(recheckSettlement(displayed, null), null);
  for (const changes of [{ remaining_amount: 1000 }, { member_id: 5 }, { member_name: 'May' }]) {
    assert.equal(recheckSettlement(displayed, [{ ...membership, ...changes }]), null);
  }
});
