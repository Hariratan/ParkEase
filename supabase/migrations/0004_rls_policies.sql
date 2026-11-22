-- =============================================================================
-- ParkEase P07 — 0004 Row Level Security
--
-- Rules enforced here, not in the React app:
--   * anyone can read published parking information
--   * students can read only their own profile and feedback
--   * only administrators can write parking data, statuses and feedback review
--   * nobody can grant themselves a role
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.buildings enable row level security;
alter table public.parking_locations enable row level security;
alter table public.parking_status enable row level security;
alter table public.feedback enable row level security;

alter table public.profiles force row level security;
alter table public.parking_locations force row level security;
alter table public.parking_status force row level security;
alter table public.feedback force row level security;
alter table public.buildings force row level security;

-- ---------------------------------------------------------------------------
-- Privileges. Column-level UPDATE on profiles blocks role self-promotion even
-- if a policy were ever too permissive.
-- ---------------------------------------------------------------------------
revoke all on public.profiles from anon, authenticated;
revoke all on public.buildings from anon, authenticated;
revoke all on public.parking_locations from anon, authenticated;
revoke all on public.parking_status from anon, authenticated;
revoke all on public.feedback from anon, authenticated;

grant select on public.buildings to anon, authenticated;
grant select on public.parking_locations to anon, authenticated;
grant select on public.parking_status to anon, authenticated;

grant select on public.profiles to authenticated;
grant insert (id, full_name, email, registration_number, vehicle_preference) on public.profiles to authenticated;
grant update (full_name, registration_number, vehicle_preference) on public.profiles to authenticated;

grant select, insert, update, delete on public.buildings to authenticated;
grant select, insert, update, delete on public.parking_locations to authenticated;
grant select, insert, update, delete on public.parking_status to authenticated;

grant select, insert on public.feedback to authenticated;
grant update (status) on public.feedback to authenticated;
grant delete on public.feedback to authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles: read own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles: administrators read all"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

create policy "profiles: update own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles: insert own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- buildings: readable by everyone, edited by administrators only.
-- ---------------------------------------------------------------------------
create policy "buildings: public read"
  on public.buildings for select
  to anon, authenticated
  using (true);

create policy "buildings: administrators insert"
  on public.buildings for insert
  to authenticated
  with check (public.is_admin());

create policy "buildings: administrators update"
  on public.buildings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "buildings: administrators delete"
  on public.buildings for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- parking_locations: students see published rows only; administrators see all.
-- ---------------------------------------------------------------------------
create policy "parking: public read published"
  on public.parking_locations for select
  to anon, authenticated
  using (is_published or public.is_admin());

create policy "parking: administrators insert"
  on public.parking_locations for insert
  to authenticated
  with check (public.is_admin());

create policy "parking: administrators update"
  on public.parking_locations for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "parking: administrators delete"
  on public.parking_locations for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- parking_status: readable by everyone (it is shown on every card), written
-- only by administrators.
-- ---------------------------------------------------------------------------
create policy "status: public read"
  on public.parking_status for select
  to anon, authenticated
  using (true);

create policy "status: administrators insert"
  on public.parking_status for insert
  to authenticated
  with check (public.is_admin());

create policy "status: administrators update"
  on public.parking_status for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "status: administrators delete"
  on public.parking_status for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- feedback: a student inserts their own row and reads only their own history.
-- Administrators read and review everything.
-- ---------------------------------------------------------------------------
create policy "feedback: insert own"
  on public.feedback for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "feedback: read own"
  on public.feedback for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "feedback: administrators update status"
  on public.feedback for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "feedback: administrators delete"
  on public.feedback for delete
  to authenticated
  using (public.is_admin());
