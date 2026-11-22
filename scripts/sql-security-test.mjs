/**
 * Server-side security test harness.
 *
 * Boots a real PostgreSQL engine (PGlite, PostgreSQL in WebAssembly), applies
 * every migration and the seed, then exercises the policies, constraints,
 * validated RPCs, rate limiting and audit trail with simulated
 * anon/authenticated/service_role sessions.
 *
 *   npm run test:sql
 *
 * Nothing here touches a live Supabase project.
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
  } catch (error) {
    check(name, true);
    return error;
  }
  return null;
}

const STUDENT = '11111111-1111-1111-1111-111111111111';
const OTHER = '33333333-3333-3333-3333-333333333333';
const ADMIN = '22222222-2222-2222-2222-222222222222';

try {
  await exec(`
    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key,
      email text unique,
      raw_user_meta_data jsonb default '{}'::jsonb,
      created_at timestamptz default now()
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
      console.log(`migration ok: ${file}`);
    } catch (error) {
      console.log(`migration FAILED: ${file}`);
      console.log(error.message);
      process.exit(1);
    }
  }

  await exec(fs.readFileSync(path.join(ROOT, 'supabase/seed.sql'), 'utf8'));
  console.log('seed ok\n');

  // ---------------------------------------------------------------- structure
  const seedCounts = await q(`
    select (select count(*) from public.parking_locations) as locations,
           (select count(*) from public.buildings) as buildings,
           (select count(*) from public.parking_status where status = 'unverified') as unverified,
           (select count(*) from public.parking_locations where latitude is not null) as with_coords
  `);
  check('35 parking areas seeded', Number(seedCounts[0].locations) === 35);
  check('64 buildings seeded', Number(seedCounts[0].buildings) === 64);
  check('all statuses unverified', Number(seedCounts[0].unverified) === 35);
  check('no coordinates invented', Number(seedCounts[0].with_coords) === 0);

  const auditTables = await q(`
    select table_name from information_schema.tables
    where table_schema='public' and table_name in ('security_audit','rate_limit_events')
  `);
  check('security tables created', auditTables.length === 2);

  const rls = await q(`
    select relname, relrowsecurity, relforcerowsecurity from pg_class
    where relname in ('profiles','buildings','parking_locations','parking_status','feedback','security_audit','rate_limit_events')
  `);
  check('RLS enabled and forced on all tables', rls.every((r) => r.relrowsecurity && r.relforcerowsecurity));

  const fnCount = await q(`
    select proname from pg_proc
    where proname in ('submit_feedback','admin_save_parking','admin_delete_parking',
      'admin_set_availability','admin_update_feedback_status','update_own_profile',
      'grant_admin_role','revoke_admin_role','consume_rate_limit')
  `);
  check('validated RPC functions exist', fnCount.length === 9, `got ${fnCount.length}`);

  // ------------------------------------------------------------------- users
  await exec(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${STUDENT}', 'student@test.in', '{"full_name":"Test Student","vehicle_preference":"two-wheeler","registration_number":"12509973"}'),
      ('${OTHER}', 'other@test.in', '{"full_name":"Other Student","vehicle_preference":"four-wheeler"}'),
      ('${ADMIN}', 'admin@test.in', '{"full_name":"Test Admin"}');
  `);
  check('signup trigger creates profiles', (await q('select count(*)::int n from public.profiles'))[0].n === 3);
  check('new users are students', (await q(`select count(*)::int n from public.profiles where role='admin'`))[0].n === 0);

  // ------------------------------------------------------- grant admin safely
  await expectFailure('student cannot grant admin via role function', `set role authenticated; set request.jwt.claim.sub='${STUDENT}'; select public.grant_admin_role('student@test.in');`);
  await exec(`reset role;`);
  const grantResult = await q(`select public.grant_admin_role('admin@test.in') as msg`);
  check('owner can grant admin role', /granted/i.test(grantResult[0].msg), grantResult[0].msg);
  check('role is admin after grant', (await q(`select role from public.profiles where id='${ADMIN}'`))[0].role === 'admin');

  await expectFailure('invalid email rejected by provisioning', `select public.grant_admin_role('not-an-email');`);
  await expectFailure('unknown account rejected by provisioning', `select public.grant_admin_role('nobody@test.in');`);

  // --------------------------------------------------------------- as student
  await exec(`set role authenticated; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);

  check('student sees only own profile', (await q('select id from public.profiles')).length === 1);
  check('student reads published parking', (await q('select count(*)::int n from public.parking_locations'))[0].n === 35);

  const parkingId = (await q(`select id from public.parking_locations where code='DAY-01'`))[0].id;

  // Direct writes must now fail
  await expectFailure('student cannot insert parking directly', `insert into public.parking_locations (code,name,category,location_description,vehicle_types) values ('HACK','x','day','y','{"two-wheeler"}');`);
  await expectFailure('admin table writes revoked for students', `update public.parking_status set status='available';`);
  await expectFailure('student cannot update another profile', `update public.profiles set full_name='Hacked' where id='${OTHER}';`);
  const ownAfter = await q(`select full_name from public.profiles where id='${STUDENT}'`);
  check('student own row unchanged by failed update', ownAfter[0].full_name === 'Test Student');

  // Validated profile RPC
  const prof = await q(`
    with r as (
      select public.update_own_profile('Test Student Updated', '12509973', 'four-wheeler') as row
    )
    select (row).full_name as full_name from r
  `);
  check('student updates own profile via RPC', prof[0].full_name === 'Test Student Updated');
  await expectFailure('profile RPC rejects short name', `select public.update_own_profile('A', null, 'two-wheeler');`);
  await expectFailure('profile RPC rejects bad registration', `select public.update_own_profile('Test Student', 'abc', 'two-wheeler');`);
  await expectFailure('profile RPC rejects markup in name', `select public.update_own_profile('Test <script>', null, 'two-wheeler');`);

  // Feedback RPC
  const fb = await q(`
    with r as (
      select public.submit_feedback(
        'problem',
        'Row was full',
        'The two-wheeler row near Block 1 was completely full at 10am today.',
        '${parkingId}',
        true
      ) as row
    )
    select (row).id as id, (row).subject as subject, (row).user_id as user_id from r
  `);
  check('feedback submitted via RPC', fb[0].subject === 'Row was full');
  check('feedback tied to signed-in user', fb[0].user_id === STUDENT);

  check('student reads own feedback only', (await q('select count(*)::int n from public.feedback'))[0].n === 1);

  await expectFailure('feedback rejects short subject', `select public.submit_feedback('problem','Hi','This message is long enough to pass the length check.', null, false);`);
  await expectFailure('feedback rejects short message', `select public.submit_feedback('problem','Valid subject','too short', null, false);`);
  await expectFailure('feedback rejects unpublished area', `select public.submit_feedback('general','Valid subject','This message is long enough to pass validation checks.', '00000000-0000-0000-0000-000000000000', false);`);

  // Rate limiting: 5 per 10 minutes, one already used above
  let rateLimited = false;
  for (let i = 0; i < 6; i += 1) {
    try {
      await exec(`select public.submit_feedback('general','Rate test ${i}','This message is long enough to pass the validation checks.', null, false);`);
    } catch (error) {
      if (String(error.message).includes('Too many requests')) rateLimited = true;
      break;
    }
  }
  check('feedback rate limit enforced server-side', rateLimited);

  // Direct feedback insert blocked
  await expectFailure('direct feedback insert blocked', `insert into public.feedback (user_id, category, subject, message) values ('${STUDENT}','general','Direct insert','Trying to bypass the validated function entirely.');`);

  // Attempt admin RPC as student
  await expectFailure('student blocked from admin_save_parking', `select public.admin_save_parking(null, '{"name":"Hacked area","code":"X1","category":"day","accessScope":"students","location":"Somewhere","vehicleTypes":["two-wheeler"],"isPublished":true}'::jsonb);`);
  await expectFailure('student blocked from availability RPC', `select public.admin_set_availability('${parkingId}', 'available', 'hack');`);
  await expectFailure('student blocked from feedback status RPC', `select public.admin_update_feedback_status('${fb[0].id}', 'resolved');`);
  await expectFailure('student blocked from delete RPC', `select public.admin_delete_parking('${parkingId}');`);

  // ----------------------------------------------------------------- as admin
  await exec(`set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);

  check('admin reads all profiles', (await q('select count(*)::int n from public.profiles'))[0].n === 3);
  check('admin reads all feedback', (await q('select count(*)::int n from public.feedback'))[0].n >= 1);

  await expectFailure('direct parking update blocked even for admin', `update public.parking_locations set name='Hacked' where code='DAY-01';`);

  await exec(`select public.admin_set_availability('${parkingId}', 'available', 'Checked at 10:20 by security');`);
  const status = await q(`select status, note, source, updated_by from public.parking_status where parking_location_id='${parkingId}'`);
  check('admin records availability via RPC', status[0].status === 'available' && status[0].updated_by === ADMIN);
  await expectFailure('availability rejects note over 240 chars', `select public.admin_set_availability('${parkingId}', 'occupied', '${'x'.repeat(241)}');`);

  // Admin parking create with strict payload validation
  const created = await q(`
    with r as (select public.admin_save_parking(null, $1::jsonb) as row)
    select (row).id as id, (row).code as code, (row).name as name from r
  `, [JSON.stringify({
    name: 'Test area P-99',
    code: 'P-99',
    parkingCode: 'P-99',
    category: 'day',
    accessScope: 'students',
    location: 'Behind the test block',
    primaryBuildingCode: 'B01',
    servesBuildingCodes: ['B01', 'B02'],
    vehicleTypes: ['two-wheeler'],
    rules: 'Test only.',
    timings: '07:00-19:00',
    authorisedUsers: 'Day scholars',
    specialConditions: null,
    latitude: null,
    longitude: null,
    coordinatesVerified: false,
    isPublished: true,
    sourcePage: '162',
    sourceNote: 'QA test record',
  })]);
  check('admin creates parking area via RPC', created[0].code === 'P-99');
  const newId = created[0].id;

  await expectFailure('unknown payload field rejected', `select public.admin_save_parking(null, '{"name":"Area","code":"P-98","category":"day","accessScope":"students","location":"Somewhere","vehicleTypes":["two-wheeler"],"role":"admin"}'::jsonb);`);
  await expectFailure('invalid vehicle type rejected', `select public.admin_save_parking(null, '{"name":"Area","code":"P-97","category":"day","accessScope":"students","location":"Somewhere","vehicleTypes":["spaceship"]}'::jsonb);`);
  await expectFailure('empty vehicle list rejected', `select public.admin_save_parking(null, '{"name":"Area","code":"P-96","category":"day","accessScope":"students","location":"Somewhere","vehicleTypes":[]}'::jsonb);`);
  await expectFailure('invalid category rejected', `select public.admin_save_parking(null, '{"name":"Area","code":"P-95","category":"mall","accessScope":"students","location":"Somewhere","vehicleTypes":["two-wheeler"]}'::jsonb);`);
  await expectFailure('unknown building rejected', `select public.admin_save_parking(null, '{"name":"Area","code":"P-94","category":"day","accessScope":"students","location":"Somewhere","vehicleTypes":["two-wheeler"],"servesBuildingCodes":["B999"]}'::jsonb);`);
  await expectFailure('half coordinates rejected', `select public.admin_save_parking(null, '{"name":"Area","code":"P-93","category":"day","accessScope":"students","location":"Somewhere","vehicleTypes":["two-wheeler"],"latitude":31.2}'::jsonb);`);
  await expectFailure('verified without coordinates rejected', `select public.admin_save_parking(null, '{"name":"Area","code":"P-92","category":"day","accessScope":"students","location":"Somewhere","vehicleTypes":["two-wheeler"],"coordinatesVerified":true}'::jsonb);`);
  await expectFailure('oversized name rejected', `select public.admin_save_parking(null, '{"name":"${'A'.repeat(91)}","code":"P-91","category":"day","accessScope":"students","location":"Somewhere","vehicleTypes":["two-wheeler"]}'::jsonb);`);

  const updated = await q(`
    with r as (select public.admin_save_parking($1, $2::jsonb) as row)
    select (row).name as name, (row).latitude as latitude,
           (row).longitude as longitude, (row).coordinates_verified as coordinates_verified
    from r
  `, [newId, JSON.stringify({
    name: 'Test area P-99 updated',
    code: 'P-99',
    parkingCode: 'P-99',
    category: 'day',
    accessScope: 'students',
    location: 'Behind the test block',
    primaryBuildingCode: 'B01',
    servesBuildingCodes: ['B01'],
    vehicleTypes: ['two-wheeler', 'four-wheeler'],
    rules: 'Test only.',
    timings: '',
    authorisedUsers: '',
    specialConditions: '',
    latitude: '31.2530',
    longitude: '75.7030',
    coordinatesVerified: true,
    isPublished: true,
    sourcePage: '162',
    sourceNote: 'QA test record',
  })]);
  check('admin updates parking area via RPC', updated[0].name === 'Test area P-99 updated');
  check('verified coordinates stored', Number(updated[0].latitude) === 31.253 && updated[0].coordinates_verified === true);

  await exec(`select public.admin_update_feedback_status('${fb[0].id}', 'in_review');`);
  check('admin reviews feedback via RPC', (await q(`select status from public.feedback where id='${fb[0].id}'`))[0].status === 'in_review');

  await exec(`select public.admin_delete_parking('${newId}');`);
  check('admin deletes parking area via RPC', (await q(`select count(*)::int n from public.parking_locations where id='${newId}'`))[0].n === 0);

  const audit = await q(`select action, actor_email from public.security_audit order by id`);
  check('privileged actions audited', audit.length >= 5, `rows=${audit.length}`);
  check('audit records availability change', audit.some((row) => row.action === 'availability.set'));
  check('audit records parking create', audit.some((row) => row.action === 'parking.create'));

  // Student cannot read the audit trail
  await exec(`set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);
  check('student cannot read audit trail', (await q('select count(*)::int n from public.security_audit'))[0].n === 0);

  // ------------------------------------------------------------------ anon
  await exec(`reset role; set request.jwt.claim.sub=''; set request.jwt.claim.email=''; set role anon;`);
  check('anon reads published parking', (await q('select count(*)::int n from public.parking_locations'))[0].n === 35);
  await expectFailure('anon cannot read profiles', `select * from public.profiles;`);
  await expectFailure('anon cannot submit feedback', `select public.submit_feedback('general','Anon attempt','Trying to post without signing in.', null, false);`);
  await expectFailure('anon cannot record availability', `select public.admin_set_availability('${parkingId}', 'available', 'x');`);

  // Unpublished parking hidden from anon
  await exec(`reset role; update public.parking_locations set is_published=false where code='DAY-09'; set role anon;`);
  check('unpublished area hidden from anon', (await q(`select count(*)::int n from public.parking_locations where code='DAY-09'`))[0].n === 0);

  console.log(failures === 0 ? `\nALL ${passes} SQL CHECKS PASSED` : `\n${failures} SQL CHECK(S) FAILED (${passes} passed)`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error('FATAL', error);
  process.exit(1);
}
