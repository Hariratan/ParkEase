/**
 * Shared Telegram helpers for the ParkEase Edge Functions.
 *
 * This module is deliberately free of Deno globals so the same code can be
 * imported by `deno` at the edge and by Vitest in `npm test`. Secrets are never
 * read here: `telegram-notify/index.ts` passes them in.
 *
 * Privacy rules enforced by these templates:
 *   - the email arrives already masked from the database (see public.mask_email)
 *   - a client IP only ever arrives as a truncated salted hash
 *   - no password, token, session or user id is ever rendered
 */

export type TelegramEventType =
  | 'student_registered'
  | 'student_login'
  | 'failed_login'
  | 'system_test'
  | 'admin_booking_deleted'
  | 'suspicious_signup';

export interface TelegramEventRow {
  id?: string;
  event_type: TelegramEventType | string;
  payload?: Record<string, unknown> | null;
  created_at?: string | null;
}

export interface TelegramMessage {
  text: string;
  parseMode: 'HTML';
}

const PROJECT_LABEL = 'ParkEase P07';

/** Escape every character Telegram's HTML parse mode treats as markup. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Telegram rejects messages over 4096 characters; keep every field bounded. */
export function truncate(value: unknown, maxLength: number): string {
  const text = String(value ?? '').trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 1))}…`;
}

/**
 * Format an instant in the administrators' timezone (Asia/Kolkata) as
 * "22 Nov 2026, 11:58 PM IST". Deterministic across ICU builds because the
 * parts are assembled here rather than relying on a locale pattern.
 */
export function formatInIndia(iso: string | null | undefined): string {
  if (!iso) return 'time not recorded';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'time not recorded';

  const parts: Record<string, string> = {};
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }

  const hour24 = Number(parts.hour);
  const suffix = hour24 < 12 ? 'AM' : 'PM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  return `${parts.day} ${parts.month} ${parts.year}, ${hour12}:${parts.minute} ${suffix} IST`;
}

function field(label: string, value: unknown, maxLength = 120): string {
  return `<b>${escapeHtml(label)}:</b> ${escapeHtml(truncate(value, maxLength))}`;
}

/**
 * Build the Telegram message for one outbox row.
 * Returns null for an event type this deployment does not render, so the caller
 * can mark the row failed instead of sending something meaningless.
 */
export function buildMessage(event: TelegramEventRow): TelegramMessage | null {
  const payload = event.payload ?? {};
  const when = formatInIndia(event.created_at);
  const email = payload.email ? truncate(payload.email, 120) : 'not reported';
  const name = payload.name ? truncate(payload.name, 80) : null;
  const registration = payload.registration_number
    ? truncate(payload.registration_number, 12)
    : null;

  // Only present when notification_settings.include_pii is on.
  const identity = [
    name ? field('Name', name) : null,
    registration ? field('Registration no.', registration) : null,
  ].filter(Boolean) as string[];

  if (event.event_type === 'student_registered') {
    const confirmed =
      payload.confirmed === true
        ? 'confirmed'
        : payload.confirmed === false
          ? 'not confirmed yet'
          : 'not reported';

    return {
      parseMode: 'HTML',
      text: [
        '🎓 <b>New student registered</b>',
        '',
        field('Email', email),
        ...identity,
        field('Email confirmation', confirmed),
        field('Time', when),
        '',
        `<i>${escapeHtml(PROJECT_LABEL)} · recorded by the database, verified by Supabase Auth</i>`,
      ].join('\n'),
    };
  }

  if (event.event_type === 'student_login') {
    return {
      parseMode: 'HTML',
      text: [
        '🔐 <b>Student signed in</b>',
        '',
        field('Email', email),
        ...identity,
        field('Time', when),
        '',
        `<i>${escapeHtml(PROJECT_LABEL)} · recorded by the database, verified by Supabase Auth</i>`,
      ].join('\n'),
    };
  }

  if (event.event_type === 'failed_login') {
    const client = payload.client ? truncate(payload.client, 40) : 'unknown';
    const ip = payload.ip_hash ? truncate(payload.ip_hash, 32) : null;

    return {
      parseMode: 'HTML',
      text: [
        '⚠️ <b>Failed sign-in attempt</b>',
        '',
        '<b>Unverified client-reported attempt.</b> The browser reported this after',
        'the authentication server rejected the password. Supabase Auth does not',
        'confirm failed attempts, so treat it as a signal, not as proof.',
        '',
        field('Email', email),
        field('Client', client),
        ip ? field('Client IP', `${ip} (salted hash)`) : 'Client IP: not recorded',
        field('Time', when),
        '',
        `<i>${escapeHtml(PROJECT_LABEL)} · not verified by Supabase Auth</i>`,
      ].join('\n'),
    };
  }

  if (event.event_type === 'admin_booking_deleted') {
    const count = Number(payload.count) || 0;
    const requested = Number(payload.requested) || count;
    const skipped = Number(payload.skipped) || 0;
    const result = String(payload.result || 'unknown');
    const slots = payload.slot_codes ? truncate(payload.slot_codes, 120) : null;
    const admin = payload.admin_email ? truncate(payload.admin_email, 120) : 'not reported';

    return {
      parseMode: 'HTML',
      text: [
        '🗂️ <b>Administrator deleted booking records</b>',
        '',
        field('Administrator', admin),
        field('Deletion result', result),
        field('Records deleted', String(count)),
        field('Records requested', String(requested)),
        skipped > 0 ? field('Records kept', `${skipped} (active or still running)`) : null,
        slots ? field('Slot references', slots) : null,
        field('Time', when),
        '',
        `<i>${escapeHtml(PROJECT_LABEL)} · recorded by the database</i>`,
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }

  if (event.event_type === 'suspicious_signup') {
    const count = Number(payload.count) || 0;
    const window = Number(payload.window_minutes) || 30;
    const domain = payload.domain ? truncate(payload.domain, 120) : 'not reported';

    return {
      parseMode: 'HTML',
      text: [
        '🚩 <b>Repeated unconfirmed sign-ups</b>',
        '',
        `<b>${count} unconfirmed sign-ups</b> from one email domain in the last ${window} minutes.`,
        'This is a frequency signal, not proof of abuse: a shared campus domain can',
        'look the same. Student names are never used to decide this.',
        '',
        field('Email domain', domain),
        field('Time', when),
        '',
        `<i>${escapeHtml(PROJECT_LABEL)} · recorded by the database</i>`,
      ].join('\n'),
    };
  }

  if (event.event_type === 'system_test') {
    return {
      parseMode: 'HTML',
      text: [
        '✅ <b>ParkEase notification test</b>',
        '',
        'The Telegram bot, chat ID and dispatch secret are configured correctly.',
        field('Time', when),
        '',
        `<i>${escapeHtml(PROJECT_LABEL)}</i>`,
      ].join('\n'),
    };
  }

  return null;
}

/** Constant-time comparison for the shared dispatch secret. */
export function constantTimeEqual(left: string, right: string): boolean {
  const a = String(left ?? '');
  const b = String(right ?? '');
  if (a.length === 0 || b.length === 0) return false;

  // Compare a fixed number of bytes so the loop time does not reveal the
  // length of the expected value.
  const length = Math.max(a.length, b.length);
  let difference = a.length ^ b.length;

  for (let index = 0; index < length; index += 1) {
    difference |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }

  return difference === 0;
}

export interface SendResult {
  ok: boolean;
  status: number;
  messageId?: number;
  error?: string;
}

const TELEGRAM_TOKEN_PATTERN = /^\d{6,12}:[A-Za-z0-9_-]{30,64}$/;

/**
 * Send one HTML message through the Telegram Bot API.
 * A malformed token is rejected before any network call, so the value can never
 * end up in an error message or a logged URL.
 */
export async function sendTelegramMessage(options: {
  token: string;
  chatId: string;
  text: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<SendResult> {
  const { token, chatId, text } = options;
  const fetchImpl = options.fetchImpl ?? fetch;

  if (!TELEGRAM_TOKEN_PATTERN.test(String(token ?? ''))) {
    return { ok: false, status: 0, error: 'invalid bot token format' };
  }
  if (!/^-?\d{1,20}$/.test(String(chatId ?? '').trim())) {
    return { ok: false, status: 0, error: 'invalid chat id format' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, status: 0, error: 'fetch unavailable' };
  }

  try {
    const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: String(chatId).trim(),
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined,
    });

    let messageId: number | undefined;
    let telegramOk = false;
    try {
      const body = (await response.json()) as { ok?: boolean; result?: { message_id?: number } };
      telegramOk = body?.ok === true;
      if (typeof body?.result?.message_id === 'number') messageId = body.result.message_id;
    } catch {
      telegramOk = false;
    }

    if (!response.ok || !telegramOk) {
      // Only the status code is reported: the body can echo the request.
      return { ok: false, status: response.status, error: `telegram rejected the message (HTTP ${response.status})` };
    }

    return { ok: true, status: response.status, messageId };
  } catch {
    return { ok: false, status: 0, error: 'telegram request failed' };
  }
}
