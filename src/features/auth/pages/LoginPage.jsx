import { useState, useSyncExternalStore } from 'react';
import { useAuth } from '../hooks/useAuth';
import Icon from '../../../components/ui/Icon';
import { memberHome } from '../../member/memberRoutes';
import LoginForm from '../components/LoginForm';
import '../auth.css';

function subscribeToHashChange(onChange) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export default function LoginPage() {
  const { changeMemberPreview } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const signedOut = useSyncExternalStore(
    subscribeToHashChange,
    () => window.location.hash === '#/signed-out',
    () => false,
  );

  function enterMemberSite() {
    changeMemberPreview(true);
    location.hash = memberHome;
  }

  return (
    <main className="auth-screen">
      <section className="auth-story" aria-label="IronPulse Fitness">
        <img className="auth-photo" src={import.meta.env.BASE_URL + 'images/member-strength-hero.jpg'} alt="" fetchPriority="high" />
        <div className="auth-logo">
          <span className="auth-logo-mark"><Icon name="trainers" size={25} strokeWidth={2.5} /></span>
          <span>IRON<span>PULSE</span></span>
        </div>
        <div className="auth-poster">
          <p>Stronger<br /><em>Together.</em></p>
          <div className="auth-location"><Icon name="location" size={15} /> Yangon, Myanmar</div>
        </div>
      </section>
      <section className="auth-entry" aria-labelledby="auth-title">
        <div className="auth-card">
          <div className="auth-kicker">
            <span className="auth-stripes" aria-hidden="true" />
            Staff access
          </div>
          <h1 id="auth-title">Welcome back<span>.</span></h1>
          <p className="auth-intro">Sign in with your IronPulse staff account.</p>
          {signedOut && (
            <p className="auth-message" role="status">You’ve signed out successfully.</p>
          )}
          <LoginForm submitting={submitting} setSubmitting={setSubmitting} />
          <div className="auth-member">
            <span>Gym member?</span>
            <button type="button" disabled={submitting} onClick={enterMemberSite}>
              Visit member site <span className="auth-arrow" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
