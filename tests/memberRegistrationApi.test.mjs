// import { test } from 'node:test';
// import assert from 'node:assert/strict';
// import {
//   getTodayIso,
//   submitMemberRegistration,
// } from '../src/features/members/api/memberRegisterApi.js';
// import { clearBackendAccessToken } from '../src/features/auth/api/backendAuth.js';

// test('registration date uses Myanmar local date', () => {
//   assert.equal(getTodayIso(new Date('2026-12-14T18:00:00.000Z')), '2026-12-15');
// });

// test('registration API failure is surfaced without saving local success records', async () => {
//   const originalFetch = globalThis.fetch;
//   const requests = [];
//   const savedRows = [];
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
//       ok: false,
//       status: 503,
//       json: async () => ({ message: 'Database unavailable' }),
//     };
//   };

//   try {
//     await assert.rejects(
//       submitMemberRegistration({
//         form: {
//           full_name: 'Test Member',
//           phone: '09123456789',
//           email: '',
//           image: '',
//           start_date: '2026-12-15',
//           billing_mode: 'one_time',
//           payment_method: 'cash',
//           allow_partial: false,
//           simulate_payment_fail: false,
//           reference_id: '',
//           slip_image_preview: '',
//           mobile_wallet: 'KPay',
//         },
//         selectedPlan: {
//           id: 'PLAN-1',
//           name: 'Monthly',
//           duration_months: 1,
//           price: 10000,
//           registration_fee: 0,
//           status: 'Active',
//         },
//         selectedPromo: null,
//         pricing: { registerFee: 0 },
//         effectivePaidAmount: 10000,
//         remainingBalance: 0,
//         save: (...row) => savedRows.push(row),
//       }),
//       /Database unavailable/
//     );

//     assert.equal(
//       requests.filter(({ url }) => url.endsWith('/members/register')).length,
//       1
//     );
//     const registrationRequest = requests.find(({ url }) =>
//       url.endsWith('/members/register')
//     );
//     const payload = JSON.parse(registrationRequest.options.body);
//     assert.equal(payload.fullName, 'Test Member');
//     assert.match(payload.memberCode, /^MB-\d{6}$/);
//     assert.deepEqual(savedRows, []);
//   } finally {
//     globalThis.fetch = originalFetch;
//     clearBackendAccessToken();
//   }
// });

// test('partial registration saves a pending payment without creating a member or subscription', async () => {
//   const originalFetch = globalThis.fetch;
//   const requests = [];
//   const savedRows = [];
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
//       status: 201,
//       json: async () => ({
//         payment: {
//           id: 105,
//           payment_id: 42,
//           receipt_no: 'PAY-42',
//         },
//       }),
//     };
//   };

//   try {
//     const result = await submitMemberRegistration({
//       form: {
//         full_name: 'Partial Member',
//         phone: '09123456789',
//         email: '',
//         image: '',
//         start_date: '2026-12-15',
//         billing_mode: 'one_time',
//         payment_method: 'cash',
//         allow_partial: true,
//         paid_amount_input: '4000',
//         simulate_payment_fail: false,
//         reference_id: '',
//         slip_image_preview: '',
//         mobile_wallet: 'KPay',
//       },
//       selectedPlan: {
//         id: 'PLAN-1',
//         name: 'Monthly',
//         duration_months: 1,
//         price: 10000,
//         registration_fee: 0,
//         status: 'Active',
//       },
//       selectedPromo: null,
//       pricing: { registerFee: 0 },
//       effectivePaidAmount: 4000,
//       remainingBalance: 6000,
//       save: (key, row) => savedRows.push({ key, row }),
//     });

//     assert.equal(result.type, 'warning');
//     assert.equal(
//       requests.filter(({ url }) => url.endsWith('/payments')).length,
//       1
//     );
//     assert.equal(
//       requests.some(({ url }) => url.endsWith('/members/register')),
//       false
//     );
//     const paymentSave = savedRows.find(({ key }) => key === 'payments');
//     assert.equal(paymentSave.row.payment_id, 42);
//     assert.equal(paymentSave.row.id, 105);
//     assert.equal(paymentSave.row.status, 'partial');
//     assert.equal(paymentSave.row.remaining_amount, 6000);
//     assert.equal(paymentSave.row.registration_pending, true);
//     assert.equal(
//       savedRows.some(({ key }) => key === 'members' || key === 'subscriptions'),
//       false
//     );
//   } finally {
//     globalThis.fetch = originalFetch;
//     clearBackendAccessToken();
//   }
// });
