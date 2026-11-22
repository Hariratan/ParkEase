-- =============================================================================
-- ParkEase P07 — 0007 administrator provisioning
--
-- Role changes are impossible from the browser: public.profiles.role has no
-- UPDATE grant, and a trigger rejects any signed-in non-administrator attempt.
-- Provisioning happens here, through functions executable only by service_role
-- (or by the database owner in the SQL editor).
--
-- The owner's administrator email is configuration, not a constant in the app:
--   select public.grant_admin_role('owner@example.com');
-- It is validated, must match an existing auth user, and is audited.
-- =============================================================================

create or replace function public.grant_admin_role(p_email text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_profile public.profiles;
begin
  if v_email = '' or v_email !~ '^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$' then
    raise exception 'Provide a valid email address of a registered user.' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where lower(email) = v_email limit 1;

  if v_profile.id is null then
    raise exception 'No registered account uses that email. Register it first, then grant the role.'
      using errcode = 'P0002';
  end if;

  if v_profile.role = 'admin' then
    insert into public.security_audit (actor_email, action, entity, entity_id, detail)
    values (auth.email(), 'admin.grant.noop', 'profiles', v_profile.id::text,
            jsonb_build_object('email', v_email));
    return 'That account is already an administrator.';
  end if;

  update public.profiles set role = 'admin' where id = v_profile.id;

  insert into public.security_audit (actor_id, actor_email, action, entity, entity_id, detail)
  values (auth.uid(), coalesce(auth.email(), current_user), 'admin.grant', 'profiles', v_profile.id::text,
          jsonb_build_object('email', v_email));

  return format('Administrator role granted to %s.', v_email);
end;
$$;

create or replace function public.revoke_admin_role(p_email text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_profile public.profiles;
  v_admins integer;
begin
  if v_email = '' or v_email !~ '^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$' then
    raise exception 'Provide a valid email address.' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where lower(email) = v_email limit 1;
  if v_profile.id is null then
    raise exception 'No registered account uses that email.' using errcode = 'P0002';
  end if;

  select count(*) into v_admins from public.profiles where role = 'admin';
  if v_profile.role = 'admin' and v_admins <= 1 then
    raise exception 'At least one administrator must remain.' using errcode = '22023';
  end if;

  update public.profiles set role = 'student' where id = v_profile.id;

  insert into public.security_audit (actor_id, actor_email, action, entity, entity_id, detail)
  values (auth.uid(), coalesce(auth.email(), current_user), 'admin.revoke', 'profiles', v_profile.id::text,
          jsonb_build_object('email', v_email));

  return format('Administrator role removed from %s.', v_email);
end;
$$;

-- Executable only by the service role (server-side) or the database owner.
revoke all on function public.grant_admin_role(text) from public;
revoke all on function public.grant_admin_role(text) from anon, authenticated;
revoke all on function public.revoke_admin_role(text) from public;
revoke all on function public.revoke_admin_role(text) from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.grant_admin_role(text) to service_role';
    execute 'grant execute on function public.revoke_admin_role(text) to service_role';
  end if;
end;
$$;

comment on function public.grant_admin_role(text) is
  'Grants the administrator role to an existing, registered account by email. service_role only; audited.';
