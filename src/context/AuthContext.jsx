import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getInitialSession,
  onAuthStateChange,
  requestPasswordReset,
  saveProfile,
  signIn as signInRequest,
  signOut as signOutRequest,
  signUp as signUpRequest,
  updatePassword as updatePasswordRequest,
} from '../services/authService';
import { isSupabaseConfigured } from '../lib/config';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    let active = true;

    getInitialSession()
      .then((result) => {
        if (!active) return;
        setProfile(result?.profile ?? null);
      })
      .catch(() => {
        if (!active) return;
        setProfile(null);
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setInitialised(true);
      });

    const unsubscribe = onAuthStateChange(async (event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        return;
      }
      if (event === 'SIGNED_IN' && session?.user) {
        const result = await getInitialSession();
        if (active) setProfile(result?.profile ?? null);
      }
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const signIn = useCallback(async (credentials) => {
    const result = await signInRequest(credentials);
    setProfile(result.profile);
    return result.profile;
  }, []);

  const signUp = useCallback(async (values) => {
    const result = await signUpRequest(values);
    if (result.profile) setProfile(result.profile);
    return result;
  }, []);

  const signOut = useCallback(async () => {
    await signOutRequest();
    setProfile(null);
  }, []);

  const updateProfile = useCallback(
    async (values) => {
      if (!profile) throw new Error('You need to sign in first.');
      const updated = await saveProfile(profile.id, values);
      setProfile((current) => ({ ...current, ...updated }));
      return updated;
    },
    [profile],
  );

  const value = useMemo(
    () => ({
      profile,
      role: profile?.role || 'guest',
      isAuthenticated: Boolean(profile),
      isAdmin: profile?.role === 'admin',
      isPreview: !isSupabaseConfigured,
      loading: loading || !initialised,
      signIn,
      signUp,
      signOut,
      updateProfile,
      requestPasswordReset,
      updatePassword: updatePasswordRequest,
    }),
    [profile, loading, initialised, signIn, signUp, signOut, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside an AuthProvider');
  return context;
}
