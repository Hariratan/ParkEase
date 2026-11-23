-- =============================================================================
-- ParkEase P07 — 0010 parking slot bookings
--
-- Adds a complete slot booking system on top of the existing parking areas:
--
--   booking_settings   one row: capacities, durations, hold window, reminder
--   parking_slots      100 four-wheeler (C001–C100) + 150 two-wheeler (B001–B150)
--                      per existing area, created idempotently
--   booking_holds      a short reservation while the user confirms (default 3 min)
--   parking_bookings   confirmed bookings, one active per user, no overlap per slot
--   user_notifications in-app notifications (confirmation, reminder, expiry, …)
--   booking_audit      append-only trail of privileged and lifecycle actions
--
-- Rules enforced here, never in the browser:
--   * one ACTIVE booking per account (partial unique index)
--   * one hold per account (unique index)
--   * no overlapping active bookings on a slot (advisory lock + trigger)
--   * durations between 1 hour and booking_settings.max_duration_hours
--   * extensions only before expiry, only within the maximum length, only when
--     the following window is free
--   * expiry is server-side: process_booking_lifecycle() runs from pg_cron when
--     available and is also called opportunistically by the booking reads
--
-- Nothing from 0001–0009 is modified. Direct writes are not granted to clients.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Configuration (single row, readable by signed-in users, writable by admins
-- only through admin_update_booking_settings()).
-- ---------------------------------------------------------------------------
create table if not exists public.booking_settings (
  id boolean primary key default true check (id),
  booking_enabled boolean not null default true,
  four_wheeler_capacity integer not null default 100 check (four_wheeler_capacity between 1 and 500),
  two_wheeler_capacity integer not null default 150 check (two_wheeler_capacity between 1 and 500),
  min_duration_hours integer not null default 1 check (min_duration_hours between 1 and 12),
  max_duration_hours integer not null default 6 check (max_duration_hours between 1 and 24),
  max_extension_hours integer not null default 3 check (max_extension_hours between 1 and 12),
  hold_minutes integer not null default 3 check (hold_minutes between 1 and 30),
  reminder_minutes integer not null default 60 check (reminder_minutes between 5 and 240),
  optional_reminder_minutes integer not null default 15 check (optional_reminder_minutes between 0 and 120),
  updated_at timestamptz not null default now(),
  constraint booking_settings_duration_order check (min_duration_hours <= max_duration_hours)
);

comment on table public.booking_settings is
  'Single-row booking configuration. Capacities are prototype values, not verified campus counts.';
comment on column public.booking_settings.four_wheeler_capacity is
  'Slots created per area for four-wheelers (C001…). Prototype default 100.';
comment on column public.booking_settings.two_wheeler_capacity is
  'Slots created per area for two-wheelers (B001…). Prototype default 150.';

insert into public.booking_settings (id) values (true) on conflict (id) do nothing;

drop trigger if exists booking_settings_set_updated_at on public.booking_settings;
create trigger booking_settings_set_updated_at
  before update on public.booking_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Slots. Codes are stable: C### four-wheeler, B### two-wheeler.
-- ---------------------------------------------------------------------------
create table if not exists public.parking_slots (
  id uuid primary key default gen_random_uuid(),
  parking_location_id uuid not null
    references public.parking_locations (id) on delete cascade,
  code text not null check (code ~ '^[CB][0-9]{3}$'),
  vehicle_type text not null check (vehicle_type in ('four-wheeler', 'two-wheeler')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint parking_slots_code_matches_type
    check ((vehicle_type = 'four-wheeler' and code like 'C%') or (vehicle_type = 'two-wheeler' and code like 'B%')),
  constraint parking_slots_unique_code unique (parking_location_id, code)
);

comment on table public.parking_slots is
  'Physical slot rows per parking area. The prototype capacity is configured in booking_settings; slots are created idempotently.';

create index if not exists parking_slots_area_type_idx
  on public.parking_slots (parking_location_id, vehicle_type, code);

drop trigger if exists parking_slots_set_updated_at on public.parking_slots;
create trigger parking_slots_set_updated_at
  before update on public.parking_slots
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Holds: a short, self-expiring reservation while the user confirms.
-- ---------------------------------------------------------------------------
create table if not exists public.booking_holds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  slot_id uuid not null references public.parking_slots (id) on delete cascade,
  parking_location_id uuid not null references public.parking_locations (id) on delete cascade,
  vehicle_type text not null check (vehicle_type in ('four-wheeler', 'two-wheeler')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint booking_holds_one_per_slot unique (slot_id),
  constraint booking_holds_one_per_user unique (user_id)
);

create index if not exists booking_holds_expiry_idx on public.booking_holds (expires_at);

comment on table public.booking_holds is
  'Temporary slot reservations. One per user, one per slot; they expire automatically and are ignored once expires_at has passed.';

-- ---------------------------------------------------------------------------
-- Bookings.
-- ---------------------------------------------------------------------------
create table if not exists public.parking_bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  slot_id uuid not null references public.parking_slots (id) on delete cascade,
  parking_location_id uuid not null references public.parking_locations (id) on delete cascade,
  vehicle_type text not null check (vehicle_type in ('four-wheeler', 'two-wheeler')),
  status text not null default 'active'
    check (status in ('active', 'expired', 'released', 'cancelled')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  duration_hours integer not null check (duration_hours between 1 and 24),
  extended_count integer not null default 0 check (extended_count between 0 and 24),
  reminder_sent_at timestamptz,
  ended_at timestamptz,
  ended_reason text check (ended_reason is null or char_length(ended_reason) <= 120),
  idempotency_key text check (idempotency_key is null or char_length(idempotency_key) between 8 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint parking_bookings_window check (expires_at > starts_at)
);

comment on table public.parking_bookings is
  'Confirmed slot bookings. status = active while the window is running; expiry is applied by process_booking_lifecycle().';

-- One active booking per account, across the whole system.
create unique index if not exists parking_bookings_one_active_per_user
  on public.parking_bookings (user_id) where status = 'active';

-- Idempotency for a retried confirmation.
create unique index if not exists parking_bookings_idempotency
  on public.parking_bookings (user_id, idempotency_key)
  where idempotency_key is not null;

create index if not exists parking_bookings_active_slot_idx
  on public.parking_bookings (slot_id, expires_at)
  where status = 'active';

create index if not exists parking_bookings_user_created_idx
  on public.parking_bookings (user_id, created_at desc);

create index if not exists parking_bookings_status_expiry_idx
  on public.parking_bookings (status, expires_at);

drop trigger if exists parking_bookings_set_updated_at on public.parking_bookings;
create trigger parking_bookings_set_updated_at
  before update on public.parking_bookings
  for each row execute function public.set_updated_at();

-- Defence in depth: refuse an overlapping active booking even if some future
-- write path skips the RPC. The RPC additionally takes an advisory lock so two
-- simultaneous transactions cannot both pass this check.
create or replace function public.prevent_booking_overlap()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status <> 'active' then
    return new;
  end if;

  if exists (
    select 1
    from public.parking_bookings b
    where b.slot_id = new.slot_id
      and b.status = 'active'
      and b.id <> new.id
      and b.starts_at < new.expires_at
      and b.expires_at > new.starts_at
  ) then
    raise exception 'That slot was just booked for this period. Please choose another slot.'
      using errcode = 'PT409',
            hint = 'slot_taken';
  end if;

  if not exists (
    select 1 from public.parking_slots s where s.id = new.slot_id and s.is_active
  ) then
    raise exception 'That slot is not available for booking.' using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_booking_overlap() from public;

drop trigger if exists parking_bookings_prevent_overlap on public.parking_bookings;
create trigger parking_bookings_prevent_overlap
  before insert or update on public.parking_bookings
  for each row execute function public.prevent_booking_overlap();

-- ---------------------------------------------------------------------------
-- In-app notifications (per user; never the administrator channel).
-- ---------------------------------------------------------------------------
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'booking_confirmed',
    'booking_reminder',
    'booking_expired',
    'booking_released',
    'booking_extended',
    'booking_cancelled'
  )),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 3 and 400),
  booking_id uuid references public.parking_bookings (id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_notifications_user_created_idx
  on public.user_notifications (user_id, created_at desc);

create index if not exists user_notifications_unread_idx
  on public.user_notifications (user_id) where read_at is null;

comment on table public.user_notifications is
  'In-app notifications for the booking lifecycle. Separate from the administrator Telegram channel.';

-- ---------------------------------------------------------------------------
-- Audit trail for booking actions (append-only).
-- ---------------------------------------------------------------------------
create table if not exists public.booking_audit (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_email text,
  action text not null check (char_length(action) between 3 and 60),
  booking_id uuid,
  slot_id uuid,
  parking_location_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists booking_audit_created_idx on public.booking_audit (created_at desc);
create index if not exists booking_audit_booking_idx on public.booking_audit (booking_id);

comment on table public.booking_audit is
  'Append-only trail for holds, bookings, extensions, releases, expiry and admin booking actions.';

-- ---------------------------------------------------------------------------
-- RLS and privileges.
-- ---------------------------------------------------------------------------
alter table public.booking_settings enable row level security;
alter table public.booking_settings force row level security;
alter table public.parking_slots enable row level security;
alter table public.parking_slots force row level security;
alter table public.booking_holds enable row level security;
alter table public.booking_holds force row level security;
alter table public.parking_bookings enable row level security;
alter table public.parking_bookings force row level security;
alter table public.user_notifications enable row level security;
alter table public.user_notifications force row level security;
alter table public.booking_audit enable row level security;
alter table public.booking_audit force row level security;

revoke all on public.booking_settings from anon, authenticated;
revoke all on public.parking_slots from anon, authenticated;
revoke all on public.booking_holds from anon, authenticated;
revoke all on public.parking_bookings from anon, authenticated;
revoke all on public.user_notifications from anon, authenticated;
revoke all on public.booking_audit from anon, authenticated;

-- Reads only. Every write goes through a validated function below.
grant select on public.booking_settings to authenticated;
grant select on public.parking_slots to authenticated;
grant select on public.booking_holds to authenticated;
grant select on public.parking_bookings to authenticated;
grant select on public.user_notifications to authenticated;
-- A user may only mark their own notification as read, and only that column.
grant update (read_at) on public.user_notifications to authenticated;
-- Administrators read the booking audit; the policy below keeps it closed to students.
grant select on public.booking_audit to authenticated;

drop policy if exists "slots: signed-in read" on public.parking_slots;
create policy "slots: signed-in read"
  on public.parking_slots for select
  to authenticated
  using (true);

drop policy if exists "settings: signed-in read" on public.booking_settings;
create policy "settings: signed-in read"
  on public.booking_settings for select
  to authenticated
  using (true);

drop policy if exists "holds: own read" on public.booking_holds;
create policy "holds: own read"
  on public.booking_holds for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "bookings: own or admin read" on public.parking_bookings;
create policy "bookings: own or admin read"
  on public.parking_bookings for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "notifications: own read" on public.user_notifications;
create policy "notifications: own read"
  on public.user_notifications for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "notifications: own read_at" on public.user_notifications;
create policy "notifications: own read_at"
  on public.user_notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "booking audit: admin read" on public.booking_audit;
create policy "booking audit: admin read"
  on public.booking_audit for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Slot creation. Idempotent: existing codes are left untouched.
-- ---------------------------------------------------------------------------
create or replace function public.booking_sync_slots(p_parking_location_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.booking_settings;
  v_created integer := 0;
  v_step integer;
begin
  select * into v_settings from public.booking_settings where id;
  if v_settings.id is null then
    return 0;
  end if;

  if p_parking_location_id is not null
     and not exists (select 1 from public.parking_locations where id = p_parking_location_id) then
    return 0;
  end if;

  -- Four-wheelers: C001…C{n}
  insert into public.parking_slots (parking_location_id, code, vehicle_type)
  select l.id, 'C' || lpad(series::text, 3, '0'), 'four-wheeler'
  from public.parking_locations l
  cross join generate_series(1, v_settings.four_wheeler_capacity) as series
  where (p_parking_location_id is null or l.id = p_parking_location_id)
  on conflict (parking_location_id, code) do nothing;

  get diagnostics v_step = row_count;
  v_created := v_created + v_step;

  -- Two-wheelers: B001…B{n}
  insert into public.parking_slots (parking_location_id, code, vehicle_type)
  select l.id, 'B' || lpad(series::text, 3, '0'), 'two-wheeler'
  from public.parking_locations l
  cross join generate_series(1, v_settings.two_wheeler_capacity) as series
  where (p_parking_location_id is null or l.id = p_parking_location_id)
  on conflict (parking_location_id, code) do nothing;

  get diagnostics v_step = row_count;
  v_created := v_created + v_step;

  return v_created;
end;
$$;

comment on function public.booking_sync_slots(uuid) is
  'Creates any missing slots for one area (or all areas) from booking_settings. Idempotent; returns rows created.';

revoke all on function public.booking_sync_slots(uuid) from public;
grant execute on function public.booking_sync_slots(uuid) to authenticated;

-- Seed the existing areas once, at migration time.
select public.booking_sync_slots(null);

-- ---------------------------------------------------------------------------
-- Lifecycle: expire finished bookings and send the one-hour reminder.
-- Idempotent and safe to call from pg_cron, an admin or a page load.
-- ---------------------------------------------------------------------------
create or replace function public.process_booking_lifecycle()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.booking_settings;
  v_row record;
  v_expired integer := 0;
  v_reminded integer := 0;
  v_area text;
  v_slot text;
begin
  select * into v_settings from public.booking_settings where id;
  if v_settings.id is null then
    return jsonb_build_object('expired', 0, 'reminded', 0);
  end if;

  -- Expire anything past its window.
  for v_row in
    update public.parking_bookings b
       set status = 'expired', ended_at = now(), ended_reason = 'window ended'
     where b.status = 'active' and b.expires_at <= now()
     returning b.id, b.user_id, b.slot_id, b.parking_location_id, b.expires_at
  loop
    v_expired := v_expired + 1;

    select l.name into v_area from public.parking_locations l where l.id = v_row.parking_location_id;
    select s.code into v_slot from public.parking_slots s where s.id = v_row.slot_id;

    insert into public.user_notifications (user_id, kind, title, body, booking_id)
    values (
      v_row.user_id,
      'booking_expired',
      'Your parking booking has ended',
      format('Your slot %s at %s expired. The slot is now available to other students.',
             coalesce(v_slot, '—'), coalesce(v_area, 'the parking area')),
      v_row.id
    );

    insert into public.booking_audit (actor_id, actor_email, action, booking_id, slot_id, parking_location_id, detail)
    values (v_row.user_id, null, 'booking.expire', v_row.id, v_row.slot_id, v_row.parking_location_id,
            jsonb_build_object('expired_at', v_row.expires_at));
  end loop;

  -- One reminder per booking, sent when the reminder window opens.
  if v_settings.reminder_minutes > 0 then
    for v_row in
      update public.parking_bookings b
         set reminder_sent_at = now()
       where b.status = 'active'
         and b.reminder_sent_at is null
         and b.expires_at > now()
         -- Only bookings longer than the reminder window get a reminder, so a
         -- short booking does not notify the instant it is created.
         and b.expires_at - make_interval(mins => v_settings.reminder_minutes) > b.starts_at
         and b.expires_at - make_interval(mins => v_settings.reminder_minutes) <= now()
       returning b.id, b.user_id, b.slot_id, b.parking_location_id, b.expires_at
    loop
      v_reminded := v_reminded + 1;

      select l.name into v_area from public.parking_locations l where l.id = v_row.parking_location_id;
      select s.code into v_slot from public.parking_slots s where s.id = v_row.slot_id;

      insert into public.user_notifications (user_id, kind, title, body, booking_id)
      values (
        v_row.user_id,
        'booking_reminder',
        format('Your parking booking ends in %s minutes', v_settings.reminder_minutes),
        format('Slot %s at %s expires at %s. Extend it from My bookings if you need more time.',
               coalesce(v_slot, '—'),
               coalesce(v_area, 'the parking area'),
               to_char(v_row.expires_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM')),
        v_row.id
      );
    end loop;
  end if;

  -- Drop stale holds so the unique indexes stop blocking new attempts.
  delete from public.booking_holds where expires_at <= now();

  return jsonb_build_object('expired', v_expired, 'reminded', v_reminded);
end;
$$;

comment on function public.process_booking_lifecycle() is
  'Expires finished bookings, sends the reminder, and clears stale holds. Idempotent; used by pg_cron and by the booking reads.';

revoke all on function public.process_booking_lifecycle() from public;
grant execute on function public.process_booking_lifecycle() to authenticated;

-- Schedule it when pg_cron exists (Supabase hosted projects usually have it).
do $$
begin
  if to_regprocedure('cron.schedule(text, text, text)') is not null then
    begin
      perform cron.unschedule('parkease-booking-lifecycle');
    exception when others then
      null;
    end;

    begin
      perform cron.schedule(
        'parkease-booking-lifecycle',
        '* * * * *',
        'select public.process_booking_lifecycle();'
      );
    exception when others then
      null;
    end;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Read: the booking board for one area and vehicle type.
-- ---------------------------------------------------------------------------
create or replace function public.get_booking_board(
  p_parking_location_id uuid,
  p_vehicle_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.booking_settings;
  v_area public.parking_locations;
  v_slots jsonb;
  v_counts jsonb;
  v_hold public.booking_holds;
  v_booking public.parking_bookings;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  if p_vehicle_type is null or p_vehicle_type not in ('four-wheeler', 'two-wheeler') then
    raise exception 'Choose a vehicle type.' using errcode = '22023';
  end if;

  select * into v_area from public.parking_locations where id = p_parking_location_id;
  if v_area.id is null or not v_area.is_published then
    raise exception 'That parking area could not be found.' using errcode = 'P0002';
  end if;

  select * into v_settings from public.booking_settings where id;

  -- Lazy safety net: if cron never ran, expire the caller's own overdue rows.
  perform public.process_booking_lifecycle();

  if not exists (
    select 1 from public.parking_slots
    where parking_location_id = v_area.id and vehicle_type = p_vehicle_type
    limit 1
  ) then
    perform public.booking_sync_slots(v_area.id);
  end if;

  select * into v_hold
  from public.booking_holds
  where user_id = v_uid and expires_at > now()
  limit 1;

  select * into v_booking
  from public.parking_bookings
  where user_id = v_uid and status = 'active'
  limit 1;

  with slot_state as (
    select
      s.id,
      s.code,
      s.is_active,
      case
        when not s.is_active then 'inactive'
        when exists (
          select 1 from public.parking_bookings b
          where b.slot_id = s.id
            and b.status = 'active'
            and b.starts_at <= now()
            and b.expires_at > now()
        ) then 'booked'
        when exists (
          select 1 from public.booking_holds h
          where h.slot_id = s.id and h.expires_at > now()
        ) then 'held'
        else 'available'
      end as status,
      exists (
        select 1 from public.booking_holds h
        where h.slot_id = s.id and h.expires_at > now() and h.user_id = v_uid
      ) as held_by_me
    from public.parking_slots s
    where s.parking_location_id = v_area.id
      and s.vehicle_type = p_vehicle_type
  )
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'id', id,
      'code', code,
      'status', status,
      'heldByMe', held_by_me
    ) order by code), '[]'::jsonb),
    jsonb_build_object(
      'total', count(*),
      'available', count(*) filter (where status = 'available'),
      'booked', count(*) filter (where status = 'booked'),
      'held', count(*) filter (where status = 'held'),
      'inactive', count(*) filter (where status = 'inactive')
    )
  into v_slots, v_counts
  from slot_state;

  return jsonb_build_object(
    'area', jsonb_build_object(
      'id', v_area.id,
      'name', v_area.name,
      'code', v_area.parking_code,
      'location', v_area.location_description,
      'category', v_area.category,
      'timings', v_area.timings
    ),
    'vehicleType', p_vehicle_type,
    'settings', jsonb_build_object(
      'enabled', v_settings.booking_enabled,
      'minDurationHours', v_settings.min_duration_hours,
      'maxDurationHours', v_settings.max_duration_hours,
      'maxExtensionHours', v_settings.max_extension_hours,
      'holdMinutes', v_settings.hold_minutes,
      'reminderMinutes', v_settings.reminder_minutes,
      'fourWheelerCapacity', v_settings.four_wheeler_capacity,
      'twoWheelerCapacity', v_settings.two_wheeler_capacity
    ),
    'counts', v_counts,
    'slots', v_slots,
    'activeBooking', case when v_booking.id is null then null else jsonb_build_object(
      'id', v_booking.id,
      'slotId', v_booking.slot_id,
      'locationId', v_booking.parking_location_id,
      'areaName', v_area.name,
      'expiresAt', v_booking.expires_at
    ) end,
    'hold', case when v_hold.id is null then null else jsonb_build_object(
      'id', v_hold.id,
      'slotId', v_hold.slot_id,
      'expiresAt', v_hold.expires_at
    ) end,
    'serverTime', now()
  );
end;
$$;

revoke all on function public.get_booking_board(uuid, text) from public;
grant execute on function public.get_booking_board(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Hold: one per user, one per slot, short-lived.
-- ---------------------------------------------------------------------------
create or replace function public.create_booking_hold(p_slot_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.booking_settings;
  v_slot public.parking_slots;
  v_hold public.booking_holds;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  select * into v_settings from public.booking_settings where id;
  if v_settings.id is null or not v_settings.booking_enabled then
    raise exception 'Slot booking is temporarily closed. Please try again later.' using errcode = '22023';
  end if;

  -- Lock the slot for the duration of this transaction: two users cannot hold
  -- (or book) the same slot at once.
  perform pg_advisory_xact_lock(hashtextextended(p_slot_id::text, 0));

  select * into v_slot from public.parking_slots where id = p_slot_id;
  if v_slot.id is null then
    raise exception 'That slot could not be found.' using errcode = 'P0002';
  end if;
  if not v_slot.is_active then
    raise exception 'That slot is currently out of service.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.parking_bookings b
    where b.user_id = v_uid and b.status = 'active'
  ) then
    raise exception 'You already have an active parking booking. Release or wait for it to expire before booking another slot.'
      using errcode = 'PT409', hint = 'already_booked';
  end if;

  if exists (
    select 1 from public.parking_bookings b
    where b.slot_id = p_slot_id and b.status = 'active' and b.expires_at > now()
  ) then
    raise exception 'That slot is already booked. Please choose another one.'
      using errcode = 'PT409', hint = 'slot_taken';
  end if;

  perform public.consume_rate_limit('booking_hold', v_uid::text, 12, interval '10 minutes');

  -- Replace any previous hold by this user; clear expired holds on this slot.
  delete from public.booking_holds where user_id = v_uid or expires_at <= now();

  insert into public.booking_holds (user_id, slot_id, parking_location_id, vehicle_type, expires_at)
  values (v_uid, v_slot.id, v_slot.parking_location_id, v_slot.vehicle_type,
          now() + make_interval(mins => v_settings.hold_minutes))
  returning * into v_hold;

  insert into public.booking_audit (actor_id, actor_email, action, slot_id, parking_location_id, detail)
  values (v_uid, auth.email(), 'hold.create', v_slot.id, v_slot.parking_location_id,
          jsonb_build_object('expires_at', v_hold.expires_at));

  return jsonb_build_object(
    'holdId', v_hold.id,
    'slotId', v_hold.slot_id,
    'slotCode', v_slot.code,
    'expiresAt', v_hold.expires_at,
    'serverTime', now()
  );
exception
  when unique_violation then
    raise exception 'That slot is being held by someone else. Please choose another one.'
      using errcode = 'PT409', hint = 'slot_taken';
end;
$$;

revoke all on function public.create_booking_hold(uuid) from public;
grant execute on function public.create_booking_hold(uuid) to authenticated;

create or replace function public.release_booking_hold(p_hold_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  delete from public.booking_holds where id = p_hold_id and user_id = v_uid;
end;
$$;

revoke all on function public.release_booking_hold(uuid) from public;
grant execute on function public.release_booking_hold(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Confirm: hold + duration → booking, atomically.
-- ---------------------------------------------------------------------------
create or replace function public.confirm_booking(
  p_hold_id uuid,
  p_duration_hours integer,
  p_idempotency_key text default null
)
returns public.parking_bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.booking_settings;
  v_hold public.booking_holds;
  v_slot public.parking_slots;
  v_area public.parking_locations;
  v_booking public.parking_bookings;
  v_existing public.parking_bookings;
  v_start timestamptz;
  v_expiry timestamptz;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  select * into v_settings from public.booking_settings where id;
  if v_settings.id is null or not v_settings.booking_enabled then
    raise exception 'Slot booking is temporarily closed. Please try again later.' using errcode = '22023';
  end if;

  if p_duration_hours is null
     or p_duration_hours < v_settings.min_duration_hours
     or p_duration_hours > v_settings.max_duration_hours then
    raise exception 'Choose a duration between % and % hours.',
      v_settings.min_duration_hours, v_settings.max_duration_hours using errcode = '22023';
  end if;

  -- Idempotent retry: return the booking that this key already produced.
  if p_idempotency_key is not null then
    select * into v_existing
    from public.parking_bookings
    where user_id = v_uid and idempotency_key = p_idempotency_key;

    if v_existing.id is not null then
      return v_existing;
    end if;
  end if;

  select * into v_hold from public.booking_holds where id = p_hold_id and user_id = v_uid;
  if v_hold.id is null then
    raise exception 'Your slot hold is no longer active. Please pick a slot again.'
      using errcode = 'PT409', hint = 'hold_expired';
  end if;
  if v_hold.expires_at <= now() then
    delete from public.booking_holds where id = v_hold.id;
    raise exception 'Your slot hold expired. Please pick a slot again.'
      using errcode = 'PT409', hint = 'hold_expired';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_hold.slot_id::text, 0));

  select * into v_slot from public.parking_slots where id = v_hold.slot_id;
  if v_slot.id is null or not v_slot.is_active then
    raise exception 'That slot is no longer available.' using errcode = '22023';
  end if;

  if exists (select 1 from public.parking_bookings b where b.user_id = v_uid and b.status = 'active') then
    raise exception 'You already have an active parking booking.' using errcode = 'PT409', hint = 'already_booked';
  end if;

  if exists (
    select 1 from public.parking_bookings b
    where b.slot_id = v_slot.id and b.status = 'active' and b.expires_at > now()
  ) then
    raise exception 'That slot was just booked by someone else. Please choose another one.'
      using errcode = 'PT409', hint = 'slot_taken';
  end if;

  perform public.consume_rate_limit('booking_confirm', v_uid::text, 8, interval '10 minutes');

  v_start := date_trunc('minute', now());
  v_expiry := v_start + make_interval(hours => p_duration_hours);

  insert into public.parking_bookings (
    user_id, slot_id, parking_location_id, vehicle_type,
    status, starts_at, expires_at, duration_hours, idempotency_key
  ) values (
    v_uid, v_slot.id, v_slot.parking_location_id, v_slot.vehicle_type,
    'active', v_start, v_expiry, p_duration_hours, nullif(btrim(coalesce(p_idempotency_key, '')), '')
  )
  returning * into v_booking;

  delete from public.booking_holds where user_id = v_uid;

  select * into v_area from public.parking_locations where id = v_slot.parking_location_id;

  insert into public.user_notifications (user_id, kind, title, body, booking_id)
  values (
    v_uid,
    'booking_confirmed',
    'Parking slot booked',
    format('Slot %s at %s is yours until %s.',
           v_slot.code,
           coalesce(v_area.name, 'the parking area'),
           to_char(v_expiry at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM')),
    v_booking.id
  );

  insert into public.booking_audit (actor_id, actor_email, action, booking_id, slot_id, parking_location_id, detail)
  values (v_uid, auth.email(), 'booking.create', v_booking.id, v_slot.id, v_slot.parking_location_id,
          jsonb_build_object('duration_hours', p_duration_hours, 'expires_at', v_expiry));

  return v_booking;
exception
  when unique_violation then
    raise exception 'You already have an active parking booking.' using errcode = 'PT409', hint = 'already_booked';
end;
$$;

revoke all on function public.confirm_booking(uuid, integer, text) from public;
grant execute on function public.confirm_booking(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Release (user) / cancel (administrator).
-- ---------------------------------------------------------------------------
create or replace function public.release_booking(p_booking_id uuid)
returns public.parking_bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.parking_bookings;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  select * into v_booking from public.parking_bookings where id = p_booking_id;
  if v_booking.id is null then
    raise exception 'That booking could not be found.' using errcode = 'P0002';
  end if;
  if v_booking.user_id <> v_uid then
    raise exception 'You can only release your own booking.' using errcode = '42501';
  end if;
  if v_booking.status <> 'active' then
    raise exception 'That booking is not active any more.' using errcode = 'PT409', hint = 'not_active';
  end if;

  perform public.consume_rate_limit('booking_release', v_uid::text, 10, interval '10 minutes');

  update public.parking_bookings
     set status = 'released', ended_at = now(), ended_reason = 'released by student'
   where id = p_booking_id
   returning * into v_booking;

  insert into public.user_notifications (user_id, kind, title, body, booking_id)
  values (v_uid, 'booking_released', 'Parking slot released',
          'Your booking was released and the slot is available to other students again.', v_booking.id);

  insert into public.booking_audit (actor_id, actor_email, action, booking_id, slot_id, parking_location_id, detail)
  values (v_uid, auth.email(), 'booking.release', v_booking.id, v_booking.slot_id, v_booking.parking_location_id, '{}'::jsonb);

  return v_booking;
end;
$$;

revoke all on function public.release_booking(uuid) from public;
grant execute on function public.release_booking(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Extend: only before expiry, only within the maximum, only if the extension
-- window is free.
-- ---------------------------------------------------------------------------
create or replace function public.extend_booking(p_booking_id uuid, p_extra_hours integer)
returns public.parking_bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.booking_settings;
  v_booking public.parking_bookings;
  v_new_expiry timestamptz;
  v_total_hours numeric;
  v_conflict public.parking_bookings;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  select * into v_settings from public.booking_settings where id;
  if v_settings.id is null or not v_settings.booking_enabled then
    raise exception 'Slot booking is temporarily closed. Please try again later.' using errcode = '22023';
  end if;

  if p_extra_hours is null or p_extra_hours < 1 or p_extra_hours > v_settings.max_extension_hours then
    raise exception 'Choose an extension between 1 and % hours.', v_settings.max_extension_hours
      using errcode = '22023';
  end if;

  select * into v_booking from public.parking_bookings where id = p_booking_id;
  if v_booking.id is null then
    raise exception 'That booking could not be found.' using errcode = 'P0002';
  end if;
  if v_booking.user_id <> v_uid then
    raise exception 'You can only extend your own booking.' using errcode = '42501';
  end if;
  if v_booking.status <> 'active' then
    raise exception 'This booking has already ended, so it cannot be extended.'
      using errcode = 'PT409', hint = 'not_active';
  end if;
  if v_booking.expires_at <= now() then
    raise exception 'This booking has expired, so it cannot be extended.'
      using errcode = 'PT409', hint = 'expired';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_booking.slot_id::text, 0));

  v_new_expiry := v_booking.expires_at + make_interval(hours => p_extra_hours);
  v_total_hours := extract(epoch from (v_new_expiry - v_booking.starts_at)) / 3600;

  if v_total_hours > v_settings.max_duration_hours then
    raise exception 'That would make the booking % hours long; the maximum is % hours.',
      round(v_total_hours), v_settings.max_duration_hours using errcode = '22023', hint = 'max_duration';
  end if;

  select * into v_conflict
  from public.parking_bookings b
  where b.slot_id = v_booking.slot_id
    and b.status = 'active'
    and b.id <> v_booking.id
    and b.starts_at < v_new_expiry
    and b.expires_at > v_booking.expires_at
  limit 1;

  if v_conflict.id is not null then
    raise exception 'Another booking already starts at % for this slot. Extend by fewer hours or release the slot.',
      to_char(v_conflict.starts_at at time zone 'Asia/Kolkata', 'DD Mon HH12:MI AM')
      using errcode = 'PT409', hint = 'extension_conflict';
  end if;

  perform public.consume_rate_limit('booking_extend', v_uid::text, 8, interval '10 minutes');

  update public.parking_bookings
     set expires_at = v_new_expiry,
         duration_hours = duration_hours + p_extra_hours,
         extended_count = extended_count + 1,
         reminder_sent_at = case
           when v_new_expiry - make_interval(mins => v_settings.reminder_minutes) > now() then null
           else reminder_sent_at
         end
   where id = v_booking.id
   returning * into v_booking;

  insert into public.user_notifications (user_id, kind, title, body, booking_id)
  values (
    v_uid,
    'booking_extended',
    'Parking booking extended',
    format('Your booking now ends at %s.',
           to_char(v_booking.expires_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM')),
    v_booking.id
  );

  insert into public.booking_audit (actor_id, actor_email, action, booking_id, slot_id, parking_location_id, detail)
  values (v_uid, auth.email(), 'booking.extend', v_booking.id, v_booking.slot_id, v_booking.parking_location_id,
          jsonb_build_object('extra_hours', p_extra_hours, 'new_expiry', v_new_expiry));

  return v_booking;
end;
$$;

revoke all on function public.extend_booking(uuid, integer) from public;
grant execute on function public.extend_booking(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Read: my bookings + my notifications.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_bookings(p_history_limit integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_history_limit, 20), 50));
  v_active jsonb;
  v_history jsonb;
  v_settings public.booking_settings;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  select * into v_settings from public.booking_settings where id;

  -- Keeps expiry and reminders correct even without pg_cron.
  perform public.process_booking_lifecycle();

  select jsonb_build_object(
    'id', b.id,
    'slotCode', s.code,
    'slotId', b.slot_id,
    'areaId', b.parking_location_id,
    'areaName', l.name,
    'vehicleType', b.vehicle_type,
    'status', b.status,
    'startsAt', b.starts_at,
    'expiresAt', b.expires_at,
    'durationHours', b.duration_hours,
    'extendedCount', b.extended_count,
    'canExtend', (b.status = 'active' and b.expires_at > now()
                  and b.duration_hours < coalesce(v_settings.max_duration_hours, 6))
  )
  into v_active
  from public.parking_bookings b
  join public.parking_slots s on s.id = b.slot_id
  join public.parking_locations l on l.id = b.parking_location_id
  where b.user_id = v_uid and b.status = 'active'
  limit 1;

  select coalesce(jsonb_agg(row_json order by sort_key desc), '[]'::jsonb)
  into v_history
  from (
    select
      jsonb_build_object(
        'id', b.id,
        'slotCode', s.code,
        'areaId', b.parking_location_id,
        'areaName', l.name,
        'vehicleType', b.vehicle_type,
        'status', b.status,
        'startsAt', b.starts_at,
        'expiresAt', b.expires_at,
        'durationHours', b.duration_hours
      ) as row_json,
      b.created_at as sort_key
    from public.parking_bookings b
    join public.parking_slots s on s.id = b.slot_id
    join public.parking_locations l on l.id = b.parking_location_id
    where b.user_id = v_uid
    order by b.created_at desc
    limit v_limit
  ) rows;

  return jsonb_build_object(
    'active', v_active,
    'history', v_history,
    'settings', jsonb_build_object(
      'maxDurationHours', v_settings.max_duration_hours,
      'maxExtensionHours', v_settings.max_extension_hours,
      'reminderMinutes', v_settings.reminder_minutes
    ),
    'serverTime', now()
  );
end;
$$;

revoke all on function public.get_my_bookings(integer) from public;
grant execute on function public.get_my_bookings(integer) to authenticated;

create or replace function public.list_my_notifications(p_limit integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_rows jsonb;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  perform public.process_booking_lifecycle();

  select coalesce(jsonb_agg(row_json order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      jsonb_build_object(
        'id', n.id,
        'kind', n.kind,
        'title', n.title,
        'body', n.body,
        'bookingId', n.booking_id,
        'readAt', n.read_at,
        'createdAt', n.created_at
      ) as row_json,
      n.created_at
    from public.user_notifications n
    where n.user_id = v_uid
    order by n.created_at desc
    limit v_limit
  ) rows;

  select count(*) into v_unread
  from public.user_notifications
  where user_id = v_uid and read_at is null;

  return jsonb_build_object('notifications', v_rows, 'unread', v_unread);
end;
$$;

revoke all on function public.list_my_notifications(integer) from public;
grant execute on function public.list_my_notifications(integer) to authenticated;

create or replace function public.mark_notifications_read(p_notification_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  update public.user_notifications
     set read_at = now()
   where user_id = v_uid
     and read_at is null
     and (p_notification_id is null or id = p_notification_id);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.mark_notifications_read(uuid) from public;
grant execute on function public.mark_notifications_read(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Administrator: settings, slots, bookings.
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_booking_settings(p_payload jsonb)
returns public.booking_settings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.booking_settings;
  v_allowed text[] := array[
    'bookingEnabled', 'fourWheelerCapacity', 'twoWheelerCapacity',
    'minDurationHours', 'maxDurationHours', 'maxExtensionHours',
    'holdMinutes', 'reminderMinutes'
  ];
  v_unknown text;
  v_created integer;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Please check the information you entered.' using errcode = '22023';
  end if;

  select string_agg(key, ', ') into v_unknown
  from jsonb_object_keys(p_payload) as key
  where key <> all (v_allowed);

  if v_unknown is not null then
    raise exception 'Unexpected field in the request: %', v_unknown using errcode = '22023';
  end if;

  update public.booking_settings
     set booking_enabled = coalesce((p_payload ->> 'bookingEnabled')::boolean, booking_enabled),
         four_wheeler_capacity = coalesce((p_payload ->> 'fourWheelerCapacity')::integer, four_wheeler_capacity),
         two_wheeler_capacity = coalesce((p_payload ->> 'twoWheelerCapacity')::integer, two_wheeler_capacity),
         min_duration_hours = coalesce((p_payload ->> 'minDurationHours')::integer, min_duration_hours),
         max_duration_hours = coalesce((p_payload ->> 'maxDurationHours')::integer, max_duration_hours),
         max_extension_hours = coalesce((p_payload ->> 'maxExtensionHours')::integer, max_extension_hours),
         hold_minutes = coalesce((p_payload ->> 'holdMinutes')::integer, hold_minutes),
         reminder_minutes = coalesce((p_payload ->> 'reminderMinutes')::integer, reminder_minutes)
   where id
   returning * into v_settings;

  v_created := public.booking_sync_slots(null);

  insert into public.booking_audit (actor_id, actor_email, action, detail)
  values (v_uid, auth.email(), 'admin.settings.update', to_jsonb(v_settings) - 'updated_at');

  return v_settings;
end;
$$;

revoke all on function public.admin_update_booking_settings(jsonb) from public;
grant execute on function public.admin_update_booking_settings(jsonb) to authenticated;

create or replace function public.admin_set_slot_active(p_slot_id uuid, p_active boolean)
returns public.parking_slots
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.parking_slots;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  if coalesce(p_active, false) is false and exists (
    select 1 from public.parking_bookings
    where slot_id = p_slot_id and status = 'active'
  ) then
    raise exception 'That slot has an active booking. Cancel or release the booking first.'
      using errcode = 'PT409', hint = 'slot_in_use';
  end if;

  update public.parking_slots set is_active = coalesce(p_active, false)
   where id = p_slot_id
   returning * into v_slot;

  if v_slot.id is null then
    raise exception 'That slot could not be found.' using errcode = 'P0002';
  end if;

  -- A slot taken out of service cannot keep a hold.
  if not v_slot.is_active then
    delete from public.booking_holds where slot_id = v_slot.id;
  end if;

  insert into public.booking_audit (actor_id, actor_email, action, slot_id, parking_location_id, detail)
  values (v_uid, auth.email(), 'admin.slot.update', v_slot.id, v_slot.parking_location_id,
          jsonb_build_object('active', v_slot.is_active));

  return v_slot;
end;
$$;

revoke all on function public.admin_set_slot_active(uuid, boolean) from public;
grant execute on function public.admin_set_slot_active(uuid, boolean) to authenticated;

create or replace function public.admin_list_bookings(
  p_status text default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_rows jsonb;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  if p_status is not null and p_status not in ('active', 'expired', 'released', 'cancelled') then
    raise exception 'Choose a valid booking status.' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(row_json order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      jsonb_build_object(
        'id', b.id,
        'status', b.status,
        'slotCode', s.code,
        'areaId', b.parking_location_id,
        'areaName', l.name,
        'vehicleType', b.vehicle_type,
        'studentName', p.full_name,
        'studentEmail', p.email,
        'registrationNumber', p.registration_number,
        'startsAt', b.starts_at,
        'expiresAt', b.expires_at,
        'durationHours', b.duration_hours,
        'extendedCount', b.extended_count,
        'createdAt', b.created_at
      ) as row_json,
      b.created_at
    from public.parking_bookings b
    join public.parking_slots s on s.id = b.slot_id
    join public.parking_locations l on l.id = b.parking_location_id
    join public.profiles p on p.id = b.user_id
    where p_status is null or b.status = p_status
    order by b.created_at desc
    limit v_limit
  ) rows;

  return jsonb_build_object('bookings', v_rows);
end;
$$;

revoke all on function public.admin_list_bookings(text, integer) from public;
grant execute on function public.admin_list_bookings(text, integer) to authenticated;

create or replace function public.admin_cancel_booking(p_booking_id uuid, p_reason text default null)
returns public.parking_bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.parking_bookings;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 120), '');
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  select * into v_booking from public.parking_bookings where id = p_booking_id;
  if v_booking.id is null then
    raise exception 'That booking could not be found.' using errcode = 'P0002';
  end if;
  if v_booking.status <> 'active' then
    raise exception 'That booking is not active any more.' using errcode = 'PT409', hint = 'not_active';
  end if;

  update public.parking_bookings
     set status = 'cancelled', ended_at = now(), ended_reason = coalesce(v_reason, 'cancelled by administrator')
   where id = p_booking_id
   returning * into v_booking;

  insert into public.user_notifications (user_id, kind, title, body, booking_id)
  values (v_booking.user_id, 'booking_cancelled', 'Parking booking cancelled',
          'An administrator cancelled your booking. The slot is available again.', v_booking.id);

  insert into public.booking_audit (actor_id, actor_email, action, booking_id, slot_id, parking_location_id, detail)
  values (v_uid, auth.email(), 'admin.booking.cancel', v_booking.id, v_booking.slot_id,
          v_booking.parking_location_id, jsonb_build_object('reason', v_booking.ended_reason));

  return v_booking;
end;
$$;

revoke all on function public.admin_cancel_booking(uuid, text) from public;
grant execute on function public.admin_cancel_booking(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Comments
-- ---------------------------------------------------------------------------
comment on function public.get_booking_board(uuid, text) is
  'Slot grid + counts + the caller''s hold/active booking for one area and vehicle type.';
comment on function public.create_booking_hold(uuid) is
  'Creates the caller''s single temporary hold, with a slot-level advisory lock.';
comment on function public.confirm_booking(uuid, integer, text) is
  'Turns a hold into a booking atomically, enforcing one active booking per user and no overlap per slot.';
comment on function public.release_booking(uuid) is
  'Owner-only early release; frees the slot immediately.';
comment on function public.extend_booking(uuid, integer) is
  'Owner-only extension before expiry, bounded by the maximum length and the next booking on the slot.';
