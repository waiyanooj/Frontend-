import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import Icon from '../../../components/ui/Icon';
import '../auth.css';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const { login, authReady } = useAuth();

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(email.trim(), password);
      location.hash = '/dashboard';
    } catch (loginError) {
      setError(loginError.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-story" aria-label="IronPulse Fitness">
        <div className="auth-logo"><span className="brand-mark"><Icon name="trainers" size={26} /></span>IRON<span>PULSE</span></div>
        <div className="auth-story-body">
          <div className="eyebrow">YOUR COMMUNITY. YOUR MOMENTUM.</div>
          <h1>Great gyms.<br />Stronger<br /><em>communities.</em></h1>
          <p>From the first check-in to the next milestone.<br />Bring every part of your gym together.</p>
          <div className="auth-highlights"><span><Icon name="members" />Member management</span><span><Icon name="attendance" />Everyday check-ins</span><span><Icon name="reports" />Business insights</span></div>
        </div>
        <div className="auth-story-footer"><span>IRONPULSE FITNESS</span><span>Yangon · Myanmar</span></div>
      </section>
      <section className="auth-entry">
        <div className="auth-card">
          <span className="auth-badge"><span />SECURE WORKSPACE</span>
          {location.hash === '#/signed-out' && <div className="auth-signed-out" role="status">You’re signed out. See you next session.</div>}
          <h2>Welcome back.</h2>
          <p>Sign in with your gym account.</p>
          <form onSubmit={submit}>
            <label className="auth-input-label">Email
              <input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
            </label>
            <label className="auth-input-label">Password
              <input type="password" autoComplete="current-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" />
            </label>
            {error && <p className="alert" role="alert">{error}</p>}
            <button className="button primary full auth-submit" type="submit" disabled={submitting || !authReady}>
              {!authReady ? 'Checking session…' : submitting ? 'Signing in…' : 'Sign in'}<Icon name="chevron" size={18} />
            </button>
          </form>
          <p className="auth-demo-note"><Icon name="shield" size={17} /><span>Your account role and permissions are verified by the server.</span></p>
        </div>
        <p className="auth-entry-footer">One workspace. A stronger everyday.</p>
      </section>
    </main>
  );
}
