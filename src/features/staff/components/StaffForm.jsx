import { useRef, useState } from 'react';
import StaffAccountFields from './StaffAccountFields.jsx';
import { useStaffAccountLookups } from '../hooks/useStaffAccountLookups.js';
import { staffErrorMessage, staffFieldErrors } from '../utils/staffErrors.js';
import {
  initialStaffAccountValues,
  prepareStaffAccountPayload,
  staffAccountLookupAvailable,
  switchStaffAccountMode,
} from './staffAccountState.js';
import { initialStaffFormValues, prepareStaffPayload } from './staffFormState.js';
import { sanitizeStaffPhoneInput, sanitizeStaffSalaryInput } from '../utils/staffValidation.js';
import {
  STAFF_EMAIL_MAX_LENGTH,
  STAFF_POSITIONS,
} from '../utils/staffConstants.js';

function accountFieldForMode(mode) {
  return mode === 'new' ? 'role' : 'userId';
}

export default function StaffForm({
  initialValues = initialStaffFormValues,
  submitLabel,
  onCancel,
  pending,
  onSubmit,
  enableAccount = false,
  withAccessToken,
}) {
  const [values, setValues] = useState(() => ({ ...initialStaffFormValues, ...initialValues }));
  const [account, setAccount] = useState(initialStaffAccountValues);
  const [errors, setErrors] = useState({});
  const [submissionError, setSubmissionError] = useState('');
  const formRef = useRef(null);
  const lookups = useStaffAccountLookups({
    enabled: enableAccount && account.mode !== 'none',
    includeUsers: account.mode === 'existing',
    withAccessToken,
  });

  function change(event) {
    const { name, value } = event.target;
    const nextValue = name === 'phone'
      ? sanitizeStaffPhoneInput(value)
      : name === 'baseSalary'
        ? sanitizeStaffSalaryInput(value)
        : value;
    setValues((previous) => ({ ...previous, [name]: nextValue }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
  }

  function changeAccount(event) {
    const { name, value } = event.target;
    if (name === 'mode') {
      setAccount(switchStaffAccountMode(account, value));
      setErrors({});
      return;
    }
    setAccount((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
  }

  function focusFirstInvalidField() {
    requestAnimationFrame(() => {
      const field = formRef.current?.querySelector('[aria-invalid="true"]');
      field?.focus({ preventScroll: false });
    });
  }

  async function submit(event) {
    event.preventDefault();
    if (pending) return;

    const prepared = prepareStaffPayload(values);
    const accountPrepared = enableAccount
      ? prepareStaffAccountPayload(account, lookups)
      : { valid: true, values: null, errors: {} };
    const lookupAvailable = !enableAccount || staffAccountLookupAvailable(account.mode, lookups);

    if (!prepared.valid || !accountPrepared.valid || !lookupAvailable) {
      const accountErrors = lookupAvailable
        ? accountPrepared.errors
        : {
          ...accountPrepared.errors,
          [accountFieldForMode(account.mode)]: 'Account options are unavailable. Retry loading them.',
        };
      setErrors({ ...prepared.errors, ...accountErrors });
      setSubmissionError('');
      focusFirstInvalidField();
      return;
    }

    setErrors({});
    setSubmissionError('');
    // Plaintext credentials are never retained in component state after dispatch.
    if (enableAccount && account.mode === 'new') {
      setAccount((previous) => ({ ...previous, password: '' }));
    }

    try {
      await onSubmit({ employment: prepared.values, account: accountPrepared.values });
    } catch (error) {
      const backendErrors = staffFieldErrors(error);
      if (Object.keys(backendErrors).length) {
        setErrors(backendErrors);
        setSubmissionError('');
        focusFirstInvalidField();
      } else {
        setSubmissionError(staffErrorMessage(error, 'save'));
      }
    }
  }

  return (
    <form ref={formRef} className="record-form staff-form" onSubmit={submit} noValidate>
      <fieldset className="staff-form-section">
        <legend>Personal information</legend>
        <label className="staff-form-wide">
          Full name <small>required</small>
          <input
            name="fullName"
            value={values.fullName}
            onChange={change}
            disabled={pending}
            required
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? 'staff-fullName-error' : undefined}
          />
          {errors.fullName && <small id="staff-fullName-error">{errors.fullName}</small>}
        </label>
        <label>
          Phone <small>required · 11 digits starting with 09</small>
          <input
            name="phone"
            type="tel"
            value={values.phone}
            onChange={change}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={11}
            disabled={pending}
            required
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'staff-phone-error' : undefined}
          />
          {errors.phone && <small id="staff-phone-error">{errors.phone}</small>}
        </label>
        <label>
          Contact email <small>optional · separate from login email</small>
          <input
            name="contactEmail"
            type="email"
            value={values.contactEmail}
            onChange={change}
            maxLength={STAFF_EMAIL_MAX_LENGTH}
            disabled={pending}
            aria-invalid={Boolean(errors.contactEmail)}
            aria-describedby={errors.contactEmail ? 'staff-contactEmail-error' : undefined}
          />
          {errors.contactEmail && <small id="staff-contactEmail-error">{errors.contactEmail}</small>}
        </label>
      </fieldset>
      <fieldset className="staff-form-section">
        <legend>Employment information</legend>
        <label>
          Position <small>required</small>
          <select
            name="position"
            value={values.position}
            onChange={change}
            disabled={pending}
            required
            aria-invalid={Boolean(errors.position)}
            aria-describedby={errors.position ? 'staff-position-error' : undefined}
          >
            <option value="" disabled>Select position</option>
            {STAFF_POSITIONS.map((position) => (
              <option key={position} value={position}>{position}</option>
            ))}
            {initialValues.position && !STAFF_POSITIONS.includes(initialValues.position) && (
              <option value={initialValues.position}>{initialValues.position}</option>
            )}
          </select>
          {errors.position && <small id="staff-position-error">{errors.position}</small>}
        </label>
        <label>
          Hire date <small>required</small>
          <input
            name="hireDate"
            type="date"
            value={values.hireDate}
            onChange={change}
            max={new Date().toISOString().slice(0, 10)}
            disabled={pending}
            required
            aria-invalid={Boolean(errors.hireDate)}
            aria-describedby={errors.hireDate ? 'staff-hireDate-error' : undefined}
          />
          {errors.hireDate && <small id="staff-hireDate-error">{errors.hireDate}</small>}
        </label>
      </fieldset>
      <fieldset className="staff-form-section">
        <legend>Compensation</legend>
        <label>
          Salary type <small>required</small>
          <select
            name="salaryType"
            value={values.salaryType}
            onChange={change}
            disabled={pending}
            required
            aria-invalid={Boolean(errors.salaryType)}
            aria-describedby={errors.salaryType ? 'staff-salaryType-error' : undefined}
          >
            <option value="">Select salary type</option>
            <option value="monthly">Monthly</option>
            <option value="daily">Daily</option>
            <option value="hourly">Hourly</option>
          </select>
          {errors.salaryType && <small id="staff-salaryType-error">{errors.salaryType}</small>}
        </label>
        <label>
          Base salary <small>required · MMK, commas accepted</small>
          <input
            name="baseSalary"
            value={values.baseSalary}
            onChange={change}
            inputMode="decimal"
            pattern="[0-9,]*([.][0-9]{0,2})?"
            maxLength={16}
            disabled={pending}
            required
            aria-invalid={Boolean(errors.baseSalary)}
            aria-describedby={errors.baseSalary ? 'staff-baseSalary-error' : undefined}
          />
          {errors.baseSalary && <small id="staff-baseSalary-error">{errors.baseSalary}</small>}
        </label>
      </fieldset>
      {enableAccount && (
        <fieldset className="staff-form-section staff-account-fields" disabled={pending}>
          <legend>Login account</legend>
          <StaffAccountFields
            account={account}
            errors={errors}
            lookups={lookups}
            onChange={changeAccount}
            pending={pending}
            allowNone
          />
        </fieldset>
      )}
      {submissionError && <div className="alert" role="alert">{submissionError}</div>}
      <div className="form-actions">
        <button className="button secondary" type="button" onClick={onCancel} disabled={pending}>
          Cancel
        </button>
        <button className="button primary" type="submit" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
