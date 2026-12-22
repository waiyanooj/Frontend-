import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAppRoute } from '../src/app/routeMatcher.js';

test('daily package route aliases resolve to the Admin-managed package page', () => {
  for (const route of ['daily-package', 'daily-packages', 'daily-passes', 'daily-package/']) {
    assert.deepEqual(resolveAppRoute(route), {
      feature: 'daily-package',
      page: 'daily-package',
    });
  }
});
