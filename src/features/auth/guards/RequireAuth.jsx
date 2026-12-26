import { useAuth } from '../hooks/useAuth';
import LoginPage from '../pages/LoginPage';

export default function RequireAuth({ children }) {
  const { status, user, memberPreview } = useAuth();
  if (status === 'initializing') {
    return (
      <main className="auth-restoring">
        <span className="auth-spinner" aria-hidden="true" />
        <span role="status">Restoring your session…</span>
      </main>
    );
  }
  return user || memberPreview ? children : <LoginPage />;
}
