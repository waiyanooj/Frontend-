import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { MEMBER_ROLE } from '../../../constants/roles';
import { memberHome } from '../../member/memberRoutes';

function signInErrorMessage(error, { restoring = false } = {}) {
  if (error?.status === 403 && error.code === 'CSRF_REJECTED') {
    return 'The server could not verify this site. Check the web address or contact your administrator.';
  }
  if (restoring) return 'Unable to restore your session. Please sign in again.';
  if (error?.status === 401) return 'Invalid email or password.';
  return 'Unable to sign in. Please try again.';
}

function FieldIcon({ name }) {
  const paths = {
    email: 'M3 5h18v14H3z M3 6l9 7 9-7',
    password: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
    eye: 'M2 12Q12-3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    hidden: 'M3 3l18 18 M9 5.5Q16 3 22 12l-3 3.7 M6 6.8Q3 9.5 2 12q6 9 14 6 M10 10a3 3 0 0 0 4 4',
  };
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

export default function LoginForm({ submitting, setSubmitting }) {
  const { login, recoverable, error: sessionError, changeMemberPreview } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setShowPassword(false);
    setSubmitting(true);
    try {
      const session = await login({ email: email.trim(), password });
      if (!session?.user) {
        setError('Your session changed. Please sign in again.');
        return;
      }
      changeMemberPreview(false);
      location.hash = session.user.role === MEMBER_ROLE ? memberHome : '/dashboard';
    } catch (loginError) {
      setError(signInErrorMessage(loginError));
    } finally {
      setPassword('');
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="auth-form" aria-busy={submitting}>
      <div className="auth-field">
        <label htmlFor="staff-email">Email address</label>
        <div className="auth-input">
          <FieldIcon name="email" />
          <input id="staff-email" name="email" type="email" value={email} autoComplete="username"
            placeholder="name@example.com" onChange={(event) => { setEmail(event.target.value); setError(''); }}
            required disabled={submitting} />
        </div>
      </div>
      <div className="auth-field">
        <label htmlFor="staff-password">Password</label>
        <div className="auth-input">
          <FieldIcon name="password" />
          <input id="staff-password" name="password" type={showPassword ? 'text' : 'password'} value={password}
            autoComplete="current-password" placeholder="Enter your password" minLength={8} maxLength={128}
            onChange={(event) => { setPassword(event.target.value); setError(''); }} required disabled={submitting} />
          <button className="auth-reveal" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-controls="staff-password" disabled={submitting} onClick={() => setShowPassword(!showPassword)}>
            <FieldIcon name={showPassword ? 'hidden' : 'eye'} />
          </button>
        </div>
      </div>
      {(error || (recoverable && sessionError)) && (
        <p className="auth-message is-error" role="alert">
          {error || signInErrorMessage(sessionError, { restoring: true })}
        </p>
      )}
      <button className="auth-submit" type="submit" disabled={submitting}>
        {submitting ? <>Signing in… <span className="auth-spinner" aria-hidden="true" /></>
          : <>Sign in <span className="auth-arrow" aria-hidden="true" /></>}
      </button>
    </form>
  );
}
