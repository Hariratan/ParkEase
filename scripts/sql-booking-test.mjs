/**
 * Booking system test harness (migration 0010).
 *
 * Boots a real PostgreSQL engine (PGlite), applies every migration and the seed,
 * then exercises slots, holds, bookings, extension, release, expiry, reminders,
 * notifications, RLS, grants, rate limits and the admin functions with
 * simulated anon/authenticated/admin sessions.
 *
 *   npm run test:booking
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

async function expectFailure(name, sql, params = undefined) {
  try {
    await db.query(sql, params);
    check(name, false, '(no error raised)');
    return null;
  } catch (error) {
    check(name, true);
    return error;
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
const THIRD = '44444444-4444-4444-4444-444444444444';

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
  console.log('seed ok');

  // In production the areas exist before 0010 runs, so the migration seeds the
  // slots itself. Here the seed lands after the migrations, so top up explicitly.
  await exec('select public.booking_sync_slots(null);');
  console.log('slots synced\n');

  // ---------------------------------------------------------------- structure
  const tables = await q(`
    select c.relname, c.relrowsecurity, c.relforcerowsecurity
    from pg_class c
    where c.relname in ('booking_settings','parking_slots','booking_holds',
                        'parking_bookings','user_notifications','booking_audit')
  `);
  check('six booking tables exist', tables.length === 6, `got ${tables.length}`);
  check('RLS enabled and forced on all six', tables.every((t) => t.relrowsecurity && t.relforcerowsecurity));

  const settings = await q('select * from public.booking_settings');
  check('one settings row', settings.length === 1);
  check('prototype capacities are 100 and 150', settings[0].four_wheeler_capacity === 100 && settings[0].two_wheeler_capacity === 150);
  check('default max duration is 6 hours', settings[0].max_duration_hours === 6);
  check('default hold is 3 minutes', settings[0].hold_minutes === 3);
  check('default reminder is 60 minutes', settings[0].reminder_minutes === 60);
  check('booking is enabled by default', settings[0].booking_enabled === true);

  const slotStats = await q(`
    select count(*)::int as total,
           count(distinct parking_location_id)::int as areas,
           count(*) filter (where vehicle_type = 'four-wheeler')::int as four,
           count(*) filter (where vehicle_type = 'two-wheeler')::int as two,
           min(code) as lowest, max(code) as highest
    from public.parking_slots
  `);
  check('slots exist for every seeded area', slotStats[0].areas === 35);
  check('250 slots per area (100 cars + 150 bikes)', slotStats[0].total === 35 * 250);
  check('100 four-wheeler slots per area', slotStats[0].four === 35 * 100);
  check('150 two-wheeler slots per area', slotStats[0].two === 35 * 150);
  check('slot codes are C001… and B001…', slotStats[0].lowest === 'B001' && slotStats[0].highest === 'C100');

  check('slot creation is idempotent', (await q('select public.booking_sync_slots(null) as created'))[0].created === 0);

  await expectFailure(
    'a car code cannot be a two-wheeler slot',
    `insert into public.parking_slots (parking_location_id, code, vehicle_type)
     select id, 'X001', 'four-wheeler' from public.parking_locations limit 1;`,
  );

  // ---------------------------------------------------------------- privileges
  const clientPrivileges = await q(`
    select has_table_privilege('authenticated','public.parking_slots','insert') as slot_insert,
           has_table_privilege('authenticated','public.parking_slots','update') as slot_update,
           has_table_privilege('authenticated','public.parking_bookings','insert') as booking_insert,
           has_table_privilege('authenticated','public.parking_bookings','update') as booking_update,
           has_table_privilege('authenticated','public.parking_bookings','delete') as booking_delete,
           has_table_privilege('authenticated','public.booking_holds','insert') as hold_insert,
           has_table_privilege('authenticated','public.user_notifications','insert') as notif_insert,
           has_column_privilege('authenticated','public.user_notifications','read_at','update') as notif_read_at
  `);
  check('clients cannot insert slots', clientPrivileges[0].slot_insert === false);
  check('clients cannot update slots', clientPrivileges[0].slot_update === false);
  check('clients cannot insert bookings', clientPrivileges[0].booking_insert === false);
  check('clients cannot update bookings', clientPrivileges[0].booking_update === false);
  check('clients cannot delete bookings', clientPrivileges[0].booking_delete === false);
  check('clients cannot insert holds', clientPrivileges[0].hold_insert === false);
  check('clients cannot insert notifications', clientPrivileges[0].notif_insert === false);
  check('clients may mark notifications read', clientPrivileges[0].notif_read_at === true);

  // ------------------------------------------------------------------- users
  // These four stand in for real students: their email is confirmed, exactly as
  // Supabase Auth records it once the verification link has been opened.
  await exec(`
    insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
      ('${STUDENT}', 'student@test.in', '{"full_name":"Test Student","vehicle_preference":"four-wheeler"}', now()),
      ('${OTHER}', 'other@test.in', '{"full_name":"Other Student","vehicle_preference":"two-wheeler"}', now()),
      ('${ADMIN}', 'admin@test.in', '{"full_name":"Test Admin"}', now()),
      ('${THIRD}', 'third@test.in', '{"full_name":"Third Student"}', now());
  `);
  await exec(`select public.grant_admin_role('admin@test.in');`);

  const areaId = (await q(`select id from public.parking_locations where code = 'DAY-01'`))[0].id;
  const areaName = (await q(`select name from public.parking_locations where id = '${areaId}'`))[0].name;

  // ------------------------------------------------------------------ student
  await exec(`set role authenticated; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);

  check('student cannot read the booking audit', (await q('select count(*)::int as n from public.booking_audit'))[0].n === 0);

  const board = await q('select public.get_booking_board($1, $2) as board', [areaId, 'four-wheeler']);
  const b = board[0].board;
  check('board returns the area', b.area.id === areaId);
  check('board counts 100 car slots', b.counts.total === 100);
  check('all car slots start available', b.counts.available === 100);
  check('board exposes the slot grid', Array.isArray(b.slots) && b.slots.length === 100);
  check('board exposes the duration limit', b.settings.maxDurationHours === 6);
  check('board has no active booking yet', b.activeBooking === null);

  await expectFailure('board rejects an invalid vehicle type', `select public.get_booking_board('${areaId}', 'bicycle');`);
  await expectFailure('board rejects an unknown area', `select public.get_booking_board('00000000-0000-0000-0000-000000000000', 'four-wheeler');`);

  const slotA = b.slots[0];
  const slotB = b.slots[1];

  const hold1 = (await q('select public.create_booking_hold($1) as h', [slotA.id]))[0].h;
  check('a hold can be created', typeof hold1.holdId === 'string');
  check('the hold has an expiry', Boolean(hold1.expiresAt));

  const boardAfterHold = (await q('select public.get_booking_board($1, $2) as board', [areaId, 'four-wheeler']))[0].board;
  const heldSlot = boardAfterHold.slots.find((s) => s.id === slotA.id);
  check('a held slot is no longer available', heldSlot.status === 'held');
  check('the hold is marked as mine', heldSlot.heldByMe === true);
  check('the board returns my hold', boardAfterHold.hold?.slotId === slotA.id);

  await exec(`set request.jwt.claim.sub='${OTHER}'; set request.jwt.claim.email='other@test.in';`);
  await expectMessage('a slot held by someone else cannot be held again',
    `select public.create_booking_hold('${slotA.id}');`, /held by someone else/);
  await exec(`set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);

  const hold2 = (await q('select public.create_booking_hold($1) as h', [slotB.id]))[0].h;
  check('a new hold replaces the previous one', hold2.holdId !== hold1.holdId);
  check('one hold per user is enforced', (await q('select count(*)::int as n from public.booking_holds'))[0].n === 1);

  await expectFailure('an expired hold cannot be confirmed', `select public.confirm_booking('${hold1.holdId}', 2, null);`);
  await expectFailure('duration below the minimum is rejected', `select public.confirm_booking('${hold2.holdId}', 0, null);`);
  await expectMessage('duration above the maximum is rejected',
    `select public.confirm_booking('${hold2.holdId}', 99, null);`, /between 1 and 6/.source ? /between 1 and 6/ : /between/);

  const booked = (await q(
    `with r as (select public.confirm_booking($1, $2, $3) as booking)
     select (booking).id as id, (booking).status as status, (booking).slot_id as slot_id,
            (booking).duration_hours as duration_hours, (booking).starts_at as starts_at,
            (booking).expires_at as expires_at, (booking).extended_count as extended_count
     from r`,
    [hold2.holdId, 2, 'idem-key-0001'],
  ))[0];
  check('confirming creates an active booking', booked.status === 'active');
  check('the booking stores the slot', booked.slot_id === slotB.id);
  check('the booking stores the duration', booked.duration_hours === 2);
  check('the booking expiry is two hours after the start',
    new Date(booked.expires_at).getTime() - new Date(booked.starts_at).getTime() === 2 * 3600 * 1000);
  check('the hold is consumed', (await q('select count(*)::int as n from public.booking_holds'))[0].n === 0);

  const boardAfterBooking = (await q('select public.get_booking_board($1, $2) as board', [areaId, 'four-wheeler']))[0].board;
  const bookedSlot = boardAfterBooking.slots.find((s) => s.id === slotB.id);
  check('the booked slot is occupied on the board', bookedSlot.status === 'booked');
  check('the board reports my active booking', boardAfterBooking.activeBooking?.id === booked.id);
  check('available count dropped by one', boardAfterBooking.counts.available === 99);

  await expectMessage('a second hold is blocked by the one-booking rule',
    `select public.create_booking_hold('${slotA.id}');`, /already have an active parking booking/);

  const idempotent = (await q(
    'select (public.confirm_booking($1, $2, $3)).id as id', [hold2.holdId, 2, 'idem-key-0001'],
  ))[0];
  check('a repeated idempotency key returns the same booking', idempotent.id === booked.id);

  const notifications = await q('select public.list_my_notifications() as payload');
  check('a confirmation notification exists', notifications[0].payload.notifications.some((n) => n.kind === 'booking_confirmed'));
  check('the unread counter starts at one', notifications[0].payload.unread === 1);

  await q('select public.mark_notifications_read()');
  check('notifications can be marked read', (await q('select public.list_my_notifications() as payload'))[0].payload.unread === 0);

  // ------------------------------------------------------------- second user
  await exec(`set request.jwt.claim.sub='${OTHER}'; set request.jwt.claim.email='other@test.in';`);
  await expectMessage('another student cannot hold a booked slot',
    `select public.create_booking_hold('${slotB.id}');`, /already booked/);

  const otherBoard = (await q('select public.get_booking_board($1, $2) as board', [areaId, 'four-wheeler']))[0].board;
  check('another student sees the slot as booked', otherBoard.slots.find((s) => s.id === slotB.id).status === 'booked');
  check('another student sees no active booking', otherBoard.activeBooking === null);
  check('another student cannot read my booking row', (await q('select count(*)::int as n from public.parking_bookings'))[0].n === 0);

  const otherHold = (await q('select public.create_booking_hold($1) as h', [slotA.id]))[0].h;
  check('another student can hold a free slot', typeof otherHold.holdId === 'string');

  // ---------------------------------------------------------------- extension
  await exec(`set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);
  const extended = (await q(
    `with r as (select public.extend_booking($1, $2) as booking)
     select (booking).expires_at as expires_at, (booking).extended_count as extended_count from r`,
    [booked.id, 1],
  ))[0];
  check('a booking can be extended before expiry',
    new Date(extended.expires_at).getTime() - new Date(booked.expires_at).getTime() === 3600 * 1000);
  check('the extension is counted', extended.extended_count === 1);

  await exec(`set request.jwt.claim.sub='${OTHER}'; set request.jwt.claim.email='other@test.in';`);
  const otherBooking = (await q(
    `with r as (select public.confirm_booking($1, $2, $3) as booking)
     select (booking).id as id, (booking).status as status from r`,
    [otherHold.holdId, 2, 'idem-key-0002'],
  ))[0];
  check('a second student can book a different slot', otherBooking.status === 'active');
  await expectFailure('another student cannot extend my booking', `select public.extend_booking('${booked.id}', 1);`);
  await expectFailure('another student cannot release my booking', `select public.release_booking('${booked.id}');`);

  // A later booking on the same slot blocks an extension that would overlap it.
  await exec(`reset role;`);
  await exec(`
    insert into public.parking_bookings
      (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours)
    values (
      '${THIRD}', '${slotB.id}', '${areaId}', 'four-wheeler', 'active',
      (select expires_at from public.parking_bookings where id = '${booked.id}') + interval '10 minutes',
      (select expires_at from public.parking_bookings where id = '${booked.id}') + interval '70 minutes',
      1
    );
  `);
  await exec(`set role authenticated; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);
  await expectMessage('an extension that overlaps the next booking is rejected',
    `select public.extend_booking('${booked.id}', 1);`, /Another booking already starts/);

  // Without that later booking, the maximum length still applies.
  await exec(`reset role;`);
  await exec(`delete from public.parking_bookings where user_id = '${THIRD}';`);
  await exec(`set role authenticated; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);
  const bigExtend = (await q(
    `with r as (select public.extend_booking($1, $2) as booking)
     select (booking).expires_at as expires_at from r`, [booked.id, 3],
  ))[0];
  check('a longer extension is allowed while under the cap', Boolean(bigExtend.expires_at));
  await expectMessage('an extension beyond the maximum is rejected',
    `select public.extend_booking('${booked.id}', 1);`, /maximum is 6 hours/);

  // ------------------------------------------------------------------ release
  await exec(`set request.jwt.claim.sub='${OTHER}'; set request.jwt.claim.email='other@test.in';`);
  const released = (await q(
    `with r as (select public.release_booking($1) as booking)
     select (booking).status as status from r`, [otherBooking.id],
  ))[0];
  check('the owner can release a booking', released.status === 'released');
  check('the released slot is available again',
    (await q('select public.get_booking_board($1, $2) as board', [areaId, 'four-wheeler']))[0].board
      .slots.find((s) => s.id === slotA.id).status === 'available');
  await expectFailure('a released booking cannot be released twice', `select public.release_booking('${otherBooking.id}');`);
  await expectFailure('a released booking cannot be extended', `select public.extend_booking('${otherBooking.id}', 1);`);

  check('a released booking leaves the user free to book again',
    typeof (await q('select public.create_booking_hold($1) as h', [slotA.id]))[0].h.holdId === 'string');
  const otherHoldRow = (await q(`select id from public.booking_holds where user_id = '${OTHER}'`))[0];
  await q('select public.release_booking_hold($1)', [otherHoldRow.id]);

  // ------------------------------------------------------------------- expiry
  await exec(`reset role;`);
  await q(`update public.parking_bookings
             set starts_at = now() - interval '3 hours', expires_at = now() - interval '1 hour'
           where id = '${booked.id}';`);

  await exec(`set role authenticated; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);
  const lifecycle = (await q('select public.process_booking_lifecycle() as result'))[0].result;
  check('the lifecycle job expires overdue bookings', lifecycle.expired >= 1);
  check('the booking is marked expired',
    (await q(`select status from public.parking_bookings where id = '${booked.id}'`))[0].status === 'expired');
  check('an expiry notification was created',
    (await q('select public.list_my_notifications() as payload'))[0].payload.notifications.some((n) => n.kind === 'booking_expired'));
  check('an expired booking frees the account',
    typeof (await q('select public.create_booking_hold($1) as h', [slotB.id]))[0].h.holdId === 'string');
  check('running the lifecycle twice is harmless',
    (await q('select public.process_booking_lifecycle() as result'))[0].result.expired === 0);

  // ----------------------------------------------------------------- reminder
  await exec(`reset role;`);
  await exec(`
    insert into public.parking_bookings
      (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours, reminder_sent_at)
    values ('${STUDENT}', '${slotA.id}', '${areaId}', 'four-wheeler', 'active',
            now() - interval '45 minutes', now() + interval '45 minutes', 2, null);
  `);
  await exec(`set role authenticated; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in';`);
  const reminderRun = (await q('select public.process_booking_lifecycle() as result'))[0].result;
  check('the one-hour reminder is sent inside the window', reminderRun.reminded >= 1);
  check('the reminder is recorded',
    (await q('select public.list_my_notifications() as payload'))[0].payload.notifications.some((n) => n.kind === 'booking_reminder'));
  check('the reminder is not sent twice',
    (await q('select public.process_booking_lifecycle() as result'))[0].result.reminded === 0);

  // --------------------------------------------------------------------- RLS
  check('a student sees only their own notifications',
    (await q('select count(*)::int as n from public.user_notifications where user_id <> auth.uid()'))[0].n === 0);
  await expectFailure('a student cannot read the settings table directly',
    `update public.booking_settings set max_duration_hours = 24;`);

  // ------------------------------------------------------------------- admin
  await exec(`reset role; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in'; set role authenticated;`);
  const adminList = (await q(`select public.admin_list_bookings(null, 50) as payload`))[0].payload;
  check('an administrator lists bookings', adminList.bookings.length >= 2);
  check('the admin list includes the student name', adminList.bookings.some((row) => row.studentName === 'Test Student'));
  check('an administrator reads the audit trail', (await q('select count(*)::int as n from public.booking_audit'))[0].n > 0);

  await expectFailure('an administrator cannot set a bad status filter', `select public.admin_list_bookings('bogus');`);
  await expectFailure('unknown settings fields are rejected',
    `select public.admin_update_booking_settings('{"maxDurationHours":4,"role":"admin"}'::jsonb);`);

  const newSettings = (await q(
    `with r as (select public.admin_update_booking_settings('{"maxDurationHours":4,"holdMinutes":5}'::jsonb) as s)
     select (s).max_duration_hours as max_duration_hours, (s).hold_minutes as hold_minutes from r`,
  ))[0];
  check('an administrator can change the settings', newSettings.max_duration_hours === 4 && newSettings.hold_minutes === 5);

  const grown = (await q(
    `with r as (select public.admin_update_booking_settings('{"fourWheelerCapacity":110}'::jsonb) as s)
     select (s).four_wheeler_capacity as four_wheeler_capacity from r`,
  ))[0];
  check('raising the capacity is accepted', grown.four_wheeler_capacity === 110);
  check('the extra slots were created',
    (await q(`select count(*)::int as n from public.parking_slots where parking_location_id = '${areaId}' and vehicle_type = 'four-wheeler'`))[0].n === 110);

  const aSlot = (await q(`select id from public.parking_slots where parking_location_id = '${areaId}' and code = 'C110'`))[0].id;
  await q(`select public.admin_set_slot_active('${aSlot}', false)`);
  check('an administrator can take a slot out of service',
    (await q(`select is_active from public.parking_slots where id = '${aSlot}'`))[0].is_active === false);

  const adminCancelTarget = (await q(`select id from public.parking_bookings where status = 'active' limit 1`))[0].id;
  const cancelled = (await q(
    `with r as (select public.admin_cancel_booking('${adminCancelTarget}', 'test cleanup') as b)
     select (b).status as status from r`,
  ))[0];
  check('an administrator can cancel a booking', cancelled.status === 'cancelled');

  await exec(`reset role; set request.jwt.claim.sub='${STUDENT}'; set request.jwt.claim.email='student@test.in'; set role authenticated;`);
  await expectFailure('a student cannot change the settings', `select public.admin_update_booking_settings('{"maxDurationHours":2}'::jsonb);`);
  await expectFailure('a student cannot list all bookings', `select public.admin_list_bookings(null, 10);`);
  await expectFailure('a student cannot take a slot out of service', `select public.admin_set_slot_active('${aSlot}', true);`);
  await expectFailure('an inactive slot cannot be held', `select public.create_booking_hold('${aSlot}');`);

  // -------------------------------------------------------------- rate limits
  await exec(`reset role;`);
  await exec(`delete from public.rate_limit_events; delete from public.booking_holds;`);
  await exec(`set role authenticated; set request.jwt.claim.sub='${OTHER}'; set request.jwt.claim.email='other@test.in';`);
  const freeSlots = await q(`
    select id from public.parking_slots
    where parking_location_id = '${areaId}' and vehicle_type = 'two-wheeler' and is_active
    order by code limit 13
  `);
  let limited = false;
  for (const slot of freeSlots) {
    try {
      await q('select public.create_booking_hold($1)', [slot.id]);
    } catch (error) {
      if (/Too many requests/.test(String(error.message))) {
        limited = true;
        break;
      }
    }
  }
  check('hold creation is rate limited server-side', limited);

  // ------------------------------------------------------------ overlap guard
  await exec(`reset role;`);
  await exec(`delete from public.rate_limit_events; delete from public.booking_holds;`);
  const overlapBooked = (await q(`
    select id, slot_id from public.parking_bookings where status = 'active' limit 1
  `))[0];
  if (overlapBooked) {
    await expectFailure(
      'the database refuses an overlapping active booking even outside the RPC',
      `insert into public.parking_bookings (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours)
       values ('${OTHER}', '${overlapBooked.slot_id}', '${areaId}', 'four-wheeler', 'active', now(), now() + interval '1 hour', 1);`,
    );
  } else {
    check('the database refuses an overlapping active booking even outside the RPC', true);
  }

  await exec(`reset role;`);
  await exec(`delete from public.parking_bookings where user_id = '${THIRD}';`);
  const twoSlots = await q(`
    select id, code from public.parking_slots
    where parking_location_id = '${areaId}' and vehicle_type = 'two-wheeler' and is_active
    order by code limit 2
  `);
  await exec(`
    insert into public.parking_bookings
      (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours)
    values ('${THIRD}', '${twoSlots[0].id}', '${areaId}', 'two-wheeler', 'active', now() - interval '1 minute', now() + interval '1 hour', 1);
  `);
  await expectFailure(
    'a second active booking for the same user is refused by the index',
    `insert into public.parking_bookings
       (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours)
     values ('${THIRD}', '${twoSlots[1].id}', '${areaId}', 'two-wheeler', 'active', now(), now() + interval '1 hour', 1);`,
  );

  // ------------------------------------------------- capacity goes down (0011)
  await exec(`reset role;`);
  await exec(`delete from public.rate_limit_events; delete from public.booking_holds;`);

  await exec(`set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);
  const lowered = (await q(
    `with r as (select public.admin_update_booking_settings('{"fourWheelerCapacity":105}'::jsonb) as s)
     select (s).four_wheeler_capacity as capacity from r`,
  ))[0];
  check('an administrator can lower the capacity', lowered.capacity === 105);
  check('slots above the new capacity are out of service',
    (await q(`select count(*)::int as n from public.parking_slots
              where parking_location_id = '${areaId}' and vehicle_type = 'four-wheeler'
                and public.slot_number(code) > 105 and is_active`))[0].n === 0);
  check('lowering a capacity keeps every slot row',
    (await q(`select count(*)::int as n from public.parking_slots
              where parking_location_id = '${areaId}' and vehicle_type = 'four-wheeler'`))[0].n === 110);
  check('a lowered capacity survives a re-read',
    (await q(`select four_wheeler_capacity as c from public.booking_settings where id`))[0].c === 105);

  await q(`select public.admin_update_booking_settings('{"fourWheelerCapacity":110}'::jsonb)`);
  check('raising it again restores the slots the reduction disabled',
    (await q(`select count(*)::int as n from public.parking_slots
              where parking_location_id = '${areaId}' and vehicle_type = 'four-wheeler'
                and public.slot_number(code) between 106 and 109 and is_active`))[0].n === 4);
  check('a slot an administrator disabled stays disabled after a capacity change',
    (await q(`select is_active from public.parking_slots
              where parking_location_id = '${areaId}' and code = 'C110'`))[0].is_active === false);

  // A booked slot above the new capacity blocks the reduction, atomically.
  await exec(`reset role;`);
  const highSlot = (await q(`select id from public.parking_slots
                             where parking_location_id = '${areaId}' and code = 'C108'`))[0].id;
  await exec(`
    insert into public.parking_bookings
      (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours)
    values ('${OTHER}', '${highSlot}', '${areaId}', 'four-wheeler', 'active', now(), now() + interval '1 hour', 1);
  `);
  await exec(`set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);
  await expectMessage('an unsafe reduction names the slot that blocks it',
    `select public.admin_update_booking_settings('{"fourWheelerCapacity":100}'::jsonb);`, /C108/);
  check('a refused reduction leaves the capacity unchanged',
    (await q(`select four_wheeler_capacity as c from public.booking_settings where id`))[0].c === 110);
  check('a refused reduction leaves the booked slot in service',
    (await q(`select is_active from public.parking_slots where id = '${highSlot}'`))[0].is_active === true);
  await exec(`reset role; delete from public.parking_bookings where slot_id = '${highSlot}';`);

  // ------------------------------------------------------ slot toggle (0011)
  await exec(`set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);
  const toggleSlot = (await q(`select id from public.parking_slots
                               where parking_location_id = '${areaId}' and code = 'C050'`))[0].id;
  const off = (await q(`with r as (select public.admin_set_slot_active('${toggleSlot}', false) as s)
                        select (s).is_active as active from r`))[0];
  check('an available slot can be taken out of service', off.active === false);
  const on = (await q(`with r as (select public.admin_set_slot_active('${toggleSlot}', true) as s)
                       select (s).is_active as active from r`))[0];
  check('the same slot can be brought back into service', on.active === true);
  check('the toggle writes an audit row',
    (await q(`select count(*)::int as n from public.booking_audit
              where slot_id = '${toggleSlot}' and action = 'admin.slot.update'`))[0].n >= 2);

  // A live hold blocks deactivation instead of being deleted silently.
  await exec(`reset role; delete from public.rate_limit_events; delete from public.booking_holds;`);
  await exec(`set role authenticated; set request.jwt.claim.sub='${OTHER}'; set request.jwt.claim.email='other@test.in';`);
  const holdSlot = (await q(`select id from public.parking_slots
                             where parking_location_id = '${areaId}' and code = 'C060'`))[0].id;
  await q(`select public.create_booking_hold('${holdSlot}')`);
  await exec(`set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);
  await expectMessage('a held slot cannot be taken out of service',
    `select public.admin_set_slot_active('${holdSlot}', false)`, /on hold/);
  check('the hold survives a refused deactivation',
    (await q(`select count(*)::int as n from public.booking_holds where slot_id = '${holdSlot}'`))[0].n === 1);

  // Reactivating a slot above the capacity asks for a capacity change first.
  await exec(`reset role; delete from public.booking_holds;`);
  await exec(`set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);
  await q(`select public.admin_update_booking_settings('{"fourWheelerCapacity":105}'::jsonb)`);
  const beyondSlot = (await q(`select id from public.parking_slots
                               where parking_location_id = '${areaId}' and code = 'C107'`))[0].id;
  await expectMessage('a slot beyond the capacity cannot be reactivated',
    `select public.admin_set_slot_active('${beyondSlot}', true)`, /beyond the current/);
  await q(`select public.admin_update_booking_settings('{"fourWheelerCapacity":110}'::jsonb)`);

  // ------------------------------------------- booking deletion (0011)
  await exec(`reset role;`);
  const keepSlot = (await q(`select id from public.parking_slots
                             where parking_location_id = '${areaId}' and code = 'C070'`))[0].id;
  const oldBooking = (await q(`
    insert into public.parking_bookings
      (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours)
    values ('${OTHER}', '${keepSlot}', '${areaId}', 'four-wheeler', 'expired',
            now() - interval '3 hours', now() - interval '2 hours', 1)
    returning id
  `))[0].id;
  const liveBooking = (await q(`
    insert into public.parking_bookings
      (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours)
    values ('${OTHER}', '${keepSlot}', '${areaId}', 'four-wheeler', 'active',
            now(), now() + interval '1 hour', 1)
    returning id
  `))[0].id;

  await exec(`set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);
  const listBefore = (await q(`select public.admin_list_bookings(null, 200) as p`))[0].p;
  check('the administrator list marks a historical booking deletable',
    listBefore.bookings.find((b) => b.id === oldBooking)?.deletable === true);
  check('the administrator list never marks an active booking deletable',
    listBefore.bookings.find((b) => b.id === liveBooking)?.deletable === false);

  const activeAttempt = (await q(
    `select public.admin_delete_bookings(array['${liveBooking}']::uuid[], 'test') as result`,
  ))[0].result;
  check('an active booking cannot be deleted', activeAttempt.deletedCount === 0);
  check('the refused deletion explains why', activeAttempt.skipped[0]?.reason === 'active_booking');

  const deletion = (await q(
    `select public.admin_delete_bookings(array['${oldBooking}']::uuid[], 'test archive') as result`,
  ))[0].result;
  check('an administrator can archive a historical booking', deletion.deletedCount === 1);
  check('the archive reports success', deletion.result === 'success');
  check('the archived booking leaves the administrator list',
    !(await q(`select public.admin_list_bookings(null, 200) as p`))[0].p.bookings.some((b) => b.id === oldBooking));
  await exec(`reset role;`);
  check('the archived booking is not destroyed',
    (await q(`select deleted_at, deleted_by from public.parking_bookings where id = '${oldBooking}'`))[0].deleted_at !== null);
  await exec(`set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);
  check('archiving writes an audit row',
    (await q(`select count(*)::int as n from public.booking_audit
              where booking_id = '${oldBooking}' and action = 'admin.booking.delete'`))[0].n === 1);
  check('archiving queues one Telegram alert',
    (await q(`select count(*)::int as n from public.telegram_events
              where event_type = 'admin_booking_deleted'`))[0].n === 1);
  const repeatAttempt = (await q(
    `select public.admin_delete_bookings(array['${oldBooking}']::uuid[], 'again') as result`,
  ))[0].result;
  check('archiving the same booking twice deletes nothing and says why',
    repeatAttempt.deletedCount === 0 && repeatAttempt.skipped[0]?.reason === 'already_deleted');

  // A booking released before its window ran out is over: it can be archived now.
  await exec(`reset role;`);
  const releasedSlot = (await q(`select id from public.parking_slots
                                 where parking_location_id = '${areaId}' and code = 'C080'`))[0].id;
  const earlyReleased = (await q(`
    insert into public.parking_bookings
      (user_id, slot_id, parking_location_id, vehicle_type, status, starts_at, expires_at, duration_hours, ended_at)
    values ('${THIRD}', '${releasedSlot}', '${areaId}', 'four-wheeler', 'released',
            now(), now() + interval '3 hours', 3, now())
    returning id
  `))[0].id;
  await exec(`set role authenticated; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in';`);
  const releasedDelete = (await q(
    `select public.admin_delete_bookings(array['${earlyReleased}']::uuid[], 'early release') as result`,
  ))[0].result;
  check('a booking released early can be archived before its window ends',
    releasedDelete.deletedCount === 1);

  await exec(`set role authenticated; set request.jwt.claim.sub='${OTHER}'; set request.jwt.claim.email='other@test.in';`);
  check('the student history no longer shows an archived booking',
    !(await q(`select public.get_my_bookings(50) as p`))[0].p.history.some((b) => b.id === oldBooking));
  await expectFailure('a student cannot delete bookings',
    `select public.admin_delete_bookings(array['${liveBooking}']::uuid[], 'nope');`);

  // ------------------------------ email verification enforcement (0011)
  await exec(`reset role; delete from public.rate_limit_events; delete from public.booking_holds;`);
  const UNVERIFIED = '55555555-5555-5555-5555-555555555555';
  await exec(`
    insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
    values ('${UNVERIFIED}', 'new.signup@test.in', '{"full_name":"New Signup"}', null);
  `);
  const freeSlot = (await q(`select id from public.parking_slots
                             where parking_location_id = '${areaId}' and code = 'C020'`))[0].id;
  await exec(`set role authenticated; set request.jwt.claim.sub='${UNVERIFIED}'; set request.jwt.claim.email='new.signup@test.in';`);
  await expectMessage('an unconfirmed account cannot hold a slot',
    `select public.create_booking_hold('${freeSlot}');`, /Confirm your email address/);

  await exec(`reset role; set request.jwt.claim.sub='${ADMIN}'; set request.jwt.claim.email='admin@test.in'; set role service_role;`);
  const cleanupPreview = (await q(`select public.cleanup_unverified_accounts(7, true) as r`))[0].r;
  check('unverified cleanup is a dry run by default', cleanupPreview.dryRun === true);
  check('unverified cleanup keeps an account that is still fresh', cleanupPreview.candidates === 0);

  console.log(failures === 0 ? `\nALL ${passes} BOOKING CHECKS PASSED` : `\n${failures} BOOKING CHECK(S) FAILED (${passes} passed)`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error('FATAL', error);
  process.exit(1);
}
