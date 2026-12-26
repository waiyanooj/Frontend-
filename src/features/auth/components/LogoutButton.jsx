import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../hooks/useAuth';
import Modal from '../../../components/ui/Modal';
import Icon from '../../../components/ui/Icon';
import '../auth.css';

export default function LogoutButton({ compact = false }) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const { user, logout } = useAuth();

  async function confirmLogout() {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await logout();
      location.hash = '/signed-out';
    } catch {
      setError('Unable to sign out. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button type="button" className={compact ? 'icon-button' : 'auth-logout-button'}
        onClick={() => { setError(''); setOpen(true); }} title="Sign out" aria-label="Sign out">
        <Icon name="logout" size={18} />
        {!compact && <span>Sign out</span>}
      </button>
      {open && createPortal(
        <Modal title="Sign out of IronPulse?" onClose={() => setOpen(false)} dismissible={!submitting}>
          <div className="auth-logout-content">
            <p>Signed in as <strong>{user.name}</strong> ({user.role}).</p>
            <p>You’ll need to sign in again to access your workspace.</p>
            {error && <p className="auth-message is-error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="button" className="button secondary" autoFocus disabled={submitting}
                onClick={() => setOpen(false)}>Stay signed in</button>
              <button type="button" className="button primary" disabled={submitting} onClick={confirmLogout}>
                <Icon name="logout" size={17} /> {submitting ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </div>
        </Modal>,
        document.body
      )}
    </>
  );
}
