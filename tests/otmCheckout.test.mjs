import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkoutMethods, preparePaymentProof } from '../src/features/payments/api/checkout.js';
import { submitMemberRegistration } from '../src/features/members/api/memberRegisterApi.js';
import { calculatePassPricing, createDailyPassSale } from '../src/features/dailyPass/api/dailyPassApi.js';
import { getDailyPassStatus } from '../src/features/dailyPass/utils/dailyPassStatus.js';

const sale = {
  plan: { id: 3, tier: 'standard', price: '6000.00', status: 'active', announced: true },
  fullName: 'Test Guest', phone: '09000000000', joinedDate: '2026-12-28',
  finalAmount: 6000, paidAmount: 6000, paymentMethod: 'cash',
};

test('card and recurring billing cannot submit a membership or daily sale', async () => {
  assert.deepEqual(checkoutMethods.map(option => option.id), ['cash', 'mobile_banking']);
  const noRequest = () => assert.fail('must not submit');
  for (const method of ['stripe', 'stripe_onetime', 'visa', 'card']) {
    await assert.rejects(createDailyPassSale({ ...sale, paymentMethod: method }, noRequest), /cash or mobile/);
    await assert.rejects(submitMemberRegistration({
      form: { payment_method: method }, authenticatedRequest: noRequest,
    }), /cash or mobile/);
  }
  await assert.rejects(submitMemberRegistration({
    form: { payment_method: 'cash', billing_mode: 'auto_recurring' }, authenticatedRequest: noRequest,
  }), /one-time/);
});

test('daily sale uses a full payment, server receipt and server guest validity', async () => {
  const result = await createDailyPassSale(sale, async (method, path, { json }) => {
    assert.equal(method, 'post');
    assert.equal(path, '/payments/daily-pass/checkout');
    assert.equal(json.plan_id, 3);
    assert.equal(json.guest_name, sale.fullName);
    assert.equal(json.paid_amount, sale.finalAmount);
    assert.equal(json.receipt_no, undefined);
    assert.equal(json.status, 'paid');
    return {
      payment: {
        payment_id: 11, payment_type: 'daily', receipt_no: 'PAS-11',
        status: 'paid', remaining_amount: '0.00', paid_amount_snapshot: '6000.00',
      },
      guest: { guestId: 7, activeUntil: '2026-12-31', visitCount: 4 },
      daily_pass_id: 3,
    };
  });
  assert.equal(result.receipt_no, 'PAS-11');
  assert.equal(result.guest_id, 7);
  assert.equal(result.valid_until_date, '2026-12-31');
  assert.equal(result.paid_amount_snapshot, 6000);
  assert.equal(getDailyPassStatus(result, '2026-12-30'), 'Active');
  assert.equal(getDailyPassStatus({ ...result, guest_status: 'blocked' }, '2026-12-30'), 'Inactive');
  assert.equal(getDailyPassStatus({ ...result, payment: { status: 'failed' } }, '2026-12-30'), 'Inactive');
});

test('daily sale rejects partial, draft, unconfirmed and offline payments', async () => {
  const noRequest = () => assert.fail('must not submit');
  await assert.rejects(createDailyPassSale({ ...sale, paidAmount: 4000 }, noRequest), /in full/);
  await assert.rejects(createDailyPassSale({
    ...sale, plan: { ...sale.plan, announced: false },
  }, noRequest), /announced/);
  await assert.rejects(createDailyPassSale(sale, async () => ({})), /not confirmed/);
  await assert.rejects(createDailyPassSale(sale, async () => { throw new Error('offline'); }), /offline/);
  const pricing = calculatePassPricing({
    plan: { price: '6005.00' }, promo: { benefit_type: 'discount_percent', discount_percent: 15 },
  });
  assert.equal(pricing.finalAmount, 5104.25);
});

test('payment proof is resized to fit the JSON body and invalid types are rejected', async (t) => {
  await assert.rejects(preparePaymentProof({ type: 'image/svg+xml' }), /JPEG/);
  const bitmap = { width: 2200, height: 1200, close: t.mock.fn() };
  globalThis.createImageBitmap = async () => bitmap;
  globalThis.document = { createElement: () => ({
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toDataURL() { return 'data:image/jpeg;base64,' + 'a'.repeat(this.width * 70); },
  }) };
  t.after(() => {
    delete globalThis.createImageBitmap;
    delete globalThis.document;
  });
  const proof = await preparePaymentProof({ type: 'image/png' });
  assert.ok(proof.length <= 90 * 1024);
  assert.equal(bitmap.close.mock.callCount(), 1);
});
