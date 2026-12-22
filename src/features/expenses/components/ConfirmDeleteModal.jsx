import { useState } from 'react';
import Modal from '../../../components/ui/Modal.jsx';
import { useNotifications } from '../../../components/notifications/notificationContext.js';

export default function ConfirmDeleteModal({ title, notificationId, successMessage, onConfirm, onClose, children }) {
  const { notify } = useNotifications();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setPending(true);
    setError('');
    try {
      await onConfirm();
      notify({ id: notificationId, type: 'success', message: successMessage });
      onClose(true);
    } catch (caught) {
      setError(caught?.message || 'Unable to delete. Please try again.');
      setPending(false);
    }
  }

  return (
    <Modal title={title} dismissible={!pending} onClose={() => onClose(false)}>
      {error && <div className="alert" role="alert">{error}</div>}
      {children}
      <div className="form-actions">
        <button type="button" className="button secondary" autoFocus onClick={() => onClose(false)} disabled={pending}>
          Keep it
        </button>
        <button type="button" className="button primary" onClick={confirm} disabled={pending}>
          {pending ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </Modal>
  );
}