import { supabase, isSupabaseConfigured } from './supabaseClient';
import * as demo from './demo/demoStore';
import { mapProfileRow } from './mappers';
import { AppError, ERROR_CODES, toAppError } from '../lib/errors';
import { parseWithSchema, profileSchema } from '../lib/schemas';
import { reportFailedLogin } from './telegramReport';
import { authCallbackUrl } from '../lib/authLinks';

const AUTH_MESSAGES = [
  [/invalid login credentials/i, 'Unable to sign in. Please check your details and try again.'],
  [/email not confirmed/i, 'Confirm your email address first — check your inbox for the verification link.'],
  [/user already registered/i, 'An account with this email already exists. Try signing in instead.'],
  [/rate limit|too many/i, 'Too many attempts. Please wait a moment before trying again.'],
  [/password should be at least|weak password/i, 'Choose a stronger password: at least 8 characters with a letter and a number.'],
  [/invalid email/i, 'Enter a valid email address.'],
];

/** Where Supabase should return the student after a confirmation click. */
function callbackUrl() {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return authCallbackUrl(origin);
}

/** Email addresses are stored and compared lower-case, trimmed. */
export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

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

/** Profile row for a signed-in user, created on demand. Exported for the auth callback. */
export async function fetchProfileForUser(user) {
  if (!user) return null;
  if (!isSupabaseConfigured) return demo.getSessionUser();
  return ensureProfile(user);
}

/**
 * Read the current session and its profile. Safe to call outside an
 * onAuthStateChange handler; the callback page uses it to wait for the session
 * Supabase is restoring from the URL.
 */
export async function loadCurrentProfile() {
  if (!isSupabaseConfigured) return demo.getSessionUser();

  try {
    const { data } = await supabase.auth.getSession();
    const user = data?.session?.user;
    if (!user) return null;
    return await ensureProfile(user);
  } catch {
    return null;
  }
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

export async function signIn({ email, password, captchaToken = '' }) {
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
      email: normalizeEmail(email),
      password,
      ...(captchaToken ? { options: { captchaToken } } : {}),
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

export async function signUp({
  email,
  password,
  fullName,
  registrationNumber,
  vehiclePreference,
  captchaToken = '',
}) {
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
    const { data, error } = await supabase.auth.signUp({
      email: normalizeEmail(email),
      password,
      options: {
        // Send the confirmation link to the page that finishes the hand-off,
        // instead of leaving it to the project's Site URL. Supabase only
        // honours this when the URL is on its Redirect URLs list.
        emailRedirectTo: callbackUrl(),
        data: {
          full_name: fullName,
          registration_number: registrationNumber || null,
          vehicle_preference: vehiclePreference || null,
        },
        ...(captchaToken ? { captchaToken } : {}),
      },
    });
    if (error) throw mapAuthError(error);

    if (!data.session) {
      // Supabase returns an empty identities array for an address that already
      // has an account. Saying "check your inbox" to that person would send them
      // looking for a message that is not coming, and invites a second sign-up.
      const alreadyRegistered =
        Array.isArray(data.user?.identities) && data.user.identities.length === 0;

      return {
        profile: null,
        needsEmailConfirmation: true,
        alreadyRegistered,
        isPreview: false,
      };
    }

    const profile = await ensureProfile(data.user);
    return { profile, needsEmailConfirmation: false, isPreview: false };
  } catch (error) {
    throw mapAuthError(error);
  }
}

function formatCooldown(seconds) {
  const safe = Math.max(1, Math.round(Number(seconds) || 120));
  if (safe < 60) return `${safe} seconds`;
  const minutes = Math.round(safe / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

/**
 * Ask Supabase to send the verification email again.
 *
 * The database decides whether this address may ask again (one message every two
 * minutes, five an hour, plus a global ceiling), so a bounced or abandoned inbox
 * is not hammered and the project's sending reputation is protected. The RPC is
 * best-effort: an older deployment without it still resends, with the client
 * cooldown enforced by the button itself.
 *
 * @returns {Promise<{sent: true, retryAfterSeconds: number} | {preview: true}>}
 */
export async function resendVerificationEmail(email) {
  if (!isSupabaseConfigured) return { preview: true };

  const normalized = normalizeEmail(email);
  if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(normalized)) {
    throw new AppError('Enter a valid email address.', { code: ERROR_CODES.validation });
  }

  try {
    const { data, error } = await supabase.rpc('consume_verification_resend', {
      p_email: normalized,
    });
    if (error) throw error;
    if (data && data.allowed === false) {
      throw new AppError(
        `Please wait ${formatCooldown(data.retryAfterSeconds)} before requesting another verification email.`,
        { code: ERROR_CODES.rateLimit },
      );
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    // Missing function on an older project, or a transient read failure: the
    // resend itself is still safe to attempt.
  }

  try {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: normalized,
      options: { emailRedirectTo: callbackUrl() },
    });
    if (error) throw mapAuthError(error);
    return { sent: true, retryAfterSeconds: 120 };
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

export async function requestPasswordReset(email, captchaToken = '') {
  if (!isSupabaseConfigured) {
    return { preview: true };
  }

  try {
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
      redirectTo,
      ...(captchaToken ? { captchaToken } : {}),
    });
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
