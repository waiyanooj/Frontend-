import {
  EQUIPMENT_MAX_QUANTITY,
  EQUIPMENT_NAME_MAX_LENGTH,
  EQUIPMENT_NOTES_MAX_LENGTH,
  CONDITIONS,
  DUE_SOON_DAYS,
} from './equipmentConstants.js';

export const EMPTY_EQUIPMENT_FORM = Object.freeze({
  name: '',
  quantity: '1',
  conditionStatus: 'Good',
  lastMaintenanceOn: '',
  nextMaintenanceOn: '',
  notes: '',
});

export function equipmentFormValues(equipment) {
  if (!equipment) return { ...EMPTY_EQUIPMENT_FORM };
  return {
    name: equipment.name ?? '',
    quantity: String(equipment.quantity ?? ''),
    conditionStatus: equipment.conditionStatus ?? 'Good',
    lastMaintenanceOn: equipment.lastMaintenanceOn ?? '',
    nextMaintenanceOn: equipment.nextMaintenanceOn ?? '',
    notes: equipment.notes ?? '',
  };
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Mirrors the backend rules so people get instant feedback. The server still
 * validates everything again; this only improves the experience.
 * Returns { errors, payload } — payload is null when there are errors.
 */
export function validateEquipmentForm(values) {
  const errors = {};

  const name = String(values.name ?? '').trim();
  if (!name) errors.name = 'Equipment name is required.';
  else if (Array.from(name).length > EQUIPMENT_NAME_MAX_LENGTH) {
    errors.name = `Name must not exceed ${EQUIPMENT_NAME_MAX_LENGTH} characters.`;
  }

  const quantityText = String(values.quantity ?? '').trim();
  let quantity = null;
  if (!/^\d+$/.test(quantityText)) {
    errors.quantity = 'Quantity must be a whole number, 0 or greater.';
  } else {
    quantity = Number(quantityText);
    if (!Number.isSafeInteger(quantity) || quantity > EQUIPMENT_MAX_QUANTITY) {
      errors.quantity = 'Quantity is too large.';
    }
  }

  if (!CONDITIONS.some((condition) => condition.value === values.conditionStatus)) {
    errors.conditionStatus = 'Choose a condition.';
  }

  const last = String(values.lastMaintenanceOn ?? '').trim();
  const next = String(values.nextMaintenanceOn ?? '').trim();
  if (last && !isValidDate(last)) errors.lastMaintenanceOn = 'Enter a valid date.';
  if (next && !isValidDate(next)) errors.nextMaintenanceOn = 'Enter a valid date.';
  if (!errors.lastMaintenanceOn && !errors.nextMaintenanceOn && last && next && next < last) {
    errors.nextMaintenanceOn = 'Next maintenance must be on or after the last maintenance date.';
  }

  const notes = String(values.notes ?? '').trim();
  if (Array.from(notes).length > EQUIPMENT_NOTES_MAX_LENGTH) {
    errors.notes = `Notes must not exceed ${EQUIPMENT_NOTES_MAX_LENGTH} characters.`;
  }

  if (Object.keys(errors).length > 0) return { errors, payload: null };

  return {
    errors,
    payload: {
      name,
      quantity,
      conditionStatus: values.conditionStatus,
      lastMaintenanceOn: last || null,
      nextMaintenanceOn: next || null,
      notes: notes || null,
    },
  };
}

function localDateString(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Maintenance reminder for the table.
 * Returns 'overdue' | 'soon' | null. Equipment already out of service is not
 * flagged, because it is not in use.
 */
export function maintenanceDueState(equipment, today = new Date()) {
  const next = equipment?.nextMaintenanceOn;
  if (!next || equipment.conditionStatus === 'OutOfService') return null;
  const todayText = localDateString(today);
  if (next < todayText) return 'overdue';
  const limit = new Date(today);
  limit.setDate(limit.getDate() + DUE_SOON_DAYS);
  return next <= localDateString(limit) ? 'soon' : null;
}

export function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}