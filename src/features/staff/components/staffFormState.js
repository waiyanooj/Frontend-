import { isValidEmail, normalizeEmail } from '../utils/staffValidation.js';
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
  const text = String(value || '').trim();
  return text || null;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function staffFormValuesFromStaff(staff) {
  return {
    fullName: staff?.fullName || '', phone: staff?.phone || '', contactEmail: staff?.contactEmail || '',
    position: staff?.position || '', hireDate: staff?.hireDate || '', salaryType: staff?.salaryType || '', baseSalary: staff?.baseSalary || '',
  };
}

export function prepareStaffPayload(formValues) {
  const fullName = String(formValues.fullName || '').trim();
  const phone = optionalText(formValues.phone);
  const contactEmail = optionalText(formValues.contactEmail) ? normalizeEmail(formValues.contactEmail) : null;
  const position = optionalText(formValues.position);
  const hireDate = optionalText(formValues.hireDate);
  const salaryType = optionalText(formValues.salaryType);
  const baseSalary = optionalText(formValues.baseSalary);
  const errors = {};

  if (!fullName) errors.fullName = 'Full name is required.';
  else if (Array.from(fullName).length > STAFF_FULL_NAME_MAX_LENGTH) errors.fullName = `Full name must not exceed ${STAFF_FULL_NAME_MAX_LENGTH} characters.`;
  if (phone && !/^09\d{9}$/.test(phone)) errors.phone = 'Phone must be 11 digits and start with 09.';
  if (contactEmail && !isValidEmail(contactEmail)) errors.contactEmail = `Enter a valid contact email of at most ${STAFF_EMAIL_MAX_LENGTH} characters.`;
  if (position && Array.from(position).length > STAFF_POSITION_MAX_LENGTH) errors.position = `Position must not exceed ${STAFF_POSITION_MAX_LENGTH} characters.`;
  if (hireDate && (!validDate(hireDate) || hireDate > new Date().toISOString().slice(0, 10))) errors.hireDate = 'Hire date must be valid and not in the future.';

  if (salaryType || baseSalary) {
    if (!salaryType) errors.salaryType = 'Select a salary type when a base salary is provided.';
    if (!baseSalary) errors.baseSalary = 'Enter a base salary when a salary type is selected.';
    if (salaryType && !SALARY_TYPES.includes(salaryType)) errors.salaryType = 'Choose a supported salary type.';
    if (baseSalary && !/^\d{1,10}(?:\.\d{1,2})?$/.test(baseSalary)) errors.baseSalary = 'Use a non-negative decimal amount with up to 2 decimal places.';
  }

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

