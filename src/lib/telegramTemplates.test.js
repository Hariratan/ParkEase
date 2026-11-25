import { describe, expect, it, vi } from 'vitest';
import {
  buildMessage,
  constantTimeEqual,
  escapeHtml,
  formatInIndia,
  sendTelegramMessage,
  truncate,
} from '../../supabase/functions/_shared/telegram.ts';

// Built at run time so no bot-token-shaped literal exists in the repository
// (src/lib/secretsContract.test.js scans every shipped file).
const FAKE_TOKEN = ['123456789', 'A'.repeat(35)].join(':');

function event(type, payload = {}, createdAt = '2026-11-22T18:30:00.000Z') {
  return { event_type: type, payload, created_at: createdAt };
}

describe('HTML escaping', () => {
  it('escapes every character Telegram treats as markup', () => {
    expect(escapeHtml('<b>&"x"</b>')).toBe('&lt;b&gt;&amp;&quot;x&quot;&lt;/b&gt;');
  });

  it('never lets payload text break out of the message', () => {
    const message = buildMessage(
      event('student_login', { email: '<script>alert(1)</script>@x.test' }),
    );
    expect(message.text).not.toContain('<script>');
    expect(message.text).toContain('&lt;script&gt;');
  });
});

describe('truncation', () => {
  it('keeps short values unchanged and bounds long ones', () => {
    expect(truncate('abc', 10)).toBe('abc');
    const long = truncate('x'.repeat(300), 40);
    expect(long.length).toBe(40);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('India time formatting', () => {
  it('converts UTC to IST with an explicit label', () => {
    expect(formatInIndia('2026-11-22T18:30:00.000Z')).toBe('23 Nov 2026, 12:00 AM IST');
    expect(formatInIndia('2026-11-22T06:05:00.000Z')).toBe('22 Nov 2026, 11:35 AM IST');
  });

  it('degrades safely on missing or invalid input', () => {
    expect(formatInIndia(null)).toBe('time not recorded');
    expect(formatInIndia('not a date')).toBe('time not recorded');
  });
});

describe('message templates', () => {
  it('renders a registration with the masked address', () => {
    const message = buildMessage(event('student_registered', {
      email: 'ha•••@gmail.com',
      confirmed: false,
    }));

    expect(message.parseMode).toBe('HTML');
    expect(message.text).toContain('New student registered');
    expect(message.text).toContain('ha•••@gmail.com');
    expect(message.text).toContain('not confirmed yet');
    expect(message.text).toContain('23 Nov 2026, 12:00 AM IST');
    expect(message.text).toContain('verified by Supabase Auth');
  });

  it('adds the name and registration number when they are present', () => {
    const message = buildMessage(event('student_registered', {
      email: 'hari@lpu.in',
      confirmed: true,
      masked: false,
      name: 'Hari Ratan Kumar',
      registration_number: '12509973',
    }));

    expect(message.text).toContain('hari@lpu.in');
    expect(message.text).toContain('Name:');
    expect(message.text).toContain('Hari Ratan Kumar');
    expect(message.text).toContain('Registration no.:');
    expect(message.text).toContain('12509973');
  });

  it('omits the identity lines when the payload has none', () => {
    const message = buildMessage(event('student_login', { email: 'ha•••@gmail.com', masked: true }));
    expect(message.text).not.toContain('Name:');
    expect(message.text).not.toContain('Registration no.');
  });

  it('escapes a name that contains markup', () => {
    const message = buildMessage(event('student_login', {
      email: 'x@y.test',
      name: '<b>Bold</b>',
      registration_number: '12345678',
    }));
    expect(message.text).not.toContain('<b>Bold</b>');
    expect(message.text).toContain('&lt;b&gt;Bold&lt;/b&gt;');
  });

  it('renders a sign-in', () => {
    const message = buildMessage(event('student_login', { email: 'ha•••@gmail.com' }));
    expect(message.text).toContain('Student signed in');
    expect(message.text).toContain('verified by Supabase Auth');
  });

  it('labels a failed sign-in as unverified and client-reported', () => {
    const message = buildMessage(event('failed_login', {
      email: 'ha•••@gmail.com',
      client: 'Chrome',
      ip_hash: 'a1b2c3d4e5f60718',
      verified: false,
    }));

    expect(message.text).toContain('Unverified client-reported attempt');
    expect(message.text).toContain('not verified by Supabase Auth');
    expect(message.text).toContain('salted hash');
    expect(message.text).toContain('a1b2c3d4e5f60718');
  });

  it('says so when no client hash was recorded', () => {
    const message = buildMessage(event('failed_login', { email: 'ha•••@gmail.com' }));
    expect(message.text).toContain('Client IP: not recorded');
  });

  it('renders the deployment test message', () => {
    const message = buildMessage(event('system_test', { note: 'deployment check' }));
    expect(message.text).toContain('ParkEase notification test');
  });

  it('renders an administrator booking deletion with the count and result', () => {
    const message = buildMessage(event('admin_booking_deleted', {
      admin_email: 'ad•••@lpu.co.in',
      count: 3,
      requested: 4,
      skipped: 1,
      slot_codes: 'C021, C034, C042',
      result: 'partial',
    }));

    expect(message.text).toContain('Administrator deleted booking records');
    expect(message.text).toContain('ad•••@lpu.co.in');
    expect(message.text).toContain('partial');
    expect(message.text).toContain('C021, C034, C042');
    expect(message.text).toContain('1 (active or still running)');
    expect(message.text).toContain('23 Nov 2026, 12:00 AM IST');
    // A deletion alert can never carry a secret.
    expect(message.text.toLowerCase()).not.toContain('password');
    expect(message.text.toLowerCase()).not.toContain('token');
  });

  it('renders a sign-up burst as a frequency signal, never a verdict', () => {
    const message = buildMessage(event('suspicious_signup', {
      domain: 'mailinator.com',
      count: 7,
      window_minutes: 30,
    }));

    expect(message.text).toContain('Repeated unconfirmed sign-ups');
    expect(message.text).toContain('7 unconfirmed sign-ups');
    expect(message.text).toContain('mailinator.com');
    expect(message.text).toContain('frequency signal, not proof');
    expect(message.text).toContain('names are never used');
  });

  it('refuses to render an unknown event type', () => {
    expect(buildMessage(event('made_up', {}))).toBeNull();
    expect(buildMessage({ event_type: 'student_login' }).text).toContain('ParkEase P07');
  });

  it('keeps every message well under the Telegram limit', () => {
    const message = buildMessage(event('failed_login', {
      email: `${'a'.repeat(400)}@x.test`,
      client: 'b'.repeat(400),
      ip_hash: 'c'.repeat(400),
    }));
    expect(message.text.length).toBeLessThan(1000);
  });
});

describe('dispatch secret comparison', () => {
  it('matches only identical non-empty values', () => {
    expect(constantTimeEqual('abcdef0123456789', 'abcdef0123456789')).toBe(true);
    expect(constantTimeEqual('abcdef0123456789', 'abcdef0123456788')).toBe(false);
    expect(constantTimeEqual('abcdef', 'abcdef0')).toBe(false);
    expect(constantTimeEqual('', '')).toBe(false);
  });
});

describe('Telegram delivery', () => {
  it('rejects a malformed bot token without calling the network', async () => {
    const fetchImpl = vi.fn();
    const result = await sendTelegramMessage({
      token: 'not-a-token',
      chatId: '12345',
      text: 'hello',
      fetchImpl,
    });

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/invalid bot token/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects a malformed chat id without calling the network', async () => {
    const fetchImpl = vi.fn();
    const result = await sendTelegramMessage({
      token: FAKE_TOKEN,
      chatId: 'not-a-chat',
      text: 'hello',
      fetchImpl,
    });

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/invalid chat id/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('posts HTML to the Bot API and returns the message id', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, result: { message_id: 4242 } }),
    }));

    const result = await sendTelegramMessage({
      token: FAKE_TOKEN,
      chatId: '-1001234567890',
      text: '<b>hello</b>',
      fetchImpl,
    });

    expect(result).toEqual({ ok: true, status: 200, messageId: 4242 });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${FAKE_TOKEN}/sendMessage`);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      chat_id: '-1001234567890',
      text: '<b>hello</b>',
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    });
  });

  it('reports a rejection without echoing the token or the response body', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ ok: false, description: 'Bad Request: chat not found' }),
    }));

    const result = await sendTelegramMessage({
      token: FAKE_TOKEN,
      chatId: '12345',
      text: 'hello',
      fetchImpl,
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain('HTTP 400');
    expect(result.error).not.toContain(FAKE_TOKEN);
    expect(result.error).not.toContain('chat not found');
  });

  it('survives a transport failure', async () => {
    const result = await sendTelegramMessage({
      token: FAKE_TOKEN,
      chatId: '12345',
      text: 'hello',
      fetchImpl: vi.fn(async () => {
        throw new Error('socket hang up');
      }),
    });

    expect(result).toEqual({ ok: false, status: 0, error: 'telegram request failed' });
  });
});
