/**
 * Telegram notification test harness.
 *
 * Boots a real PostgreSQL engine (PGlite), applies every migration and the seed,
 * then exercises migration 0008: outbox, masking, triggers, rate limits, RLS,
 * grants and retention with simulated anon/authenticated/service_role sessions.
 *
 *   npm run test:telegram
 *
 * Nothing here touches a live Supabase project, Telegram or the network.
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

async function expectFailure(name, sql) {
  try {
    await exec(sql);
    check(name, false, '(no error raised)');
    return null;
  } catch (error) {
    check(name, true);
    return error;
  }
}

const STUDENT = '11111111-1111-1111-1111-111111111111';
const ADMIN = '22222222-2222-2222-2222-222222222222';
const NEWCOMER = '44444444-4444-4444-4444-444444444444';
const DETAILS = '55555555-5555-5555-5555-555555555555';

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
  console.log('seed ok\n');

  // ---------------------------------------------------------------- structure
  const tables = await q(`
    select table_name, relrowsecurity, relforcerowsecurity
    from pg_class c
    join information_schema.tables t on t.table_name = c.relname
    where t.table_schema = 'public' and t.table_name in ('telegram_events','notification_settings')
  `);
  check('telegram_events and notification_settings exist', tables.length === 2);
  check('RLS enabled and forced on both', tables.every((t) => t.relrowsecurity && t.relforcerowsecurity));

  const settings = await q('select * from public.notification_settings');
  check('exactly one settings row', settings.length === 1);
  check('notifications are off by default', settings[0].enabled === false);
  check('sends are off until an administrator opts in', settings[0].functions_base_url === null);
  check('dispatch secret is generated (64 hex characters)', /^[0-9a-f]{64}$/.test(settings[0].dispatch_secret));

  await expectFailure(
    'only one settings row is possible',
    `insert into public.notification_settings (id) values (false);`,
  );
  await expectFailure(
    'unknown event types are rejected',
    `insert into public.telegram_events (event_type, dedupe_key) values ('bogus','abcdefghij');`,
  );
  await expectFailure(
    'unknown statuses are rejected',
    `insert into public.telegram_events (event_type, dedupe_key, status) values ('system_test','abcdefghij','sending');`,
  );

  const triggers = await q(`
    select tgname from pg_trigger where not tgisinternal
  `);
  const triggerNames = triggers.map((row) => row.tgname);
  check('sign-up trigger installed', triggerNames.includes('on_auth_user_signup_notify'));
  check('sign-in trigger installed', triggerNames.includes('on_auth_user_login_notify'));
  check('dispatch trigger installed', triggerNames.includes('telegram_events_dispatch'));

  // ---------------------------------------------------------------- privileges
  check('authenticated may read the outbox', (await q(
    `select has_table_privilege('authenticated','public.telegram_events','select') as allowed`,
  ))[0].allowed === true);
  check('authenticated may not insert into the outbox', (await q(
    `select has_table_privilege('authenticated','public.telegram_events','insert') as allowed`,
  ))[0].allowed === false);
  check('authenticated may not update the outbox', (await q(
    `select has_table_privilege('authenticated','public.telegram_events','update') as allowed`,
  ))[0].allowed === false);
  check('authenticated may not delete from the outbox', (await q(
    `select has_table_privilege('authenticated','public.telegram_events','delete') as allowed`,
  ))[0].allowed === false);
  check('anon may not read the outbox', (await q(
    `select has_table_privilege('anon','public.telegram_events','select') as allowed`,
  ))[0].allowed === false);

  check('no client role may read notification_settings', (await q(`
    select count(*)::int as n from (
      select 1 where has_table_privilege('authenticated','public.notification_settings','select')
      union all
      select 1 where has_table_privilege('anon','public.notification_settings','select')
    ) as grants
  `))[0].n === 0);
  check('the dispatch secret is not a readable column', (await q(
    `select has_column_privilege('authenticated','public.notification_settings','dispatch_secret','select') as allowed`,
  ))[0].allowed === false);

  for (const fn of [
    'record_failed_login(text, text, text)',
    'claim_telegram_event(uuid)',
    'enqueue_telegram_test()',
    'enqueue_telegram_event(text, text, jsonb)',
  ]) {
    check(`${fn} is not executable by authenticated`, (await q(
      `select has_function_privilege('authenticated','public.${fn}','execute') as allowed`,
    ))[0].allowed === false);
    check(`${fn} is not executable by anon`, (await q(
      `select has_function_privilege('anon','public.${fn}','execute') as allowed`,
    ))[0].allowed === false);
  }
  check('the service role may record failed logins', (await q(
    `select has_function_privilege('service_role','public.record_failed_login(text, text, text)','execute') as allowed`,
  ))[0].allowed === true);

  // ------------------------------------------------------------------ masking
  const masked = await q(`
    select public.mask_email('Hari.Ratan@Gmail.com') as long_local,
           public.mask_email('a@lpu.in') as short_local,
           public.mask_email('not-an-email') as invalid
  `);
  check('masks all but two characters of the local part', masked[0].long_local === 'ha•••@gmail.com', masked[0].long_local);
  check('masks a one-character local part down to one', masked[0].short_local === 'a•••@lpu.in', masked[0].short_local);
  check('rejects a non-address', masked[0].invalid === null);

  // -------------------------------------------------------------- disabled mode
  await exec(`insert into auth.users (id, email, raw_user_meta_data) values
    ('${STUDENT}', 'student@test.in', '{"full_name":"Test Student"}');`);
  check('no event is queued while notifications are off', (await q(
    `select count(*)::int as n from public.telegram_events`,
  ))[0].n === 0);

  await exec(`
    insert into public.telegram_events (event_type, dedupe_key, payload)
    values ('system_test', 'disabled-check-0001', '{}'::jsonb);
  `);
  const skipped = await q(`select status, last_error from public.telegram_events where dedupe_key = 'disabled-check-0001'`);
  check('a queued row is skipped while notifications are off', skipped[0].status === 'skipped');
  check('the reason is recorded', skipped[0].last_error === 'notifications disabled');
  await exec(`delete from public.telegram_events`);

  // -------------------------------------------------------- enabled, no pg_net
  await exec(`
    update public.notification_settings
       set enabled = true,
           functions_base_url = 'https://example.supabase.co/functions/v1';
  `);

  await exec(`insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
    values ('${NEWCOMER}', 'newcomer@lpu.in', '{"full_name":"New Comer"}', null);`);

  const signupEvents = await q(`
    select event_type, status, last_error, payload from public.telegram_events
    where event_type = 'student_registered'
  `);
  check('a registration queues exactly one event', signupEvents.length === 1);
  check('the registration event is pending', signupEvents[0].status === 'pending');
  check('a missing pg_net is reported, not fatal', signupEvents[0].last_error === 'pg_net is not installed');
  check('the payload masks the email', signupEvents[0].payload.email === 'ne•••@lpu.in', JSON.stringify(signupEvents[0].payload));
  check('the payload records the confirmation state', signupEvents[0].payload.confirmed === false);
  check('the payload carries no password or token', !/password|token|secret/i.test(JSON.stringify(signupEvents[0].payload)));
  check('no full email address is stored', !JSON.stringify(signupEvents[0].payload).includes('newcomer@lpu.in'));

  await exec(`update auth.users set last_sign_in_at = '2026-11-22T18:30:00Z' where id = '${STUDENT}';`);
  const loginEvents = await q(`select payload from public.telegram_events where event_type = 'student_login'`);
  check('a sign-in queues one event', loginEvents.length === 1);
  check('the sign-in payload masks the email', loginEvents[0].payload.email === 'st•••@test.in');

  await exec(`update auth.users set last_sign_in_at = '2026-11-22T18:30:00Z' where id = '${STUDENT}';`);
  check('re-saving the same timestamp does not duplicate', (await q(
    `select count(*)::int as n from public.telegram_events where event_type = 'student_login'`,
  ))[0].n === 1);

  await exec(`update auth.users set last_sign_in_at = '2026-11-22T19:05:00Z' where id = '${STUDENT}';`);
  check('a later sign-in queues a new event', (await q(
    `select count(*)::int as n from public.telegram_events where event_type = 'student_login'`,
  ))[0].n === 2);

  check('sign-up was never blocked by notification work', (await q(
    `select count(*)::int as n from public.profiles where id = '${NEWCOMER}'`,
  ))[0].n === 1);

  // ------------------------------------------------------------- failed logins
  const first = (await q(`select public.record_failed_login('hari@lpu.in', repeat('a1b2c3d4', 4), 'Chrome') as result`))[0].result;
  check('a reported failed sign-in is recorded', first.recorded === true && typeof first.event_id === 'string');

  const failedRows = await q(`
    select payload, status, last_error from public.telegram_events where event_type = 'failed_login'
  `);
  check('the failed attempt is stored', failedRows.length === 1);
  check('the payload is flagged unverified', failedRows[0].payload.verified === false);
  check('the payload masks the email', failedRows[0].payload.email === 'ha•••@lpu.in');
  check('the client IP is a truncated hash', failedRows[0].payload.ip_hash === 'a1b2c3d4a1b2c3d4');
  check('the client family is kept, nothing more', failedRows[0].payload.client === 'Chrome');
  check('the raw IP never reaches the table', !JSON.stringify(failedRows[0].payload).includes('a1b2c3d4'.repeat(4)));

  const duplicate = (await q(`select public.record_failed_login('hari@lpu.in', repeat('a1b2c3d4', 4), 'Chrome') as result`))[0].result;
  check('the same attempt within a minute is deduped', duplicate.recorded === false && duplicate.reason === 'duplicate');

  const third = (await q(`select public.record_failed_login('hari@lpu.in', repeat('a1b2c3d4', 4), 'Chrome') as result`))[0].result;
  const fourth = (await q(`select public.record_failed_login('hari@lpu.in', repeat('a1b2c3d4', 4), 'Chrome') as result`))[0].result;
  check('the attempt budget is consumed even for duplicates', third.reason === 'duplicate');
  check('the per-address rate limit stops the flood', fourth.recorded === false && fourth.reason === 'rate_limited');

  await exec(`delete from public.rate_limit_events;`);

  const unknownAccount = (await q(`select public.record_failed_login('ghost@nowhere.test', repeat('ff', 16), 'Firefox') as result`))[0].result;
  check('attempts for unknown addresses are recorded too (no account enumeration)', unknownAccount.recorded === true);

  const badEmail = (await q(`select public.record_failed_login('not-an-email', null, null) as result`))[0].result;
  check('a malformed address is ignored', badEmail.recorded === false && badEmail.reason === 'invalid');

  const badIp = (await q(`select public.record_failed_login('someone@lpu.in', 'not-a-hash', null) as result`))[0].result;
  check('a malformed client hash is ignored', badIp.recorded === false && badIp.reason === 'invalid');

  await exec(`delete from public.rate_limit_events; delete from public.telegram_events where event_type = 'failed_login';`);
  let clientLimited = false;
  for (let index = 0; index < 14; index += 1) {
    const result = (await q(
      `select public.record_failed_login($1, repeat('abcd1234', 4), 'Chrome') as result`,
      [`student${index}@lpu.in`],
    ))[0].result;
    if (result.reason === 'rate_limited') {
      clientLimited = true;
      break;
    }
  }
  check('one client cannot flood the channel', clientLimited);

  await exec(`delete from public.rate_limit_events;
    update public.notification_settings set notify_failed_logins = false;
    delete from public.telegram_events where event_type = 'failed_login';`);
  const muted = (await q(`select public.record_failed_login('hari@lpu.in', null, 'Chrome') as result`))[0].result;
  check('the failed-login switch silences the channel', muted.recorded === false && muted.reason === 'disabled');
  await exec(`update public.notification_settings set notify_failed_logins = true;`);

  // ------------------------------------------------------------------- reading
  await exec(`select public.grant_admin_role('student@test.in');`);

  await exec(`set role authenticated; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);
  check('an administrator reads the outbox', (await q('select count(*)::int as n from public.telegram_events'))[0].n > 0);
  await expectFailure('an administrator still cannot write it', `update public.telegram_events set status='sent';`);

  await exec(`set request.jwt.claim.sub='${NEWCOMER}'; set request.jwt.claim.email='newcomer@lpu.in';`);
  check('a student reads no notification rows', (await q('select count(*)::int as n from public.telegram_events'))[0].n === 0);
  await expectFailure('a student cannot read the settings', `select * from public.notification_settings;`);

  await exec(`reset role; set role anon; set request.jwt.claim.sub='';`);
  await expectFailure('anon cannot read the outbox at all', `select count(*) from public.telegram_events;`);
  await expectFailure('anon cannot read the settings', `select * from public.notification_settings;`);
  await exec(`reset role; set request.jwt.claim.sub='';`);

  // ------------------------------------------------------------ claim/retention
  await exec(`delete from public.telegram_events;`);
  const queuedId = (await q(`
    with row as (
      select public.enqueue_telegram_event('system_test', 'claim-check-000001', '{}'::jsonb) as id
    ) select id from row
  `))[0].id;
  check('the queue accepts a test event', typeof queuedId === 'string');

  const claim1 = await q(`select id, attempts, status from public.claim_telegram_event($1)`, [queuedId]);
  check('the first claim takes the row', claim1.length === 1 && claim1[0].attempts === 1);
  const claim2 = await q(`select attempts from public.claim_telegram_event($1)`, [queuedId]);
  check('the second claim increments the counter', claim2.length === 1 && claim2[0].attempts === 2);
  const claim3 = await q(`select attempts from public.claim_telegram_event($1)`, [queuedId]);
  check('the third claim is still allowed', claim3.length === 1 && claim3[0].attempts === 3);
  const claim4 = await q(`select id from public.claim_telegram_event($1)`, [queuedId]);
  check('attempts stop at three', claim4.length === 0);

  await exec(`update public.telegram_events set status='sent', attempts = 0 where id = '${queuedId}';`);
  check('a sent row is never claimed again', (await q(
    `select id from public.claim_telegram_event($1)`, [queuedId],
  )).length === 0);

  await exec(`delete from public.telegram_events;
    insert into public.telegram_events (event_type, dedupe_key, payload, created_at)
    values ('system_test','old-row-000000001','{}'::jsonb, now() - interval '91 days');`);
  check('rows older than 90 days are pruned on the next event', (await q(
    `select count(*)::int as n from public.telegram_events`,
  ))[0].n === 0);

  const retried = (await q(`select public.retry_telegram_dispatch() as n`))[0].n;
  check('the recovery function reports what it attempted', Number(retried) >= 0);
  await expectFailure(
    'a student cannot re-dispatch the outbox',
    `set role authenticated; set request.jwt.claim.sub='${NEWCOMER}'; select public.retry_telegram_dispatch();`,
  );
  await exec(`reset role; set request.jwt.claim.sub='';`);

  const testId = (await q(`select public.enqueue_telegram_test() as id`))[0].id;
  check('the deployment check queues a system test', typeof testId === 'string');
  check('the deployment check is a system_test event', (await q(
    `select event_type from public.telegram_events where id = $1`, [testId],
  ))[0].event_type === 'system_test');

  const dedupeA = (await q(`
    with row as (select public.enqueue_telegram_event('system_test','dedupe-check-0001','{}'::jsonb) as id)
    select id from row
  `))[0].id;
  const dedupeB = (await q(`
    with row as (select public.enqueue_telegram_event('system_test','dedupe-check-0001','{}'::jsonb) as id)
    select id from row
  `))[0].id;
  check('a repeated dedupe key is ignored', typeof dedupeA === 'string' && dedupeB === null);

  // ------------------------------------------------- 0009: opt-in details
  check('personal details are off by default', (await q(
    `select include_pii from public.notification_settings`,
  ))[0].include_pii === false);

  await exec(`update public.notification_settings set include_pii = true;`);
  await exec(`insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
    ('${DETAILS}', 'details@lpu.in',
     '{"full_name":"Details Student","registration_number":"12509974"}', null);`);

  const detailed = await q(`
    select payload from public.telegram_events
    where event_type = 'student_registered' and payload ->> 'email' = 'details@lpu.in'
  `);
  check('with details on, the full address is queued', detailed.length === 1);
  check('with details on, the name is queued', detailed[0].payload.name === 'Details Student');
  check('with details on, the registration number is queued', detailed[0].payload.registration_number === '12509974');
  check('the payload is flagged as unmasked', detailed[0].payload.masked === false);

  await exec(`update auth.users set last_sign_in_at = '2026-11-23T15:00:00Z' where id = '${DETAILS}';`);
  const detailedLogin = await q(`
    select payload from public.telegram_events
    where event_type = 'student_login' and payload ->> 'email' = 'details@lpu.in'
  `);
  check('the sign-in alert also carries the name', detailedLogin[0]?.payload.name === 'Details Student');

  await exec(`delete from public.rate_limit_events;`);
  await q(`select public.record_failed_login('details@lpu.in', null, 'Chrome')`);
  const detailedFailure = await q(`
    select payload from public.telegram_events
    where event_type = 'failed_login' and payload ->> 'email' = 'details@lpu.in'
  `);
  check('the failed-attempt alert carries the full address', detailedFailure[0]?.payload.email === 'details@lpu.in');
  check('the failed attempt stays labelled unverified', detailedFailure[0]?.payload.verified === false);
  check('no name is looked up for a failed attempt', detailedFailure[0]?.payload.name === undefined
    || detailedFailure[0]?.payload.name === null);

  await exec(`update public.notification_settings set include_pii = false;`);
  check('details can be switched off again', (await q(
    `select include_pii from public.notification_settings`,
  ))[0].include_pii === false);

  console.log(failures === 0 ? `\nALL ${passes} TELEGRAM CHECKS PASSED` : `\n${failures} TELEGRAM CHECK(S) FAILED (${passes} passed)`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error('FATAL', error);
  process.exit(1);
}
