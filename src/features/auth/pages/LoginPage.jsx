import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import Icon from '../../../components/ui/Icon';
import '../auth.css';

const roles = [
  ['Admin', 'shield', 'Manage your entire gym'],
  ['Receptionist', 'members', 'Members, memberships and check-ins'],
  ['Trainer', 'trainers', 'Classes, bookings and attendance'],
  ['Accountant', 'payments', 'Payments, expenses and reports'],
];

export default function LoginPage() {
  const [role, setRole] = useState('Admin');
  const [error, setError] = useState('');
  const { login } = useAuth();
  function submit(event) {
    event.preventDefault();
    try { login(role); location.hash = '/dashboard'; }
    catch { setError('Unable to start your session. Allow browser storage and try again.'); }
  }
  return <main className="auth-screen">
    <section className="auth-story" aria-label="IronPulse Fitness">
      <div className="auth-logo"><span className="brand-mark"><Icon name="trainers" size={26} /></span>IRON<span>PULSE</span></div>
      <div className="auth-story-body"><div className="eyebrow">YOUR COMMUNITY. YOUR MOMENTUM.</div><h1>Great gyms.<br />Stronger<br /><em>communities.</em></h1><p>From the first check-in to the next milestone.<br />Bring every part of your gym together.</p><div className="auth-highlights"><span><Icon name="members" />Member management</span><span><Icon name="attendance" />Everyday check-ins</span><span><Icon name="reports" />Business insights</span></div></div>
      <div className="auth-story-footer"><span>IRONPULSE FITNESS</span><span>Yangon · Myanmar</span></div>
    </section>
    <section className="auth-entry"><div className="auth-card">
      <span className="auth-badge"><span />DEMO WORKSPACE</span>
      {location.hash === '#/signed-out' && <div className="auth-signed-out" role="status">You’re signed out. See you next session.</div>}
      <h2>Welcome back.</h2><p>Choose your role to explore your workspace.</p>
      <form onSubmit={submit}><fieldset className="auth-roles"><legend>Continue as</legend>{roles.map(([name, icon, description]) => <label className={'auth-role' + (role === name ? ' selected' : '')} key={name}><input type="radio" name="role" value={name} checked={role === name} onChange={() => {setRole(name); setError('');}} /><span className="auth-role-icon"><Icon name={icon} size={21} /></span><span className="auth-role-copy"><strong>{name}</strong><small>{description}</small></span><span className="auth-radio" aria-hidden="true" /></label>)}</fieldset>
      <div className="auth-account"><span className="avatar">{role === 'Admin' ? 'AM' : role.slice(0,2)}</span><div><strong>{role === 'Admin' ? 'Alex Morgan' : role + ' Demo'}</strong><small>{role} workspace</small></div></div>
      {error && <p className="alert" role="alert">{error}</p>}<button className="button primary full auth-submit" type="submit">Sign in as {role}<Icon name="chevron" size={18} /></button></form>
      <p className="auth-demo-note"><Icon name="shield" size={17} /><span>Demo access · No password required.<br />Sample data stays in this browser. Use sample information only.</span></p>
    </div><p className="auth-entry-footer">One workspace. A stronger everyday.</p></section>
  </main>;
}
