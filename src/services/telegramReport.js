/**
 * Best-effort reporting of a rejected sign-in attempt.
 *
 * Supabase Auth has no server-side hook for a failed password check, so the
 * browser tells the `auth-event` Edge Function after signInWithPassword() returns
 * "Invalid login credentials". The report is:
 *   - fire-and-forget: it never delays, blocks or changes the sign-in result;
 *   - throttled to one report a minute per tab (the database also dedupes);
 *   - stripped of everything except the email address the person typed —
 *     no password, no session, no user id, no IP;
 *   - skipped in preview mode, where there is no backend to receive it.
 *
 * The endpoint marks every stored attempt as unverified and client-reported.
 */
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from '../lib/config';

export const AUTH_EVENT_PATH = '/functions/v1/auth-event';
export const REPORT_THROTTLE_MS = 60_000;
const STORAGE_KEY = 'parkease:auth-report-at';
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;

/** Absolute URL of the reporting endpoint, or null when it cannot be derived. */
export function authEventEndpoint(baseUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return null;
  return `${base}${AUTH_EVENT_PATH}`;
}

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function lastReportAt(storage) {
  if (!storage) return 0;
  try {
    const value = Number(storage.getItem(STORAGE_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function rememberReport(storage, now) {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, String(now));
  } catch {
    // Private mode or a full quota: falling back to the database limits.
  }
}

/**
 * Report one rejected sign-in attempt.
 *
 * @param {string} email address the person typed (never the password)
 * @param {object} [options] injection points for tests
 * @returns {Promise<{reported: boolean, reason?: string}>}
 */
export async function reportFailedLogin(email, options = {}) {
  const {
    enabled = isSupabaseConfigured,
    baseUrl = supabaseUrl,
    apiKey = supabasePublishableKey,
    fetchImpl = typeof fetch === 'function' ? fetch.bind(globalThis) : null,
    now = Date.now(),
    storage = defaultStorage(),
  } = options;

  if (!enabled) return { reported: false, reason: 'preview' };

  const value = String(email ?? '').trim();
  if (!value || value.length > 320 || !EMAIL_PATTERN.test(value)) {
    return { reported: false, reason: 'invalid' };
  }

  const endpoint = authEventEndpoint(baseUrl);
  if (!endpoint || !apiKey || typeof fetchImpl !== 'function') {
    return { reported: false, reason: 'unavailable' };
  }

  const previous = lastReportAt(storage);
  if (previous > 0 && now - previous < REPORT_THROTTLE_MS) {
    return { reported: false, reason: 'throttled' };
  }

  // Claim the window before the request so a double submit cannot send twice.
  rememberReport(storage, now);

  try {
    await fetchImpl(endpoint, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ email: value }),
    });
    return { reported: true };
  } catch {
    return { reported: false, reason: 'network' };
  }
}
