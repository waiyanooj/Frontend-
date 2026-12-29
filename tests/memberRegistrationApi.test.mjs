import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  buildRegistrationReceiptItem,
  calculateMemberPricing,
  fetchMembershipSettings,
  normalizeRegistrationResponse,
  submitMemberRegistration,
} from '../src/features/members/api/memberRegisterApi.js';
import { normalizeSettlementResponse } from '../src/features/payments/api/paymentsApi.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const PLAN = {
  id: 'PLAN-1',
  plan_id: 'PLAN-1',
  name: 'Monthly',
  duration_months: 1,
  price: 50000,
  status: 'Active',
};

const BASE_FORM = {
  full_name: 'Test Member',
  phone: '09123456789',
  email: '',
  image: '',
  start_date: '2026-12-23',
  promotion_id: '',
  billing_mode: 'one_time',
  payment_method: 'cash',
  mobile_wallet: 'KPay',
  allow_partial: false,
  paid_amount_input: '',
  reference_id: '',
  slip_image_name: '',
  slip_image_preview: '',
  simulate_payment_fail: false,
};

function makeRegistrationResponse({
  planPrice = 50000,
  registerFee = 30000,
  planDiscount = 0,
  feeDiscount = 0,
  paidAmount,
  status,
  promoCode = null,
  pendingFullName = 'Test Member',
} = {}) {
  const baseAmount = planPrice + registerFee;
  const discountAmount = planDiscount + feeDiscount;
  const netTotal = Math.max(0, baseAmount - discountAmount);
  const effectivePaid =
    paidAmount === undefined ? netTotal : Math.max(0, Number(paidAmount));
  const remainingAmount = Math.max(0, netTotal - effectivePaid);
  const paymentStatus =
    status ||
    (remainingAmount > 0
      ? effectivePaid > 0
        ? 'partial'
        : 'pending'
      : 'paid');
  const pendingRegistration =
    remainingAmount > 0
      ? {
          full_name: pendingFullName,
          phone: '09123456789',
          plan_id: 'PLAN-1',
          plan_name_snapshot: 'Monthly',
          base_price_snapshot: planPrice,
          registration_fee_snapshot: registerFee,
          discount_amount_snapshot: discountAmount,
          final_amount_snapshot: netTotal,
          promo_code_snapshot: promoCode,
        }
      : null;
  const payment = {
    payment_id: 101,
    receipt_no: 'REG-2026-0001',
    payment_type: 'registration',
    status: paymentStatus,
    amount: effectivePaid,
    paid_amount_snapshot: effectivePaid,
    base_amount_snapshot: baseAmount,
    discount_amount_snapshot: discountAmount,
    remaining_amount: remainingAmount,
    pending_registration_data: pendingRegistration
      ? JSON.stringify(pendingRegistration)
      : null,
    payment_method: 'cash',
    reference_id: null,
    paid_at:
      paymentStatus === 'pending' ? null : '2026-12-23T03:00:00.000Z',
    created_at: '2026-12-23T03:00:00.000Z',
    item_name_snapshot: 'Monthly (Registration)',
    promo_code_snapshot: promoCode,
  };
  const member =
    paymentStatus === 'paid'
      ? {
          member_id: 5,
          member_code: 'MEM-000005',
          full_name: pendingFullName,
          phone: '09123456789',
          status: 'active',
        }
      : null;
  const subscription =
    paymentStatus === 'paid'
      ? {
          subscription_id: 7,
          subscription_code: 'SUB-000007',
          member_id: 5,
          plan_id: 'PLAN-1',
          plan_name_snapshot: 'Monthly',
          duration_months_snapshot: 1,
          start_date: '2026-12-23',
          end_date: '2027-01-21',
          registration_fee_snapshot: registerFee,
          discount_amount_snapshot: discountAmount,
          final_amount_snapshot: netTotal,
          status: 'active',
        }
      : null;

  return {
    message: 'Member registered successfully.',
    member,
    subscription,
    payment,
  };
}

function makeSaveRecorder() {
  const saved = [];
  const save = (key, row) => {
    saved.push({ key, row });
  };
  return { saved, save };
}

test('configured registration fee comes from the server settings contract', async () => {
  const calls = [];
  const settings = await fetchMembershipSettings(async (method, path, options) => {
    calls.push({ method, path, options });
    return { registration_fee: 30000 };
  });

  assert.deepEqual(settings, { registrationFee: 30000, registration_fee: 30000 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'get');
  assert.equal(calls[0].path, '/membership-settings');

  await assert.rejects(
    () => fetchMembershipSettings(async () => ({ registration_fee: null })),
    /valid configured registration fee/
  );
  await assert.rejects(
    () =>
      fetchMembershipSettings(async () => {
        throw new Error('Settings unavailable');
      }),
    /Settings unavailable/
  );
});

test('registration fee rejects coercible non-money values', async () => {
  for (const value of [false, true, [], [0], {}, '   ', '0x10', '1e2']) {
    await assert.rejects(() => fetchMembershipSettings(async () => ({ registration_fee: value })), /valid configured registration fee/);
  }
  for (const value of [0, '0', '30000.50', 30000.5]) {
    assert.equal((await fetchMembershipSettings(async () => ({ registration_fee: value }))).registrationFee, Number(value));
  }
});

test('switch payment reconciliation accounts for authoritative applied credit', () => {
  const response = makeRegistrationResponse({ planPrice: 100000, registerFee: 0, paidAmount: 80000 });
  response.payment.remaining_amount = 0;
  response.payment.status = 'paid';
  response.member = { member_id: 1 };
  response.subscription = { subscription_id: 2 };
  response.credit = { applied_credit: 20000 };
  assert.equal(normalizeRegistrationResponse(response).paymentStatus, 'paid');
  response.credit.applied_credit = 10000;
  assert.equal(normalizeRegistrationResponse(response).paymentStatus, 'unconfirmed');
  response.credit.applied_credit = true;
  assert.equal(normalizeRegistrationResponse(response).paymentStatus, 'unconfirmed');
  response.payment.base_amount_snapshot = 100050;
  response.payment.paid_amount_snapshot = 80100;
  response.credit.applied_credit = 20000;
  assert.equal(normalizeRegistrationResponse(response).paymentStatus, 'paid');
});

test('configured 30,000 registration fee is applied instead of a hardcoded 10,000', () => {
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    selectedPromo: null,
    startDate: '2026-12-23',
    registrationFee: 30000,
  });

  assert.equal(pricing.planPrice, 50000);
  assert.equal(pricing.registerFee, 30000);
  assert.equal(pricing.finalPrice, 80000);

  const withoutConfiguredFee = calculateMemberPricing({
    selectedPlan: PLAN,
    selectedPromo: null,
    startDate: '2026-12-23',
  });
  assert.equal(withoutConfiguredFee.registerFee, 0);
  assert.equal(withoutConfiguredFee.finalPrice, 50000);

  const apiSource = read('../src/features/members/api/memberRegisterApi.js');
  const pageSource = read('../src/features/members/pages/MemberRegisterPage.jsx');
  assert.doesNotMatch(apiSource, /DEFAULT_REGISTER_FEE|10000/);
  assert.doesNotMatch(pageSource, /DEFAULT_REGISTER_FEE|10000/);
});

test('full registration payment uses the authoritative 80,000 server response', async () => {
  const requests = [];
  const { saved, save } = makeSaveRecorder();
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2026-12-23',
    registrationFee: 30000,
  });

  const result = await submitMemberRegistration({
    form: { ...BASE_FORM },
    selectedPlan: PLAN,
    selectedPromo: null,
    pricing,
    effectivePaidAmount: 80000,
    remainingBalance: 0,
    save,
    authenticatedRequest: async (method, path, options) => {
      requests.push({ method, path, options });
      return makeRegistrationResponse({ paidAmount: 80000 });
    },
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'post');
  assert.equal(requests[0].path, '/members/register');
  assert.equal(requests[0].options.csrf, true);
  assert.equal(requests[0].options.json.full_name, 'Test Member');
  assert.equal('image' in requests[0].options.json, false);
  assert.equal(requests[0].options.json.plan_id, 'PLAN-1');
  assert.equal(requests[0].options.json.paid_amount, 80000);
  assert.equal(requests[0].options.json.start_date, '2026-12-23');
  assert.equal('register_fee' in requests[0].options.json, false);
  assert.equal('remaining_amount' in requests[0].options.json, false);

  assert.equal(result.type, 'success');
  assert.equal(result.isRegistrationComplete, true);
  assert.equal(result.paymentStatus, 'paid');
  assert.equal(result.statusBadge, 'paid');
  assert.equal(result.paidAmount, 80000);
  assert.equal(result.remainingAmount, 0);
  assert.equal(result.baseAmount, 80000);
  assert.equal(result.discountAmount, 0);
  assert.equal(result.receiptNo, 'REG-2026-0001');
  assert.equal(result.memberCode, 'MEM-000005');
  assert.equal(result.subscriptionId, 'SUB-000007');

  assert.deepEqual(
    saved.map(({ key }) => key).sort(),
    ['members', 'payments', 'subscriptions']
  );
  const savedPayment = saved.find(({ key }) => key === 'payments').row;
  assert.equal(savedPayment.status, 'paid');
  assert.equal(savedPayment.amount, 80000);
  assert.equal(savedPayment.paid_amount, 80000);
  assert.equal(savedPayment.remaining_amount, 0);
  assert.equal(savedPayment.base_amount_snapshot, 80000);
  assert.equal(savedPayment.receipt_no, 'REG-2026-0001');

  const receipt = buildRegistrationReceiptItem({
    result,
    pricing,
    selectedPlan: PLAN,
    selectedPromo: null,
    form: BASE_FORM,
  });
  assert.equal(receipt.base_amount, 80000);
  assert.equal(receipt.discount_amount, 0);
  assert.equal(receipt.paid_amount, 80000);
  assert.equal(receipt.remaining_amount, 0);
  assert.equal(receipt.status, 'paid');
});

test('partial payment 60,000 records 20,000 outstanding without creating a member or subscription', async () => {
  const requests = [];
  const { saved, save } = makeSaveRecorder();
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2026-12-23',
    registrationFee: 30000,
  });

  const result = await submitMemberRegistration({
    form: { ...BASE_FORM, allow_partial: true, paid_amount_input: '60000' },
    selectedPlan: PLAN,
    selectedPromo: null,
    pricing,
    effectivePaidAmount: 60000,
    remainingBalance: 20000,
    save,
    authenticatedRequest: async (method, path, options) => {
      requests.push({ method, path, options });
      return makeRegistrationResponse({ paidAmount: 60000 });
    },
  });

  assert.equal(requests[0].path, '/members/register');
  assert.equal(requests[0].options.json.paid_amount, 60000);
  assert.equal(result.type, 'warning');
  assert.equal(result.isRegistrationComplete, false);
  assert.equal(result.paymentStatus, 'partial');
  assert.equal(result.statusBadge, 'partial');
  assert.equal(result.paidAmount, 60000);
  assert.equal(result.remainingAmount, 20000);
  assert.equal(result.baseAmount, 80000);
  assert.equal(result.memberId, null);
  assert.equal(result.subscriptionId, null);
  assert.equal(result.pendingRegistration.registration_fee_snapshot, 30000);

  assert.deepEqual(saved.map(({ key }) => key), ['payments']);
  const savedPayment = saved[0].row;
  assert.equal(savedPayment.status, 'partial');
  assert.equal(savedPayment.amount, 60000);
  assert.equal(savedPayment.paid_amount_snapshot, 60000);
  assert.equal(savedPayment.remaining_amount, 20000);
  assert.equal(savedPayment.registration_pending, true);
  assert.equal(savedPayment.member_id, null);
  assert.equal(savedPayment.subscription_id, null);

  const receipt = buildRegistrationReceiptItem({
    result,
    pricing,
    selectedPlan: PLAN,
    selectedPromo: null,
    form: { ...BASE_FORM, allow_partial: true },
  });
  assert.equal(receipt.base_amount, 80000);
  assert.equal(receipt.discount_amount, 0);
  assert.equal(receipt.paid_amount, 60000);
  assert.equal(receipt.remaining_amount, 20000);
  assert.equal(receipt.status, 'partial');
});

test('zero payment keeps the full outstanding balance pending and never shows success', async () => {
  const requests = [];
  const { saved, save } = makeSaveRecorder();
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2026-12-23',
    registrationFee: 30000,
  });

  const result = await submitMemberRegistration({
    form: { ...BASE_FORM, allow_partial: true, paid_amount_input: '0' },
    selectedPlan: PLAN,
    selectedPromo: null,
    pricing,
    effectivePaidAmount: 0,
    remainingBalance: 80000,
    save,
    authenticatedRequest: async (method, path, options) => {
      requests.push({ method, path, options });
      return makeRegistrationResponse({ paidAmount: 0 });
    },
  });

  assert.equal(requests[0].options.json.paid_amount, 0);
  assert.equal(result.type, 'warning');
  assert.equal(result.isRegistrationComplete, false);
  assert.equal(result.paymentStatus, 'pending');
  assert.equal(result.statusBadge, 'pending');
  assert.equal(result.paidAmount, 0);
  assert.equal(result.remainingAmount, 80000);
  assert.equal(result.baseAmount, 80000);
  assert.equal(result.memberId, null);
  assert.equal(result.subscriptionId, null);

  assert.deepEqual(saved.map(({ key }) => key), ['payments']);
  assert.equal(saved[0].row.status, 'pending');
  assert.equal(saved[0].row.paid_amount_snapshot, 0);
  assert.equal(saved[0].row.remaining_amount, 80000);

  const receipt = buildRegistrationReceiptItem({
    result,
    pricing,
    selectedPlan: PLAN,
    selectedPromo: null,
    form: { ...BASE_FORM, allow_partial: true },
  });
  assert.equal(receipt.base_amount, 80000);
  assert.equal(receipt.paid_amount, 0);
  assert.equal(receipt.remaining_amount, 80000);
  assert.equal(receipt.status, 'pending');
});

test('promotion-adjusted pricing and receipt amounts come from the server snapshots', async () => {
  const promo = {
    promotion_id: 12,
    code: 'TENOFF',
    status: 'Active',
    benefit_type: 'discount_percent',
    discount_percent: 10,
  };
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    selectedPromo: promo,
    startDate: '2026-12-23',
    registrationFee: 30000,
  });
  assert.equal(pricing.planPrice, 50000);
  assert.equal(pricing.registerFee, 30000);
  assert.equal(pricing.planDiscount, 5000);
  assert.equal(pricing.finalPrice, 75000);

  const requests = [];
  const { saved, save } = makeSaveRecorder();
  const result = await submitMemberRegistration({
    form: { ...BASE_FORM, promotion_id: '12' },
    selectedPlan: PLAN,
    selectedPromo: promo,
    pricing,
    effectivePaidAmount: 75000,
    remainingBalance: 0,
    save,
    authenticatedRequest: async (method, path, options) => {
      requests.push({ method, path, options });
      return makeRegistrationResponse({
        planDiscount: 5000,
        paidAmount: 75000,
        promoCode: 'TENOFF',
      });
    },
  });

  assert.equal(requests[0].options.json.promotion_id, 12);
  assert.equal(requests[0].options.json.promo_code, 'TENOFF');
  assert.equal(result.type, 'success');
  assert.equal(result.paidAmount, 75000);
  assert.equal(result.baseAmount, 80000);
  assert.equal(result.discountAmount, 5000);
  assert.equal(result.remainingAmount, 0);
  assert.equal(result.promoCode, 'TENOFF');

  const savedPayment = saved.find(({ key }) => key === 'payments').row;
  assert.equal(savedPayment.base_amount_snapshot, 80000);
  assert.equal(savedPayment.discount_amount_snapshot, 5000);
  assert.equal(savedPayment.amount, 75000);
  assert.equal(savedPayment.remaining_amount, 0);

  const receipt = buildRegistrationReceiptItem({
    result,
    pricing,
    selectedPlan: PLAN,
    selectedPromo: promo,
    form: { ...BASE_FORM, promotion_id: '12' },
  });
  assert.equal(receipt.base_amount, 80000);
  assert.equal(receipt.discount_amount, 5000);
  assert.equal(receipt.paid_amount, 75000);
  assert.equal(receipt.remaining_amount, 0);
  assert.equal(receipt.promo_code, 'TENOFF');
});

test('receipt uses authoritative server amounts even when local pricing is stale', () => {
  const stalePricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2026-12-23',
    registrationFee: 10000,
  });
  assert.equal(stalePricing.finalPrice, 60000);

  const receipt = buildRegistrationReceiptItem({
    result: {
      type: 'success',
      statusBadge: 'paid',
      paymentStatus: 'paid',
      paymentId: 'REG-2026-0001',
      paidAmount: 75000,
      remainingAmount: 0,
      baseAmount: 80000,
      discountAmount: 5000,
      memberName: 'Test Member',
      planName: 'Monthly',
      promoCode: 'TENOFF',
      paidDate: '2026-12-23',
    },
    pricing: stalePricing,
    selectedPlan: PLAN,
    selectedPromo: null,
    form: BASE_FORM,
  });

  assert.equal(receipt.base_amount, 80000);
  assert.equal(receipt.discount_amount, 5000);
  assert.equal(receipt.paid_amount, 75000);
  assert.equal(receipt.remaining_amount, 0);
});

test('failed API requests reject and do not save fabricated local records', async () => {
  const { saved, save } = makeSaveRecorder();
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2026-12-23',
    registrationFee: 30000,
  });
  const failure = new Error('Database unavailable');

  await assert.rejects(
    () =>
      submitMemberRegistration({
        form: BASE_FORM,
        selectedPlan: PLAN,
        selectedPromo: null,
        pricing,
        effectivePaidAmount: 80000,
        remainingBalance: 0,
        save,
        authenticatedRequest: async () => {
          throw failure;
        },
      }),
    (error) => error === failure
  );

  assert.deepEqual(saved, []);

  const readCalls = [];
  const unconfirmed = await submitMemberRegistration({
    form: BASE_FORM,
    selectedPlan: PLAN,
    selectedPromo: null,
    pricing,
    effectivePaidAmount: 80000,
    remainingBalance: 0,
    save,
    authenticatedRequest: async (method, path) => {
      readCalls.push({ method, path });
      if (method === 'post') {
        return { message: 'Member registered successfully.' };
      }
      return { data: [] };
    },
  });

  assert.equal(unconfirmed.type, 'unconfirmed');
  assert.equal(unconfirmed.isUnconfirmed, true);
  assert.equal(unconfirmed.paymentStatus, 'unconfirmed');
  assert.equal(unconfirmed.isRegistrationComplete, false);
  assert.equal(readCalls.filter((call) => call.method === 'post').length, 1);
  assert.equal(readCalls.filter((call) => call.method === 'get').length, 1);
  assert.deepEqual(saved, []);
});

test('normalization accepts Sequelize model toJSON shapes and does not treat partial as complete', () => {
  const response = makeRegistrationResponse({ paidAmount: 60000 });
  response.payment = {
    ...response.payment,
    toJSON() {
      return { ...response.payment, toJSON: undefined };
    },
  };

  const normalized = normalizeRegistrationResponse(response, {
    selectedPlan: PLAN,
    selectedPromo: null,
    form: BASE_FORM,
    fallbackPaidAmount: 60000,
    fallbackBaseAmount: 80000,
    fallbackDiscountAmount: 0,
    fallbackTotal: 80000,
  });

  assert.equal(normalized.paymentStatus, 'partial');
  assert.equal(normalized.paidAmount, 60000);
  assert.equal(normalized.remainingAmount, 20000);
  assert.equal(normalized.isRegistrationComplete, false);
});

test('registration page loads configured fee from the shared API and blocks on settings failure', () => {
  const pageSource = read('../src/features/members/pages/MemberRegisterPage.jsx');
  const apiSource = read('../src/features/members/api/memberRegisterApi.js');

  assert.match(apiSource, /import \{ authenticatedApiRequest \} from '\.\.\/\.\.\/\.\.\/lib\/authenticatedApi\.js'/);
  assert.match(apiSource, /authenticatedRequest\('post', requestPath, \{[\s\S]*csrf: true/);
  assert.doesNotMatch(pageSource, /authenticatedFetch/);
  assert.doesNotMatch(pageSource, /backendAuth/);
  assert.match(pageSource, /fetchMembershipSettings\(\)/);
  assert.match(pageSource, /registrationFee: registrationFee \?\? 0/);
  assert.match(pageSource, /The configured registration fee could not be loaded/);
  assert.match(pageSource, /registrationFee === null/);
  assert.doesNotMatch(pageSource, /postJson\(/);
  assert.doesNotMatch(pageSource, /effectivePaidAmount <= 0/);
  assert.match(pageSource, /rawPartial === '' \? NaN : Number\(rawPartial\)/);
  assert.match(pageSource, /normalizeSettlementResponse\(apiRes\)/);
  assert.doesNotMatch(pageSource, /serverRemainingRaw/);
  assert.match(pageSource, /variant=\{result\.type === 'success' \? 'success' : 'warning'\}/);
});


test('stale price: 60,000 collected against an authoritative 80,000 total stays partial with 20,000 outstanding', async () => {
  const requests = [];
  const { saved, save } = makeSaveRecorder();
  const stalePricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2026-12-23',
    registrationFee: 10000,
  });
  assert.equal(stalePricing.finalPrice, 60000);

  const result = await submitMemberRegistration({
    form: { ...BASE_FORM, allow_partial: false },
    selectedPlan: PLAN,
    selectedPromo: null,
    pricing: stalePricing,
    effectivePaidAmount: 60000,
    remainingBalance: 0,
    save,
    authenticatedRequest: async (method, path, options) => {
      requests.push({ method, path, options });
      return makeRegistrationResponse({ paidAmount: 60000 });
    },
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.json.paid_amount, 60000);
  assert.equal(result.type, 'warning');
  assert.equal(result.paymentStatus, 'partial');
  assert.equal(result.paidAmount, 60000);
  assert.equal(result.remainingAmount, 20000);
  assert.equal(result.baseAmount, 80000);
  assert.equal(result.isRegistrationComplete, false);

  const receipt = buildRegistrationReceiptItem({
    result,
    pricing: stalePricing,
    selectedPlan: PLAN,
    selectedPromo: null,
    form: BASE_FORM,
  });
  assert.equal(receipt.base_amount, 80000);
  assert.equal(receipt.paid_amount, 60000);
  assert.equal(receipt.remaining_amount, 20000);
  assert.equal(receipt.status, 'partial');
  assert.equal(saved.find(({ key }) => key === 'payments').row.remaining_amount, 20000);
});

test('invalid collected amounts reject before any mutation instead of becoming zero', async () => {
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2026-12-23',
    registrationFee: 30000,
  });
  for (const invalid of [null, '', '   ', 'abc', -1, NaN, Infinity, true, {}, []]) {
    const requests = [];
    const { saved, save } = makeSaveRecorder();
    await assert.rejects(
      () =>
        submitMemberRegistration({
          form: { ...BASE_FORM, allow_partial: true, paid_amount_input: String(invalid) },
          selectedPlan: PLAN,
          selectedPromo: null,
          pricing,
          effectivePaidAmount: invalid,
          remainingBalance: 80000,
          save,
          authenticatedRequest: async (method, path, options) => {
            requests.push({ method, path, options });
            return makeRegistrationResponse({ paidAmount: 0 });
          },
        }),
      /Paid amount must be a valid non-negative number/
    );
    assert.equal(requests.length, 0);
    assert.deepEqual(saved, []);
  }
});

test('selected registration start_date is preserved in the request', async () => {
  const requests = [];
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2027-01-15',
    registrationFee: 30000,
  });
  const result = await submitMemberRegistration({
    form: { ...BASE_FORM, start_date: '2027-01-15' },
    selectedPlan: PLAN,
    selectedPromo: null,
    pricing,
    effectivePaidAmount: 80000,
    remainingBalance: 0,
    authenticatedRequest: async (method, path, options) => {
      requests.push({ method, path, options });
      return makeRegistrationResponse({ paidAmount: 80000 });
    },
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.json.start_date, '2027-01-15');
  assert.equal(result.type, 'success');
});

test('missing, unknown and inconsistent payment statuses never resolve to paid', () => {
  const cases = [
    ['missing status', (response) => { delete response.payment.status; }],
    ['unknown status', (response) => { response.payment.status = 'processing'; }],
    ['paid with outstanding balance', (response) => {
      response.payment.status = 'paid';
      response.payment.paid_amount_snapshot = 60000;
      response.payment.amount = 60000;
      response.payment.remaining_amount = 20000;
    }],
    ['paid without member or subscription', (response) => {
      response.member = null;
      response.subscription = null;
    }],
    ['partial with zero paid amount', (response) => {
      response.payment.status = 'partial';
      response.payment.paid_amount_snapshot = 0;
      response.payment.amount = 0;
      response.payment.remaining_amount = 80000;
    }],
    ['mismatched paid and remaining totals', (response) => {
      response.payment.status = 'partial';
      response.payment.paid_amount_snapshot = 50000;
      response.payment.amount = 50000;
      response.payment.remaining_amount = 10000;
    }],
    ['missing server financial values', (response) => {
      delete response.payment.paid_amount_snapshot;
      delete response.payment.amount;
      delete response.payment.remaining_amount;
      delete response.payment.base_amount_snapshot;
      delete response.payment.discount_amount_snapshot;
    }],
  ];

  for (const [label, mutate] of cases) {
    const response = makeRegistrationResponse({ paidAmount: 80000 });
    mutate(response);
    const normalized = normalizeRegistrationResponse(response, {
      selectedPlan: PLAN,
      selectedPromo: null,
      form: BASE_FORM,
    });
    assert.equal(normalized.paymentStatus, 'unconfirmed', label);
    assert.equal(normalized.isUnconfirmed, true, label);
    assert.equal(normalized.isRegistrationComplete, false, label);
    assert.equal(
      normalized.paidAmount,
      label === 'missing server financial values' ? null : normalized.paidAmount,
      label
    );
  }
});

test('incomplete mutation response reconciles through a read request instead of resubmitting', async () => {
  const calls = [];
  const { saved, save } = makeSaveRecorder();
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2026-12-23',
    registrationFee: 30000,
  });
  const complete = makeRegistrationResponse({ paidAmount: 80000 });
  const incomplete = makeRegistrationResponse({ paidAmount: 80000 });
  incomplete.payment.status = 'unknown-state';

  const result = await submitMemberRegistration({
    form: BASE_FORM,
    selectedPlan: PLAN,
    selectedPromo: null,
    pricing,
    effectivePaidAmount: 80000,
    remainingBalance: 0,
    save,
    authenticatedRequest: async (method, path, options) => {
      calls.push({ method, path, options });
      if (method === 'post') return incomplete;
      if (method === 'get' && path.startsWith('/receipts/')) {
        return {
          receipt: complete.payment,
          member: complete.member,
          subscription: complete.subscription,
        };
      }
      return { data: [] };
    },
  });

  assert.equal(calls.filter((call) => call.method === 'post').length, 1);
  assert.equal(calls.filter((call) => call.method === 'get').length, 1);
  assert.equal(calls[1].path, '/receipts/REG-2026-0001');
  assert.equal(result.type, 'success');
  assert.equal(result.paymentStatus, 'paid');
  assert.equal(result.isRegistrationComplete, true);
  assert.equal(result.paidAmount, 80000);
  assert.equal(saved.length, 3);
});

test('partial settlement keeps the original outstanding balance distinct from the settlement transaction', () => {
  const response = {
    message: 'Payment balance settled.',
    member: { member_id: 5, member_code: 'MEM-000005', full_name: 'Test Member' },
    subscription: null,
    original_payment: {
      payment_id: 101,
      receipt_no: 'REG-2026-0001',
      status: 'partial',
      remaining_amount: 20000,
      paid_amount_snapshot: 60000,
    },
    settlement_payment: {
      payment_id: 102,
      receipt_no: 'REG-2026-0002',
      status: 'paid',
      amount: 20000,
      paid_amount_snapshot: 20000,
      remaining_amount: 0,
    },
    paid_total_so_far: 80000,
    remaining_amount: 20000,
  };

  const partial = normalizeSettlementResponse(response);
  assert.equal(partial.isUnconfirmed, false);
  assert.equal(partial.isFullySettled, false);
  assert.equal(partial.status, 'partial');
  assert.equal(partial.originalRemaining, 20000);
  assert.equal(partial.settlementRemaining, 0);
  assert.equal(partial.settledNow, 20000);

  const withoutTopLevel = normalizeSettlementResponse({
    ...response,
    remaining_amount: undefined,
  });
  assert.equal(withoutTopLevel.isFullySettled, false);
  assert.equal(withoutTopLevel.originalRemaining, 20000);

  const onlySettlementRemaining = normalizeSettlementResponse({
    ...response,
    remaining_amount: undefined,
    original_payment: undefined,
  });
  assert.equal(onlySettlementRemaining.isUnconfirmed, true);
  assert.notEqual(onlySettlementRemaining.isFullySettled, true);

  const inconsistentStatus = normalizeSettlementResponse({
    ...response,
    original_payment: { ...response.original_payment, status: 'paid' },
  });
  assert.equal(inconsistentStatus.isUnconfirmed, true);
});

function withBrowserSession(entries, fn) {
  const previousWindow = globalThis.window;
  const store = new Map(Object.entries(entries));
  globalThis.window = {
    sessionStorage: {
      getItem(key) {
        return store.has(key) ? store.get(key) : null;
      },
      setItem(key, value) {
        store.set(key, String(value));
      },
      removeItem(key) {
        store.delete(key);
      },
    },
  };
  return Promise.resolve()
    .then(() => fn(store))
    .finally(() => {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
    });
}

function makeLifecycleResponse({
  receiptNo,
  paymentType = 'membership',
  paidAmount = 50000,
  status = 'paid',
  subscriptionId = 7,
  previousSubscriptionId = 7,
  renewalHistory = null,
}) {
  const remainingAmount = Math.max(0, 50000 - paidAmount);
  const paymentStatus =
    status ||
    (remainingAmount > 0
      ? paidAmount > 0
        ? 'partial'
        : 'pending'
      : 'paid');
  return {
    message: 'Member subscription updated successfully.',
    member: {
      member_id: 5,
      member_code: 'MEM-000005',
      full_name: 'Test Member',
      phone: '09123456789',
      status: 'active',
    },
    previous_subscription: {
      subscription_id: previousSubscriptionId,
      subscription_code: 'SUB-000007',
    },
    subscription:
      paymentStatus === 'paid'
        ? {
            subscription_id: subscriptionId,
            subscription_code: `SUB-00000${subscriptionId}`,
            member_id: 5,
            plan_id: 'PLAN-1',
            plan_name_snapshot: 'Monthly',
            duration_months_snapshot: 1,
            start_date: '2027-01-01',
            end_date: '2027-01-31',
            registration_fee_snapshot: 0,
            discount_amount_snapshot: 0,
            final_amount_snapshot: 50000,
            status: 'active',
            ...(Array.isArray(renewalHistory)
              ? { renewal_history: renewalHistory }
              : {}),
          }
        : null,
    payment: {
      payment_id: 201,
      receipt_no: receiptNo,
      payment_type: paymentType,
      status: paymentStatus,
      amount: paidAmount,
      paid_amount_snapshot: paidAmount,
      base_amount_snapshot: 50000,
      discount_amount_snapshot: 0,
      remaining_amount: remainingAmount,
      payment_method: 'cash',
      paid_at:
        paymentStatus === 'pending' ? null : '2027-01-01T03:00:00.000Z',
      created_at: '2027-01-01T03:00:00.000Z',
      item_name_snapshot: 'Monthly (Renewal)',
    },
  };
}

test('renewal submission sends explicit paid_amount, start_date, and exactly one mutation request', async () => {
  const calls = [];
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2027-01-01',
    registrationFee: 30000,
    waiveRegisterFee: true,
  });
  const renewalContext = {
    mode: 'subscription_update',
    subscription_id: 7,
    member_id: 5,
    member_name: 'Test Member',
    member_phone: '09123456789',
    next_start_date: '2027-01-01',
  };

  await withBrowserSession(
    {
      member_register_renewal: JSON.stringify(renewalContext),
    },
    async () => {
      const result = await submitMemberRegistration({
        form: { ...BASE_FORM, start_date: '2027-01-01' },
        selectedPlan: PLAN,
        selectedPromo: null,
        pricing,
        effectivePaidAmount: 50000,
        remainingBalance: 0,
        existingMember: {
          member_id: 5,
          member_code: 'MEM-000005',
          full_name: 'Test Member',
          phone: '09123456789',
        },
        authenticatedRequest: async (method, path, options) => {
          calls.push({ method, path, options });
          return makeLifecycleResponse({
            receiptNo: 'REG-RENEW-0001',
            paymentType: 'membership',
            paidAmount: 50000,
          });
        },
      });

      assert.equal(calls.length, 1);
      assert.equal(calls[0].method, 'post');
      assert.equal(calls[0].path, '/members/5/renew');
      assert.equal(calls[0].options.json.paid_amount, 50000);
      assert.equal(calls[0].options.json.start_date, '2027-01-01');
      assert.equal(calls[0].options.json.subscription_id, 7);
      assert.equal(result.type, 'success');
    }
  );
});

test('renewal submission saves server renewal history without fabricating one', async () => {
  const history = [
    {
      renewed_at: '2027-01-01T03:00:00.000Z',
      paid_date: '2027-01-01',
      payment_method: 'cash',
      receipt_no: 'REG-RENEW-0002',
      amount: 50000,
      previous_start_date: '2026-12-02',
      previous_end_date: '2027-01-01',
      new_start_date: '2027-01-02',
      new_end_date: '2027-02-01',
      duration_months: 1,
    },
  ];
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2027-01-02',
    registrationFee: 30000,
    waiveRegisterFee: true,
  });
  const renewalContext = {
    mode: 'subscription_update',
    subscription_id: 7,
    member_id: 5,
    member_name: 'Test Member',
    member_phone: '09123456789',
    next_start_date: '2027-01-02',
  };

  const existingMember = {
    member_id: 5,
    member_code: 'MEM-000005',
    full_name: 'Test Member',
    phone: '09123456789',
  };
  await withBrowserSession(
    {
      member_register_renewal: JSON.stringify(renewalContext),
    },
    async () => {
      const withHistory = makeSaveRecorder();
      await submitMemberRegistration({
        form: { ...BASE_FORM, start_date: '2027-01-02' },
        selectedPlan: PLAN,
        selectedPromo: null,
        pricing,
        effectivePaidAmount: 50000,
        remainingBalance: 0,
        existingMember,
        save: withHistory.save,
        authenticatedRequest: async () =>
          makeLifecycleResponse({
            receiptNo: 'REG-RENEW-0002',
            paidAmount: 50000,
            renewalHistory: history,
          }),
      });
      const savedSubscription = withHistory.saved.find(
        (entry) => entry.key === 'subscriptions'
      )?.row;
      assert.deepEqual(savedSubscription.renewal_history, history);
    }
  );

  await withBrowserSession(
    {
      member_register_renewal: JSON.stringify(renewalContext),
    },
    async () => {
      const withoutHistory = makeSaveRecorder();
      await submitMemberRegistration({
        form: { ...BASE_FORM, start_date: '2027-01-02' },
        selectedPlan: PLAN,
        selectedPromo: null,
        pricing,
        effectivePaidAmount: 50000,
        remainingBalance: 0,
        existingMember,
        save: withoutHistory.save,
        authenticatedRequest: async () =>
          makeLifecycleResponse({
            receiptNo: 'REG-RENEW-0003',
            paidAmount: 50000,
          }),
      });
      const savedWithoutHistory = withoutHistory.saved.find(
        (entry) => entry.key === 'subscriptions'
      )?.row;
      assert.equal(
        Object.hasOwn(savedWithoutHistory, 'renewal_history'),
        false
      );
    }
  );
});

test('plan-switch submission sends explicit paid_amount, start_date, and exactly one mutation request', async () => {
  const calls = [];
  const pricing = calculateMemberPricing({
    selectedPlan: PLAN,
    startDate: '2027-01-01',
    registrationFee: 30000,
    waiveRegisterFee: true,
  });
  const switchContext = {
    create_new_member: false,
    switch_from_subscription_id: 7,
    member_id: 5,
    member_code: 'MEM-000005',
    full_name: 'Test Member',
    phone: '09123456789',
  };

  await withBrowserSession(
    {
      planSwitchContext: JSON.stringify(switchContext),
    },
    async () => {
      const result = await submitMemberRegistration({
        form: { ...BASE_FORM, start_date: '2027-01-01' },
        selectedPlan: PLAN,
        selectedPromo: null,
        pricing,
        effectivePaidAmount: 50000,
        remainingBalance: 0,
        existingMember: {
          member_id: 5,
          member_code: 'MEM-000005',
          full_name: 'Test Member',
          phone: '09123456789',
        },
        authenticatedRequest: async (method, path, options) => {
          calls.push({ method, path, options });
          return makeLifecycleResponse({
            receiptNo: 'REG-SWITCH-0001',
            paymentType: 'membership',
            paidAmount: 50000,
            subscriptionId: 8,
            previousSubscriptionId: 7,
          });
        },
      });

      assert.equal(calls.length, 1);
      assert.equal(calls[0].method, 'post');
      assert.equal(calls[0].path, '/members/5/switch-plan');
      assert.equal(calls[0].options.json.paid_amount, 50000);
      assert.equal(calls[0].options.json.start_date, '2027-01-01');
      assert.equal(calls[0].options.json.from_subscription_id, 7);
      assert.equal(result.type, 'success');
    }
  );
});
