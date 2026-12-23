import { useEffect, useState } from 'react';
import { buildTrainerPayload, loadStaffChoices } from './trainerFormUtils.js';

export default function TrainerForm({
  trainer,
  withAccessToken,
  onSubmit,
  onCancel,
  pending = false,
}) {
  const [values, setValues] = useState({
    staffId: trainer?.staffId ? String(trainer.staffId) : '',
    specialty: trainer?.specialty || '',
    sessionRate: trainer?.sessionRate ?? '',
    bio: trainer?.bio || '',
    status: trainer?.status || 'Active',
  });

  const [error, setError] = useState('');
  const [staff, setStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(!trainer);
  const [staffError, setStaffError] = useState('');

  useEffect(() => {
    if (trainer) return undefined;
    const controller = new AbortController();
    loadStaffChoices(withAccessToken, undefined, controller.signal)
      .then((items) => { if (!controller.signal.aborted) setStaff(items); })
      .catch((err) => { if (!controller.signal.aborted) setStaffError(err.message || 'Unable to load staff.'); })
      .finally(() => { if (!controller.signal.aborted) setStaffLoading(false); });
    return () => controller.abort();
  }, [trainer, withAccessToken]);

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
      await onSubmit(buildTrainerPayload(values, Boolean(trainer)));
    } catch (err) {
      setError(err.message || 'Unable to save trainer.');
    }
  }

  return (
    <form className="record-form" onSubmit={submit}>
      {trainer ? (
        <div>
          <p><strong>Staff:</strong> {trainer.fullName}</p>
          <p><strong>Phone:</strong> {trainer.phone || '—'}</p>
          <p><strong>Email:</strong> {trainer.email || '—'}</p>
          <p className="muted">Manage staff identity in Staff Management.</p>
        </div>
      ) : (
        <label>
          Staff member
          <select name="staffId" value={values.staffId} onChange={change} required disabled={pending || staffLoading || Boolean(staffError)}>
            <option value="">{staffLoading ? 'Loading staff…' : 'Select an existing staff member'}</option>
            {staff.map((item) => <option key={item.staffId} value={item.staffId}>{item.fullName} (#{item.staffId})</option>)}
          </select>
        </label>
      )}
      {staffError && <p className="alert" role="alert">{staffError}</p>}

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
          disabled={pending || (!trainer && (staffLoading || Boolean(staffError)))}
        >
          {pending ? 'Saving...' : trainer ? 'Save changes' : 'Create trainer'}
        </button>
      </div>
    </form>
  );
}
