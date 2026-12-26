import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import { sessionManager } from '../session/sessionManager.js';
import { memberSections } from '../../member/memberRoutes.js';

const memberPreviewKey = 'ironpulse-member-preview';

export default function AuthProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => sessionManager.getSnapshot());
  const [memberPreview, setMemberPreview] = useState(() => {
    const route = globalThis.location?.hash.replace(/^#\/?/, '').split('?')[0];
    if (!memberSections.some(({ id }) => id === route)) return false;
    try { return sessionStorage.getItem(memberPreviewKey) === '1'; }
    catch { return false; }
  });

  const changeMemberPreview = useCallback((enabled) => {
    setMemberPreview(enabled);
    try {
      if (enabled) sessionStorage.setItem(memberPreviewKey, '1');
      else sessionStorage.removeItem(memberPreviewKey);
    } catch {
      // The public member site can still open without session storage.
    }
  }, []);

  useEffect(() => {
    const unsubscribe = sessionManager.subscribe(setSnapshot);
    void sessionManager.initialize();
    return unsubscribe;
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
