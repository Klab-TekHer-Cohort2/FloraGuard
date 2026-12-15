import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getCurrentUser,
  hasAuthToken,
  login as loginRequest,
  logout as logoutRequest,
  registerFarmer as registerFarmerRequest,
} from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const expireSession = () => setUser(null);
    globalThis.addEventListener?.('floraguard:auth-expired', expireSession);

    if (!hasAuthToken()) {
      setLoading(false);
    } else {
      getCurrentUser()
        .then((currentUser) => {
          if (active) setUser(currentUser);
        })
        .catch((error) => {
          console.error('[Auth] Could not restore the reviewer session', error);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
      globalThis.removeEventListener?.('floraguard:auth-expired', expireSession);
    };
  }, []);

  const signIn = useCallback(async (username, password) => {
    const signedInUser = await loginRequest(username, password);
    setUser(signedInUser);
    return signedInUser;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      setUser(null);
    }
  }, []);

  const register = useCallback(async (username, password) => {
    const registeredUser = await registerFarmerRequest(username, password);
    setUser(registeredUser);
    return registeredUser;
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    login: signIn,
    logout: signOut,
    register,
  }), [user, loading, signIn, signOut, register]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
