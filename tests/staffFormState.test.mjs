import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAppRoute } from '../src/app/routeMatcher.js';
import { authorize } from '../src/features/auth/guards/permissionMiddleware.js';
import { createStaffSubmissionLock } from '../src/features/staff/utils/staffSubmissionLock.js';
import {
  createStaffPayload,
  initialStaffFormValues,
  prepareStaffPayload,
  staffFormValuesFromStaff,
  updateStaffPayload,
} from '../src/features/staff/components/staffFormState.js';

test('only staff details retain a direct route after create and edit moved into modals', () => {
  assert.deepEqual(resolveAppRoute('staff/new'), { feature: 'staff/new', page: 'staff/new' });
  assert.deepEqual(resolveAppRoute('staff/17/edit'), { feature: 'staff/17/edit', page: 'staff/17/edit' });
  assert.deepEqual(resolveAppRoute('staff/17'), { feature: 'staff', page: 'staff-detail', staffId: '17' });
});

test('the Staff feature remains Admin-only for modal entry points', () => {
  assert.equal(authorize({ role: 'Admin' }, 'staff').allowed, true);
  assert.equal(authorize({ role: 'Receptionist' }, 'staff').allowed, false);
});

test('staff form validates backend-compatible employment values without converting salary decimals', () => {
  const result = prepareStaffPayload({
    fullName: '  Aye Aye  ', phone: '09123456789', contactEmail: ' STAFF@EXAMPLE.TEST ', position: ' Trainer ',
    hireDate: '2026-01-15', salaryType: 'monthly', baseSalary: '125000.50',
  });

  assert.deepEqual(result, {
    valid: true,
    values: {
      fullName: 'Aye Aye', phone: '09123456789', contactEmail: 'staff@example.test', position: 'Trainer',
      hireDate: '2026-01-15', salaryType: 'monthly', baseSalary: '125000.50',
    },
    errors: {},
  });
});

test('staff form normalizes intentionally empty optional fields to null', () => {
  const result = prepareStaffPayload({ ...initialStaffFormValues, fullName: 'Aye Aye' });

  assert.equal(result.valid, true);
  assert.deepEqual(result.values, {
    fullName: 'Aye Aye', phone: null, contactEmail: null, position: null, hireDate: null, salaryType: null, baseSalary: null,
  });
});

test('staff form rejects invalid phone, future date, salary pairing, and excessive decimal precision', () => {
  const result = prepareStaffPayload({
    fullName: '', phone: '08123456789', contactEmail: 'not-an-email', position: '', hireDate: '2999-01-01', salaryType: 'monthly', baseSalary: '12.345',
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.fullName);
  assert.ok(result.errors.phone);
  assert.ok(result.errors.contactEmail);
  assert.ok(result.errors.hireDate);
  assert.ok(result.errors.baseSalary);
});

test('staff form rejects contact email values longer than the backend maximum', () => {
  const result = prepareStaffPayload({ ...initialStaffFormValues, fullName: 'Aye Aye', contactEmail: `${'a'.repeat(250)}@test.com` });

  assert.equal(result.valid, false);
  assert.ok(result.errors.contactEmail);
});

test('staff form requires salary type and base salary together', () => {
  const result = prepareStaffPayload({ ...initialStaffFormValues, fullName: 'Aye Aye', salaryType: 'daily', baseSalary: '' });

  assert.equal(result.valid, false);
  assert.ok(result.errors.baseSalary);
});

test('staff form rejects whitespace-only required names and normalizes optional whitespace to null', () => {
  const invalid = prepareStaffPayload({ ...initialStaffFormValues, fullName: '   ' });
  const valid = prepareStaffPayload({
    ...initialStaffFormValues,
    fullName: 'Aye Aye',
    phone: '  ',
    contactEmail: '  ',
    position: '  ',
    hireDate: '  ',
    baseSalary: '  ',
    salaryType: '  ',
  });

  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.values, {
    fullName: 'Aye Aye', phone: null, contactEmail: null, position: null,
    hireDate: null, salaryType: null, baseSalary: null,
  });
});

test('staff form enforces backend length boundaries without rejecting valid maximums', () => {
  const longestName = 'a'.repeat(150);
  const longestPosition = 'b'.repeat(100);
  const longestEmail = `${'a'.repeat(249)}@b.co`;

  assert.equal(prepareStaffPayload({ ...initialStaffFormValues, fullName: longestName, position: longestPosition, contactEmail: longestEmail }).valid, true);
  const tooLong = prepareStaffPayload({
    ...initialStaffFormValues,
    fullName: `${longestName}a`,
    position: `${longestPosition}b`,
    contactEmail: `${'a'.repeat(250)}@b.co`,
  });
  assert.equal(tooLong.valid, false);
  assert.ok(tooLong.errors.fullName);
  assert.ok(tooLong.errors.position);
  assert.ok(tooLong.errors.contactEmail);
});

test('staff form length validation counts Unicode code points at backend boundaries', () => {
  const fullName = '😀'.repeat(150);
  const position = '😀'.repeat(100);
  const tooLong = prepareStaffPayload({
    ...initialStaffFormValues,
    fullName: `${fullName}😀`,
    position: `${position}😀`,
  });

  assert.equal(prepareStaffPayload({ ...initialStaffFormValues, fullName, position }).valid, true);
  assert.equal(tooLong.valid, false);
  assert.ok(tooLong.errors.fullName);
  assert.ok(tooLong.errors.position);
});

test('staff form accepts today or a valid past date but rejects future and malformed dates', () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(prepareStaffPayload({ ...initialStaffFormValues, fullName: 'Aye Aye', hireDate: today }).valid, true);
  assert.equal(prepareStaffPayload({ ...initialStaffFormValues, fullName: 'Aye Aye', hireDate: '2026-02-30' }).valid, false);
  assert.equal(prepareStaffPayload({ ...initialStaffFormValues, fullName: 'Aye Aye', hireDate: '2999-01-01' }).valid, false);
});

test('staff form preserves exact decimal salary strings within backend precision', () => {
  const valid = prepareStaffPayload({
    ...initialStaffFormValues, fullName: 'Aye Aye', salaryType: 'monthly', baseSalary: '1234567890.99',
  });
  const invalidIntegerDigits = prepareStaffPayload({
    ...initialStaffFormValues, fullName: 'Aye Aye', salaryType: 'monthly', baseSalary: '12345678901',
  });
  const invalidFraction = prepareStaffPayload({
    ...initialStaffFormValues, fullName: 'Aye Aye', salaryType: 'monthly', baseSalary: '.5',
  });
  const missingType = prepareStaffPayload({
    ...initialStaffFormValues, fullName: 'Aye Aye', baseSalary: '125000.00',
  });

  assert.equal(valid.valid, true);
  assert.equal(valid.values.baseSalary, '1234567890.99');
  assert.equal(invalidIntegerDigits.valid, false);
  assert.ok(invalidIntegerDigits.errors.baseSalary);
  assert.equal(invalidFraction.valid, false);
  assert.ok(invalidFraction.errors.baseSalary);
  assert.equal(missingType.valid, false);
  assert.ok(missingType.errors.salaryType);
});

test('staff form maps backend records to controlled fields and excludes read-only data from update payloads', () => {
  const values = staffFormValuesFromStaff({
    staffId: 7, fullName: 'Aye Aye', phone: null, contactEmail: null, position: null, hireDate: null,
    salaryType: 'hourly', baseSalary: '2500.00', status: 'Active', image: 'private.webp', user: { userId: 4 },
  });
  const result = prepareStaffPayload(values);

  assert.deepEqual(values, { ...initialStaffFormValues, fullName: 'Aye Aye', salaryType: 'hourly', baseSalary: '2500.00' });
  assert.deepEqual(result.values, {
    fullName: 'Aye Aye', phone: null, contactEmail: null, position: null, hireDate: null, salaryType: 'hourly', baseSalary: '2500.00',
  });
  assert.equal(Object.hasOwn(result.values, 'staffId'), false);
  assert.equal(Object.hasOwn(result.values, 'user'), false);
});

test('staff mutation payloads use account-mode-none for creation and a complete employment replacement for updates', () => {
  const values = {
    fullName: 'Aye Aye', phone: null, contactEmail: null, position: null, hireDate: null, salaryType: null, baseSalary: null,
  };

  assert.deepEqual(createStaffPayload(values), { ...values, account: { mode: 'none' } });
  assert.deepEqual(updateStaffPayload({ ...values, staffId: 7, status: 'Active', user: { userId: 2 }, image: 'private.webp' }), values);
});

test('staff submission lock permits only one in-flight mutation and releases on failure', async () => {
  const lock = createStaffSubmissionLock();
  let resolveSubmission;
  const first = lock.run(() => new Promise((resolve) => { resolveSubmission = resolve; }));
  const duplicate = lock.run(() => Promise.resolve('duplicate'));

  assert.equal(duplicate, null);
  resolveSubmission('created');
  assert.equal(await first, 'created');

  const rejected = lock.run(() => Promise.reject(new Error('offline')));
  await assert.rejects(rejected, /offline/);
  assert.equal(await lock.run(() => Promise.resolve('updated')), 'updated');
});

test('staff submission lock release is bound to the acquiring operation', () => {
  const lock = createStaffSubmissionLock();
  const first = lock.acquire();
  assert.equal(lock.acquire(), null);

  const staleToken = {};
  lock.release(staleToken);
  assert.equal(lock.acquire(), null);

  lock.release(first);
  const second = lock.acquire();
  assert.ok(second);
  lock.release(first);
  assert.equal(lock.acquire(), null);
  lock.release(second);
  assert.ok(lock.acquire());
});
