import { useAuth } from "../hooks/useAuth";
import LoginPage from "../pages/LoginPage";
export default function RequireAuth({ children }) {
  const { status, user } = useAuth();
  if (status === "initializing") {
    return (
      <main className="auth-screen">
        <section className="auth-entry">
          <div className="auth-card">
            <p role="status">Restoring your secure session…</p>
          </div>
        </section>
      </main>
    );
  }
  return user ? children : <LoginPage />;
}
