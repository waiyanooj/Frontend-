import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiClient } from '../src/lib/httpClient.js';
import { classTime, getPublicCatalog, offerBenefit, offerTargets } from '../src/features/member/publicCatalog.js';
import { memberSections } from '../src/features/member/memberRoutes.js';

test('the member site uses all five public endpoints without cookies or staff credentials', async () => {
  const cases = [
    ['plans', 'membership-plans', { name: 'Annual', facilities: ['Gym'], price: '250000.00', duration_months: 12 }],
    ['passes', 'daily-pass-plans', { tier: 'express', facilities: [], price: '15000.00' }],
    ['promotions', 'promotions', { description: ['Summer'], applicable_to: 'both' }],
    ['classes', 'classes', { trainer: { id: '10', name: 'Coach' }, capacity: 20, available_seats: 0, starts_at: '2026-12-31T18:00:00Z', ends_at: '2026-12-31T19:00:00Z' }],
    ['trainers', 'trainers', { name: 'Coach', bio: null, session_rate: '15000.00' }],
  ];
  for (const [section, path, fields] of cases) {
    const data = [{ id: '9007199254740993', ...fields }];
    const { signal } = new AbortController();
    const client = createApiClient({
      baseUrl: 'https://gym.example',
      async fetchImpl(url, options) {
        assert.equal(url, 'https://gym.example/api/public/' + path);
        assert.equal(options.method, 'GET');
        assert.equal(options.credentials, 'omit');
        assert.equal(options.headers.has('authorization'), false);
        assert.equal(options.signal, signal);
        return Response.json({ data });
      },
    });
    assert.deepEqual(await getPublicCatalog(section, signal, client), data);
  }
});

test('empty public results are distinct from invalid and failed responses', async () => {
  const client = { get: async () => ({ data: [] }) };
  assert.deepEqual(await getPublicCatalog('passes', undefined, client), []);
  await assert.rejects(getPublicCatalog('../staff', undefined, client), /Unknown catalog/);
  await assert.rejects(getPublicCatalog('plans', undefined, { get: async () => ({ items: [] }) }), /Unexpected catalog/);
  await assert.rejects(getPublicCatalog('classes', undefined, {
    get: async () => ({ data: [{ id: '5', trainer: null, starts_at: 'invalid' }] }),
  }), /Unexpected catalog/);
  await assert.rejects(getPublicCatalog('promotions', undefined, {
    get: async () => { throw new Error('Connection lost'); },
  }), /Connection lost/);
});

test('offer presentation follows the public benefit type and eligibility', () => {
  assert.equal(offerBenefit({ benefit_type: 'discount_percent', discount_percent: '10.50' }), '10.5% off');
  assert.equal(offerBenefit({ benefit_type: 'discount_amount', discount_amount: '25000.00' }), '25,000 MMK off');
  assert.equal(offerBenefit({ benefit_type: 'bonus_days', bonus_days: 7 }), '7 bonus days');
  assert.equal(offerBenefit({ benefit_type: 'bonus_days', bonus_days: 1 }), '1 bonus day');
  assert.equal(offerTargets.both, 'Memberships and daily passes');
  assert.equal(offerTargets.daily_pass, 'Daily passes');
});

test('member navigation includes trainers and classes, with schedules in Myanmar time', () => {
  const routes = memberSections.map(({ id }) => id);
  assert.ok(routes.includes('member-classes'));
  assert.ok(routes.includes('member-trainers'));
  const label = classTime({ starts_at: '2026-12-31T18:00:00Z', ends_at: '2026-12-31T19:00:00Z' });
  assert.match(label, /1 Jan.*00:30.*01:30/);
});
