import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../hooks/useAuth';
import Modal from '../../../components/ui/Modal';
import Icon from '../../../components/ui/Icon';
import '../auth.css';

export default function LogoutButton({ compact = false }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const { user, logout } = useAuth();
  function confirmLogout() {
    try { logout(); location.hash = '/signed-out'; }
    catch { setError('Unable to sign out. Please try again.'); }
  }
  return <>
    <button type="button" className={compact ? 'icon-button' : 'auth-logout-button'} onClick={() => { setError(''); setOpen(true); }} title="Sign out" aria-label="Sign out"><Icon name="logout" size={18} />{!compact && <span>Sign out</span>}</button>
    {open && createPortal(<Modal title="Sign out of IronPulse?" onClose={() => setOpen(false)}><div className="auth-logout-content"><span className="auth-logout-symbol"><Icon name="logout" size={28} /></span><p>You’re signed in as <strong>{user.name}</strong> ({user.role}).</p><p>Your saved demo records will stay in this browser. You can choose a role and sign in again anytime.</p>{error && <p className="alert" role="alert">{error}</p>}<div className="form-actions"><button type="button" className="button secondary" autoFocus onClick={() => setOpen(false)}>Stay signed in</button><button type="button" className="button primary" onClick={confirmLogout}><Icon name="logout" size={17} />Sign out</button></div></div></Modal>, document.body)}
  </>;
}

