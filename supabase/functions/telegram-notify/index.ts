/**
 * ParkEase P07 — telegram-notify
 *
 * Called only by PostgreSQL (pg_net) after a row is written to
 * public.telegram_events, or manually with {"drain": true} to flush the outbox.
 *
 * Authentication: the `x-parkease-dispatch` header must equal the function
 * secret TELEGRAM_DISPATCH_SECRET, which also lives in
 * public.notification_settings.dispatch_secret. JWT verification is disabled for
 * this function (supabase/config.toml) because the caller is the database, not a
 * signed-in user — the shared secret is what gates it.
 *
 * Secrets are read from the Edge Function environment only:
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_DISPATCH_SECRET
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected by Supabase.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {
  buildMessage,
  constantTimeEqual,
  sendTelegramMessage,
  type TelegramEventRow,
} from '../_shared/telegram.ts';

const MAX_DRAIN = 10;
const MAX_ATTEMPTS = 3;
const SEND_TIMEOUT_MS = 8000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Record the outcome of one attempt. Errors are bounded and never include a token. */
async function mark(
  db: ReturnType<typeof createClient>,
  id: string,
  status: 'sent' | 'failed' | 'skipped',
  messageId: number | null,
  error: string | null,
): Promise<void> {
  const patch: Record<string, unknown> = {
    status,
    last_error: error ? error.slice(0, 240) : null,
  };

  if (status === 'sent') {
    patch.sent_at = new Date().toISOString();
    patch.telegram_message_id = messageId;
  }

  const { error: updateError } = await db.from('telegram_events').update(patch).eq('id', id);
  if (updateError) console.error('telegram-notify: could not record outcome');
}

async function processEvent(
  db: ReturnType<typeof createClient>,
  id: string,
  botToken: string,
  chatId: string,
): Promise<{ id: string; state: string }> {
  // Atomic claim: pending or failed, at most three attempts.
  const { data: claimed, error: claimError } = await db.rpc('claim_telegram_event', { p_id: id });

  if (claimError) {
    console.error('telegram-notify: claim failed');
    return { id, state: 'error' };
  }

  const row = (Array.isArray(claimed) ? claimed[0] : claimed) as TelegramEventRow | null;

  if (!row) {
    return { id, state: 'skipped' };
  }

  const message = buildMessage(row);

  if (!message) {
    await mark(db, id, 'failed', null, 'unsupported event type');
    return { id, state: 'failed' };
  }

  const sent = await sendTelegramMessage({
    token: botToken,
    chatId,
    text: message.text,
    timeoutMs: SEND_TIMEOUT_MS,
  });

  if (!sent.ok) {
    await mark(db, id, 'failed', null, sent.error ?? 'delivery failed');
    return { id, state: 'failed' };
  }

  await mark(db, id, 'sent', sent.messageId ?? null, null);
  return { id, state: 'sent' };
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const expectedSecret = Deno.env.get('TELEGRAM_DISPATCH_SECRET') ?? '';
  const providedSecret = request.headers.get('x-parkease-dispatch') ?? '';

  if (!expectedSecret || !constantTimeEqual(expectedSecret, providedSecret)) {
    return json({ error: 'unauthorized' }, 401);
  }

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
  const chatId = Deno.env.get('TELEGRAM_CHAT_ID') ?? '';

  if (!botToken || !chatId) {
    console.error('telegram-notify: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is missing');
    return json({ error: 'not_configured' }, 503);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('telegram-notify: Supabase environment is incomplete');
    return json({ error: 'not_configured' }, 503);
  }

  let payload: { event_id?: unknown; drain?: unknown } = {};
  try {
    payload = await request.json();
  } catch {
    payload = {};
  }

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Honour the kill switch before doing anything else.
  const { data: settings, error: settingsError } = await db
    .from('notification_settings')
    .select('enabled')
    .eq('id', true)
    .maybeSingle();

  if (settingsError) {
    console.error('telegram-notify: settings unavailable');
    return json({ error: 'settings_unavailable' }, 500);
  }

  if (!settings?.enabled) {
    return json({ ok: true, processed: 0, reason: 'disabled' });
  }

  let ids: string[] = [];

  if (typeof payload.event_id === 'string' && UUID_PATTERN.test(payload.event_id)) {
    ids = [payload.event_id];
  } else if (payload.drain === true) {
    const { data: rows, error: listError } = await db
      .from('telegram_events')
      .select('id')
      .in('status', ['pending', 'failed'])
      .lt('attempts', MAX_ATTEMPTS)
      .order('created_at', { ascending: true })
      .limit(MAX_DRAIN);

    if (listError) {
      console.error('telegram-notify: could not read the outbox');
      return json({ error: 'outbox_unavailable' }, 500);
    }

    ids = (rows ?? []).map((row: { id: string }) => row.id);
  } else {
    return json({ error: 'event_id_or_drain_required' }, 400);
  }

  const results = [];
  for (const id of ids) {
    results.push(await processEvent(db, id, botToken, chatId));
  }

  return json({ ok: true, processed: results.length, results });
});
