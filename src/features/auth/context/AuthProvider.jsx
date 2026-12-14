import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import { API_BASE_URL } from '../../../config/env.js';
import { ROLES } from '../../../constants/roles.js';
import { useData } from '../../../lib/useData.js';
import { sessionManager } from '../session/sessionManager.js';

const memberPreviewKey = 'ironpulse-member-preview';
const demoSessionKey = 'ironpulse-demo-session';
const legacyDemoAdminKey = 'ironpulse-demo-admin';
const demoMode = import.meta.env.DEV && !API_BASE_URL;

export default function AuthProvider({ children }) {
  const { data } = useData();
  const [demoSession, setDemoSession] = useState(() => {
    if (!demoMode) return null;
    try {
      const saved = sessionStorage.getItem(demoSessionKey);
      if (saved) return JSON.parse(saved);
      const previousAdmin = sessionStorage.getItem(legacyDemoAdminKey);
      return previousAdmin ? { id: previousAdmin, role: 'Admin' } : null;
    } catch {
      return null;
    }
  });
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

  const changeDemoSession = useCallback((session) => {
    setDemoSession(session);
    try {
      if (session) sessionStorage.setItem(demoSessionKey, JSON.stringify(session));
      else sessionStorage.removeItem(demoSessionKey);
      sessionStorage.removeItem(legacyDemoAdminKey);
    } catch {
      // The demo still works for the current page when storage is unavailable.
    }
  }, []);

  useEffect(() => {
    if (demoMode) return undefined;
    const unsubscribe = sessionManager.subscribe(setSnapshot);
    void sessionManager.initialize();
    return unsubscribe;
  }, []);

  const value = useMemo(() => {
    if (demoMode) {
      const account = ROLES.includes(demoSession?.role)
        ? data.users.find((user) => user.id === demoSession.id && user.role === demoSession.role && user.status === 'Active')
        : null;
      const user = account ? { ...account, name: account.email, auth_id: account.id } : null;
      return {
        status: user ? 'authenticated' : 'unauthenticated',
        sessionVersion: user?.id ?? 0,
        user,
        demoMode,
        memberPreview: !user && memberPreview,
        changeMemberPreview,
        loginDemo(role) {
          if (!ROLES.includes(role)) throw new Error('Choose a valid demo role.');
          const account = data.users.find((user) => user.role === role && user.status === 'Active');
          if (!account) throw new Error('No active demo account is available for this role.');
          changeMemberPreview(false);
          changeDemoSession({ id: account.id, role });
        },
        logout: () => changeDemoSession(null),
      };
    }

    return {
      ...snapshot,
      memberPreview: !snapshot.user && memberPreview,
      changeMemberPreview,
      login: sessionManager.login,
      logout: sessionManager.logout,
      logoutAll: sessionManager.logoutAll,
      withAccessToken: sessionManager.withAccessToken,
      captureAuthenticatedSession: sessionManager.captureAuthenticatedScope,
      isCurrentAuthenticatedSession: sessionManager.isCurrentAuthenticatedScope,
    };
  }, [snapshot, memberPreview, changeMemberPreview, data.users, demoSession, changeDemoSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
