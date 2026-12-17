import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // If a token is stored we check it with the server before showing pages.
  const [checking, setChecking] = useState(Boolean(getToken()));

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setToken(null))
      .finally(() => setChecking(false));
  }, []);

  // api() fires this event when the server rejects the stored token.
  useEffect(() => {
    const onSignedOut = () => setUser(null);
    window.addEventListener('shootboard:signed-out', onSignedOut);
    return () => window.removeEventListener('shootboard:signed-out', onSignedOut);
  }, []);

  const signIn = useCallback(({ token, user: signedIn }) => {
    setToken(token);
    setUser(signedIn);
  }, []);

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, checking, signIn, signOut }), [user, checking, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
