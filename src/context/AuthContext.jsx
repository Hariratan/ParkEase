import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchProfileForUser,
  getInitialSession,
  loadCurrentProfile,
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
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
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

    const unsubscribe = onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === 'SIGNED_OUT') {
        setProfile(null);
        return;
      }

      if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session?.user) {
        // Never call back into supabase.auth from inside this callback: the
        // client holds its auth lock while emitting the event, and a getSession()
        // call here can wait on that lock forever. Deferring the profile read to
        // the next tick releases the lock first; it also de-duplicates the burst
        // of events a page load with #access_token in the URL produces.
        const user = session.user;
        window.setTimeout(() => {
          fetchProfileForUser(user)
            .then((next) => {
              if (active && next) setProfile(next);
            })
            .catch(() => {
              // A profile read failure must not sign the person out.
            });
        }, 0);
      }
    });

    return () => {
      active = false;
      mounted.current = false;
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

  /** Re-read the session and profile (used by the email-confirmation page). */
  const refreshProfile = useCallback(async () => {
    const next = await loadCurrentProfile();
    if (mounted.current) setProfile(next);
    return next;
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
      refreshProfile,
      updateProfile,
      requestPasswordReset,
      updatePassword: updatePasswordRequest,
    }),
    [profile, loading, initialised, signIn, signUp, signOut, refreshProfile, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside an AuthProvider');
  return context;
}
