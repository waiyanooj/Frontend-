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
import { formatStaffSalary, sanitizeStaffPhoneInput, sanitizeStaffSalaryInput } from '../src/features/staff/utils/staffValidation.js';

const completeStaffValues = Object.freeze({
  fullName: 'Aye Aye',
  phone: '09123456789',
  contactEmail: '',
  position: 'Trainer',
  hireDate: '2026-01-15',
  salaryType: 'monthly',
  baseSalary: '300000.50',
});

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

test('staff form requires each backend-mandatory field, including whitespace-only values', () => {
  for (const field of ['fullName', 'phone', 'position', 'hireDate', 'salaryType', 'baseSalary']) {
    const result = prepareStaffPayload({ ...completeStaffValues, [field]: '   ' });
    assert.equal(result.valid, false, field);
    assert.ok(result.errors[field], field);
  }
});

test('staff form accepts optional contact email while retaining every required employment value', () => {
  const result = prepareStaffPayload({ ...completeStaffValues, contactEmail: '   ' });

  assert.equal(result.valid, true);
  assert.equal(result.values.contactEmail, null);
});

test('staff form submits grouped and zero salaries as exact decimal strings', () => {
  const grouped = prepareStaffPayload({ ...completeStaffValues, baseSalary: '300,000.50' });
  const zero = prepareStaffPayload({ ...completeStaffValues, baseSalary: '0' });
  const numericZero = prepareStaffPayload({ ...completeStaffValues, baseSalary: 0 });

  assert.equal(grouped.valid, true);
  assert.equal(grouped.values.baseSalary, '300000.50');
  assert.equal(zero.valid, true);
  assert.equal(zero.values.baseSalary, '0');
  assert.equal(numericZero.valid, true);
  assert.equal(numericZero.values.baseSalary, '0');
});

test('staff form produces complete create and update employment payloads', () => {
  const prepared = prepareStaffPayload(completeStaffValues);

  assert.equal(prepared.valid, true);
  assert.deepEqual(createStaffPayload(prepared.values), {
    ...prepared.values,
    account: { mode: 'none' },
  });
  assert.deepEqual(updateStaffPayload(prepared.values), prepared.values);
});

test('staff form normalizes intentionally empty optional contact email to null', () => {
  const result = prepareStaffPayload({ ...completeStaffValues, contactEmail: '  ' });

  assert.equal(result.valid, true);
  assert.deepEqual(result.values, {
    ...completeStaffValues, contactEmail: null,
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
  const result = prepareStaffPayload({ ...completeStaffValues, contactEmail: `${'a'.repeat(250)}@test.com` });

  assert.equal(result.valid, false);
  assert.ok(result.errors.contactEmail);
});

test('staff form requires salary type and base salary together', () => {
  const result = prepareStaffPayload({ ...completeStaffValues, salaryType: 'daily', baseSalary: '' });

  assert.equal(result.valid, false);
  assert.ok(result.errors.baseSalary);
});

test('staff form rejects whitespace-only required names and normalizes optional contact whitespace to null', () => {
  const invalid = prepareStaffPayload({ ...completeStaffValues, fullName: '   ' });
  const valid = prepareStaffPayload({ ...completeStaffValues, contactEmail: '  ' });

  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.values, {
    ...completeStaffValues, contactEmail: null,
  });
});

test('staff form enforces backend length boundaries without rejecting valid maximums', () => {
  const longestName = 'a'.repeat(150);
  const longestPosition = 'b'.repeat(100);
  const longestEmail = `${'a'.repeat(249)}@b.co`;

  assert.equal(prepareStaffPayload({ ...completeStaffValues, fullName: longestName, position: longestPosition, contactEmail: longestEmail }).valid, true);
  const tooLong = prepareStaffPayload({
    ...completeStaffValues,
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
    ...completeStaffValues,
    fullName: `${fullName}😀`,
    position: `${position}😀`,
  });

  assert.equal(prepareStaffPayload({ ...completeStaffValues, fullName, position }).valid, true);
  assert.equal(tooLong.valid, false);
  assert.ok(tooLong.errors.fullName);
  assert.ok(tooLong.errors.position);
});

test('staff form accepts today or a valid past date but rejects future and malformed dates', () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(prepareStaffPayload({ ...completeStaffValues, hireDate: today }).valid, true);
  assert.equal(prepareStaffPayload({ ...completeStaffValues, hireDate: '2026-02-30' }).valid, false);
  assert.equal(prepareStaffPayload({ ...completeStaffValues, hireDate: '2999-01-01' }).valid, false);
});

test('staff form preserves exact decimal salary strings within backend precision', () => {
  const valid = prepareStaffPayload({
    ...completeStaffValues, baseSalary: '1234567890.99',
  });
  const invalidIntegerDigits = prepareStaffPayload({
    ...completeStaffValues, baseSalary: '12345678901',
  });
  const invalidFraction = prepareStaffPayload({
    ...completeStaffValues, baseSalary: '.5',
  });
  const missingType = prepareStaffPayload({
    ...completeStaffValues, salaryType: '', baseSalary: '125000.00',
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

test('staff form normalizes correctly grouped salary amounts without numeric conversion', () => {
  const result = prepareStaffPayload({
    ...completeStaffValues,
    baseSalary: '1,250,000.50',
  });

  assert.equal(result.valid, true);
  assert.equal(result.values.baseSalary, '1250000.50');
});

test('staff salary normalization enforces canonical precision after removing commas', () => {
  const validPlain = prepareStaffPayload({
    ...completeStaffValues, baseSalary: '9999999999.99',
  });
  const validGrouped = prepareStaffPayload({
    ...completeStaffValues, baseSalary: '9,999,999,999.99',
  });
  const tooLongPlain = prepareStaffPayload({
    ...completeStaffValues, baseSalary: '10000000000',
  });
  const tooLongGrouped = ['10,000,000,000', '99,999,999,999'].map((baseSalary) => prepareStaffPayload({
    ...completeStaffValues, baseSalary,
  }));

  assert.equal(validPlain.valid, true);
  assert.equal(validGrouped.valid, true);
  assert.equal(validGrouped.values.baseSalary, '9999999999.99');
  assert.equal(tooLongPlain.valid, false);
  assert.ok(tooLongPlain.errors.baseSalary);
  for (const result of tooLongGrouped) {
    assert.equal(result.valid, false);
    assert.ok(result.errors.baseSalary);
  }
});

test('staff form accepts plain zero and fractional salary amounts while preserving precision', () => {
  const zero = prepareStaffPayload({
    ...completeStaffValues, salaryType: 'hourly', baseSalary: '0',
  });
  const fractional = prepareStaffPayload({
    ...completeStaffValues, salaryType: 'hourly', baseSalary: '0.50',
  });

  assert.equal(zero.valid, true);
  assert.equal(zero.values.baseSalary, '0');
  assert.equal(fractional.valid, true);
  assert.equal(fractional.values.baseSalary, '0.50');
});

test('staff form rejects incorrectly grouped, negative, scientific, and malformed salary amounts', () => {
  for (const baseSalary of ['30,00', '-1', '1e5', '1.2.3', '12.345', 'salary']) {
    const result = prepareStaffPayload({
      ...completeStaffValues, baseSalary,
    });
    assert.equal(result.valid, false, baseSalary);
    assert.ok(result.errors.baseSalary, baseSalary);
  }
});

test('staff salary formatter groups exact decimal strings and labels salary types for display', () => {
  assert.equal(formatStaffSalary('300000.00'), '300,000.00 MMK');
  assert.equal(formatStaffSalary('1250000.50'), '1,250,000.50 MMK');
  assert.equal(formatStaffSalary(null), 'Not specified');
});

test('staff phone and salary inputs discard text characters before form validation', () => {
  assert.equal(sanitizeStaffPhoneInput('09abc12-34 56789'), '09123456789');
  assert.equal(sanitizeStaffSalaryInput('300,000MMK'), '300,000');
  assert.equal(sanitizeStaffSalaryInput('300000.50abc'), '300000.50');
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

test('previously incomplete Staff records can be completed into a valid update', () => {
  const incompleteValues = staffFormValuesFromStaff({
    staffId: 7,
    fullName: 'Aye Aye',
    phone: null,
    position: null,
    hireDate: null,
    salaryType: null,
    baseSalary: null,
  });
  const completed = prepareStaffPayload({
    ...incompleteValues,
    phone: '09123456789',
    position: 'Trainer',
    hireDate: '2026-01-15',
    salaryType: 'monthly',
    baseSalary: '300,000.50',
  });

  assert.equal(completed.valid, true);
  assert.deepEqual(updateStaffPayload(completed.values), completed.values);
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
