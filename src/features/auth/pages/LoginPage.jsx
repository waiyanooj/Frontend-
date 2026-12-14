import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import Icon from '../../../components/ui/Icon';
import { MEMBER_ROLE } from '../../../constants/roles';
import { memberHome } from '../../member/memberRoutes';
import '../auth.css';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const { login, recoverable, error: sessionError, changeMemberPreview } = useAuth();

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const session = await login({ email: email.trim(), password });
      changeMemberPreview(false);
      setEmail('');
      setPassword('');
      location.hash = session.user?.role === MEMBER_ROLE ? memberHome : '/dashboard';
    } catch (loginError) {
      setPassword('');
      setError(loginError?.status === 401 ? 'Invalid email or password.' : 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="auth-screen">
    <section className="auth-story" aria-label="IronPulse Fitness">
      <div className="auth-logo"><span className="brand-mark"><Icon name="trainers" size={26} /></span>IRON<span>PULSE</span></div>
      <div className="auth-story-body"><div className="eyebrow">YOUR COMMUNITY. YOUR MOMENTUM.</div><h1>Great gyms.<br />Stronger<br /><em>communities.</em></h1><p>From the first check-in to the next milestone.<br />Bring every part of your gym together.</p><div className="auth-highlights"><span><Icon name="members" />Member management</span><span><Icon name="attendance" />Everyday check-ins</span><span><Icon name="reports" />Business insights</span></div></div>
      <div className="auth-story-footer"><span>IRONPULSE FITNESS</span><span>Yangon · Myanmar</span></div>
    </section>
    <section className="auth-entry"><div className="auth-card">
      <span className="auth-badge"><span />SECURE WORKSPACE</span>
      {location.hash === '#/signed-out' && <div className="auth-signed-out" role="status">You’re signed out. See you next session.</div>}
      <h2>Welcome back.</h2><p>Sign in to continue to your workspace.</p>
      <form onSubmit={submit} className="auth-form">
        <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required disabled={submitting} /></label>
        <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" minLength="8" maxLength="128" required disabled={submitting} /></label>
        {(error || (recoverable && sessionError)) && <p className="alert" role="alert">{error || 'Unable to restore your session. You can sign in again.'}</p>}
        <button className="button primary full auth-submit" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}<Icon name="chevron" size={18} /></button>
      </form>
      <button type="button" className="button secondary full auth-member-entry" disabled={submitting} onClick={() => {
        changeMemberPreview(true);
        location.hash = memberHome;
      }}>
        User <Icon name="chevron" size={18} />
      </button>
      <p className="auth-demo-note"><Icon name="shield" size={17} /><span>Your account permissions are verified by the server.<br />Use your staff account credentials.</span></p>
    </div><p className="auth-entry-footer">One workspace. A stronger everyday.</p></section>
  </main>;
}
