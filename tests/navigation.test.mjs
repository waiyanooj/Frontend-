import test from 'node:test';
import assert from 'node:assert/strict';
import { getVisibleNavigation } from '../src/config/navigation.js';
import { ROLES } from '../src/constants/roles.js';
import { resolveAppRoute } from '../src/app/routeMatcher.js';

test('every workspace starts with Dashboard and shows each destination once', () => {
  for (const role of ROLES) {
    const groups = getVisibleNavigation(role);
    const ids = groups.flatMap(({ items }) => items.map(([id]) => id));
    assert.equal(ids[0], 'dashboard', role);
    assert.equal(ids.includes('notifications'), false, role);
    assert.ok(groups.every(({ items }) => items.length > 0), role);
    const pages = ids.map((id) => resolveAppRoute(id).page);
    assert.equal(new Set(pages).size, pages.length, role);
  }
  assert.deepEqual(getVisibleNavigation('Unknown'), []);
});

test('related tasks stay together and respect role permissions', () => {
  function itemsFor(role, name) {
    return getVisibleNavigation(role).find(({ label }) => label === name)?.items.map(([id]) => id);
  }
  assert.deepEqual(itemsFor('Admin', 'Workspace'), ['dashboard', 'attendance', 'classes', 'equipment', 'announcements']);
  assert.deepEqual(itemsFor('Admin', 'Members'), ['members', 'member-register', 'pending-registrations', 'subscriptions']);
  assert.ok(itemsFor('Receptionist', 'Members').includes('pending-registrations'));
  assert.deepEqual(itemsFor('Accountant', 'Members'), ['members', 'subscriptions']);
  assert.deepEqual(itemsFor('Admin', 'Daily passes'), ['pass-sales', 'pass-records', 'daily-passes', 'daily-package']);
  assert.deepEqual(itemsFor('Receptionist', 'Daily passes'), ['pass-sales', 'pass-records', 'daily-passes']);
  assert.deepEqual(itemsFor('Receptionist', 'Finance'), ['payments']);
  assert.deepEqual(itemsFor('Accountant', 'Finance'), ['payments', 'expenses', 'categories']);
  assert.deepEqual(itemsFor('Accountant', 'Reports'), ['reports', 'payment-report', 'history-analytics']);
  assert.equal(itemsFor('Trainer', 'Finance'), undefined);
  assert.equal(itemsFor('Trainer', 'Reports'), undefined);
});
