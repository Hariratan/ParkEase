-- =============================================================================
-- ParkEase P07 — 0003 functions and triggers
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Keep updated_at honest, whatever the client sends.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger buildings_set_updated_at
  before update on public.buildings
  for each row execute function public.set_updated_at();

create trigger parking_locations_set_updated_at
  before update on public.parking_locations
  for each row execute function public.set_updated_at();

create trigger feedback_set_updated_at
  before update on public.feedback
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- is_admin(): the single source of truth for administrator checks.
-- SECURITY DEFINER so it can read profiles without triggering RLS recursion.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, anon;

-- ---------------------------------------------------------------------------
-- Create a student profile automatically for each new auth user.
-- Role is never taken from user metadata: new users are always students.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  requested_vehicle text := new.raw_user_meta_data ->> 'vehicle_preference';
  resolved_vehicle public.vehicle_type;
begin
  resolved_vehicle := case
    when requested_vehicle in ('two-wheeler', 'four-wheeler', 'bicycle')
      then requested_vehicle::public.vehicle_type
    else null
  end;

  insert into public.profiles (
    id, full_name, email, registration_number, vehicle_preference, role
  )
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'ParkEase user'
    ),
    coalesce(new.email, ''),
    nullif(trim(new.raw_user_meta_data ->> 'registration_number'), ''),
    resolved_vehicle,
    'student'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Users may not promote themselves. Column grants already prevent it; this
-- trigger is defence in depth for any future write path.
-- ---------------------------------------------------------------------------
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- auth.uid() is null for a database session (SQL editor, migration, service
  -- task). Such a session is already privileged, so role management there is
  -- allowed; any signed-in app request must come from an administrator.
  if new.role <> old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only an administrator can change a role'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_prevent_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_escalation();

-- ---------------------------------------------------------------------------
-- Availability must always carry a timestamp consistent with its status.
-- ---------------------------------------------------------------------------
create or replace function public.set_status_timestamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger parking_status_touch
  before insert or update on public.parking_status
  for each row execute function public.set_status_timestamp();
