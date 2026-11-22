-- =============================================================================
-- ParkEase P07 — 0006 security hardening
--
-- Adds, without touching existing rows or relationships:
--   * server-side validation for every write path (Postgres functions)
--   * server-side rate limiting for abuse-prone operations
--   * a security audit trail for privileged actions
--   * removal of direct table writes, so PostgREST cannot bypass validation
--
-- The existing tables, policies for reads, and data are preserved. Write access
-- moves from "table + RLS policy" to "validated RPC only".
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------
create table if not exists public.security_audit (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_email text,
  action text not null check (char_length(action) between 3 and 60),
  entity text,
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.security_audit enable row level security;
alter table public.security_audit force row level security;

revoke all on public.security_audit from anon, authenticated;
grant select on public.security_audit to authenticated;

drop policy if exists "audit: administrators read" on public.security_audit;
create policy "audit: administrators read"
  on public.security_audit for select
  to authenticated
  using (public.is_admin());

create index if not exists security_audit_created_idx
  on public.security_audit (created_at desc);

comment on table public.security_audit is
  'Append-only trail of privileged actions. Written only by security definer functions; readable by administrators.';

-- ---------------------------------------------------------------------------
-- Rate limiting. The table has no client grants: only definer functions touch it.
-- This is a real server-side limit, not a browser counter. For multi-region
-- scale a shared store (Redis/Upstash) would replace it; see docs/SECURITY.md.
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limit_events (
  id bigint generated always as identity primary key,
  bucket text not null check (char_length(bucket) between 2 and 40),
  subject text not null check (char_length(subject) between 1 and 120),
  created_at timestamptz not null default now()
);

alter table public.rate_limit_events enable row level security;
alter table public.rate_limit_events force row level security;
revoke all on public.rate_limit_events from anon, authenticated;

create index if not exists rate_limit_lookup_idx
  on public.rate_limit_events (bucket, subject, created_at desc);

create or replace function public.consume_rate_limit(
  p_bucket text,
  p_subject text,
  p_max integer,
  p_window interval
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if p_bucket is null or p_subject is null or p_max is null or p_window is null or p_max < 1 then
    raise exception 'Rate limit configuration is invalid' using errcode = '22023';
  end if;

  -- Housekeeping: keep the table small without a cron dependency.
  delete from public.rate_limit_events
  where created_at < now() - interval '1 day';

  select count(*)
    into v_count
  from public.rate_limit_events
  where bucket = p_bucket
    and subject = p_subject
    and created_at > now() - p_window;

  if v_count >= p_max then
    raise exception 'Too many requests. Please wait a moment and try again.'
      using errcode = 'PT429',
            hint = 'rate_limited';
  end if;

  insert into public.rate_limit_events (bucket, subject)
  values (p_bucket, p_subject);
end;
$$;

revoke all on function public.consume_rate_limit(text, text, integer, interval) from public;

-- ---------------------------------------------------------------------------
-- Small validation helpers
-- ---------------------------------------------------------------------------
create or replace function public.clean_text(p_value text)
returns text
language sql
immutable
as $$
  select nullif(
    regexp_replace(
      regexp_replace(btrim(coalesce(p_value, '')), '[[:cntrl:]]+', ' ', 'g'),
      '\s{2,}', ' ', 'g'
    ),
    ''
  );
$$;

create or replace function public.assert_length(
  p_value text,
  p_label text,
  p_min integer,
  p_max integer
)
returns text
language plpgsql
immutable
as $$
declare
  v_clean text := public.clean_text(p_value);
begin
  if v_clean is null and p_min > 0 then
    raise exception '% is required', p_label using errcode = '22023';
  end if;
  if v_clean is not null and char_length(v_clean) < p_min then
    raise exception '% must be at least % characters', p_label, p_min using errcode = '22023';
  end if;
  if v_clean is not null and char_length(v_clean) > p_max then
    raise exception '% must be under % characters', p_label, p_max using errcode = '22023';
  end if;
  return v_clean;
end;
$$;

revoke all on function public.clean_text(text) from public;
revoke all on function public.assert_length(text, text, integer, integer) from public;

-- ---------------------------------------------------------------------------
-- Audit helper
-- ---------------------------------------------------------------------------
create or replace function public.log_security_event(
  p_action text,
  p_entity text,
  p_entity_id text,
  p_detail jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text;
begin
  select email into v_email from public.profiles where id = auth.uid();

  insert into public.security_audit (actor_id, actor_email, action, entity, entity_id, detail)
  values (auth.uid(), v_email, p_action, p_entity, p_entity_id, coalesce(p_detail, '{}'::jsonb));
end;
$$;

revoke all on function public.log_security_event(text, text, text, jsonb) from public;

-- ---------------------------------------------------------------------------
-- Defence in depth: validate profile rows whatever the write path is.
-- ---------------------------------------------------------------------------
create or replace function public.validate_profile_row()
returns trigger
language plpgsql
as $$
declare
  v_name text := public.clean_text(new.full_name);
begin
  if v_name is null or char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Please enter your full name (2–80 characters).' using errcode = '22023';
  end if;
  if v_name ~ '[<>]' then
    raise exception 'The name contains characters that are not allowed.' using errcode = '22023';
  end if;
  if new.registration_number is not null
     and new.registration_number !~ '^[0-9]{6,12}$' then
    raise exception 'Registration number must be 6–12 digits.' using errcode = '22023';
  end if;

  new.full_name := v_name;
  return new;
end;
$$;

drop trigger if exists profiles_validate_row on public.profiles;
create trigger profiles_validate_row
  before insert or update on public.profiles
  for each row execute function public.validate_profile_row();

-- ---------------------------------------------------------------------------
-- Profile self-service through a validated function.
-- Direct column updates are revoked below; this replaces them.
-- ---------------------------------------------------------------------------
create or replace function public.update_own_profile(
  p_full_name text,
  p_registration_number text default null,
  p_vehicle_preference public.vehicle_type default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.profiles;
  v_name text;
  v_reg text;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  perform public.consume_rate_limit('profile_update', v_uid::text, 10, interval '5 minutes');

  v_name := public.assert_length(p_full_name, 'Your name', 2, 80);
  if v_name ~ '[<>]' then
    raise exception 'The name contains characters that are not allowed.' using errcode = '22023';
  end if;

  v_reg := nullif(btrim(coalesce(p_registration_number, '')), '');
  if v_reg is not null and v_reg !~ '^[0-9]{6,12}$' then
    raise exception 'Registration number must be 6–12 digits.' using errcode = '22023';
  end if;

  update public.profiles
     set full_name = v_name,
         registration_number = v_reg,
         vehicle_preference = p_vehicle_preference
   where id = v_uid
   returning * into v_row;

  if v_row.id is null then
    raise exception 'Your profile could not be found.' using errcode = 'P0002';
  end if;

  perform public.log_security_event('profile.update', 'profiles', v_uid::text,
    jsonb_build_object('vehicle_preference', p_vehicle_preference));

  return v_row;
end;
$$;

revoke all on function public.update_own_profile(text, text, public.vehicle_type) from public;
grant execute on function public.update_own_profile(text, text, public.vehicle_type) to authenticated;

-- ---------------------------------------------------------------------------
-- Feedback submission through a validated, rate-limited function.
-- ---------------------------------------------------------------------------
create or replace function public.submit_feedback(
  p_category public.feedback_category,
  p_subject text,
  p_message text,
  p_parking_location_id uuid default null,
  p_contact_ok boolean default false
)
returns public.feedback
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_subject text;
  v_message text;
  v_row public.feedback;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  if p_category is null then
    raise exception 'Choose the kind of feedback you are sending.' using errcode = '22023';
  end if;

  v_subject := public.assert_length(p_subject, 'Subject', 5, 100);
  v_message := public.assert_length(p_message, 'Description', 20, 1000);

  if p_parking_location_id is not null then
    if not exists (
      select 1 from public.parking_locations
      where id = p_parking_location_id and is_published
    ) then
      raise exception 'That parking area is not available for feedback.' using errcode = '22023';
    end if;
  end if;

  -- Five submissions per ten minutes per account.
  perform public.consume_rate_limit('feedback_submit', v_uid::text, 5, interval '10 minutes');

  insert into public.feedback (user_id, parking_location_id, category, subject, message, contact_ok)
  values (v_uid, p_parking_location_id, p_category, v_subject, v_message, coalesce(p_contact_ok, false))
  returning * into v_row;

  perform public.log_security_event('feedback.submit', 'feedback', v_row.id::text,
    jsonb_build_object('category', p_category, 'parking_location_id', p_parking_location_id));

  return v_row;
end;
$$;

revoke all on function public.submit_feedback(public.feedback_category, text, text, uuid, boolean) from public;
grant execute on function public.submit_feedback(public.feedback_category, text, text, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Administrator: create or update a parking area from an allow-listed payload.
-- Unknown keys are rejected, so a client cannot write columns it should not.
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_parking(
  p_id uuid,
  p_payload jsonb
)
returns public.parking_locations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed text[] := array[
    'name','code','parkingCode','category','accessScope','location',
    'primaryBuildingCode','servesBuildingCodes','vehicleTypes','rules','timings',
    'authorisedUsers','specialConditions','latitude','longitude','coordinatesVerified',
    'isPublished','sourcePage','sourceNote'
  ];
  v_unknown text;
  v_row public.parking_locations;
  v_name text;
  v_code text;
  v_category text := p_payload ->> 'category';
  v_access text := p_payload ->> 'accessScope';
  v_vehicles text[];
  v_buildings text[];
  v_primary text;
  v_lat double precision;
  v_lng double precision;
  v_verified boolean := false;
  v_published boolean := true;
  v_bad_vehicle text;
  v_bad_building text;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Please check the information you entered.' using errcode = '22023';
  end if;

  select string_agg(key, ', ')
    into v_unknown
  from jsonb_object_keys(p_payload) as key
  where key <> all (v_allowed);

  if v_unknown is not null then
    raise exception 'Unexpected field in the request: %', v_unknown using errcode = '22023';
  end if;

  if jsonb_typeof(p_payload -> 'coordinatesVerified') = 'boolean' then
    v_verified := (p_payload ->> 'coordinatesVerified')::boolean;
  elsif p_payload ? 'coordinatesVerified' then
    raise exception 'Verified coordinates flag must be true or false.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_payload -> 'isPublished') = 'boolean' then
    v_published := (p_payload ->> 'isPublished')::boolean;
  elsif p_payload ? 'isPublished' then
    raise exception 'Published flag must be true or false.' using errcode = '22023';
  end if;

  perform public.consume_rate_limit('admin_parking_save', v_uid::text, 60, interval '10 minutes');

  v_name := public.assert_length(p_payload ->> 'name', 'Area name', 3, 90);
  v_code := public.assert_length(p_payload ->> 'code', 'Parking code', 1, 24);
  if v_code !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,23}$' then
    raise exception 'Parking code may contain letters, numbers, spaces, hyphens and underscores.' using errcode = '22023';
  end if;

  if v_category is null or v_category not in ('vip','reserved','designated','day','hostel','supplementary') then
    raise exception 'Choose a valid parking category.' using errcode = '22023';
  end if;
  if v_access is null or v_access not in ('students','staff','residents','visitors','vendors','mixed','restricted') then
    raise exception 'Choose a valid access scope.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_payload -> 'vehicleTypes') <> 'array' then
    raise exception 'Select at least one vehicle type.' using errcode = '22023';
  end if;

  select array_agg(value)
    into v_vehicles
  from jsonb_array_elements_text(p_payload -> 'vehicleTypes') as value;

  if v_vehicles is null or array_length(v_vehicles, 1) is null then
    raise exception 'Select at least one vehicle type.' using errcode = '22023';
  end if;

  select value into v_bad_vehicle
  from unnest(v_vehicles) as value
  where value not in ('two-wheeler','four-wheeler','bicycle','ambulance','not-specified')
  limit 1;

  if v_bad_vehicle is not null then
    raise exception 'One of the selected vehicle types is not recognised.' using errcode = '22023';
  end if;

  v_buildings := array[]::text[];
  if p_payload -> 'servesBuildingCodes' is not null
     and jsonb_typeof(p_payload -> 'servesBuildingCodes') = 'array' then
    select coalesce(array_agg(value), array[]::text[])
      into v_buildings
    from jsonb_array_elements_text(p_payload -> 'servesBuildingCodes') as value;
  end if;

  if array_length(v_buildings, 1) > 200 then
    raise exception 'Too many buildings selected.' using errcode = '22023';
  end if;

  select value into v_bad_building
  from unnest(v_buildings) as value
  where not exists (select 1 from public.buildings b where b.code = value)
  limit 1;

  if v_bad_building is not null then
    raise exception 'Unknown building code: %', v_bad_building using errcode = '22023';
  end if;

  v_primary := nullif(btrim(coalesce(p_payload ->> 'primaryBuildingCode', '')), '');
  if v_primary is not null and not exists (select 1 from public.buildings where code = v_primary) then
    raise exception 'The primary building does not exist.' using errcode = '22023';
  end if;

  if nullif(btrim(coalesce(p_payload ->> 'latitude', '')), '') is not null then
    begin
      v_lat := (p_payload ->> 'latitude')::double precision;
    exception when invalid_text_representation then
      raise exception 'Latitude must be a number.' using errcode = '22023';
    end;
  end if;
  if nullif(btrim(coalesce(p_payload ->> 'longitude', '')), '') is not null then
    begin
      v_lng := (p_payload ->> 'longitude')::double precision;
    exception when invalid_text_representation then
      raise exception 'Longitude must be a number.' using errcode = '22023';
    end;
  end if;

  if (v_lat is null) <> (v_lng is null) then
    raise exception 'Enter both latitude and longitude, or leave both empty.' using errcode = '22023';
  end if;
  if v_lat is not null and (v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180) then
    raise exception 'Coordinates are outside the valid range.' using errcode = '22023';
  end if;
  if v_verified and v_lat is null then
    raise exception 'Verified coordinates require a latitude and longitude.' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.parking_locations (
      code, parking_code, name, category, location_description, primary_building_code,
      serves_building_codes, vehicle_types, access_scope, rules, authorised_users,
      special_conditions, timings, latitude, longitude, coordinates_verified,
      is_published, source_page, source_note
    ) values (
      v_code,
      public.clean_text(p_payload ->> 'parkingCode'),
      v_name,
      v_category::public.parking_category,
      public.assert_length(p_payload ->> 'location', 'Campus location', 3, 200),
      v_primary,
      coalesce(v_buildings, array[]::text[]),
      v_vehicles::public.vehicle_type[],
      v_access::public.access_scope,
      coalesce(public.clean_text(p_payload ->> 'rules'), ''),
      public.clean_text(p_payload ->> 'authorisedUsers'),
      public.clean_text(p_payload ->> 'specialConditions'),
      public.clean_text(p_payload ->> 'timings'),
      v_lat,
      v_lng,
      v_verified,
      v_published,
      public.clean_text(p_payload ->> 'sourcePage'),
      public.clean_text(p_payload ->> 'sourceNote')
    )
    returning * into v_row;
  else
    update public.parking_locations
       set code = v_code,
           parking_code = public.clean_text(p_payload ->> 'parkingCode'),
           name = v_name,
           category = v_category::public.parking_category,
           location_description = public.assert_length(p_payload ->> 'location', 'Campus location', 3, 200),
           primary_building_code = v_primary,
           serves_building_codes = coalesce(v_buildings, array[]::text[]),
           vehicle_types = v_vehicles::public.vehicle_type[],
           access_scope = v_access::public.access_scope,
           rules = coalesce(public.clean_text(p_payload ->> 'rules'), ''),
           authorised_users = public.clean_text(p_payload ->> 'authorisedUsers'),
           special_conditions = public.clean_text(p_payload ->> 'specialConditions'),
           timings = public.clean_text(p_payload ->> 'timings'),
           latitude = v_lat,
           longitude = v_lng,
           coordinates_verified = v_verified,
           is_published = v_published,
           source_page = public.clean_text(p_payload ->> 'sourcePage'),
           source_note = public.clean_text(p_payload ->> 'sourceNote')
     where id = p_id
     returning * into v_row;

    if v_row.id is null then
      raise exception 'That parking area no longer exists.' using errcode = 'P0002';
    end if;
  end if;

  perform public.log_security_event(
    case when p_id is null then 'parking.create' else 'parking.update' end,
    'parking_locations',
    v_row.id::text,
    jsonb_build_object('code', v_row.code, 'published', v_row.is_published)
  );

  return v_row;
end;
$$;

revoke all on function public.admin_save_parking(uuid, jsonb) from public;
grant execute on function public.admin_save_parking(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Administrator: delete a parking area
-- ---------------------------------------------------------------------------
create or replace function public.admin_delete_parking(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  perform public.consume_rate_limit('admin_parking_delete', v_uid::text, 30, interval '10 minutes');

  delete from public.parking_locations where id = p_id returning code into v_code;
  if v_code is null then
    raise exception 'That parking area no longer exists.' using errcode = 'P0002';
  end if;

  perform public.log_security_event('parking.delete', 'parking_locations', p_id::text,
    jsonb_build_object('code', v_code));
end;
$$;

revoke all on function public.admin_delete_parking(uuid) from public;
grant execute on function public.admin_delete_parking(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Administrator: record availability
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_availability(
  p_parking_location_id uuid,
  p_status public.availability_status,
  p_note text default null
)
returns public.parking_status
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_note text;
  v_row public.parking_status;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  if p_status is null then
    raise exception 'Choose a status.' using errcode = '22023';
  end if;

  if not exists (select 1 from public.parking_locations where id = p_parking_location_id) then
    raise exception 'That parking area no longer exists.' using errcode = 'P0002';
  end if;

  v_note := public.assert_length(p_note, 'Note', 0, 240);

  perform public.consume_rate_limit('admin_status', v_uid::text, 120, interval '10 minutes');

  insert into public.parking_status (parking_location_id, status, note, source, updated_by)
  values (p_parking_location_id, p_status, v_note, 'manual', v_uid)
  on conflict (parking_location_id) do update
    set status = excluded.status,
        note = excluded.note,
        source = 'manual',
        updated_by = v_uid,
        updated_at = now()
  returning * into v_row;

  perform public.log_security_event('availability.set', 'parking_status', p_parking_location_id::text,
    jsonb_build_object('status', p_status));

  return v_row;
end;
$$;

revoke all on function public.admin_set_availability(uuid, public.availability_status, text) from public;
grant execute on function public.admin_set_availability(uuid, public.availability_status, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Administrator: review feedback
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_feedback_status(
  p_id uuid,
  p_status public.feedback_status
)
returns public.feedback
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.feedback;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'You do not have permission to perform this action.' using errcode = '42501';
  end if;

  if p_status is null then
    raise exception 'Choose a feedback status.' using errcode = '22023';
  end if;

  update public.feedback
     set status = p_status
   where id = p_id
   returning * into v_row;

  if v_row.id is null then
    raise exception 'That feedback item no longer exists.' using errcode = 'P0002';
  end if;

  perform public.log_security_event('feedback.status', 'feedback', v_row.id::text,
    jsonb_build_object('status', p_status));

  return v_row;
end;
$$;

revoke all on function public.admin_update_feedback_status(uuid, public.feedback_status) from public;
grant execute on function public.admin_update_feedback_status(uuid, public.feedback_status) to authenticated;

-- ---------------------------------------------------------------------------
-- Remove direct write access: every privileged write now goes through the
-- validated functions above. Reads are unchanged.
-- ---------------------------------------------------------------------------
revoke insert, update, delete on public.parking_locations from authenticated;
revoke insert, update, delete on public.parking_status from authenticated;
revoke insert, update, delete on public.buildings from authenticated;
revoke insert, update, delete on public.feedback from authenticated;
revoke update (status) on public.feedback from authenticated;
revoke update (full_name, registration_number, vehicle_preference) on public.profiles from authenticated;

drop policy if exists "parking: administrators insert" on public.parking_locations;
drop policy if exists "parking: administrators update" on public.parking_locations;
drop policy if exists "parking: administrators delete" on public.parking_locations;
drop policy if exists "status: administrators insert" on public.parking_status;
drop policy if exists "status: administrators update" on public.parking_status;
drop policy if exists "status: administrators delete" on public.parking_status;
drop policy if exists "buildings: administrators insert" on public.buildings;
drop policy if exists "buildings: administrators update" on public.buildings;
drop policy if exists "buildings: administrators delete" on public.buildings;
drop policy if exists "feedback: insert own" on public.feedback;
drop policy if exists "feedback: administrators update status" on public.feedback;
drop policy if exists "feedback: administrators delete" on public.feedback;
drop policy if exists "profiles: update own" on public.profiles;

comment on function public.admin_save_parking(uuid, jsonb) is
  'Validated administrator write for parking_locations. Rejects unknown payload keys and invalid values.';
comment on function public.submit_feedback(public.feedback_category, text, text, uuid, boolean) is
  'Validated, rate-limited feedback submission for the signed-in user only.';
