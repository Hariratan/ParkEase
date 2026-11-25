/**
 * URL helpers for Supabase's email links and in-page anchors.
 *
 * Supabase sends people back to the app with the session in the URL:
 *   #access_token=…&refresh_token=…&type=signup     (implicit flow)
 *   ?code=…                                          (PKCE flow)
 *   ?token_hash=…&type=signup                        (custom email template)
 * and, when a link is used twice or has expired:
 *   #error=access_denied&error_code=otp_expired&error_description=…
 *
 * Those values are NOT CSS selectors. Anything that scrolls to `location.hash`
 * must check it first — see isSafeAnchorHash() — because
 * document.querySelector('#access_token=…') throws "Invalid selector" and a
 * throw during the first render leaves a blank page.
 *
 * Every function here is pure so it can be unit-tested without a browser.
 */

export const AUTH_CALLBACK_PATH = '/auth/callback';

/** Anchor hashes we are willing to hand to querySelector: #main-content, #faq-3. */
const SAFE_ANCHOR = /^#[A-Za-z][A-Za-z0-9_:.-]*$/;

/** The absolute URL Supabase should send the confirmation link back to. */
export function authCallbackUrl(origin = '') {
  const base = String(origin || '').trim().replace(/\/+$/, '');
  return base ? `${base}${AUTH_CALLBACK_PATH}` : AUTH_CALLBACK_PATH;
}

export function isSafeAnchorHash(hash) {
  return typeof hash === 'string' && SAFE_ANCHOR.test(hash);
}

function parse(value, prefix) {
  try {
    return new URLSearchParams(String(value || '').replace(prefix, ''));
  } catch {
    return new URLSearchParams();
  }
}

/**
 * Read the auth values from a URL fragment and query string.
 * The fragment wins, because Supabase puts the session there.
 */
export function readAuthLink({ hash = '', search = '' } = {}) {
  const fromHash = parse(hash, /^#/);
  const fromQuery = parse(search, /^\?/);
  const pick = (key) => fromHash.get(key) || fromQuery.get(key) || '';

  return {
    accessToken: pick('access_token'),
    refreshToken: pick('refresh_token'),
    code: pick('code'),
    tokenHash: pick('token_hash'),
    type: pick('type'),
    error: pick('error'),
    errorCode: pick('error_code'),
    errorDescription: pick('error_description'),
  };
}

/** True when the URL carries something this app should act on. */
export function hasAuthParams(link) {
  if (!link) return false;
  return Boolean(
    link.accessToken ||
      link.refreshToken ||
      link.code ||
      link.tokenHash ||
      link.error ||
      link.errorCode,
  );
}

/**
 * Turn Supabase's error parameters into a message a student can act on.
 * The URL's own `error_description` is never shown: it is attacker-supplied
 * text in a link, and a person should not be reading instructions from it.
 */
export function describeAuthLinkError(link) {
  if (!link) return null;

  const code = String(link.errorCode || '').toLowerCase();
  const error = String(link.error || '').toLowerCase();
  const description = String(link.errorDescription || '').toLowerCase();

  if (!code && !error) return null;

  if (code === 'otp_expired' || /expired/.test(description)) {
    return {
      title: 'This verification link has expired',
      message:
        'A verification link works once and expires. Try signing in — if the account is still unconfirmed, the sign-in screen sends a fresh link.',
    };
  }

  if (code === 'access_denied' || error === 'access_denied') {
    return {
      title: 'This verification link cannot be used',
      message:
        'It may have already been used on another device. Try signing in; if your email is still unconfirmed, the sign-in screen sends a fresh link.',
    };
  }

  if (code === 'otp_verified' || /already/.test(description)) {
    return {
      title: 'This email is already confirmed',
      message: 'Sign in with your password to continue.',
    };
  }

  return {
    title: 'The verification link could not be confirmed',
    message:
      'The link may be incomplete or out of date. Try signing in; if your email is still unconfirmed, the sign-in screen sends a fresh link.',
  };
}
