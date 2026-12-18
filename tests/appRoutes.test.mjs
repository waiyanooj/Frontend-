import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAppRoute } from '../src/app/routeMatcher.js';

test('daily package aliases resolve to the Admin-managed package page', () => {
  for (const route of ['daily-package', 'daily-packages', 'daily-package/']) {
    assert.deepEqual(resolveAppRoute(route), {
      feature: 'daily-package',
      page: 'daily-package',
    });
  }
});

test('daily pass plans resolve to the Receptionist-accessible plans page', () => {
  assert.deepEqual(resolveAppRoute('daily-passes'), {
    feature: 'daily-passes',
    page: 'daily-passes',
  });
});
