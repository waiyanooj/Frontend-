import { useState } from 'react';
import { CONDITIONS, EQUIPMENT_NAME_MAX_LENGTH } from '../utils/equipmentConstants.js';
import { equipmentFormValues, validateEquipmentForm } from '../utils/equipmentValidation.js';

function FieldError({ id, message }) {
  return message ? <small id={id} className="equipment-field-error" role="alert">{message}</small> : null;
}

export default function EquipmentForm({ equipment, submitLabel, pending, serverError, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => equipmentFormValues(equipment));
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
    const result = validateEquipmentForm(values);
    setErrors(result.errors);
    if (result.payload) onSubmit(result.payload);
  }

  return (
    <form className="record-form equipment-form" onSubmit={submit} noValidate>
      {serverError && <div className="alert" role="alert">{serverError}</div>}

      <label>
        Equipment name
        <input
          value={values.name}
          onChange={change('name')}
          maxLength={EQUIPMENT_NAME_MAX_LENGTH}
          placeholder="e.g. Treadmill"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'equipment-name-error' : undefined}
          autoFocus
        />
        <FieldError id="equipment-name-error" message={errors.name} />
      </label>

      <div className="equipment-form-row">
        <label>
          Quantity
          <input
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={values.quantity}
            onChange={change('quantity')}
            aria-invalid={Boolean(errors.quantity)}
            aria-describedby={errors.quantity ? 'equipment-quantity-error' : undefined}
          />
          <FieldError id="equipment-quantity-error" message={errors.quantity} />
        </label>
        <label>
          Condition
          <select value={values.conditionStatus} onChange={change('conditionStatus')}>
            {CONDITIONS.map((condition) => (
              <option key={condition.value} value={condition.value}>{condition.label}</option>
            ))}
          </select>
          <FieldError id="equipment-condition-error" message={errors.conditionStatus} />
        </label>
      </div>

      <div className="equipment-form-row">
        <label>
          Last maintenance <small>(optional)</small>
          <input
            type="date"
            value={values.lastMaintenanceOn}
            onChange={change('lastMaintenanceOn')}
            aria-invalid={Boolean(errors.lastMaintenanceOn)}
          />
          <FieldError id="equipment-last-error" message={errors.lastMaintenanceOn} />
        </label>
        <label>
          Next maintenance <small>(optional)</small>
          <input
            type="date"
            min={values.lastMaintenanceOn || undefined}
            value={values.nextMaintenanceOn}
            onChange={change('nextMaintenanceOn')}
            aria-invalid={Boolean(errors.nextMaintenanceOn)}
          />
          <FieldError id="equipment-next-error" message={errors.nextMaintenanceOn} />
        </label>
      </div>

      <label>
        Notes <small>(optional)</small>
        <textarea
          rows={3}
          value={values.notes}
          onChange={change('notes')}
          placeholder="Location, faults, supplier details…"
        />
        <FieldError id="equipment-notes-error" message={errors.notes} />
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