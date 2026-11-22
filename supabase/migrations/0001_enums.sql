-- =============================================================================
-- ParkEase P07 — 0001 enums
-- Enum types used across the schema. Enum values mirror the labels used by the
-- React client in src/lib/constants.js; change both together.
-- =============================================================================

create type public.user_role as enum ('student', 'admin');

create type public.building_kind as enum ('academic', 'hostel', 'landmark');

create type public.parking_category as enum (
  'vip',
  'reserved',
  'designated',
  'day',
  'hostel',
  'supplementary'
);

create type public.vehicle_type as enum (
  'two-wheeler',
  'four-wheeler',
  'bicycle',
  'ambulance',
  'not-specified'
);

create type public.access_scope as enum (
  'students',
  'staff',
  'residents',
  'visitors',
  'vendors',
  'mixed',
  'restricted'
);

-- Availability is deliberately limited to states a human can stand behind.
-- There is no "live" state because no sensor integration exists in this MVP.
create type public.availability_status as enum (
  'available',
  'occupied',
  'unknown',
  'unverified'
);

create type public.feedback_category as enum (
  'experience',
  'problem',
  'suggestion',
  'general'
);

create type public.feedback_status as enum ('new', 'in_review', 'resolved');

comment on type public.availability_status is
  'available/occupied = recorded by an administrator; unknown = no record; unverified = imported from the source, never confirmed.';
