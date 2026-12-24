import { useState } from 'react';

export default function TrainerForm({
  trainer,
  onSubmit,
  onCancel,
  pending = false,
}) {
  const [values, setValues] = useState({
    fullName: trainer?.fullName || '',
    phone: trainer?.phone || '',
    email: trainer?.email || '',
    specialty: trainer?.specialty || '',
    sessionRate: trainer?.sessionRate ?? '',
    bio: trainer?.bio || '',
    status: trainer?.status || 'Active',
  });

  const [error, setError] = useState('');

  function change(event) {
    setValues((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');

    try {
      await onSubmit({
        fullName: values.fullName.trim(),
        phone: values.phone.trim() || null,
        email: values.email.trim() || null,
        specialty: values.specialty.trim() || null,
        sessionRate: Number(values.sessionRate),
        bio: values.bio.trim() || null,
        status: values.status,
      });
    } catch (err) {
      setError(err.message || 'Unable to save trainer.');
    }
  }

  return (
    <form className="record-form" onSubmit={submit}>
      <label>
        Full Name
        <input
          name="fullName"
          value={values.fullName}
          onChange={change}
          maxLength={255}
          required
          disabled={pending}
          placeholder="Enter trainer full name"
        />
      </label>

      <label>
        Phone
        <input
          name="phone"
          type="tel"
          value={values.phone}
          onChange={change}
          maxLength={30}
          disabled={pending}
          placeholder="Enter phone number"
        />
      </label>

      <label>
        Email
        <input
          name="email"
          type="email"
          value={values.email}
          onChange={change}
          maxLength={255}
          disabled={pending}
          placeholder="Enter email address"
        />
      </label>

      <label>
        Specialty
        <input
          name="specialty"
          value={values.specialty}
          onChange={change}
          maxLength={255}
          disabled={pending}
          placeholder="e.g. Personal Training"
        />
      </label>

      <label>
        Session Rate (MMK)
        <input
          name="sessionRate"
          type="number"
          min="0"
          step="0.01"
          value={values.sessionRate}
          onChange={change}
          required
          disabled={pending}
        />
      </label>

      <label>
        Bio
        <textarea
          name="bio"
          value={values.bio}
          onChange={change}
          maxLength={10000}
          rows={4}
          disabled={pending}
          placeholder="Trainer information..."
        />
      </label>

      <label>
        Status
        <select
          name="status"
          value={values.status}
          onChange={change}
          disabled={pending}
        >
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </label>

      {error && <p className="alert" role="alert">{error}</p>}

      <div className="form-actions">
        <button
          type="button"
          className="button"
          onClick={onCancel}
          disabled={pending}
        >
          Cancel
        </button>

        <button
          type="submit"
          className="button primary"
          disabled={pending}
        >
          {pending ? 'Saving...' : trainer ? 'Save changes' : 'Create trainer'}
        </button>
      </div>
    </form>
  );
}
