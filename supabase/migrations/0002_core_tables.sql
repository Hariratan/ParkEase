-- =============================================================================
-- ParkEase P07 — 0002 core tables
-- profiles, buildings, parking_locations, parking_status, feedback
-- =============================================================================

-- ---------------------------------------------------------------------------
-- profiles: one row per Supabase Auth user. Role lives here, not in the client.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 80),
  email text not null,
  registration_number text check (registration_number ~ '^[0-9]{6,12}$'),
  vehicle_preference public.vehicle_type,
  role public.user_role not null default 'student',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Student and administrator profiles. role is granted only by an administrator in SQL.';

-- ---------------------------------------------------------------------------
-- buildings: campus blocks referenced by the parking tables. Codes are stable
-- strings (B01, B3A, GH1 ...) so imports and links stay readable.
-- ---------------------------------------------------------------------------
create table public.buildings (
  code text primary key check (code ~ '^[A-Z0-9_]{2,16}$'),
  name text not null,
  zone text not null default 'landmarks',
  kind public.building_kind not null default 'academic',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- parking_locations: the catalogue students search.
-- No capacity or live occupancy column exists on purpose: the campus source
-- does not publish either, and this MVP does not measure them.
-- ---------------------------------------------------------------------------
create table public.parking_locations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(trim(code)) between 1 and 24),
  parking_code text,
  name text not null check (char_length(trim(name)) between 3 and 90),
  category public.parking_category not null,
  location_description text not null check (char_length(trim(location_description)) >= 3),
  primary_building_code text references public.buildings (code) on update cascade on delete set null,
  serves_building_codes text[] not null default '{}',
  vehicle_types public.vehicle_type[] not null default '{}',
  access_scope public.access_scope not null default 'restricted',
  rules text not null default '',
  authorised_users text,
  special_conditions text,
  timings text,
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  coordinates_verified boolean not null default false,
  is_published boolean not null default true,
  source_page text,
  source_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint parking_coordinates_pair
    check ((latitude is null) = (longitude is null)),
  constraint parking_coordinates_verified_requires_value
    check (not coordinates_verified or (latitude is not null and longitude is not null)),
  constraint parking_vehicle_types_not_empty
    check (array_length(vehicle_types, 1) is not null)
);

comment on column public.parking_locations.serves_building_codes is
  'Denormalised list of building codes this area serves; used for the building filter and backed by a GIN index.';
comment on column public.parking_locations.coordinates_verified is
  'FALSE means the map pin is a labelled placeholder, not a real campus coordinate.';

create index parking_locations_category_idx on public.parking_locations (category);
create index parking_locations_primary_building_idx on public.parking_locations (primary_building_code);
create index parking_locations_published_idx on public.parking_locations (is_published);
create index parking_locations_vehicle_types_idx on public.parking_locations using gin (vehicle_types);
create index parking_locations_serves_buildings_idx on public.parking_locations using gin (serves_building_codes);

-- ---------------------------------------------------------------------------
-- parking_status: the current manually recorded state of one area.
-- One row per area. Extensible later to a history table or sensor feed without
-- changing the student-facing shape.
-- ---------------------------------------------------------------------------
create table public.parking_status (
  id uuid primary key default gen_random_uuid(),
  parking_location_id uuid not null unique
    references public.parking_locations (id) on delete cascade,
  status public.availability_status not null default 'unverified',
  note text check (note is null or char_length(note) <= 240),
  source text not null default 'manual' check (char_length(trim(source)) between 2 and 40),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.parking_status is
  'Manually maintained availability. source = "manual" for administrator updates; seeded rows use "brochure import".';

create index parking_status_status_idx on public.parking_status (status);
create index parking_status_updated_at_idx on public.parking_status (updated_at desc);

-- ---------------------------------------------------------------------------
-- feedback: student submissions reviewed by administrators.
-- ---------------------------------------------------------------------------
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  parking_location_id uuid references public.parking_locations (id) on delete set null,
  category public.feedback_category not null,
  subject text not null check (char_length(trim(subject)) between 5 and 100),
  message text not null check (char_length(trim(message)) between 20 and 1000),
  contact_ok boolean not null default false,
  status public.feedback_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index feedback_status_created_idx on public.feedback (status, created_at desc);
create index feedback_user_idx on public.feedback (user_id, created_at desc);
create index feedback_parking_idx on public.feedback (parking_location_id);
