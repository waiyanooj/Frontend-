// import { test } from 'node:test';
// import assert from 'node:assert/strict';
// import {
//   canManualSettleRow,
//   isRowAlreadySettled,
//   normalizePaymentRecord,
//   normalizeType,
//   settlePaymentViaApi,
// } from '../src/features/payments/api/paymentsApi.js';
// import { clearBackendAccessToken } from '../src/features/auth/api/backendAuth.js';

// test('payment status is based on outstanding balance, not stale paid status', () => {
//   const payment = normalizePaymentRecord({
//     payment_id: 1,
//     status: 'paid',
//     paid_amount: 500,
//     base_amount: 1000,
//     remaining_amount: 500,
//   });

//   assert.equal(payment.status, 'partial');
// });

// test('original partial payment keeps its first receipt amount after settlement', () => {
//   const payment = normalizePaymentRecord({
//     payment_id: 1,
//     status: 'partial',
//     original_paid_amount_snapshot: 4000,
//     paid_amount: 10000,
//     remaining_amount: 0,
//   });

//   assert.equal(payment.paid_amount, 4000);
// });

// test('normalized payment keeps database ID separate from payment ID', () => {
//   const payment = normalizePaymentRecord({
//     id: 105,
//     payment_id: 42,
//     receipt_no: 'PAY-42',
//   });

//   assert.equal(payment.id, 105);
//   assert.equal(payment.payment_id, 42);
// });

// test('settlement preserves the database ID and payment identifier', async () => {
//   const originalFetch = globalThis.fetch;
//   const requests = [];
//   clearBackendAccessToken();
//   globalThis.fetch = async (url, options = {}) => {
//     requests.push({ url: String(url), options });
//     if (String(url).endsWith('/auth/refresh')) {
//       return {
//         ok: false,
//         status: 401,
//         json: async () => ({}),
//       };
//     }
//     return {
//       ok: true,
//       status: 200,
//       json: async () => ({ data: { payment: { id: 8 } } }),
//     };
//   };

//   try {
//     const result = await settlePaymentViaApi(105, {
//       id: 105,
//       payment_id: 42,
//       receipt_no: 'PAY-42',
//     });
//     assert.equal(result.payment.id, 8);
//     assert.equal(
//       requests.some(({ url }) => url.endsWith('/payments/settle')),
//       true
//     );
//     const settleRequest = requests.find(({ url }) =>
//       url.endsWith('/payments/settle')
//     );
//     const requestBody = JSON.parse(settleRequest.options.body);
//     assert.equal(requestBody.id, 105);
//     assert.equal(requestBody.payment_id, 42);
//     assert.equal(requestBody.receipt_no, 'PAY-42');
//   } finally {
//     globalThis.fetch = originalFetch;
//     clearBackendAccessToken();
//   }
// });

// test('daily pass lifecycle status is not shown as payment status', () => {
//   const payment = normalizePaymentRecord({
//     daily_pass_id: 7,
//     payment_type: 'daily',
//     status: 'active',
//     paid_amount: 1000,
//     base_amount: 1000,
//     remaining_amount: 0,
//   });

//   assert.equal(payment.status, 'paid');
// });

// test('daily pass payment aliases stay out of the membership tab', () => {
//   for (const paymentType of ['DailyPass', 'Daily Pass Payment', 'daily_pass_payment']) {
//     assert.equal(normalizeType(paymentType), 'daily');
//   }
//   assert.equal(
//     normalizePaymentRecord({
//       payment_type: 'DailyPass',
//       subscription_id: 'SUB-123',
//     }).payment_type,
//     'daily'
//   );
//   assert.equal(normalizeType('', { class_id: 7, guest_id: 2 }), 'class');
// });

// test('pending, failed, and refunded payment states are preserved', () => {
//   for (const status of ['pending', 'failed', 'refunded']) {
//     assert.equal(normalizePaymentRecord({ status }).status, status);
//   }
// });

// test('mobile provider is normalized from nested payment records', () => {
//   const payment = normalizePaymentRecord({
//     payment_type: 'daily',
//     payment: { mobile_provider: 'WavePay' },
//   });

//   assert.equal(payment.mobile_provider, 'WavePay');
// });

// test('a remaining balance stays settleable after a prior settlement transaction', () => {
//   const originalPayment = {
//     payment_id: 1,
//     remaining_amount: 500,
//     status: 'partial',
//   };
//   const payments = [
//     originalPayment,
//     {
//       payment_id: 2,
//       settled_from_payment_id: 1,
//       amount: 500,
//       remaining_amount: 0,
//       status: 'paid',
//     },
//   ];

//   assert.equal(isRowAlreadySettled(originalPayment, payments), false);
//   assert.equal(canManualSettleRow(originalPayment, payments), true);
//   assert.equal(
//     isRowAlreadySettled({ ...originalPayment, remaining_amount: 0 }, payments),
//     true
//   );
// });
