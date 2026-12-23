
import { useEffect, useState } from 'react';

function toDateTimeLocal(value) {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  const offset = date.getTimezoneOffset() * 60000;

  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16);
}

export default function ClassForm({
  initialValues = {},
  trainers = [],
  onSubmit,
  onCancel,
  saving = false,
  error = '',
}) {
  const [form, setForm] = useState({
    name: '',
    trainerId: '',
    startsAt: '',
    endsAt: '',
    capacity: 20,
    location: '',
    status: 'scheduled',
  });

  useEffect(() => {
    setForm({
      name: initialValues.name || '',
      trainerId: initialValues.trainerId || '',
      startsAt: toDateTimeLocal(initialValues.startsAt),
      endsAt: toDateTimeLocal(initialValues.endsAt),
      capacity: initialValues.capacity ?? 20,
      location: initialValues.location || '',
      status: initialValues.status || 'scheduled',
    });
  }, [initialValues]);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (new Date(form.endsAt) <= new Date(form.startsAt)) {
      return;
    }

    onSubmit?.({
      ...form,
      trainerId: Number(form.trainerId),
      capacity: Number(form.capacity),
      startsAt: new Date(form.startsAt).toISOString(),
      endsAt: new Date(form.endsAt).toISOString(),
    });
  }

  return (
    <form className="record-form" onSubmit={handleSubmit}>
      <label>
        Class name
        <input
          name="name"
          value={form.name}
          onChange={handleChange}
          placeholder="Enter class name"
          maxLength={120}
          required
        />
      </label>

      <label>
        Trainer
        <select
          name="trainerId"
          value={form.trainerId}
          onChange={handleChange}
          required
        >
          <option value="">Select trainer</option>

          {trainers.map((trainer) => (
            <option
              key={trainer.trainerId}
              value={trainer.trainerId}
            >
              {trainer.fullName || `Trainer #${trainer.trainerId}`}
            </option>
          ))}
        </select>
      </label>

      <label>
        Starts at
        <input
          type="datetime-local"
          name="startsAt"
          value={form.startsAt}
          onChange={handleChange}
          required
        />
      </label>

      <label>
        Ends at
        <input
          type="datetime-local"
          name="endsAt"
          value={form.endsAt}
          onChange={handleChange}
          required
        />
      </label>

      <label>
        Capacity
        <input
          type="number"
          name="capacity"
          min="1"
          max="500"
          value={form.capacity}
          onChange={handleChange}
          required
        />
      </label>

      <label>
        Studio / Location
        <input
          name="location"
          value={form.location}
          onChange={handleChange}
          maxLength={100}
          placeholder="Enter location"
        />
      </label>

      <label>
        Status
        <select
          name="status"
          value={form.status}
          onChange={handleChange}
          required
        >
          <option value="scheduled">Scheduled</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </label>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="form-actions">
        <button
          type="button"
          className="button secondary"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>

        <button
          type="submit"
          className="button primary"
          disabled={saving || trainers.length === 0}
        >
          {saving ? 'Saving...' : 'Save Class'}
        </button>
      </div>
    </form>
  );
}
