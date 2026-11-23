/**
 * ParkEase P07 — auth-event
 *
 * Receives ONE report from the ParkEase browser: "sign-in was rejected for this
 * email". It exists because Supabase Auth has no server-side hook for a failed
 * password attempt. Everything it stores is therefore labelled UNVERIFIED and
 * client-reported — it is a signal for the administrator, never proof.
 *
 * Hard rules:
 *   - no password, token or session is accepted or stored;
 *   - the raw IP address never leaves this function — only a salted, truncated
 *     SHA-256 hash is stored, and only when PARK_EASE_IP_SALT is configured;
 *   - the response is always 202 with an empty body, so the endpoint cannot be
 *     used to learn whether an account exists;
 *   - all limits live in PostgreSQL (public.record_failed_login).
 *
 * Configuration (Edge Function secrets only):
 *   PARK_EASE_ALLOWED_ORIGINS  comma-separated list of site origins
 *   PARK_EASE_IP_SALT          random string used to hash client IPs
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected by Supabase.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

const MAX_BODY_BYTES = 512;
const EMAIL_PATTERN = /^[^@\s]{1,64}@[^@\s]{1,190}\.[A-Za-z]{2,24}$/;

function allowedOrigins(): string[] {
  return (Deno.env.get('PARK_EASE_ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((value) => value.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function corsHeaders(origin: string | null): Record<string, string> | null {
  if (!origin) return {};
  if (!allowedOrigins().includes(origin.replace(/\/+$/, ''))) return null;

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, apikey, authorization',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

function acknowledge(headers: Record<string, string>): Response {
  return new Response(null, { status: 202, headers: { ...headers, 'Cache-Control': 'no-store' } });
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** Coarse, non-identifying client family for triage (never the full UA string). */
function clientFamily(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (ua.includes('edg/')) return 'Edge';
  if (ua.includes('opr/') || ua.includes('opera')) return 'Opera';
  if (ua.includes('chrome') || ua.includes('crios')) return 'Chrome';
  if (ua.includes('firefox') || ua.includes('fxios')) return 'Firefox';
  if (ua.includes('safari')) return 'Safari';
  return 'Other';
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get('origin');
  const cors = corsHeaders(origin);

  // An origin that is not on the allow-list is refused; a request without an
  // Origin header (a browser that omits it, or a server-side call) still has to
  // pass the database rate limits below.
  if (cors === null) {
    // No PII in the log: only the fact that an origin was refused.
    console.warn('auth-event: origin not allowed (check PARK_EASE_ALLOWED_ORIGINS)');
    return new Response(null, { status: 403 });
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: cors });
  }

  let body: unknown = null;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return acknowledge(cors);
    body = JSON.parse(raw);
  } catch {
    return acknowledge(cors);
  }

  const email = typeof (body as { email?: unknown })?.email === 'string'
    ? String((body as { email: string }).email).trim().toLowerCase()
    : '';

  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return acknowledge(cors);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const ipSalt = Deno.env.get('PARK_EASE_IP_SALT') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('auth-event: Supabase environment is incomplete');
    return acknowledge(cors);
  }

  let ipHash: string | null = null;
  const forwarded = request.headers.get('x-forwarded-for') ?? '';
  const clientIp = forwarded.split(',')[0]?.trim() ?? '';

  // Without a salt we do not record an address at all — privacy over analytics.
  if (ipSalt && clientIp) {
    try {
      ipHash = (await sha256Hex(`${ipSalt}|${clientIp}`)).slice(0, 32);
    } catch {
      ipHash = null;
    }
  }

  try {
    const db = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error } = await db.rpc('record_failed_login', {
      p_email: email,
      p_ip_hash: ipHash,
      p_client: clientFamily(request.headers.get('user-agent') ?? ''),
    });

    if (error) console.error('auth-event: record_failed_login rejected the report');
  } catch {
    // Never surface a backend failure to the sign-in screen.
    console.error('auth-event: report failed');
  }

  return acknowledge(cors);
});
