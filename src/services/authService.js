import { supabase, isSupabaseConfigured } from './supabaseClient';
import * as demo from './demo/demoStore';
import { mapProfileRow } from './mappers';
import { AppError, ERROR_CODES, toAppError } from '../lib/errors';
import { parseWithSchema, profileSchema } from '../lib/schemas';
import { reportFailedLogin } from './telegramReport';

const AUTH_MESSAGES = [
  [/invalid login credentials/i, 'Unable to sign in. Please check your details and try again.'],
  [/email not confirmed/i, 'Confirm your email address first — check your inbox for the verification link.'],
  [/user already registered/i, 'An account with this email already exists. Try signing in instead.'],
  [/rate limit|too many/i, 'Too many attempts. Please wait a moment before trying again.'],
  [/password should be at least|weak password/i, 'Choose a stronger password: at least 8 characters with a letter and a number.'],
  [/invalid email/i, 'Enter a valid email address.'],
];

function mapAuthError(error) {
  if (error?.status === 429) {
    return new AppError('Too many attempts. Please wait a moment before trying again.', {
      code: ERROR_CODES.rateLimit,
      cause: error,
    });
  }
  const message = String(error?.message || '');
  for (const [pattern, friendly] of AUTH_MESSAGES) {
    if (pattern.test(message)) {
      return new AppError(friendly, { code: ERROR_CODES.auth, cause: error });
    }
  }
  return toAppError(error, ERROR_CODES.auth);
}

/**
 * Tell the Edge Function that the authentication server rejected this password.
 * Best-effort and fire-and-forget: the sign-in result is identical with or
 * without it, no password is sent, and a failure is never shown to the user.
 * The stored event is labelled unverified/client-reported (see migration 0008).
 */
function reportRejectedSignIn(email) {
  try {
    void reportFailedLogin(email);
  } catch {
    // A notification problem must never affect signing in.
  }
}

async function ensureProfile(user) {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) throw toAppError(error);
  if (data) return mapProfileRow(data);

  const fallbackName =
    user.user_metadata?.full_name || String(user.email || '').split('@')[0] || 'ParkEase user';

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      full_name: fallbackName,
      email: user.email,
      registration_number: user.user_metadata?.registration_number || null,
      vehicle_preference: user.user_metadata?.vehicle_preference || null,
      role: 'student',
    })
    .select('*')
    .single();

  if (insertError) return null;
  return mapProfileRow(created);
}

export async function getInitialSession() {
  if (!isSupabaseConfigured) {
    const profile = demo.getSessionUser();
    return profile ? { profile, isPreview: true } : null;
  }

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return null;
    const user = data?.session?.user;
    if (!user) return null;

    const profile = await ensureProfile(user);
    return profile ? { profile, isPreview: false } : null;
  } catch {
    return null;
  }
}

export async function signIn({ email, password }) {
  if (!isSupabaseConfigured) {
    try {
      return { profile: await demo.signIn({ email, password }), isPreview: true };
    } catch (error) {
      throw new AppError('Unable to sign in. Please check your details and try again.', {
        code: ERROR_CODES.auth,
        cause: error,
      });
    }
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email).trim(),
      password,
    });
    if (error) {
      // Only a real password rejection is reported. "Email not confirmed",
      // rate limits and network failures are not failed attempts.
      if (/invalid login credentials/i.test(String(error.message || ''))) {
        reportRejectedSignIn(email);
      }
      throw mapAuthError(error);
    }

    const profile = await ensureProfile(data.user);
    if (!profile) {
      throw new AppError('Your profile could not be loaded. Please contact the administrator.', {
        code: ERROR_CODES.unknown,
      });
    }
    return { profile, isPreview: false };
  } catch (error) {
    throw mapAuthError(error);
  }
}

export async function signUp({ email, password, fullName, registrationNumber, vehiclePreference }) {
  if (!isSupabaseConfigured) {
    try {
      // Preview mode still hashes the local password (see demoStore).
      return {
        profile: await demo.signUp({
          email,
          password,
          fullName,
          registrationNumber,
          vehiclePreference,
        }),
        needsEmailConfirmation: false,
        isPreview: true,
      };
    } catch (error) {
      throw new AppError(error.message || 'The account could not be created.', {
        code: ERROR_CODES.auth,
        cause: error,
      });
    }
  }

  try {
    const redirectUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/login`
        : undefined;

    const { data, error } = await supabase.auth.signUp({
      email: String(email).trim(),
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          full_name: fullName,
          registration_number: registrationNumber || null,
          vehicle_preference: vehiclePreference || null,
        },
      },
    });
    if (error) throw mapAuthError(error);

    if (!data.session) {
      return { profile: null, needsEmailConfirmation: true, isPreview: false };
    }

    const profile = await ensureProfile(data.user);
    return { profile, needsEmailConfirmation: false, isPreview: false };
  } catch (error) {
    throw mapAuthError(error);
  }
}

export async function signOut() {
  if (!isSupabaseConfigured) {
    demo.signOut();
    return;
  }
  try {
    await supabase.auth.signOut();
  } catch {
    // A refused sign-out still clears the local session on the next load.
  }
}

export async function requestPasswordReset(email) {
  if (!isSupabaseConfigured) {
    return { preview: true };
  }

  try {
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(String(email).trim(), { redirectTo });
    if (error) throw mapAuthError(error);
    return { preview: false };
  } catch (error) {
    throw mapAuthError(error);
  }
}

export async function updatePassword(password) {
  if (!isSupabaseConfigured) {
    return { preview: true };
  }
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw mapAuthError(error);
    return { preview: false };
  } catch (error) {
    throw mapAuthError(error);
  }
}

export async function saveProfile(userId, values) {
  if (!isSupabaseConfigured) {
    return demo.updateProfile(userId, {
      full_name: values.fullName,
      registration_number: values.registrationNumber || null,
      vehicle_preference: values.vehiclePreference,
    });
  }

  const parsed = parseWithSchema(profileSchema, values);
  if (!parsed.success) {
    throw new AppError('Please check the information you entered.', {
      code: ERROR_CODES.validation,
      fieldErrors: parsed.fieldErrors,
    });
  }

  try {
    const { data, error } = await supabase.rpc('update_own_profile', {
      p_full_name: parsed.data.fullName,
      p_registration_number: parsed.data.registrationNumber || null,
      p_vehicle_preference: parsed.data.vehiclePreference,
    });
    if (error) throw toAppError(error);
    return mapProfileRow(data);
  } catch (error) {
    throw toAppError(error);
  }
}

export function onAuthStateChange(callback) {
  if (!isSupabaseConfigured || !supabase) return () => {};

  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
  return () => data.subscription.unsubscribe();
}
