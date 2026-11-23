-- =============================================================================
-- ParkEase P07 — 0009 notification details (opt-in PII)
--
-- 0008 deliberately masked personal data before it left the database: the email
-- local part became ha•••@gmail.com and no name or registration number was
-- included. That is still the default, because it is the least data a Telegram
-- message needs.
--
-- This migration adds one switch so an administrator can choose richer alerts:
--
--   update public.notification_settings set include_pii = true where id;
--
-- With include_pii = true the message carries the full email address, the
-- student's name and their registration number (when known). Nothing else
-- changes: the bot token, the dispatch secret, the rate limits, the unverified
-- label for failed logins and the 90-day retention all stay as they are.
--
-- Requires: 0008. Does not modify 0008 or any earlier migration.
-- =============================================================================

alter table public.notification_settings
  add column if not exists include_pii boolean not null default false;

comment on column public.notification_settings.include_pii is
  'FALSE (default) keeps the email masked and omits the name and registration number. TRUE sends the full email, name and registration number to Telegram.';

-- ---------------------------------------------------------------------------
-- Identity for a notification: the profile is authoritative, the sign-up
-- metadata is the fallback (it exists before the profile row is committed).
-- Values are bounded here because the metadata is client-supplied.
-- ---------------------------------------------------------------------------
create or replace function public.notification_identity(p_user_id uuid, p_meta jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'name', nullif(left(coalesce(
      nullif(btrim(p.full_name), ''),
      nullif(btrim(coalesce(p_meta ->> 'full_name', '')), '')
    ), 80), ''),
    'registration_number', nullif(left(coalesce(
      nullif(btrim(p.registration_number), ''),
      nullif(btrim(coalesce(p_meta ->> 'registration_number', '')), '')
    ), 12), '')
  )
  from (select 1 as anchor) as holder
  left join public.profiles p on p.id = p_user_id;
$$;

comment on function public.notification_identity(uuid, jsonb) is
  'Name and registration number for a notification payload, from profiles with sign-up metadata as fallback.';

revoke all on function public.notification_identity(uuid, jsonb) from public;

-- ---------------------------------------------------------------------------
-- Registration alert (replaces the 0008 version).
-- ---------------------------------------------------------------------------
create or replace function public.notify_auth_signup()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.notification_settings;
  v_row jsonb := to_jsonb(new);
  v_email text := lower(btrim(coalesce(v_row ->> 'email', '')));
  v_confirmed boolean;
  v_key text;
  v_identity jsonb;
begin
  begin
    select * into v_settings from public.notification_settings where id;
    if v_settings.id is null or not v_settings.enabled or not v_settings.notify_signups then
      return new;
    end if;

    if v_email = '' or position('@' in v_email) = 0 then
      return new;
    end if;

    if v_row ? 'email_confirmed_at' then
      v_confirmed := nullif(v_row ->> 'email_confirmed_at', '') is not null;
    end if;

    if v_settings.include_pii then
      v_identity := public.notification_identity(new.id, v_row -> 'raw_user_meta_data');
    end if;

    v_key := encode(
      sha256(convert_to('signup|' || coalesce(v_row ->> 'id', v_email), 'UTF8')),
      'hex'
    );

    perform public.enqueue_telegram_event(
      'student_registered',
      v_key,
      jsonb_build_object(
        'email', case when v_settings.include_pii then v_email else public.mask_email(v_email) end,
        'masked', not v_settings.include_pii,
        'confirmed', v_confirmed,
        'name', v_identity ->> 'name',
        'registration_number', v_identity ->> 'registration_number'
      )
    );
  exception when others then
    -- Notification bookkeeping must never block account creation.
    null;
  end;

  return new;
end;
$$;

revoke all on function public.notify_auth_signup() from public;

-- ---------------------------------------------------------------------------
-- Sign-in alert (replaces the 0008 version).
-- ---------------------------------------------------------------------------
create or replace function public.notify_auth_login()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.notification_settings;
  v_new jsonb := to_jsonb(new);
  v_old jsonb := to_jsonb(old);
  v_email text := lower(btrim(coalesce(v_new ->> 'email', '')));
  v_previous timestamptz := nullif(v_old ->> 'last_sign_in_at', '')::timestamptz;
  v_current timestamptz := nullif(v_new ->> 'last_sign_in_at', '')::timestamptz;
  v_key text;
  v_identity jsonb;
begin
  begin
    if v_current is null then
      return new;
    end if;

    -- Fires on UPDATE OF last_sign_in_at even when the value did not change.
    if v_previous is not null and v_previous = v_current then
      return new;
    end if;

    select * into v_settings from public.notification_settings where id;
    if v_settings.id is null or not v_settings.enabled or not v_settings.notify_logins then
      return new;
    end if;

    if v_email = '' or position('@' in v_email) = 0 then
      return new;
    end if;

    if v_settings.include_pii then
      v_identity := public.notification_identity(new.id, v_new -> 'raw_user_meta_data');
    end if;

    v_key := encode(
      sha256(convert_to('login|' || coalesce(v_new ->> 'id', v_email) || '|' || v_current::text, 'UTF8')),
      'hex'
    );

    perform public.enqueue_telegram_event(
      'student_login',
      v_key,
      jsonb_build_object(
        'email', case when v_settings.include_pii then v_email else public.mask_email(v_email) end,
        'masked', not v_settings.include_pii,
        'name', v_identity ->> 'name',
        'registration_number', v_identity ->> 'registration_number'
      )
    );
  exception when others then
    null;
  end;

  return new;
end;
$$;

revoke all on function public.notify_auth_login() from public;

-- ---------------------------------------------------------------------------
-- Failed sign-in (replaces the 0008 version).
--
-- Still the only unverified, client-reported event, and it still never reads
-- auth.users. With include_pii it stores the address the person typed; a name
-- is never looked up, because that would be an account-enumeration oracle.
-- ---------------------------------------------------------------------------
create or replace function public.record_failed_login(
  p_email text default null,
  p_ip_hash text default null,
  p_client text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.notification_settings;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_ip text := lower(btrim(coalesce(p_ip_hash, '')));
  v_client text;
  v_email_key text;
  v_minute text := to_char(now() at time zone 'utc', 'YYYYMMDDHH24MI');
  v_id uuid;
begin
  select * into v_settings from public.notification_settings where id;

  if v_settings.id is null or not v_settings.enabled or not v_settings.notify_failed_logins then
    return jsonb_build_object('recorded', false, 'reason', 'disabled');
  end if;

  if v_email = ''
     or char_length(v_email) > 320
     or v_email !~ '^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$' then
    return jsonb_build_object('recorded', false, 'reason', 'invalid');
  end if;

  if v_ip <> '' and v_ip !~ '^[0-9a-f]{16,64}$' then
    return jsonb_build_object('recorded', false, 'reason', 'invalid');
  end if;

  v_client := nullif(
    left(regexp_replace(coalesce(p_client, ''), '[^A-Za-z0-9 ._-]', '', 'g'), 40),
    ''
  );

  v_email_key := encode(sha256(convert_to(v_email, 'UTF8')), 'hex');

  begin
    -- 3 reports per email per 15 minutes, 12 per client per 10 minutes,
    -- 60 per hour across the whole deployment.
    perform public.consume_rate_limit('failed_login_email', v_email_key, 3, interval '15 minutes');

    if v_ip <> '' then
      perform public.consume_rate_limit('failed_login_client', v_ip, 12, interval '10 minutes');
    end if;

    perform public.consume_rate_limit('failed_login_global', 'deployment', 60, interval '1 hour');
  exception
    when sqlstate 'PT429' then
      return jsonb_build_object('recorded', false, 'reason', 'rate_limited');
  end;

  -- One notification per address per minute, even if the browser reports twice.
  insert into public.telegram_events (event_type, dedupe_key, payload)
  values (
    'failed_login',
    v_email_key || ':' || v_minute,
    jsonb_build_object(
      'email', case when v_settings.include_pii then v_email else public.mask_email(v_email) end,
      'masked', not v_settings.include_pii,
      'client', coalesce(v_client, 'unknown'),
      'ip_hash', case when v_ip = '' then null else left(v_ip, 16) end,
      'verified', false
    )
  )
  on conflict (event_type, dedupe_key) do nothing
  returning id into v_id;

  if v_id is null then
    return jsonb_build_object('recorded', false, 'reason', 'duplicate');
  end if;

  return jsonb_build_object('recorded', true, 'event_id', v_id);
end;
$$;

revoke all on function public.record_failed_login(text, text, text) from public;
revoke all on function public.record_failed_login(text, text, text) from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.notification_identity(uuid, jsonb) to service_role';
    execute 'grant execute on function public.record_failed_login(text, text, text) to service_role';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- How to turn it on (SQL editor):
--   update public.notification_settings set include_pii = true where id;
-- New events from that moment carry the full email, name and registration
-- number; events already stored keep whatever they had.
-- ---------------------------------------------------------------------------
