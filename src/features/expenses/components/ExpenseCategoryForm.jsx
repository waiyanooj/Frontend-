import { useState } from 'react';
import { CATEGORY_NAME_MAX_LENGTH, CATEGORY_STATUSES } from '../utils/expenseConstants.js';
import { categoryFormValues, validateCategoryForm } from '../utils/expenseValidation.js';

export default function ExpenseCategoryForm({ category, submitLabel, pending, serverError, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => categoryFormValues(category));
  const [errors, setErrors] = useState({});

  function change(field) {
    return (event) => {
      setValues((current) => ({ ...current, [field]: event.target.value }));
      setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    };
  }

  function submit(event) {
    event.preventDefault();
    if (pending) return;
    const result = validateCategoryForm(values);
    setErrors(result.errors);
    if (result.payload) onSubmit(result.payload);
  }

  return (
    <form className="record-form" onSubmit={submit} noValidate>
      {serverError && <div className="alert" role="alert">{serverError}</div>}

      <label>
        Category name
        <input
          value={values.name}
          onChange={change('name')}
          maxLength={CATEGORY_NAME_MAX_LENGTH}
          placeholder="e.g. Utilities"
          aria-invalid={Boolean(errors.name)}
          autoFocus
        />
        {errors.name && <small className="expense-field-error" role="alert">{errors.name}</small>}
      </label>

      <label>
        Status
        <select value={values.status} onChange={change('status')}>
          {CATEGORY_STATUSES.map((status) => (
            <option key={status.value} value={status.value}>{status.label}</option>
          ))}
        </select>
        <small>Inactive categories cannot be used for new expenses.</small>
      </label>

      <div className="form-actions">
        <button type="button" className="button secondary" onClick={onCancel} disabled={pending}>Cancel</button>
        <button type="submit" className="button primary" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}