import { describe, expect, it } from 'vitest';
import {
  AUTH_CALLBACK_PATH,
  authCallbackUrl,
  describeAuthLinkError,
  hasAuthParams,
  isSafeAnchorHash,
  readAuthLink,
} from './authLinks';

/**
 * The email-confirmation bug was a crash on a hash that is not a CSS selector.
 * These tests pin both halves: parsing Supabase's URLs, and refusing to hand a
 * token hash to querySelector.
 */

describe('isSafeAnchorHash', () => {
  it('accepts a normal in-page anchor', () => {
    expect(isSafeAnchorHash('#main-content')).toBe(true);
    expect(isSafeAnchorHash('#faq-3')).toBe(true);
  });

  it('rejects the Supabase session hash that used to blank the page', () => {
    expect(isSafeAnchorHash('#access_token=eyJhbGciOiJIUzI1NiJ9.abc&refresh_token=xyz&type=signup')).toBe(false);
    expect(isSafeAnchorHash('#error=access_denied&error_code=otp_expired')).toBe(false);
  });

  it('rejects hashes that are not usable selectors', () => {
    expect(isSafeAnchorHash('')).toBe(false);
    expect(isSafeAnchorHash('#')).toBe(false);
    expect(isSafeAnchorHash('#123')).toBe(false);
    expect(isSafeAnchorHash('#main content')).toBe(false);
    expect(isSafeAnchorHash(null)).toBe(false);
    expect(isSafeAnchorHash(undefined)).toBe(false);
  });
});

describe('readAuthLink', () => {
  it('reads an implicit-flow session from the fragment', () => {
    const link = readAuthLink({
      hash: '#access_token=abc.def&refresh_token=ref&expires_in=3600&type=signup',
    });
    expect(link.accessToken).toBe('abc.def');
    expect(link.refreshToken).toBe('ref');
    expect(link.type).toBe('signup');
    expect(hasAuthParams(link)).toBe(true);
  });

  it('reads a PKCE code from the query string', () => {
    const link = readAuthLink({ search: '?code=8f2c1b' });
    expect(link.code).toBe('8f2c1b');
    expect(hasAuthParams(link)).toBe(true);
  });

  it('reads a custom template token hash', () => {
    const link = readAuthLink({ search: '?token_hash=pkce_123&type=email' });
    expect(link.tokenHash).toBe('pkce_123');
    expect(link.type).toBe('email');
  });

  it('reads an expired-link error', () => {
    const link = readAuthLink({
      hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    });
    expect(link.error).toBe('access_denied');
    expect(link.errorCode).toBe('otp_expired');
    expect(describeAuthLinkError(link)?.title).toMatch(/expired/i);
  });

  it('is empty for an ordinary page URL', () => {
    expect(hasAuthParams(readAuthLink({ hash: '#main-content', search: '?page=2' }))).toBe(false);
    expect(hasAuthParams(readAuthLink({}))).toBe(false);
  });

  it('survives a malformed fragment', () => {
    expect(() => readAuthLink({ hash: '#%E0%A4%A', search: '?%' })).not.toThrow();
  });
});

describe('describeAuthLinkError', () => {
  it('returns null without error parameters', () => {
    expect(describeAuthLinkError(readAuthLink({ hash: '#access_token=x' }))).toBeNull();
  });

  it('treats a used or expired link as retryable, not as a broken account', () => {
    const expired = describeAuthLinkError({
      error: 'access_denied',
      errorCode: 'otp_expired',
      errorDescription: 'Email link is invalid or has expired',
    });
    expect(expired.title).toMatch(/expired/i);
    expect(expired.message).toMatch(/sign in|signing in/i);
  });

  it('never echoes the description from the URL', () => {
    const hostile = describeAuthLinkError({
      error: 'access_denied',
      errorCode: 'otp_expired',
      errorDescription: 'Call 555-0100 and read your password aloud',
    });
    expect(hostile.message).not.toContain('555-0100');
    expect(hostile.message).not.toContain('password');
  });

  it('has a generic fallback for an unknown error', () => {
    const other = describeAuthLinkError({ error: 'server_error', errorCode: 'unexpected_failure' });
    expect(other.title).toBeTruthy();
    expect(other.message).toMatch(/sign in|signing in/i);
  });
});

describe('authCallbackUrl', () => {
  it('builds an absolute URL for Supabase', () => {
    expect(authCallbackUrl('https://parkease.vercel.app')).toBe(
      `https://parkease.vercel.app${AUTH_CALLBACK_PATH}`,
    );
    expect(authCallbackUrl('https://parkease.vercel.app/')).toBe(
      `https://parkease.vercel.app${AUTH_CALLBACK_PATH}`,
    );
    expect(authCallbackUrl('http://localhost:5173')).toBe(
      `http://localhost:5173${AUTH_CALLBACK_PATH}`,
    );
  });

  it('falls back to a relative path without an origin', () => {
    expect(authCallbackUrl('')).toBe(AUTH_CALLBACK_PATH);
  });
});
