import { useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import { sessionManager } from '../session/sessionManager.js';

export default function AuthProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => sessionManager.getSnapshot());

  useEffect(() => {
    const unsubscribe = sessionManager.subscribe(setSnapshot);
    void sessionManager.initialize();
    return unsubscribe;
  }, []);

  const value = useMemo(() => ({
    ...snapshot,
    login: sessionManager.login,
    logout: sessionManager.logout,
    logoutAll: sessionManager.logoutAll,
    withAccessToken: sessionManager.withAccessToken,
    captureAuthenticatedSession: sessionManager.captureAuthenticatedScope,
    isCurrentAuthenticatedSession: sessionManager.isCurrentAuthenticatedScope,
  }), [snapshot]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
