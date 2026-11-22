-- =============================================================================
-- ParkEase P07 — 0005 administrator bootstrap
--
-- There is deliberately no in-app way to become an administrator. A role is
-- granted once, by the project owner, in the Supabase SQL editor (or with the
-- service_role key from a trusted machine). Everything after that is auditable
-- in the profiles table.
-- =============================================================================

-- 1. Register the administrator account in the app first (or add the user in
--    Supabase > Authentication > Users). The signup trigger creates a profile
--    with role = 'student'.
--
-- 2. Replace the email below with the administrator's university address and
--    run this statement in the SQL editor.

-- update public.profiles
-- set role = 'admin'
-- where email = 'admin@lpu.co.in';

-- 3. Verify:

-- select id, email, full_name, role from public.profiles order by created_at;

-- 4. To remove administrator rights again:

-- update public.profiles
-- set role = 'student'
-- where email = 'admin@lpu.co.in';

-- Notes
-- -----
-- * Never expose the service_role key to the browser. This statement is meant
--   for the Supabase dashboard or a trusted server.
-- * A signed-in administrator cannot change roles through the app: the column
--   grant on public.profiles does not include role, and the trigger
--   prevent_role_escalation blocks it.
-- * Keep at least one administrator account. Without one, parking status can
--   only be maintained from the SQL editor.
