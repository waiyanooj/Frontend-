import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAssignStaffAccount,
  canChangeStaffAccountRole,
  initialStaffAccountValues,
  prepareStaffAccountPayload,
  prepareStaffRoleChange,
  staffAccountLookupAvailable,
  switchStaffAccountMode,
} from '../src/features/staff/components/staffAccountState.js';

const roles = [
  { roleId: 1, name: 'Admin' }, { roleId: 2, name: 'Receptionist' },
  { roleId: 3, name: 'Trainer' }, { roleId: 4, name: 'Accountant' },
];
const eligibleUsers = [{ userId: 12, email: 'trainer@example.test', status: 'Active', role: { roleId: 3, name: 'Trainer' } }];

test('account mode payloads include only backend-permitted fields', () => {
  assert.deepEqual(prepareStaffAccountPayload({ ...initialStaffAccountValues, mode: 'none' }, { roles, users: eligibleUsers }).values, { mode: 'none' });
  assert.deepEqual(prepareStaffAccountPayload({ mode: 'new', email: ' NEW@EXAMPLE.TEST ', password: 'password8', role: 'Trainer', userId: '12' }, { roles, users: eligibleUsers }).values, {
    mode: 'new', email: 'new@example.test', password: 'password8', role: 'Trainer',
  });
  assert.deepEqual(prepareStaffAccountPayload({ mode: 'existing', email: 'ignored@example.test', password: 'ignored', role: 'Trainer', userId: '12' }, { roles, users: eligibleUsers }).values, {
    mode: 'existing', userId: 12,
  });
});

test('account mode switching clears obsolete password and account values', () => {
  assert.deepEqual(switchStaffAccountMode({ mode: 'new', email: 'new@example.test', password: 'password8', role: 'Trainer', userId: '' }, 'existing'), {
    mode: 'existing', email: '', password: '', role: '', userId: '',
  });
  assert.deepEqual(switchStaffAccountMode({ mode: 'existing', email: '', password: '', role: '', userId: '12' }, 'none'), initialStaffAccountValues);
});

test('only active staff without a linked account can be offered account assignment', () => {
  assert.equal(canAssignStaffAccount({ status: 'Active', user: null }), true);
  assert.equal(canAssignStaffAccount({ status: 'Inactive', user: null }), false);
  assert.equal(canAssignStaffAccount({ status: 'Active', user: { userId: 12 } }), false);
});

test('account validation rejects prohibited roles, invalid user selection, and invalid password length', () => {
  const prohibited = prepareStaffAccountPayload({ mode: 'new', email: 'new@example.test', password: 'password8', role: 'Admin', userId: '' }, { roles, users: eligibleUsers });
  const invalidUser = prepareStaffAccountPayload({ mode: 'existing', email: '', password: '', role: '', userId: '99' }, { roles, users: eligibleUsers });
  const password = prepareStaffAccountPayload({ mode: 'new', email: 'new@example.test', password: 'short', role: 'Trainer', userId: '' }, { roles, users: eligibleUsers });

  assert.equal(prohibited.valid, false);
  assert.ok(prohibited.errors.role);
  assert.equal(invalidUser.valid, false);
  assert.ok(invalidUser.errors.userId);
  assert.equal(password.valid, false);
  assert.ok(password.errors.password);
});

test('new-account mode requires email, password, and an assignable role', () => {
  const missing = prepareStaffAccountPayload({ mode: 'new', email: '  ', password: '', role: '' }, { roles, users: eligibleUsers });
  const blankRole = prepareStaffAccountPayload({ mode: 'new', email: 'new@example.test', password: 'password8', role: '' }, { roles, users: eligibleUsers });

  assert.equal(missing.valid, false);
  assert.ok(missing.errors.email);
  assert.ok(missing.errors.password);
  assert.ok(missing.errors.role);
  assert.equal(blankRole.valid, false);
  assert.ok(blankRole.errors.role);
  assert.ok(roles.some((role) => role.name === 'Trainer'));
});

test('password length boundaries follow the backend character-count contract', () => {
  const shortest = prepareStaffAccountPayload({ mode: 'new', email: 'new@example.test', password: 'a'.repeat(8), role: 'Trainer' }, { roles });
  const longest = prepareStaffAccountPayload({ mode: 'new', email: 'new@example.test', password: 'a'.repeat(128), role: 'Trainer' }, { roles });
  const tooShort = prepareStaffAccountPayload({ mode: 'new', email: 'new@example.test', password: 'a'.repeat(7), role: 'Trainer' }, { roles });
  const tooLong = prepareStaffAccountPayload({ mode: 'new', email: 'new@example.test', password: 'a'.repeat(129), role: 'Trainer' }, { roles });

  assert.equal(shortest.valid, true);
  assert.equal(longest.valid, true);
  assert.equal(tooShort.valid, false);
  assert.equal(tooLong.valid, false);
});

test('existing-account mode requires a selected eligible identifier', () => {
  const blank = prepareStaffAccountPayload({ mode: 'existing', userId: '' }, { users: eligibleUsers });
  const zero = prepareStaffAccountPayload({ mode: 'existing', userId: '0' }, { users: eligibleUsers });
  const valid = prepareStaffAccountPayload({ mode: 'existing', userId: '12' }, { users: eligibleUsers });

  assert.equal(blank.valid, false);
  assert.ok(blank.errors.userId);
  assert.equal(zero.valid, false);
  assert.ok(zero.errors.userId);
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.values, { mode: 'existing', userId: 12 });
});

test('existing-account validation accepts the lookup hook result shape', () => {
  const lookupResult = { roles, users: eligibleUsers, loading: false, error: null };
  const prepared = prepareStaffAccountPayload(
    { mode: 'existing', email: '', password: '', role: '', userId: '12' },
    lookupResult,
  );

  assert.equal(prepared.valid, true);
  assert.deepEqual(prepared.values, { mode: 'existing', userId: 12 });
});

test('role-change payloads allow only changed API-assignable roles', () => {
  assert.deepEqual(prepareStaffRoleChange('Accountant', 'Trainer', roles), { valid: true, value: 'Accountant', error: null });
  assert.equal(prepareStaffRoleChange('Admin', 'Trainer', roles).valid, false);
  assert.equal(prepareStaffRoleChange('Trainer', 'Trainer', roles).valid, false);
});

test('submission eligibility rejects previously selected roles and accounts after lookup denial', () => {
  const rolesDenied = { roles: [], users: [], rolesDenied: true, usersDenied: false };
  const usersDenied = { roles, users: [], rolesDenied: false, usersDenied: true };
  const selectedRole = { mode: 'new', email: 'new@example.test', password: 'password8', role: 'Trainer', userId: '' };
  const selectedUser = { mode: 'existing', email: '', password: '', role: '', userId: '12' };

  assert.equal(staffAccountLookupAvailable('new', rolesDenied), false);
  assert.equal(prepareStaffAccountPayload(selectedRole, rolesDenied).valid, false);
  assert.equal(staffAccountLookupAvailable('existing', usersDenied), false);
  assert.equal(prepareStaffAccountPayload(selectedUser, usersDenied).valid, false);

  // Employment-only creation remains possible when lookups are unavailable.
  assert.equal(staffAccountLookupAvailable('none', { rolesDenied: true, usersDenied: true }), true);
  assert.deepEqual(prepareStaffAccountPayload({ mode: 'none' }, { rolesDenied: true, usersDenied: true }).values, { mode: 'none' });
});

test('role changes require an active, API-assignable linked account and fresh role options', () => {
  assert.equal(canChangeStaffAccountRole({ user: { status: 'Active', role: { name: 'Trainer' } } }), true);
  assert.equal(canChangeStaffAccountRole({ user: { status: 'Inactive', role: { name: 'Trainer' } } }), false);
  assert.equal(canChangeStaffAccountRole({ user: { status: 'Active', role: { name: 'Admin' } } }), false);
  assert.equal(canChangeStaffAccountRole({ user: { status: 'Active', role: { name: 'Trainer' } } }, roles), true);
  assert.equal(prepareStaffRoleChange('Accountant', 'Trainer', roles, { rolesDenied: true }).valid, false);
});
