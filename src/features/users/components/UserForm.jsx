import { useState } from 'react';
import Modal from '../../../components/ui/Modal';
import { NewAccountFields } from '../../staff/components/StaffAccountFields.jsx';
import { initialStaffAccountValues, prepareStaffAccountPayload } from '../../staff/components/staffAccountState.js';
import { createUser } from '../api/usersApi.js';

export default function UserForm({ lookups, onClose, onCreated }) {
  const [account, setAccount] = useState({ ...initialStaffAccountValues, mode: 'new' });
  const [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false);

  function change(event) {
    const { name, value } = event.target;
    setAccount((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: null, form: null }));
  }

  async function submit(event) {
    event.preventDefault();
    if (pending || lookups.denied) return;
    const prepared = prepareStaffAccountPayload(account, lookups);
    setErrors(prepared.errors);
    if (!prepared.valid) return;

    setPending(true);
    setAccount((current) => ({ ...current, password: '' }));
    let user;
    try {
      user = await createUser(prepared.values);
    } catch (error) {
      if (error.code === 'EMAIL_ALREADY_EXISTS') {
        setErrors({ email: 'An account with this email already exists.' });
      } else {
        setErrors({ form: error.status === 403
          ? 'You do not have permission to create this account.'
          : 'Unable to confirm account creation. Check the list before trying again.' });
      }
      setPending(false);
      return;
    }
    onCreated(user);
  }

  return (
    <Modal title="Create user" onClose={onClose} dismissible={!pending}>
      <form className="record-form" onSubmit={submit} aria-busy={pending} noValidate>
        <NewAccountFields account={account} errors={errors} lookups={lookups} onChange={change} pending={pending} />
        {errors.form && <div className="alert" role="alert">{errors.form}</div>}
        <div className="form-actions">
          <button className="button secondary" type="button" onClick={onClose} disabled={pending}>Cancel</button>
          <button className="button primary" type="submit" disabled={pending || lookups.denied}>
            {pending ? 'Creating…' : 'Create user'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
