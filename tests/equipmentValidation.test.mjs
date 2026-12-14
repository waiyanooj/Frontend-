import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_EQUIPMENT_FORM,
  equipmentFormValues,
  formatDate,
  maintenanceDueState,
  validateEquipmentForm,
} from '../src/features/equipment/utils/equipmentValidation.js';

const valid = { ...EMPTY_EQUIPMENT_FORM, name: ' Treadmill ', quantity: '4' };

test('a valid form becomes a trimmed API payload with nulls for blanks', () => {
  const { errors, payload } = validateEquipmentForm(valid);
  assert.deepEqual(errors, {});
  assert.deepEqual(payload, {
    name: 'Treadmill',
    quantity: 4,
    conditionStatus: 'Good',
    lastMaintenanceOn: null,
    nextMaintenanceOn: null,
    notes: null,
  });
});

test('quantity accepts 0 but rejects negatives, decimals, text and blanks', () => {
  assert.equal(validateEquipmentForm({ ...valid, quantity: '0' }).payload.quantity, 0);
  for (const quantity of ['-1', '1.5', 'abc', '', '  ']) {
    assert.ok(validateEquipmentForm({ ...valid, quantity }).errors.quantity, `quantity "${quantity}"`);
  }
});

test('name is required and limited to 120 characters', () => {
  assert.ok(validateEquipmentForm({ ...valid, name: '   ' }).errors.name);
  assert.ok(validateEquipmentForm({ ...valid, name: 'x'.repeat(121) }).errors.name);
  assert.equal(validateEquipmentForm({ ...valid, name: 'x'.repeat(120) }).errors.name, undefined);
});

test('next maintenance cannot be before last maintenance', () => {
  const bad = validateEquipmentForm({ ...valid, lastMaintenanceOn: '2026-12-10', nextMaintenanceOn: '2026-12-01' });
  assert.ok(bad.errors.nextMaintenanceOn);
  assert.equal(bad.payload, null);
  const same = validateEquipmentForm({ ...valid, lastMaintenanceOn: '2026-12-10', nextMaintenanceOn: '2026-12-10' });
  assert.deepEqual(same.errors, {});
});

test('impossible dates and unknown conditions are rejected', () => {
  assert.ok(validateEquipmentForm({ ...valid, lastMaintenanceOn: '2026-02-30' }).errors.lastMaintenanceOn);
  assert.ok(validateEquipmentForm({ ...valid, conditionStatus: 'Broken' }).errors.conditionStatus);
});

test('edit form values come from the stored record', () => {
  const values = equipmentFormValues({
    name: 'Bench', quantity: 3, conditionStatus: 'NeedsRepair',
    lastMaintenanceOn: '2026-11-01', nextMaintenanceOn: null, notes: null,
  });
  assert.deepEqual(values, {
    name: 'Bench', quantity: '3', conditionStatus: 'NeedsRepair',
    lastMaintenanceOn: '2026-11-01', nextMaintenanceOn: '', notes: '',
  });
});

test('maintenance reminders: overdue, due soon, later, none, and out of service', () => {
  const today = new Date(2026, 11, 10); // 10 Dec 2026, local time
  const at = (nextMaintenanceOn, conditionStatus = 'Good') => ({ nextMaintenanceOn, conditionStatus });
  assert.equal(maintenanceDueState(at('2026-12-09'), today), 'overdue');
  assert.equal(maintenanceDueState(at('2026-12-10'), today), 'soon');
  assert.equal(maintenanceDueState(at('2026-12-17'), today), 'soon');
  assert.equal(maintenanceDueState(at('2026-12-18'), today), null);
  assert.equal(maintenanceDueState(at(null), today), null);
  assert.equal(maintenanceDueState(at('2026-12-01', 'OutOfService'), today), null);
});

test('dates display as DD/MM/YYYY and blanks as a dash', () => {
  assert.equal(formatDate('2026-12-01'), '01/12/2026');
  assert.equal(formatDate(null), '—');
});