import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ensureCsrf } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const data = await api('/api/auth/session');
      if (data.user) {
        setUser(data.user);
        return data.user;
      }
      throw new Error('No active session');
    } catch {
      try {
        const data = await api('/api/auth/refresh', { method: 'POST', body: {} });
        setUser(data.user);
        return data.user;
      } catch {
        setUser(null);
        return null;
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureCsrf();
      if (!cancelled) {
        await refreshSession();
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshSession]);

  const value = useMemo(
    () => ({
      user,
      ready,
      setUser,
      refreshSession,
      async logout() {
        await api('/api/auth/logout', { method: 'POST', body: {} });
        setUser(null);
      },
    }),
    [user, ready, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
