-- =============================================================================
-- ParkEase P07 — 0011 capacity, slot toggling, booking deletion, verification
--
-- Fixes and features, all additive. Nothing in 0001–0010 is edited; the
-- functions that change behaviour are replaced with `create or replace`.
--
--   1. Parking capacity can go down as well as up. Slots above the new capacity
--      are taken out of service — but only when they are unused. If one of them
--      is booked or on hold the whole settings update fails with a message that
--      names the slot, so the database and the form can never disagree.
--   2. Slots remember *why* they are inactive (capacity_disabled vs an
--      administrator decision), so raising the capacity restores only the slots
--      a reduction turned off, never one an administrator switched off.
--   3. admin_set_slot_active() is a true two-way toggle: it refuses a slot that
--      is booked or held instead of silently deleting the hold, refuses a
--      reactivation above the current capacity, and is a no-op when the state
--      already matches.
--   4. Administrator-controlled soft deletion of historical bookings:
--      deleted_at / deleted_by / deleted_reason, an audit row per booking, an
--      optional Telegram alert, and exclusion from every booking query — the
--      administrator list, the student history and the table read policy.
--   5. Server-side email-verification enforcement for booking writes, a resend
--      cooldown, unverified-account cleanup with a configurable retention, and
--      a rate-based suspicious sign-up signal (never based on a person's name).
--
-- Requires: 0001–0010. Safe to run once on a live project.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------

-- Why a slot is out of service. FALSE means the state is an administrator
-- decision and must survive a later capacity change.
alter table public.parking_slots
  add column if not exists capacity_disabled boolean not null default false;

comment on column public.parking_slots.capacity_disabled is
  'TRUE when this slot is inactive only because the configured capacity is lower than its number. A capacity increase restores it automatically; an administrator deactivation never does.';

-- Soft deletion of historical bookings.
alter table public.parking_bookings
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid,
  add column if not exists deleted_reason text;

alter table public.parking_bookings
  drop constraint if exists parking_bookings_deleted_reason_len;
alter table public.parking_bookings
  add constraint parking_bookings_deleted_reason_len
  check (deleted_reason is null or char_length(deleted_reason) <= 120);

comment on column public.parking_bookings.deleted_at is
  'Set when an administrator archived this historical booking. Every read path excludes rows where it is not null; the row itself is kept for the audit trail.';
comment on column public.parking_bookings.deleted_by is
  'Administrator who archived the booking (auth.users id).';
comment on column public.parking_bookings.deleted_reason is
  'Optional bounded note the administrator typed when archiving.';

create index if not exists parking_bookings_live_user_idx
  on public.parking_bookings (user_id, created_at desc)
  where deleted_at is null;

create index if not exists parking_bookings_live_status_idx
  on public.parking_bookings (status, expires_at)
  where deleted_at is null;

-- Accounts created before this migration keep working even if they were never
-- confirmed, so a live deployment is not locked out. Accounts created after it
-- must confirm their email before they can hold or book a slot.
alter table public.booking_settings
  add column if not exists verification_cutoff timestamptz not null default now();

comment on column public.booking_settings.verification_cutoff is
  'Accounts created at or after this instant must have a confirmed email before they can create a hold or a booking. Existing accounts are grandfathered. Set to ''-infinity'' to enforce for everyone.';

-- Who may be told about a suspicious sign-up burst.
alter table public.notification_settings
  add column if not exists notify_suspicious_signups boolean not null default true;

comment on column public.notification_settings.notify_suspicious_signups is
  'TRUE (default) sends a Telegram signal when one email domain produces several unconfirmed sign-ups in a short window. Frequency only — a person''s name is never used.';

-- ---------------------------------------------------------------------------
-- 2. Reads exclude archived bookings.
--    The RPCs are SECURITY DEFINER and filter explicitly; this policy covers the
--    direct table read that RLS still allows.
-- ---------------------------------------------------------------------------
drop policy if exists "bookings: own or admin read" on public.parking_bookings;
create policy "bookings: own or admin read"
  on public.parking_bookings for select
  to authenticated
  using ((user_id = auth.uid() or public.is_admin()) and deleted_at is null);

-- ---------------------------------------------------------------------------
-- 3. Slot number helper: C007 -> 7.
-- ---------------------------------------------------------------------------
create or replace function public.slot_number(p_code text)
returns integer
language sql
immutable
as $$
  select case
    when p_code ~ '^[CB][0-9]{3}$' then substring(p_code from 2)::integer
    else null
  end;
$$;

comment on function public.slot_number(text) is
  'Numeric part of a slot code (C007 -> 7), or null for anything that is not a C###/B### code.';

revoke all on function public.slot_number(text) from public;
grant execute on function public.slot_number(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Apply the configured capacity to the existing slots.
--
--    * Refuse the whole operation if a slot above the new capacity is booked or
--      held — hiding it would destroy a live booking.
--    * Take the remaining excess slots out of service.
--    * Restore slots that a previous capacity reduction disabled.
--
--    Not granted to any client role: only admin_update_booking_settings() calls
--    it, and that function checks the administrator itself.
-- ---------------------------------------------------------------------------
create or replace function public.booking_apply_capacity(p_parking_location_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.booking_settings;
  v_type text;
  v_capacity integer;
  v_label text;
  v_codes text[];
  v_count integer := 0;
  v_blocked text;
  v_deactivated integer := 0;
  v_reactivated integer := 0;
  v_step integer;
begin
  select * into v_settings from public.booking_settings where id;
  if v_settings.id is null then
    return jsonb_build_object('deactivated', 0, 'reactivated', 0);
  end if;

  if p_parking_location_id is not null
     and not exists (select 1 from public.parking_locations where id = p_parking_location_id) then
    return jsonb_build_object('deactivated', 0, 'reactivated', 0);
  end if;

  for v_type, v_capacity, v_label in
    select *
    from (values
      ('four-wheeler', v_settings.four_wheeler_capacity, 'four-wheeler'),
      ('two-wheeler', v_settings.two_wheeler_capacity, 'two-wheeler')
    ) as limits(vehicle_type, capacity, label)
  loop
    -- Anything above the new capacity must be free before we touch it.
    select (array_agg(s.code order by s.code))[1:6], count(*)
      into v_codes, v_count
      from public.parking_slots s
     where s.vehicle_type = v_type
       and (p_parking_location_id is null or s.parking_location_id = p_parking_location_id)
       and public.slot_number(s.code) > v_capacity
       and (
         exists (
           select 1 from public.parking_bookings b
           where b.slot_id = s.id and b.status = 'active' and b.deleted_at is null
         )
         or exists (
           select 1 from public.booking_holds h
           where h.slot_id = s.id and h.expires_at > now()
         )
       );

    if v_count > 0 then
      v_blocked := array_to_string(v_codes, ', ');
      if v_count > coalesce(array_length(v_codes, 1), 0) then
        v_blocked := v_blocked || ' and ' || (v_count - array_length(v_codes, 1))::text || ' more';
      end if;

      raise exception
        'Cannot reduce the % capacity to %: slot% % still booked or on hold. Cancel or release % first.',
        v_label,
        v_capacity,
        case when v_count > 1 then 's' else '' end,
        v_blocked,
        case when v_count > 1 then 'them' else 'it' end
        using errcode = 'PT409', hint = 'capacity_in_use';
    end if;

    -- Deactivate the excess. The two NOT EXISTS clauses are defence in depth:
    -- the check above already proved they are free.
    update public.parking_slots s
       set is_active = false,
           capacity_disabled = true
     where s.vehicle_type = v_type
       and (p_parking_location_id is null or s.parking_location_id = p_parking_location_id)
       and public.slot_number(s.code) > v_capacity
       and s.is_active
       and not exists (
         select 1 from public.parking_bookings b
         where b.slot_id = s.id and b.status = 'active' and b.deleted_at is null
       )
       and not exists (
         select 1 from public.booking_holds h
         where h.slot_id = s.id and h.expires_at > now()
       );

    get diagnostics v_step = row_count;
    v_deactivated := v_deactivated + v_step;

    -- Restore only slots that a previous reduction disabled.
    update public.parking_slots s
       set is_active = true,
           capacity_disabled = false
     where s.vehicle_type = v_type
       and (p_parking_location_id is null or s.parking_location_id = p_parking_location_id)
       and public.slot_number(s.code) <= v_capacity
       and s.capacity_disabled;

    get diagnostics v_step = row_count;
    v_reactivated := v_reactivated + v_step;

    v_codes := null;
    v_count := 0;
  end loop;

  return jsonb_build_object('deactivated', v_deactivated, 'reactivated', v_reactivated);
end;
$$;

comment on function public.booking_apply_capacity(uuid) is
  'Reconciles parking_slots with booking_settings: deactivates unused slots above the capacity, restores slots a reduction disabled, and raises PT409 if an excess slot is in use.';

revoke all on function public.booking_apply_capacity(uuid) from public;

-- Make new slot creation capacity-aware as well, then reconcile once so a
-- project that already drifted (for example 100 slots with a setting of 99)
-- is correct immediately after this migration.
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

revoke all on function public.booking_sync_slots(uuid) from public;
grant execute on function public.booking_sync_slots(uuid) to authenticated;

-- Reconcile existing data with the configured capacity (normally a no-op).
do $$
begin
  perform public.booking_apply_capacity(null);
exception
  when others then
    -- A live project may already have a booked slot above a manually lowered
    -- capacity. Never fail the migration for that: the next settings save will
    -- report it to the administrator instead.
    raise warning 'ParkEase: capacity reconciliation skipped: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Administrator settings: validated, atomic, and capacity-aware.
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
  v_before public.booking_settings;
  v_allowed text[] := array[
    'bookingEnabled', 'fourWheelerCapacity', 'twoWheelerCapacity',
    'minDurationHours', 'maxDurationHours', 'maxExtensionHours',
    'holdMinutes', 'reminderMinutes'
  ];
  v_unknown text;
  v_min integer;
  v_max integer;
  v_slots jsonb;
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

  -- Whole numbers only, with a message the form can show.
  if p_payload ? 'fourWheelerCapacity'
     and coalesce(p_payload ->> 'fourWheelerCapacity', '') !~ '^[0-9]{1,3}$' then
    raise exception 'Four-wheeler capacity must be a whole number between 1 and 500.' using errcode = '22023';
  end if;

  if p_payload ? 'twoWheelerCapacity'
     and coalesce(p_payload ->> 'twoWheelerCapacity', '') !~ '^[0-9]{1,3}$' then
    raise exception 'Two-wheeler capacity must be a whole number between 1 and 500.' using errcode = '22023';
  end if;

  if p_payload ? 'fourWheelerCapacity'
     and (p_payload ->> 'fourWheelerCapacity')::integer not between 1 and 500 then
    raise exception 'Four-wheeler capacity must be between 1 and 500.' using errcode = '22023';
  end if;

  if p_payload ? 'twoWheelerCapacity'
     and (p_payload ->> 'twoWheelerCapacity')::integer not between 1 and 500 then
    raise exception 'Two-wheeler capacity must be between 1 and 500.' using errcode = '22023';
  end if;

  select * into v_before from public.booking_settings where id;

  -- Validate the merged minimum/maximum before writing, so the check
  -- constraint never surfaces as a raw constraint violation.
  v_min := coalesce((p_payload ->> 'minDurationHours')::integer, v_before.min_duration_hours);
  v_max := coalesce((p_payload ->> 'maxDurationHours')::integer, v_before.max_duration_hours);

  if v_min > v_max then
    raise exception 'The minimum booking length cannot be longer than the maximum.' using errcode = '22023';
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

  -- A missing slot is created; an excess slot is deactivated, or this whole
  -- update is rolled back with the reason.
  perform public.booking_sync_slots(null);
  v_slots := public.booking_apply_capacity(null);

  insert into public.booking_audit (actor_id, actor_email, action, detail)
  values (
    v_uid,
    auth.email(),
    'admin.settings.update',
    jsonb_build_object(
      'previous', jsonb_build_object(
        'fourWheelerCapacity', v_before.four_wheeler_capacity,
        'twoWheelerCapacity', v_before.two_wheeler_capacity,
        'bookingEnabled', v_before.booking_enabled
      ),
      'current', to_jsonb(v_settings) - 'updated_at',
      'slotsDeactivated', coalesce((v_slots ->> 'deactivated')::integer, 0),
      'slotsReactivated', coalesce((v_slots ->> 'reactivated')::integer, 0)
    )
  );

  return v_settings;
end;
$$;

revoke all on function public.admin_update_booking_settings(jsonb) from public;
grant execute on function public.admin_update_booking_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Two-way slot toggle.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_slot_active(p_slot_id uuid, p_active boolean)
returns public.parking_slots
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.parking_slots;
  v_settings public.booking_settings;
  v_number integer;
  v_capacity integer;
  v_hold_until timestamptz;
  v_label text;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  if p_slot_id is null or p_active is null then
    raise exception 'A slot and its new state are required.' using errcode = '22023';
  end if;

  -- Serialise two administrators clicking the same slot at the same moment.
  select * into v_slot from public.parking_slots where id = p_slot_id for update;

  if v_slot.id is null then
    raise exception 'That slot could not be found.' using errcode = 'P0002';
  end if;

  -- Already in the requested state: report success without a second write, so a
  -- double click or a retried request cannot flip the slot back.
  if v_slot.is_active = p_active then
    return v_slot;
  end if;

  v_label := case v_slot.vehicle_type
    when 'four-wheeler' then 'four-wheeler'
    else 'two-wheeler'
  end;

  if p_active then
    select * into v_settings from public.booking_settings where id;
    v_number := public.slot_number(v_slot.code);
    v_capacity := case v_slot.vehicle_type
      when 'four-wheeler' then v_settings.four_wheeler_capacity
      else v_settings.two_wheeler_capacity
    end;

    if v_number is not null and v_number > v_capacity then
      raise exception
        'Slot % is beyond the current % capacity of %. Raise the capacity in Rules first.',
        v_slot.code, v_label, v_capacity
        using errcode = 'PT409', hint = 'beyond_capacity';
    end if;
  else
    if exists (
      select 1 from public.parking_bookings
      where slot_id = v_slot.id and status = 'active' and deleted_at is null
    ) then
      raise exception 'That slot has an active booking. Cancel or release the booking first.'
        using errcode = 'PT409', hint = 'slot_in_use';
    end if;

    select max(h.expires_at) into v_hold_until
    from public.booking_holds h
    where h.slot_id = v_slot.id and h.expires_at > now();

    if v_hold_until is not null then
      raise exception 'Slot % is on hold until %. Let the hold expire or ask the student to release it, then try again.',
        v_slot.code, to_char(v_hold_until at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') || ' IST'
        using errcode = 'PT409', hint = 'slot_held';
    end if;
  end if;

  update public.parking_slots
     set is_active = p_active,
         capacity_disabled = false
   where id = v_slot.id
   returning * into v_slot;

  insert into public.booking_audit (actor_id, actor_email, action, slot_id, parking_location_id, detail)
  values (
    v_uid,
    auth.email(),
    'admin.slot.update',
    v_slot.id,
    v_slot.parking_location_id,
    jsonb_build_object('active', v_slot.is_active, 'previousActive', not v_slot.is_active)
  );

  return v_slot;
end;
$$;

revoke all on function public.admin_set_slot_active(uuid, boolean) from public;
grant execute on function public.admin_set_slot_active(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Administrator list: archived rows are gone, eligibility is explicit.
-- ---------------------------------------------------------------------------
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
        'createdAt', b.created_at,
        -- Released and cancelled bookings are over even when their original
        -- window has not run out yet, so they are eligible immediately.
        'deletable', (b.status <> 'active' and (b.status <> 'expired' or b.expires_at <= now()))
      ) as row_json,
      b.created_at
    from public.parking_bookings b
    join public.parking_slots s on s.id = b.slot_id
    join public.parking_locations l on l.id = b.parking_location_id
    join public.profiles p on p.id = b.user_id
    where b.deleted_at is null
      and (p_status is null or b.status = p_status)
    order by b.created_at desc
    limit v_limit
  ) rows;

  return jsonb_build_object('bookings', v_rows);
end;
$$;

revoke all on function public.admin_list_bookings(text, integer) from public;
grant execute on function public.admin_list_bookings(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Student history: archived rows are gone as well.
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
  where b.user_id = v_uid and b.status = 'active' and b.deleted_at is null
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
    where b.user_id = v_uid and b.deleted_at is null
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

-- ---------------------------------------------------------------------------
-- 9. Cancellation ignores an archived row.
-- ---------------------------------------------------------------------------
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

  select * into v_booking
  from public.parking_bookings
  where id = p_booking_id and deleted_at is null;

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
-- 10. Soft deletion of historical bookings.
--
--     One transaction: lock, classify, archive the eligible rows, audit each
--     one, queue one Telegram alert. Active and still-running bookings are never
--     touched; the caller receives the list it skipped and why.
-- ---------------------------------------------------------------------------
create or replace function public.admin_delete_bookings(
  p_booking_ids uuid[],
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_notify public.notification_settings;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 120), '');
  v_ids uuid[];
  v_requested integer;
  v_deleted uuid[];
  v_deleted_count integer;
  v_skipped jsonb := '[]'::jsonb;
  v_missing jsonb;
  v_slot_codes text[];
  v_result text;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  select array_agg(distinct candidate) into v_ids
  from unnest(coalesce(p_booking_ids, array[]::uuid[])) as candidate
  where candidate is not null;

  v_requested := coalesce(array_length(v_ids, 1), 0);

  if v_requested = 0 then
    raise exception 'Select at least one booking to delete.' using errcode = '22023';
  end if;

  if v_requested > 200 then
    raise exception 'Delete at most 200 bookings at once.' using errcode = '22023';
  end if;

  select * into v_notify from public.notification_settings where id;

  -- Lock every requested row so two administrators cannot archive the same
  -- booking twice, and so a booking cannot go active while we are deciding.
  perform 1
  from public.parking_bookings b
  where b.id = any(v_ids)
  order by b.id
  for update;

  -- Rows that exist but are not eligible, with a reason the dashboard shows.
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'id', b.id,
             'slotCode', s.code,
             'studentName', p.full_name,
             'reason', case
               when b.deleted_at is not null then 'already_deleted'
               when b.status = 'active' then 'active_booking'
               when b.status = 'expired' and b.expires_at > now() then 'still_running'
               else 'not_eligible'
             end
           ) order by s.code
         ), '[]'::jsonb)
    into v_skipped
    from public.parking_bookings b
    join public.parking_slots s on s.id = b.slot_id
    join public.profiles p on p.id = b.user_id
   where b.id = any(v_ids)
     and (
       b.deleted_at is not null
       or b.status = 'active'
       or (b.status = 'expired' and b.expires_at > now())
     );

  -- Ids that do not exist at all (deleted in another tab, or a typo).
  select coalesce(jsonb_agg(jsonb_build_object('id', missing.id, 'slotCode', null, 'reason', 'not_found')), '[]'::jsonb)
    into v_missing
    from unnest(v_ids) as missing(id)
   where not exists (select 1 from public.parking_bookings b where b.id = missing.id);

  if v_missing is not null and v_missing <> '[]'::jsonb then
    v_skipped := v_skipped || v_missing;
  end if;

  with updated as (
    update public.parking_bookings b
       set deleted_at = now(),
           deleted_by = v_uid,
           deleted_reason = v_reason
     where b.id = any(v_ids)
       and b.deleted_at is null
       and b.status in ('expired', 'released', 'cancelled')
       and (b.status <> 'expired' or b.expires_at <= now())
    returning b.id
  )
  select coalesce(array_agg(id), array[]::uuid[]) into v_deleted from updated;

  v_deleted_count := coalesce(array_length(v_deleted, 1), 0);

  if v_deleted_count > 0 then
    select array_agg(s.code order by s.code) into v_slot_codes
    from public.parking_bookings b
    join public.parking_slots s on s.id = b.slot_id
    where b.id = any(v_deleted);

    -- One audit row per archived booking: the administrator can investigate an
    -- accidental archive without opening the student's record.
    insert into public.booking_audit (actor_id, actor_email, action, booking_id, slot_id, parking_location_id, detail)
    select v_uid, auth.email(), 'admin.booking.delete', b.id, b.slot_id, b.parking_location_id,
           jsonb_build_object('reason', v_reason, 'statusAtDeletion', b.status)
    from public.parking_bookings b
    where b.id = any(v_deleted);

    -- One Telegram alert per operation, never per booking.
    begin
      perform public.enqueue_telegram_event(
        'admin_booking_deleted',
        encode(
          sha256(convert_to(
            v_uid::text || ':' || v_requested::text || ':' || v_deleted_count::text || ':' ||
            floor(extract(epoch from now()))::text,
            'UTF8'
          )),
          'hex'
        ),
        jsonb_build_object(
          'admin_email', case
            when coalesce(v_notify.include_pii, false) then auth.email()
            else public.mask_email(auth.email())
          end,
          'count', v_deleted_count,
          'requested', v_requested,
          'skipped', jsonb_array_length(v_skipped),
          'slot_codes', left(array_to_string(v_slot_codes, ', '), 120),
          'result', case
            when jsonb_array_length(v_skipped) = 0 then 'success'
            else 'partial'
          end
        )
      );
    exception
      when others then
        -- Telegram being unavailable never undoes an archive that succeeded.
        null;
    end;
  end if;

  v_result := case
    when v_deleted_count = 0 then 'none'
    when jsonb_array_length(v_skipped) = 0 then 'success'
    else 'partial'
  end;

  insert into public.booking_audit (actor_id, actor_email, action, detail)
  values (
    v_uid,
    auth.email(),
    'admin.bookings.delete_batch',
    jsonb_build_object(
      'requested', v_requested,
      'deleted', v_deleted_count,
      'skipped', jsonb_array_length(v_skipped),
      'result', v_result,
      'reason', v_reason
    )
  );

  return jsonb_build_object(
    'requested', v_requested,
    'deletedCount', v_deleted_count,
    'deletedIds', to_jsonb(v_deleted),
    'skipped', v_skipped,
    'result', v_result
  );
end;
$$;

comment on function public.admin_delete_bookings(uuid[], text) is
  'Administrator-only soft deletion of historical bookings. Refuses active or still-running rows, archives eligible ones transactionally, writes an audit row per booking and queues one Telegram alert.';

revoke all on function public.admin_delete_bookings(uuid[], text) from public;
grant execute on function public.admin_delete_bookings(uuid[], text) to authenticated;

-- ---------------------------------------------------------------------------
-- 11. Server-side email verification.
--
--     Supabase already refuses a session to an unconfirmed account when email
--     confirmation is on. This closes the remaining gap (a session issued
--     before confirmation) for the two tables a booking starts with.
-- ---------------------------------------------------------------------------
create or replace function public.is_verified_user(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- to_jsonb() tolerates a project whose auth.users row shape differs slightly
  -- (the same technique 0008 uses), and returns false rather than an error.
  select coalesce(
    nullif(to_jsonb(u) ->> 'email_confirmed_at', '') is not null,
    false
  )
  from auth.users u
  where u.id = p_user_id;
$$;

comment on function public.is_verified_user(uuid) is
  'TRUE when the account has confirmed its email address in Supabase Auth.';

revoke all on function public.is_verified_user(uuid) from public;
grant execute on function public.is_verified_user(uuid) to authenticated;

create or replace function public.require_verified_booking()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cutoff timestamptz;
begin
  -- A database session (cron, service task, SQL editor) has no JWT and is
  -- already privileged: never block it.
  if v_uid is null then
    return new;
  end if;

  if public.is_verified_user(v_uid) then
    return new;
  end if;

  select verification_cutoff into v_cutoff from public.booking_settings where id;

  -- Grandfather accounts that predate the policy so a live deployment is not
  -- locked out after the upgrade.
  if v_cutoff is not null and exists (
    select 1 from auth.users u where u.id = v_uid and u.created_at < v_cutoff
  ) then
    return new;
  end if;

  raise exception 'Confirm your email address before booking a slot. Open the verification link we sent you, then try again.'
    using errcode = '42501', hint = 'email_unverified';
end;
$$;

revoke all on function public.require_verified_booking() from public;

drop trigger if exists booking_holds_require_verified on public.booking_holds;
create trigger booking_holds_require_verified
  before insert on public.booking_holds
  for each row execute function public.require_verified_booking();

drop trigger if exists parking_bookings_require_verified on public.parking_bookings;
create trigger parking_bookings_require_verified
  before insert on public.parking_bookings
  for each row execute function public.require_verified_booking();

-- ---------------------------------------------------------------------------
-- 12. Verification email resend cooldown.
--
--     Called by the browser immediately before supabase.auth.resend(). It never
--     sends email itself: it only decides whether this address may ask again,
--     which is what keeps a bounced or abandoned address from being hammered.
-- ---------------------------------------------------------------------------
create or replace function public.consume_verification_resend(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_key text;
  v_retry integer;
begin
  if v_email = ''
     or char_length(v_email) > 320
     or v_email !~ '^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$' then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;

  v_key := encode(sha256(convert_to(v_email, 'UTF8')), 'hex');

  begin
    -- One message per address every two minutes, five per hour, and a global
    -- ceiling so a script cannot drain the sending quota.
    perform public.consume_rate_limit('verify_resend_cooldown', v_key, 1, interval '2 minutes');
    perform public.consume_rate_limit('verify_resend_email', v_key, 5, interval '1 hour');
    perform public.consume_rate_limit('verify_resend_global', 'deployment', 120, interval '1 hour');
  exception
    when sqlstate 'PT429' then
      select greatest(1, ceil(extract(epoch from (min(r.created_at) + interval '2 minutes' - now()))))::integer
        into v_retry
        from public.rate_limit_events r
       where r.bucket = 'verify_resend_cooldown'
         and r.subject = v_key
         and r.created_at > now() - interval '2 minutes';

      return jsonb_build_object(
        'allowed', false,
        'reason', 'cooldown',
        'retryAfterSeconds', coalesce(v_retry, 120)
      );
  end;

  return jsonb_build_object('allowed', true, 'reason', 'ok', 'retryAfterSeconds', 0);
end;
$$;

comment on function public.consume_verification_resend(text) is
  'Server-side cooldown for verification-email resends. Returns {allowed, retryAfterSeconds}; never sends mail itself.';

revoke all on function public.consume_verification_resend(text) from public;
grant execute on function public.consume_verification_resend(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 13. Rate-based suspicious sign-up signal.
--
--     A burst of unconfirmed sign-ups from one email domain is a signal worth a
--     Telegram note. A random-looking name is NOT: names are never read here.
-- ---------------------------------------------------------------------------
create or replace function public.record_signup_anomaly()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.notification_settings;
  v_domain text;
  v_count integer;
  v_bucket bigint := floor(extract(epoch from now()) / 1800)::bigint;
begin
  begin
    select * into v_settings from public.notification_settings where id;

    if v_settings.id is null
       or not v_settings.enabled
       or not coalesce(v_settings.notify_suspicious_signups, false) then
      return new;
    end if;

    v_domain := lower(split_part(coalesce(new.email, ''), '@', 2));
    if v_domain = '' or char_length(v_domain) > 120 then
      return new;
    end if;

    select count(*) into v_count
    from auth.users u
    where lower(split_part(coalesce(u.email, ''), '@', 2)) = v_domain
      and u.email_confirmed_at is null
      and u.created_at > now() - interval '30 minutes';

    if v_count < 5 then
      return new;
    end if;

    perform public.enqueue_telegram_event(
      'suspicious_signup',
      encode(sha256(convert_to(v_domain || ':' || v_bucket::text, 'UTF8')), 'hex'),
      jsonb_build_object(
        'domain', v_domain,
        'count', v_count,
        'window_minutes', 30
      )
    );
  exception
    when others then
      -- Registration itself must never fail because of monitoring.
      null;
  end;

  return new;
end;
$$;

revoke all on function public.record_signup_anomaly() from public;

drop trigger if exists on_auth_user_signup_anomaly on auth.users;
create trigger on_auth_user_signup_anomaly
  after insert on auth.users
  for each row execute function public.record_signup_anomaly();

-- ---------------------------------------------------------------------------
-- 14. Retire old unconfirmed accounts, never their booking history.
--     Dry run by default. Run from the SQL editor:
--       select public.cleanup_unverified_accounts(7, true);   -- report only
--       select public.cleanup_unverified_accounts(7, false);  -- delete
-- ---------------------------------------------------------------------------
create or replace function public.cleanup_unverified_accounts(
  p_retention_days integer default 7,
  p_dry_run boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_retention_days, 7), 365));
  v_cutoff timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_retention_days, 7), 365)));
  v_candidates uuid[];
  v_candidate_count integer;
  v_deleted integer := 0;
  v_id uuid;
begin
  select array_agg(u.id)
    into v_candidates
    from auth.users u
   where u.email_confirmed_at is null
     and u.created_at < v_cutoff
     -- An administrator account is never touched.
     and not exists (
       select 1 from public.profiles p where p.id = u.id and p.role = 'admin'
     )
     -- Anyone who ever booked keeps their account, so the booking history,
     -- audit trail and statistics stay intact.
     and not exists (
       select 1 from public.parking_bookings b where b.user_id = u.id
     );

  v_candidate_count := coalesce(array_length(v_candidates, 1), 0);

  if not coalesce(p_dry_run, true) then
    foreach v_id in array coalesce(v_candidates, array[]::uuid[])
    loop
      delete from auth.users
       where id = v_id
         and email_confirmed_at is null;

      if found then
        v_deleted := v_deleted + 1;
      end if;
    end loop;
  end if;

  insert into public.booking_audit (actor_id, actor_email, action, detail)
  values (
    null,
    null,
    'admin.unverified.cleanup',
    jsonb_build_object(
      'retentionDays', v_days,
      'dryRun', coalesce(p_dry_run, true),
      'candidates', v_candidate_count,
      'deleted', v_deleted
    )
  );

  return jsonb_build_object(
    'retentionDays', v_days,
    'dryRun', coalesce(p_dry_run, true),
    'candidates', v_candidate_count,
    'deleted', v_deleted
  );
end;
$$;

comment on function public.cleanup_unverified_accounts(integer, boolean) is
  'Deletes unconfirmed accounts older than the retention window (default 7 days) unless they are administrators or have ever booked. Dry run by default. service_role only.';

revoke all on function public.cleanup_unverified_accounts(integer, boolean) from public;
revoke all on function public.cleanup_unverified_accounts(integer, boolean) from anon, authenticated;

do $$
begin
  execute 'grant execute on function public.cleanup_unverified_accounts(integer, boolean) to service_role';
exception
  when undefined_object then null; -- role absent on a bare local database
end;
$$;

-- ---------------------------------------------------------------------------
-- 15. Telegram: two new event types.
-- ---------------------------------------------------------------------------
alter table public.telegram_events
  drop constraint if exists telegram_events_event_type_check;

alter table public.telegram_events
  add constraint telegram_events_event_type_check
  check (event_type in (
    'student_registered',
    'student_login',
    'failed_login',
    'system_test',
    'admin_booking_deleted',
    'suspicious_signup'
  ));

create or replace function public.enqueue_telegram_event(
  p_event_type text,
  p_dedupe_key text,
  p_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_event_type is null
     or p_event_type not in (
       'student_registered', 'student_login', 'failed_login', 'system_test',
       'admin_booking_deleted', 'suspicious_signup'
     ) then
    return null;
  end if;

  if p_dedupe_key is null or char_length(p_dedupe_key) < 8 or char_length(p_dedupe_key) > 200 then
    return null;
  end if;

  insert into public.telegram_events (event_type, dedupe_key, payload)
  values (p_event_type, p_dedupe_key, coalesce(p_payload, '{}'::jsonb))
  on conflict (event_type, dedupe_key) do nothing
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.enqueue_telegram_event(text, text, jsonb) from public;

-- ---------------------------------------------------------------------------
-- 16. Comments on the changed functions.
-- ---------------------------------------------------------------------------
comment on function public.admin_update_booking_settings(jsonb) is
  'Administrator settings write. Validates every field, reconciles slots with the capacity atomically, and raises PT409 rather than deactivating a booked or held slot.';
comment on function public.admin_set_slot_active(uuid, boolean) is
  'Two-way slot toggle. No-op when the state already matches; refuses a booked or held slot and a reactivation above the configured capacity.';
comment on function public.admin_list_bookings(text, integer) is
  'Administrator booking list. Archived rows are excluded and each row carries a deletable flag.';
comment on function public.get_my_bookings(integer) is
  'Student bookings. Archived rows are excluded from both the active booking and the history.';
