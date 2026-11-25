-- =============================================================================
-- ParkEase P07 — 0012 student survey and problem reports
--
-- The redesigned Feedback page asks two different things:
--
--   Give Feedback      five fixed-choice answers + optional suggestions
--   Raise a Problem    category, severity, description, contact permission
--
-- Neither fits the existing public.feedback table (free-text subject + message,
-- a category enum and a review status). Reusing it would mean storing five
-- ratings inside one text column and would break the existing administrator
-- queue, so two small dedicated tables are added instead:
--
--   public.feedback_surveys   one row per survey submission
--   public.problem_reports    one row per problem report
--
-- Both are written only through SECURITY DEFINER functions, read by their owner
-- (and by administrators), and carry the Google Sheets synchronisation outcome so
-- a failed secondary copy can be investigated without affecting the submission.
--
-- Idempotency: each form generates a submission_key once. A retried request
-- (double click, empty response, network retry) hits the unique index and returns
-- the existing row with created = false, so neither Supabase nor Google Sheets
-- receives a duplicate.
--
-- Requires: 0001–0011. Adds tables only; public.feedback is untouched.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.feedback_surveys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  submission_key uuid not null,
  overall_experience text not null check (overall_experience in (
    'Excellent', 'Good', 'Average', 'Poor', 'Very Poor'
  )),
  ease_of_use text not null check (ease_of_use in (
    'Very Easy', 'Easy', 'Neutral', 'Difficult', 'Very Difficult'
  )),
  ui_design text not null check (ui_design in (
    'Excellent and attractive', 'Good and user-friendly', 'Average', 'Needs improvement', 'Poor'
  )),
  feature_usefulness text not null check (feature_usefulness in (
    'Extremely Useful', 'Very Useful', 'Moderately Useful', 'Slightly Useful', 'Not Useful'
  )),
  recommend_parkease text not null check (recommend_parkease in (
    'Definitely Yes', 'Probably Yes', 'Not Sure', 'Probably Not', 'Definitely Not'
  )),
  suggestions text check (suggestions is null or char_length(suggestions) <= 1000),
  status text not null default 'New' check (status in ('New', 'Reviewed', 'Resolved')),
  sheets_sync_status text not null default 'pending'
    check (sheets_sync_status in ('pending', 'synced', 'failed', 'skipped')),
  sheets_synced_at timestamptz,
  sheets_sync_error text check (sheets_sync_error is null or char_length(sheets_sync_error) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.feedback_surveys is
  'Answers to the student feedback survey. Written only through submit_feedback_survey().';

create unique index if not exists feedback_surveys_submission_key
  on public.feedback_surveys (user_id, submission_key);
create index if not exists feedback_surveys_created_idx
  on public.feedback_surveys (created_at desc);
create index if not exists feedback_surveys_sync_idx
  on public.feedback_surveys (sheets_sync_status, created_at desc);

create table if not exists public.problem_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  submission_key uuid not null,
  problem_category text not null check (problem_category in (
    'App Bug',
    'Login/Registration Issue',
    'Navigation/Map Issue',
    'Booking Interface Issue — Demo',
    'Display/UI Issue',
    'Other'
  )),
  severity text not null check (severity in ('Low', 'Medium', 'High')),
  problem_description text not null
    check (char_length(btrim(problem_description)) between 10 and 1500),
  contact_permission boolean not null default false,
  status text not null default 'New'
    check (status in ('New', 'In Progress', 'Resolved', 'Closed')),
  sheets_sync_status text not null default 'pending'
    check (sheets_sync_status in ('pending', 'synced', 'failed', 'skipped')),
  sheets_synced_at timestamptz,
  sheets_sync_error text check (sheets_sync_error is null or char_length(sheets_sync_error) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.problem_reports is
  'Problem reports raised from the Feedback page. Written only through submit_problem_report().';

create unique index if not exists problem_reports_submission_key
  on public.problem_reports (user_id, submission_key);
create index if not exists problem_reports_created_idx
  on public.problem_reports (created_at desc);
create index if not exists problem_reports_status_idx
  on public.problem_reports (status, created_at desc);
create index if not exists problem_reports_sync_idx
  on public.problem_reports (sheets_sync_status, created_at desc);

drop trigger if exists feedback_surveys_set_updated_at on public.feedback_surveys;
create trigger feedback_surveys_set_updated_at
  before update on public.feedback_surveys
  for each row execute function public.set_updated_at();

drop trigger if exists problem_reports_set_updated_at on public.problem_reports;
create trigger problem_reports_set_updated_at
  before update on public.problem_reports
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: the owner and administrators may read; nobody writes
-- directly. Every insert goes through the functions below.
-- ---------------------------------------------------------------------------
alter table public.feedback_surveys enable row level security;
alter table public.feedback_surveys force row level security;
alter table public.problem_reports enable row level security;
alter table public.problem_reports force row level security;

revoke all on public.feedback_surveys from anon, authenticated;
revoke all on public.problem_reports from anon, authenticated;

grant select on public.feedback_surveys to authenticated;
grant select on public.problem_reports to authenticated;

drop policy if exists "feedback surveys: own or admin read" on public.feedback_surveys;
create policy "feedback surveys: own or admin read"
  on public.feedback_surveys for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "problem reports: own or admin read" on public.problem_reports;
create policy "problem reports: own or admin read"
  on public.problem_reports for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Submit the feedback survey.
--
--   p_payload        the six answers (camelCase, exactly as the Edge Function
--                    payload uses them); unknown keys are rejected
--   p_submission_key generated once by the form; a repeat returns the first row
--
-- Returns { id, created, createdAt, status, sheetsSyncStatus }.
-- ---------------------------------------------------------------------------
create or replace function public.submit_feedback_survey(
  p_payload jsonb,
  p_submission_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.feedback_surveys;
  v_created boolean := false;
  v_unknown text;
  v_suggestions text;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Please check the information you entered.' using errcode = '22023';
  end if;

  if p_submission_key is null then
    raise exception 'Please reload the page and try again.' using errcode = '22023';
  end if;

  select string_agg(key, ', ') into v_unknown
  from jsonb_object_keys(p_payload) as key
  where key not in (
    'overallExperience', 'easeOfUse', 'uiDesign', 'featureUsefulness',
    'recommendParkEase', 'suggestions'
  );

  if v_unknown is not null then
    raise exception 'Unexpected field in the request: %', v_unknown using errcode = '22023';
  end if;

  if coalesce(p_payload ->> 'overallExperience', '') not in
     ('Excellent', 'Good', 'Average', 'Poor', 'Very Poor') then
    raise exception 'Choose how your overall ParkEase experience has been.' using errcode = '22023';
  end if;

  if coalesce(p_payload ->> 'easeOfUse', '') not in
     ('Very Easy', 'Easy', 'Neutral', 'Difficult', 'Very Difficult') then
    raise exception 'Choose how easy ParkEase is to use.' using errcode = '22023';
  end if;

  if coalesce(p_payload ->> 'uiDesign', '') not in
     ('Excellent and attractive', 'Good and user-friendly', 'Average', 'Needs improvement', 'Poor') then
    raise exception 'Choose how the ParkEase design works for you.' using errcode = '22023';
  end if;

  if coalesce(p_payload ->> 'featureUsefulness', '') not in
     ('Extremely Useful', 'Very Useful', 'Moderately Useful', 'Slightly Useful', 'Not Useful') then
    raise exception 'Choose how useful the ParkEase features are.' using errcode = '22023';
  end if;

  if coalesce(p_payload ->> 'recommendParkEase', '') not in
     ('Definitely Yes', 'Probably Yes', 'Not Sure', 'Probably Not', 'Definitely Not') then
    raise exception 'Choose whether you would recommend ParkEase.' using errcode = '22023';
  end if;

  v_suggestions := nullif(left(btrim(coalesce(p_payload ->> 'suggestions', '')), 1000), '');

  if v_suggestions is not null and char_length(v_suggestions) < 3 then
    v_suggestions := null;
  end if;

  -- Six submissions per ten minutes per account: enough for a real student,
  -- not enough to flood the sheet.
  perform public.consume_rate_limit('feedback_survey', v_uid::text, 6, interval '10 minutes');

  insert into public.feedback_surveys (
    user_id, submission_key,
    overall_experience, ease_of_use, ui_design, feature_usefulness,
    recommend_parkease, suggestions
  )
  values (
    v_uid, p_submission_key,
    p_payload ->> 'overallExperience',
    p_payload ->> 'easeOfUse',
    p_payload ->> 'uiDesign',
    p_payload ->> 'featureUsefulness',
    p_payload ->> 'recommendParkEase',
    v_suggestions
  )
  on conflict (user_id, submission_key) do nothing
  returning * into v_row;

  if v_row.id is null then
    -- A repeat of a request that already succeeded: return the first row.
    select * into v_row
    from public.feedback_surveys
    where user_id = v_uid and submission_key = p_submission_key;
  else
    v_created := true;
    perform public.log_security_event(
      'feedback.survey.submit', 'feedback_surveys', v_row.id::text,
      jsonb_build_object('recommend', v_row.recommend_parkease)
    );
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'created', v_created,
    'createdAt', v_row.created_at,
    'status', v_row.status,
    'sheetsSyncStatus', v_row.sheets_sync_status
  );
end;
$$;

comment on function public.submit_feedback_survey(jsonb, uuid) is
  'Validated insert for the feedback survey. Idempotent on (user, submission_key); returns whether a row was created.';

revoke all on function public.submit_feedback_survey(jsonb, uuid) from public;
grant execute on function public.submit_feedback_survey(jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Raise a problem.
-- ---------------------------------------------------------------------------
create or replace function public.submit_problem_report(
  p_payload jsonb,
  p_submission_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.problem_reports;
  v_created boolean := false;
  v_unknown text;
  v_contact boolean;
  v_description text;
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Please check the information you entered.' using errcode = '22023';
  end if;

  if p_submission_key is null then
    raise exception 'Please reload the page and try again.' using errcode = '22023';
  end if;

  select string_agg(key, ', ') into v_unknown
  from jsonb_object_keys(p_payload) as key
  where key not in ('problemCategory', 'severity', 'problemDescription', 'contactPermission');

  if v_unknown is not null then
    raise exception 'Unexpected field in the request: %', v_unknown using errcode = '22023';
  end if;

  if coalesce(p_payload ->> 'problemCategory', '') not in (
    'App Bug',
    'Login/Registration Issue',
    'Navigation/Map Issue',
    'Booking Interface Issue — Demo',
    'Display/UI Issue',
    'Other'
  ) then
    raise exception 'Choose the problem category.' using errcode = '22023';
  end if;

  if coalesce(p_payload ->> 'severity', '') not in ('Low', 'Medium', 'High') then
    raise exception 'Choose how severe the problem is.' using errcode = '22023';
  end if;

  v_description := btrim(coalesce(p_payload ->> 'problemDescription', ''));

  if char_length(v_description) < 10 then
    raise exception 'Describe the problem in at least 10 characters.' using errcode = '22023';
  end if;

  if char_length(v_description) > 1500 then
    raise exception 'Keep the description under 1500 characters.' using errcode = '22023';
  end if;

  v_contact := case lower(coalesce(p_payload ->> 'contactPermission', ''))
    when 'yes' then true
    when 'no' then false
    else null
  end;

  if v_contact is null then
    raise exception 'Choose whether an administrator may contact you.' using errcode = '22023';
  end if;

  perform public.consume_rate_limit('problem_report', v_uid::text, 6, interval '10 minutes');

  insert into public.problem_reports (
    user_id, submission_key, problem_category, severity,
    problem_description, contact_permission
  )
  values (
    v_uid, p_submission_key,
    p_payload ->> 'problemCategory',
    p_payload ->> 'severity',
    v_description,
    v_contact
  )
  on conflict (user_id, submission_key) do nothing
  returning * into v_row;

  if v_row.id is null then
    select * into v_row
    from public.problem_reports
    where user_id = v_uid and submission_key = p_submission_key;
  else
    v_created := true;
    perform public.log_security_event(
      'problem_report.submit', 'problem_reports', v_row.id::text,
      jsonb_build_object('category', v_row.problem_category, 'severity', v_row.severity)
    );
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'created', v_created,
    'createdAt', v_row.created_at,
    'status', v_row.status,
    'sheetsSyncStatus', v_row.sheets_sync_status
  );
end;
$$;

comment on function public.submit_problem_report(jsonb, uuid) is
  'Validated insert for a problem report. Idempotent on (user, submission_key); returns whether a row was created.';

revoke all on function public.submit_problem_report(jsonb, uuid) from public;
grant execute on function public.submit_problem_report(jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Record the outcome of the Google Sheets copy.
--
-- Only the owner's row can be updated, only with a known status, and only a
-- bounded, non-sensitive message is stored. A Sheets failure never touches the
-- submission itself.
-- ---------------------------------------------------------------------------
create or replace function public.mark_sheet_sync(
  p_kind text,
  p_id uuid,
  p_status text,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_error text := nullif(left(btrim(coalesce(p_error, '')), 200), '');
begin
  if v_uid is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;

  if p_kind is null or p_kind not in ('feedback', 'problem') then
    raise exception 'Choose a valid submission type.' using errcode = '22023';
  end if;

  if p_status is null or p_status not in ('synced', 'failed', 'skipped') then
    raise exception 'Choose a valid sync status.' using errcode = '22023';
  end if;

  if p_kind = 'feedback' then
    update public.feedback_surveys
       set sheets_sync_status = p_status,
           sheets_synced_at = case when p_status = 'synced' then now() else sheets_synced_at end,
           sheets_sync_error = case when p_status = 'failed' then v_error else null end
     where id = p_id and user_id = v_uid;
  else
    update public.problem_reports
       set sheets_sync_status = p_status,
           sheets_synced_at = case when p_status = 'synced' then now() else sheets_synced_at end,
           sheets_sync_error = case when p_status = 'failed' then v_error else null end
     where id = p_id and user_id = v_uid;
  end if;

  if not found then
    raise exception 'That submission could not be found.' using errcode = 'P0002';
  end if;

  return;
end;
$$;

comment on function public.mark_sheet_sync(text, uuid, text, text) is
  'Owner-only: records whether the Google Sheets copy succeeded. Never changes the submission data.';

revoke all on function public.mark_sheet_sync(text, uuid, text, text) from public;
grant execute on function public.mark_sheet_sync(text, uuid, text, text) to authenticated;
