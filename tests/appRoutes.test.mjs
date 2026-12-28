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

test('member profiles use the members permission and require a numeric member ID', () => {
  assert.deepEqual(resolveAppRoute('members/42/'), { feature: 'members', page: 'member-detail', memberId: '42' });
  for (const route of ['members/0', 'members/abc', 'members/%', 'members/1/other']) {
    assert.notEqual(resolveAppRoute(route).page, 'member-detail');
  }
});
