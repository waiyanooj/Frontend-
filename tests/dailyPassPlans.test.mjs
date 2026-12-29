import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDailyPassPlanAvailable } from '../src/features/dailyPass/utils/dailyPassPlans.js';

test('daily checkout requires an announced, active plan', () => {
  assert.equal(isDailyPassPlanAvailable({ status: 'active', announced: false }), false);
  assert.equal(isDailyPassPlanAvailable({ status: 'active' }), false);
  assert.equal(isDailyPassPlanAvailable({ status: 'active', announced: true }), true);
});

test('inactive daily pass plans are unavailable regardless of announcement', () => {
  assert.equal(isDailyPassPlanAvailable({ status: 'INACTIVE', announced: true }), false);
  assert.equal(isDailyPassPlanAvailable({ is_active: false }), false);
});
