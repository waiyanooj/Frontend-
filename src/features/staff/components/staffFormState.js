import { isValidEmail, normalizeEmail, normalizeStaffSalary } from '../utils/staffValidation.js';
import {
  SALARY_TYPES,
  STAFF_EMAIL_MAX_LENGTH,
  STAFF_FULL_NAME_MAX_LENGTH,
  STAFF_POSITION_MAX_LENGTH,
} from '../utils/staffConstants.js';

export const initialStaffFormValues = Object.freeze({
  fullName: '', phone: '', contactEmail: '', position: '', hireDate: '', salaryType: '', baseSalary: '',
});

function optionalText(value) {
  const text = String(value ?? '').trim();
  return text || null;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function staffFormValuesFromStaff(staff) {
  return {
    fullName: staff?.fullName ?? '', phone: staff?.phone ?? '', contactEmail: staff?.contactEmail ?? '',
    position: staff?.position ?? '', hireDate: staff?.hireDate ?? '', salaryType: staff?.salaryType ?? '', baseSalary: String(staff?.baseSalary ?? ''),
  };
}

export function prepareStaffPayload(formValues) {
  const fullName = String(formValues.fullName || '').trim();
  const phone = optionalText(formValues.phone);
  const contactEmail = optionalText(formValues.contactEmail) ? normalizeEmail(formValues.contactEmail) : null;
  const position = optionalText(formValues.position);
  const hireDate = optionalText(formValues.hireDate);
  const salaryType = optionalText(formValues.salaryType);
  const baseSalaryInput = optionalText(formValues.baseSalary);
  const normalizedSalary = normalizeStaffSalary(baseSalaryInput);
  const baseSalary = normalizedSalary.value;
  const errors = {};

  if (!fullName) errors.fullName = 'Full name is required.';
  else if (Array.from(fullName).length > STAFF_FULL_NAME_MAX_LENGTH) errors.fullName = `Full name must not exceed ${STAFF_FULL_NAME_MAX_LENGTH} characters.`;
  if (!phone) errors.phone = 'Phone is required.';
  else if (!/^09\d{9}$/.test(phone)) errors.phone = 'Phone must be 11 digits and start with 09.';
  if (contactEmail && !isValidEmail(contactEmail)) errors.contactEmail = `Enter a valid contact email of at most ${STAFF_EMAIL_MAX_LENGTH} characters.`;
  if (!position) errors.position = 'Position is required.';
  else if (Array.from(position).length > STAFF_POSITION_MAX_LENGTH) errors.position = `Position must not exceed ${STAFF_POSITION_MAX_LENGTH} characters.`;
  if (!hireDate) errors.hireDate = 'Hire date is required.';
  else if (!validDate(hireDate) || hireDate > new Date().toISOString().slice(0, 10)) errors.hireDate = 'Hire date must be valid and not in the future.';

  if (!salaryType) errors.salaryType = 'Salary type is required.';
  else if (!SALARY_TYPES.includes(salaryType)) errors.salaryType = 'Choose a supported salary type.';
  if (!baseSalaryInput) errors.baseSalary = 'Base salary is required.';
  else if (!normalizedSalary.valid) errors.baseSalary = 'Use a non-negative decimal amount with correctly grouped commas and up to 2 decimal places.';

  const values = {
    fullName, phone, contactEmail, position, hireDate,
    salaryType: salaryType || null, baseSalary: baseSalary || null,
  };
  return { valid: Object.keys(errors).length === 0, values, errors };
}

export function createStaffPayload(values) {
  return { ...values, account: { mode: 'none' } };
}

export function updateStaffPayload(values) {
  const { fullName, phone, contactEmail, position, hireDate, salaryType, baseSalary } = values;
  return { fullName, phone, contactEmail, position, hireDate, salaryType, baseSalary };
}

