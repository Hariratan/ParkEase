import { describe, expect, it, vi } from 'vitest';
import {
  AUTH_EVENT_PATH,
  REPORT_THROTTLE_MS,
  authEventEndpoint,
  reportFailedLogin,
} from './telegramReport';

const BASE_URL = 'https://example.supabase.co';
const API_KEY = 'sb_publishable_test_value';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    size: () => map.size,
  };
}

function options(overrides = {}) {
  return {
    enabled: true,
    baseUrl: BASE_URL,
    apiKey: API_KEY,
    fetchImpl: vi.fn(async () => ({ ok: true, status: 202 })),
    now: 1_700_000_000_000,
    storage: memoryStorage(),
    ...overrides,
  };
}

describe('auth event endpoint', () => {
  it('derives the Edge Function URL without doubling slashes', () => {
    expect(authEventEndpoint(BASE_URL)).toBe(`${BASE_URL}${AUTH_EVENT_PATH}`);
    expect(authEventEndpoint(`${BASE_URL}/`)).toBe(`${BASE_URL}${AUTH_EVENT_PATH}`);
    expect(authEventEndpoint(`${BASE_URL}///`)).toBe(`${BASE_URL}${AUTH_EVENT_PATH}`);
  });

  it('returns null when no base URL is configured', () => {
    expect(authEventEndpoint('')).toBeNull();
    expect(authEventEndpoint(null)).toBeNull();
    expect(authEventEndpoint('   ')).toBeNull();
  });
});

describe('failed sign-in reporting', () => {
  it('posts only the email address to the reporting endpoint', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 202 }));
    const storage = memoryStorage();
    const result = await reportFailedLogin('  Student@LPU.in ', options({ fetchImpl, storage }));

    expect(result).toEqual({ reported: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`${BASE_URL}${AUTH_EVENT_PATH}`);
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    expect(init.credentials).toBe('omit');
    expect(init.referrerPolicy).toBe('no-referrer');
    expect(init.headers.apikey).toBe(API_KEY);
    expect(JSON.parse(init.body)).toEqual({ email: 'Student@LPU.in' });
  });

  it('never sends the password, a session or a user id', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 202 }));
    await reportFailedLogin('student@lpu.in', options({ fetchImpl }));

    const body = fetchImpl.mock.calls[0][1].body;
    expect(body).not.toMatch(/password/i);
    expect(body).not.toMatch(/access_token|refresh_token|session|user_id/i);
    expect(Object.keys(JSON.parse(body))).toEqual(['email']);
  });

  it('throttles repeated reports in the same tab', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 202 }));
    const storage = memoryStorage();

    await reportFailedLogin('student@lpu.in', options({ fetchImpl, storage, now: 1_000 }));
    const second = await reportFailedLogin(
      'student@lpu.in',
      options({ fetchImpl, storage, now: 1_000 + REPORT_THROTTLE_MS - 1 }),
    );

    expect(second).toEqual({ reported: false, reason: 'throttled' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reports again after the throttle window', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 202 }));
    const storage = memoryStorage();

    await reportFailedLogin('student@lpu.in', options({ fetchImpl, storage, now: 1_000 }));
    const later = await reportFailedLogin(
      'student@lpu.in',
      options({ fetchImpl, storage, now: 1_000 + REPORT_THROTTLE_MS + 1 }),
    );

    expect(later).toEqual({ reported: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('ignores malformed and oversized addresses', async () => {
    const fetchImpl = vi.fn();
    const storage = memoryStorage();

    expect(await reportFailedLogin('', options({ fetchImpl, storage }))).toEqual({
      reported: false,
      reason: 'invalid',
    });
    expect(await reportFailedLogin('not-an-email', options({ fetchImpl, storage }))).toEqual({
      reported: false,
      reason: 'invalid',
    });
    expect(
      await reportFailedLogin(`${'a'.repeat(320)}@lpu.in`, options({ fetchImpl, storage })),
    ).toEqual({ reported: false, reason: 'invalid' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('stays silent in preview mode (no Supabase configuration)', async () => {
    const fetchImpl = vi.fn();
    const result = await reportFailedLogin('student@lpu.in', options({ fetchImpl, enabled: false }));

    expect(result).toEqual({ reported: false, reason: 'preview' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does nothing when the endpoint or the public key is missing', async () => {
    const fetchImpl = vi.fn();
    const storage = memoryStorage();

    expect(await reportFailedLogin('student@lpu.in', options({ fetchImpl, storage, baseUrl: '' })))
      .toEqual({ reported: false, reason: 'unavailable' });
    expect(await reportFailedLogin('student@lpu.in', options({ fetchImpl, storage, apiKey: '' })))
      .toEqual({ reported: false, reason: 'unavailable' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('swallows network failures and still respects the throttle', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network down');
    });
    const storage = memoryStorage();

    const first = await reportFailedLogin('student@lpu.in', options({ fetchImpl, storage, now: 5 }));
    expect(first).toEqual({ reported: false, reason: 'network' });

    const second = await reportFailedLogin(
      'student@lpu.in',
      options({ fetchImpl, storage, now: 6 }),
    );
    expect(second).toEqual({ reported: false, reason: 'throttled' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
