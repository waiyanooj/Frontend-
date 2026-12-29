import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCESS_LEVELS, canAccess, canCreate, canDelete, canUpdate, getAccessLevel } from '../src/config/permissions.js';
import { getVisibleNavigation } from '../src/config/navigation.js';
import { authorize } from '../src/features/auth/guards/permissionMiddleware.js';

test('permission policy matches backend operation allowlists for all fixed roles', () => {
  const expected = {
    Admin: { members: 'create update', plans: 'create update', subscriptions: 'create update', payments: 'create update', attendance: 'create update', staff: 'create update', trainers: 'create update delete', classes: 'create update delete', equipment: 'create update delete', promotions: 'create update', notifications: 'create update', expenses: 'create update delete', users: 'create' },
    Receptionist: { members: 'create update', plans: '', subscriptions: 'create update', payments: 'create', attendance: 'create update', staff: '', trainers: '', classes: '', equipment: '', promotions: '', notifications: '', expenses: '', users: '' },
    Trainer: { members: '', plans: '', subscriptions: '', payments: '', attendance: '', staff: '', trainers: '', classes: '', equipment: '', promotions: '', notifications: '', expenses: '', users: '' },
    Accountant: { members: '', plans: '', subscriptions: '', payments: 'create update', attendance: '', staff: '', trainers: '', classes: '', equipment: '', promotions: '', notifications: '', expenses: 'create update delete', users: '' },
  };

  for (const [role, features] of Object.entries(expected)) {
    for (const [feature, operations] of Object.entries(features)) {
      const allowed = operations.split(' ').filter(Boolean);
      assert.equal(canCreate(role, feature), allowed.includes('create'), `${role} ${feature} create`);
      assert.equal(canUpdate(role, feature), allowed.includes('update'), `${role} ${feature} update`);
      assert.equal(canDelete(role, feature), allowed.includes('delete'), `${role} ${feature} delete`);
    }
  }
});

test('read access matches backend role policy for all fixed roles', () => {
  const expectedReaders = {
    dashboard: ['Admin', 'Receptionist', 'Trainer', 'Accountant'],
    members: ['Admin', 'Receptionist', 'Accountant'],
    'member-register': ['Admin', 'Receptionist'],
    'pass-sales': ['Admin', 'Receptionist', 'Accountant'],
    'pass-records': ['Admin', 'Receptionist', 'Accountant'],
    'staff-attendance': ['Admin'],
    'staff-reports': ['Admin', 'Receptionist', 'Trainer', 'Accountant'],
    announcements: ['Admin', 'Receptionist', 'Trainer', 'Accountant'],
    plans: ['Admin', 'Receptionist', 'Accountant'],
    'daily-passes': ['Admin', 'Receptionist', 'Accountant'],
    'daily-package': ['Admin'],
    subscriptions: ['Admin', 'Receptionist', 'Accountant'],
    payments: ['Admin', 'Receptionist', 'Accountant'],
    attendance: ['Admin', 'Receptionist'],
    staff: ['Admin'],
    trainers: ['Admin', 'Receptionist', 'Trainer'],
    classes: ['Admin', 'Receptionist'],
    bookings: ['Admin', 'Receptionist', 'Trainer'],
    equipment: ['Admin', 'Receptionist', 'Trainer'],
    promotions: ['Admin', 'Receptionist', 'Accountant'],
    notifications: ['Admin', 'Receptionist', 'Trainer', 'Accountant'],
    expenses: ['Admin', 'Accountant'],
    users: ['Admin'],
    reports: ['Admin', 'Accountant'],
    'history-analytics': ['Admin', 'Accountant'],
  };

  for (const [feature, readers] of Object.entries(expectedReaders)) {
    for (const role of ['Admin', 'Receptionist', 'Trainer', 'Accountant']) {
      assert.equal(canAccess(role, feature), readers.includes(role), `${role} ${feature} read`);
    }
  }
});

test('unknown roles, permissions, and legacy mock-only routes fail closed', () => {
  assert.equal(authorize(null, 'dashboard').status, 401);
  assert.equal(authorize({ role: 'Member' }, 'dashboard').status, 403);
  assert.equal(authorize({ role: 'Admin' }, 'not-a-permission').status, 403);
  assert.equal(authorize({ role: 'Receptionist' }, 'daily-package').status, 403);
  assert.equal(canAccess('Receptionist', 'daily-package'), false);
});

test('Staff Management is Admin-only', () => {
  for (const role of ['Receptionist', 'Trainer', 'Accountant']) {
    assert.equal(authorize({ role }, 'staff').status, 403);
    assert.equal(authorize({ role }, 'staff', { action: 'create' }).status, 403);
  }
  assert.equal(authorize({ role: 'Admin' }, 'staff').allowed, true);
  assert.equal(authorize({ role: 'Admin' }, 'staff', { action: 'update' }).allowed, true);
});

test('Trainer can read own bookings and attendance but cannot query the schedule directory', () => {
  assert.equal(getAccessLevel('Trainer', 'classes'), ACCESS_LEVELS.DENIED);
  assert.equal(authorize({ role: 'Trainer' }, 'classes').status, 403);
  assert.equal(getAccessLevel('Trainer', 'class-attendance'), ACCESS_LEVELS.LIMITED);
  for (const action of ['create', 'update', 'delete']) {
    assert.equal(authorize({ role: 'Trainer' }, 'classes', { action }).status, 403);
  }
  assert.equal(canAccess('Trainer', 'bookings', 'create'), false);
});

test('limited access remains distinct from full read access', () => {
  assert.equal(getAccessLevel('Receptionist', 'classes'), ACCESS_LEVELS.LIMITED);
  assert.equal(getAccessLevel('Trainer', 'members'), ACCESS_LEVELS.DENIED);
  assert.equal(getAccessLevel('Accountant', 'members'), ACCESS_LEVELS.GRANTED);
  assert.equal(getAccessLevel('Admin', 'classes'), ACCESS_LEVELS.GRANTED);
});

test('navigation includes only backend-authorized features', () => {
  const receptionist = getVisibleNavigation('Receptionist').flatMap((group) => group.items.map(([id]) => id));
  const trainer = getVisibleNavigation('Trainer').flatMap((group) => group.items.map(([id]) => id));
  const admin = getVisibleNavigation('Admin').flatMap((group) => group.items.map(([id]) => id));

  assert.equal(receptionist.includes('staff'), false);
  assert.equal(receptionist.includes('daily-passes'), true);
  assert.equal(trainer.includes('classes'), false);
  assert.equal(trainer.includes('staff'), false);
  assert.equal(admin.includes('staff'), true);
  assert.equal(admin.includes('daily-passes'), true);
  assert.equal(admin.includes('daily-package'), true);
  assert.equal(receptionist.includes('daily-package'), false);
});

test('permission guard reports 401 for anonymous and 403 for denied actions', () => {
  assert.equal(authorize(null, 'staff').status, 401);
  assert.equal(authorize({ role: 'Receptionist' }, 'plans', { action: 'update' }).status, 403);
  assert.equal(authorize({ role: 'Admin' }, 'plans', { action: 'update' }).status, 200);
});

test('Staff Attendance navigation and route access are Admin-only', () => {
  for (const role of ['Admin', 'Receptionist', 'Trainer', 'Accountant']) {
    const visible = getVisibleNavigation(role).flatMap(group => group.items.map(([id]) => id));
    assert.equal(visible.includes('staff-attendance'), role === 'Admin', `${role} navigation`);
    for (const action of ['read', 'create', 'update', 'delete']) {
      assert.equal(authorize({ role }, 'staff-attendance', { action }).allowed, role === 'Admin', `${role} ${action}`);
    }
  }
});
