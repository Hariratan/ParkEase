import { CATEGORY_MAP } from '../lib/constants';
import { titleCase } from '../lib/format';

/** Map a `parking_locations` row (with its joined status) to the UI shape. */
export function mapLocationRow(row) {
  if (!row) return null;
  const statusRow = Array.isArray(row.parking_status)
    ? row.parking_status[0]
    : row.parking_status;

  return {
    id: row.id,
    code: row.code,
    parkingCode: row.parking_code || row.code,
    name: row.name,
    category: row.category,
    categoryLabel: CATEGORY_MAP[row.category]?.label || titleCase(row.category || ''),
    location: row.location_description || '',
    primaryBuildingCode: row.primary_building_code || null,
    servesBuildingCodes: row.serves_building_codes || [],
    vehicleTypes: row.vehicle_types || [],
    accessScope: row.access_scope || 'restricted',
    rules: row.rules || '',
    timings: row.timings || '',
    authorisedUsers: row.authorised_users || '',
    specialConditions: row.special_conditions || '',
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    coordinatesVerified: Boolean(row.coordinates_verified),
    isPublished: row.is_published !== false,
    availability: {
      status: statusRow?.status || 'unknown',
      note: statusRow?.note || '',
      source: statusRow?.source || '',
      updatedAt: statusRow?.updated_at || null,
      updatedBy: statusRow?.updated_by || null,
    },
    sourcePage: row.source_page || '',
    sourceNote: row.source_note || '',
    updatedAt: row.updated_at || null,
    createdAt: row.created_at || null,
  };
}

/** Map the admin form payload to `parking_locations` columns. */
export function locationFormToRow(values) {
  const hasCoordinates =
    values.latitude !== '' && values.latitude != null && values.longitude !== '' && values.longitude != null;

  return {
    code: values.code.trim(),
    parking_code: (values.parkingCode || values.code).trim(),
    name: values.name.trim(),
    category: values.category,
    location_description: values.location.trim(),
    primary_building_code: values.primaryBuildingCode || null,
    serves_building_codes: values.servesBuildingCodes || [],
    vehicle_types: values.vehicleTypes,
    access_scope: values.accessScope,
    rules: (values.rules || '').trim(),
    timings: (values.timings || '').trim(),
    authorised_users: (values.authorisedUsers || '').trim(),
    special_conditions: (values.specialConditions || '').trim(),
    latitude: hasCoordinates ? Number(values.latitude) : null,
    longitude: hasCoordinates ? Number(values.longitude) : null,
    coordinates_verified: Boolean(hasCoordinates && values.coordinatesVerified),
    is_published: values.isPublished !== false,
    source_page: (values.sourcePage || '').trim(),
    source_note: (values.sourceNote || '').trim(),
  };
}

export function mapBuildingRow(row) {
  return {
    code: row.code,
    name: row.name,
    zone: row.zone,
    kind: row.kind,
    note: row.note || '',
  };
}

export function mapFeedbackRow(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    author_name: row.author_name || row.profiles?.full_name || 'ParkEase user',
    author_email: row.author_email || row.profiles?.email || '',
    parking_location_id: row.parking_location_id,
    parking_label: row.parking_locations?.name || null,
    category: row.category,
    subject: row.subject,
    message: row.message,
    status: row.status,
    contact_ok: row.contact_ok,
    created_at: row.created_at,
    is_sample: false,
  };
}

export function mapProfileRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    full_name: row.full_name || '',
    email: row.email || '',
    registration_number: row.registration_number || '',
    vehicle_preference: row.vehicle_preference || '',
    role: row.role || 'student',
    created_at: row.created_at,
  };
}
