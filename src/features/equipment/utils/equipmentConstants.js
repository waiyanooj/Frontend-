export const EQUIPMENT_PAGE_LIMIT = 10;
export const EQUIPMENT_NAME_MAX_LENGTH = 120;
export const EQUIPMENT_NOTES_MAX_LENGTH = 2000;
export const EQUIPMENT_MAX_QUANTITY = 4294967295;
export const DUE_SOON_DAYS = 7;

// Values match the backend ENUM exactly; labels are what people read.
export const CONDITIONS = Object.freeze([
  { value: 'Good', label: 'Good', tone: 'green' },
  { value: 'NeedsRepair', label: 'Needs repair', tone: 'amber' },
  { value: 'OutOfService', label: 'Out of service', tone: 'red' },
]);

export function conditionMeta(value) {
  return CONDITIONS.find((condition) => condition.value === value)
    || { value, label: value || '—', tone: 'amber' };
}