import { useState } from 'react';
import { EXPENSE_DESCRIPTION_MAX_LENGTH } from '../utils/expenseConstants.js';
import { expenseFormValues, selectableCategories, validateExpenseForm } from '../utils/expenseValidation.js';

function FieldError({ id, message }) {
  return message ? <small id={id} className="expense-field-error" role="alert">{message}</small> : null;
}

export default function ExpenseForm({ expense, categories, submitLabel, pending, serverError, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => expenseFormValues(expense));
  const [errors, setErrors] = useState({});
  const options = selectableCategories(categories, expense?.categoryId);

  function change(field) {
    return (event) => {
      setValues((current) => ({ ...current, [field]: event.target.value }));
      setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    };
  }

  function submit(event) {
    event.preventDefault();
    if (pending) return;
    const result = validateExpenseForm(values);
    setErrors(result.errors);
    if (result.payload) onSubmit(result.payload);
  }

  return (
    <form className="record-form expense-form" onSubmit={submit} noValidate>
      {serverError && <div className="alert" role="alert">{serverError}</div>}

      <label>
        Category
        <select
          value={values.categoryId}
          onChange={change('categoryId')}
          aria-invalid={Boolean(errors.categoryId)}
          autoFocus
        >
          <option value="">Choose a category…</option>
          {options.map((category) => (
            <option key={category.categoryId} value={category.categoryId}>
              {category.name}{category.status === 'Inactive' ? ' (inactive)' : ''}
            </option>
          ))}
        </select>
        <FieldError id="expense-category-error" message={errors.categoryId} />
      </label>

      <div className="expense-form-row">
        <label>
          Amount (MMK)
          <input
            inputMode="decimal"
            value={values.amount}
            onChange={change('amount')}
            placeholder="e.g. 250000"
            aria-invalid={Boolean(errors.amount)}
          />
          <FieldError id="expense-amount-error" message={errors.amount} />
        </label>
        <label>
          Expense date
          <input
            type="date"
            value={values.expenseDate}
            onChange={change('expenseDate')}
            aria-invalid={Boolean(errors.expenseDate)}
          />
          <FieldError id="expense-date-error" message={errors.expenseDate} />
        </label>
      </div>

      <label>
        Description
        <textarea
          rows={3}
          value={values.description}
          onChange={change('description')}
          maxLength={EXPENSE_DESCRIPTION_MAX_LENGTH}
          placeholder="What was this expense for?"
          aria-invalid={Boolean(errors.description)}
        />
        <FieldError id="expense-description-error" message={errors.description} />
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