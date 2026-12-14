import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import { sessionManager } from '../session/sessionManager.js';

const memberPreviewKey = 'ironpulse-member-preview';

export default function AuthProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => sessionManager.getSnapshot());
  const [memberPreview, setMemberPreview] = useState(() => {
    try { return sessionStorage.getItem(memberPreviewKey) === '1'; }
    catch { return false; }
  });

  const changeMemberPreview = useCallback((enabled) => {
    setMemberPreview(enabled);
    try {
      if (enabled) sessionStorage.setItem(memberPreviewKey, '1');
      else sessionStorage.removeItem(memberPreviewKey);
    } catch {
      // The member site can still open in the current tab without session storage.
    }
  }, []);

  useEffect(() => {
    const unsubscribe = sessionManager.subscribe(setSnapshot);
    void sessionManager.initialize();
    return unsubscribe;
  }, []);

  const value = useMemo(() => ({
    ...snapshot,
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
