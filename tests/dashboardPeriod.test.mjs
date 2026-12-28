import test from 'node:test';
import assert from 'node:assert/strict';
import { initialPeriod, periodRange } from '../src/features/dashboard/dashboardPeriod.js';

test('dashboard periods use Myanmar dates and include the full selected month', () => {
  const period = initialPeriod(new Date('2026-12-31T18:00:00Z'));
  assert.equal(period.day, '2027-01-01');
  assert.deepEqual(periodRange({ ...period, mode: 'day' }), { from: '2027-01-01', to: '2027-01-01' });
  assert.deepEqual(periodRange({ ...period, mode: 'year' }), { from: '2027-01-01', to: '2027-12-31' });
  assert.deepEqual(periodRange({ ...period, month: '2024-02' }), { from: '2024-02-01', to: '2024-02-29' });
});
