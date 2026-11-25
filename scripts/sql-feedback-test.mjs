/**
 * Feedback survey / problem report test harness (migration 0012).
 *
 * Boots a real PostgreSQL engine (PGlite), applies every migration and the seed,
 * then exercises the two new tables, their RPCs, RLS and the Google Sheets sync
 * bookkeeping with simulated student and administrator sessions.
 *
 *   node scripts/sql-feedback-test.mjs
 *
 * Nothing here touches a live Supabase project or the deployed Edge Function.
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const migrations = path.join(ROOT, 'supabase/migrations');

if (!fs.existsSync(migrations)) {
  console.error('Run this from the project root (supabase/migrations was not found).');
  process.exit(1);
}

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const exec = (sql) => db.exec(sql);

let failures = 0;
let passes = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passes += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${name} ${detail}`);
  }
}

async function expectFailure(name, sql, params = undefined) {
  try {
    await db.query(sql, params);
    check(name, false, '(no error raised)');
  } catch {
    check(name, true);
  }
}

async function expectMessage(name, sql, pattern, params = undefined) {
  try {
    await db.query(sql, params);
    check(name, false, '(no error raised)');
  } catch (error) {
    const message = String(error.message || '');
    check(name, pattern.test(message), message);
  }
}

const STUDENT = '11111111-1111-1111-1111-111111111111';
const OTHER = '33333333-3333-3333-3333-333333333333';
const ADMIN = '22222222-2222-2222-2222-222222222222';

const asStudent = `set role authenticated; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`;
const asOther = `set role authenticated; set request.jwt.claim.sub='${OTHER}'; set request.jwt.claim.email='other@test.in';`;
const asAdmin = `set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`;

const surveyPayload = {
  overallExperience: 'Excellent',
  easeOfUse: 'Very Easy',
  uiDesign: 'Excellent and attractive',
  featureUsefulness: 'Extremely Useful',
  recommendParkEase: 'Definitely Yes',
  suggestions: '  Add a saved-slots list.  ',
};

const problemPayload = {
  problemCategory: 'Booking Interface Issue — Demo',
  severity: 'High',
  problemDescription: 'The slot board stayed empty after a refresh.',
  contactPermission: 'Yes',
};

try {
  await exec(`
    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key,
      email text unique,
      raw_user_meta_data jsonb default '{}'::jsonb,
      created_at timestamptz default now(),
      email_confirmed_at timestamptz,
      last_sign_in_at timestamptz
    );
    create or replace function auth.uid() returns uuid
    language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    create or replace function auth.email() returns text
    language sql stable as $$
      select nullif(current_setting('request.jwt.claim.email', true), '');
    $$;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    grant usage on schema public to anon, authenticated, service_role;
    grant usage on schema auth to anon, authenticated, service_role;
  `);

  for (const file of fs.readdirSync(migrations).sort()) {
    try {
      await exec(fs.readFileSync(path.join(migrations, file), 'utf8'));
    } catch (error) {
      console.log(`migration FAILED: ${file}`);
      console.log(error.message);
      process.exit(1);
    }
  }
  console.log('migrations ok');

  await exec(fs.readFileSync(path.join(ROOT, 'supabase/seed.sql'), 'utf8'));
  await exec(`
    insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
      ('${STUDENT}', 'student@test.in', '{"full_name":"Test Student"}', now()),
      ('${OTHER}', 'other@test.in', '{"full_name":"Other Student"}', now()),
      ('${ADMIN}', 'admin@test.in', '{"full_name":"Test Admin"}', now());
  `);
  await exec(`select public.grant_admin_role('admin@test.in');`);

  // ---------------------------------------------------------------- structure
  const tables = await q(`
    select c.relname, c.relrowsecurity, c.relforcerowsecurity
    from pg_class c
    where c.relname in ('feedback_surveys','problem_reports')
    order by c.relname
  `);
  check('both feedback tables exist', tables.length === 2, `got ${tables.length}`);
  check('row level security is on and forced', tables.every((t) => t.relrowsecurity && t.relforcerowsecurity));

  const privileges = await q(`
    select
      has_table_privilege('authenticated', 'public.feedback_surveys', 'select') as fs_select,
      has_table_privilege('authenticated', 'public.feedback_surveys', 'insert') as fs_insert,
      has_table_privilege('authenticated', 'public.problem_reports', 'select') as pr_select,
      has_table_privilege('authenticated', 'public.problem_reports', 'update') as pr_update,
      has_table_privilege('anon', 'public.feedback_surveys', 'select') as anon_select
  `);
  check('clients may read their submissions', privileges[0].fs_select && privileges[0].pr_select);
  check('clients cannot insert directly', privileges[0].fs_insert === false);
  check('clients cannot update directly', privileges[0].pr_update === false);
  check('anon has no access', privileges[0].anon_select === false);

  // ------------------------------------------------------------------- survey
  await exec(`reset role; delete from public.rate_limit_events;`);
  await exec(asStudent);
  const first = (await q(
    `select public.submit_feedback_survey($1::jsonb, $2::uuid) as result`,
    [JSON.stringify(surveyPayload), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
  ))[0].result;

  check('a student can submit the survey', first.created === true);
  check('the survey is stored under the signed-in account', (await q(
    `select count(*)::int as n from public.feedback_surveys where user_id = auth.uid()`,
  ))[0].n === 1);
  const stored = (await q(
    `select overall_experience, recommend_parkease, suggestions, status, sheets_sync_status
     from public.feedback_surveys`,
  ))[0];
  check('the answers are stored as chosen', stored.overall_experience === 'Excellent' && stored.recommend_parkease === 'Definitely Yes');
  check('the suggestion is trimmed', stored.suggestions === 'Add a saved-slots list.');
  check('the survey starts with the New status', stored.status === 'New');
  check('the Sheets copy starts as pending', stored.sheets_sync_status === 'pending');

  const repeat = (await q(
    `select public.submit_feedback_survey($1::jsonb, $2::uuid) as result`,
    [JSON.stringify(surveyPayload), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
  ))[0].result;
  check('the same submission key returns the first row', repeat.id === first.id);
  check('the same submission key is not a new submission', repeat.created === false);
  check('a retried survey never duplicates the row',
    (await q(`select count(*)::int as n from public.feedback_surveys`))[0].n === 1);

  const second = (await q(
    `select public.submit_feedback_survey($1::jsonb, $2::uuid) as result`,
    [JSON.stringify({ ...surveyPayload, overallExperience: 'Good' }), 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'],
  ))[0].result;
  check('a new form attempt creates a new row', second.created === true);

  await expectMessage('an invalid answer is refused',
    `select public.submit_feedback_survey('{"overallExperience":"Great"}'::jsonb, gen_random_uuid());`,
    /overall ParkEase experience/i);
  await expectMessage('an unknown payload field is refused',
    `select public.submit_feedback_survey($1::jsonb, gen_random_uuid());`,
    /Unexpected field/i,
    [JSON.stringify({ ...surveyPayload, userId: STUDENT })]);

  // ------------------------------------------------------------------ problem
  await exec(`reset role; delete from public.rate_limit_events;`);
  await exec(asStudent);
  const problem = (await q(
    `select public.submit_problem_report($1::jsonb, $2::uuid) as result`,
    [JSON.stringify(problemPayload), 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'],
  ))[0].result;
  check('a student can raise a problem', problem.created === true);
  check('the problem starts with the New status', problem.status === 'New');

  const storedProblem = (await q(
    `select problem_category, severity, contact_permission, problem_description
     from public.problem_reports`,
  ))[0];
  check('the category keeps its exact label', storedProblem.problem_category === 'Booking Interface Issue — Demo');
  check('contact permission is stored as a boolean', storedProblem.contact_permission === true);
  check('the description is stored trimmed',
    storedProblem.problem_description === 'The slot board stayed empty after a refresh.');

  const problemRepeat = (await q(
    `select public.submit_problem_report($1::jsonb, $2::uuid) as result`,
    [JSON.stringify(problemPayload), 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'],
  ))[0].result;
  check('a retried problem report is not duplicated',
    problemRepeat.created === false);
  check('one row per problem submission',
    (await q(`select count(*)::int as n from public.problem_reports`))[0].n === 1);

  await expectMessage('an invalid category is refused',
    `select public.submit_problem_report($1::jsonb, gen_random_uuid());`,
    /problem category/i,
    [JSON.stringify({ ...problemPayload, problemCategory: 'Everything' })]);
  await expectMessage('an invalid severity is refused',
    `select public.submit_problem_report($1::jsonb, gen_random_uuid());`,
    /severe/i,
    [JSON.stringify({ ...problemPayload, severity: 'Urgent' })]);
  await expectMessage('a too-short description is refused',
    `select public.submit_problem_report($1::jsonb, gen_random_uuid());`,
    /at least 10/i,
    [JSON.stringify({ ...problemPayload, problemDescription: 'broken' })]);
  await expectMessage('contact permission must be answered',
    `select public.submit_problem_report($1::jsonb, gen_random_uuid());`,
    /contact you/i,
    [JSON.stringify({ ...problemPayload, contactPermission: 'Maybe' })]);

  // ---------------------------------------------------------------- rate limit
  await exec(`reset role; delete from public.rate_limit_events;`);
  await exec(asStudent);
  let limited = false;
  for (let index = 0; index < 8; index += 1) {
    try {
      await q(
        `select public.submit_feedback_survey($1::jsonb, gen_random_uuid())`,
        [JSON.stringify(surveyPayload)],
      );
    } catch (error) {
      if (/Too many requests/.test(String(error.message))) {
        limited = true;
        break;
      }
    }
  }
  check('survey submissions are rate limited server-side', limited);

  // ---------------------------------------------------------------------- RLS
  await exec(`reset role; delete from public.rate_limit_events;`);
  await exec(asOther);
  check('another student cannot read my survey', (await q(
    `select count(*)::int as n from public.feedback_surveys`,
  ))[0].n === 0);
  check('another student cannot read my problem report', (await q(
    `select count(*)::int as n from public.problem_reports`,
  ))[0].n === 0);

  await exec(asAdmin);
  check('an administrator can read every survey', (await q(
    `select count(*)::int as n from public.feedback_surveys`,
  ))[0].n >= 1);
  check('an administrator can read every problem report', (await q(
    `select count(*)::int as n from public.problem_reports`,
  ))[0].n >= 1);

  // ------------------------------------------------------------ sync recording
  await exec(asStudent);
  await q(`select public.mark_sheet_sync('feedback', $1::uuid, 'synced')`, [first.id]);
  check('the owner can record a successful Sheets copy',
    (await q(`select sheets_sync_status from public.feedback_surveys where id = $1::uuid`, [first.id]))[0]
      .sheets_sync_status === 'synced');

  await q(`select public.mark_sheet_sync('problem', $1::uuid, 'failed', 'not confirmed')`, [problem.id]);
  const failed = (await q(
    `select sheets_sync_status, sheets_sync_error from public.problem_reports where id = $1::uuid`,
    [problem.id],
  ))[0];
  check('a failed copy is recorded without touching the data',
    failed.sheets_sync_status === 'failed' && failed.sheets_sync_error === 'not confirmed');
  check('the submission itself is still there', (await q(
    `select count(*)::int as n from public.problem_reports where id = $1::uuid`, [problem.id],
  ))[0].n === 1);

  await expectMessage('an unknown sync status is refused',
    `select public.mark_sheet_sync('feedback', '${first.id}', 'maybe');`, /valid sync status/i);

  await exec(asOther);
  await expectMessage("another student cannot mark my submission",
    `select public.mark_sheet_sync('feedback', '${first.id}', 'synced');`, /could not be found/i);

  // --------------------------------------------------------------- privileges
  await exec(`reset role; set role anon;`);
  await expectFailure('anon cannot execute the survey function',
    `select public.submit_feedback_survey('{}'::jsonb, gen_random_uuid());`);

  console.log(failures === 0 ? `\nALL ${passes} FEEDBACK CHECKS PASSED` : `\n${failures} FEEDBACK CHECK(S) FAILED (${passes} passed)`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error('FATAL', error);
  process.exit(1);
}
