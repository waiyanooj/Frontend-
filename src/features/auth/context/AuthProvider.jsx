import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import { sessionManager } from '../session/sessionManager.js';
import { memberSections } from '../../member/memberRoutes.js';

function isPublicRoute() {
  const route = globalThis.location?.hash.replace(/^#\/?/, '').split('?')[0];
  return memberSections.some(({ id }) => id === route);
}

function clearCheckoutContext() {
  try {
    for (const key of ['member_register_settle', 'member_register_renewal', 'member_register_step', 'planSwitchContext', 'selectedPlanId']) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Browser storage may be unavailable.
  }
}

export default function AuthProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => sessionManager.getSnapshot());
  const [memberPreview, setMemberPreview] = useState(isPublicRoute);

  const changeMemberPreview = useCallback((enabled) => {
    setMemberPreview(enabled);
  }, []);

  useEffect(() => {
    const updateRoute = () => {
      if (!/^#\/?member-register(?:\?|$)/.test(window.location.hash)) clearCheckoutContext();
      setMemberPreview(isPublicRoute());
    };
    window.addEventListener('hashchange', updateRoute);
    const unsubscribe = sessionManager.subscribe(next => {
      if (next.status === 'unauthenticated') clearCheckoutContext();
      setSnapshot(next);
    });
    void sessionManager.initialize();
    return () => {
      window.removeEventListener('hashchange', updateRoute);
      unsubscribe();
    };
  }, []);

  const value = useMemo(() => ({
    ...snapshot,
    demoMode: false,
    memberPreview: !snapshot.user && memberPreview,
    changeMemberPreview,
    login: sessionManager.login,
    logout: sessionManager.logout,
    logoutAll: sessionManager.logoutAll,
    withAccessToken: sessionManager.withAccessToken,
    captureAuthenticatedSession: sessionManager.captureAuthenticatedScope,
    isCurrentAuthenticatedSession: sessionManager.isCurrentAuthenticatedScope,
  }), [snapshot, memberPreview, changeMemberPreview]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
