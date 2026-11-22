import { supabase, isSupabaseConfigured } from './supabaseClient';
import * as demo from './demo/demoStore';
import { mapBuildingRow, mapLocationRow, locationFormToRow } from './mappers';
import { AppError, ERROR_CODES, toAppError } from '../lib/errors';
import { parseWithSchema, parkingSchema, availabilitySchema, uuidSchema } from '../lib/schemas';

const LOCATION_SELECT = '*, parking_status(status, note, source, updated_at, updated_by)';

/** Shape the admin form into the allow-listed payload the RPC accepts. */
function toRpcPayload(values) {
  const row = locationFormToRow(values);
  return {
    name: row.name,
    code: row.code,
    parkingCode: row.parking_code,
    category: row.category,
    accessScope: row.access_scope,
    location: row.location_description,
    primaryBuildingCode: row.primary_building_code,
    servesBuildingCodes: row.serves_building_codes,
    vehicleTypes: row.vehicle_types,
    rules: row.rules,
    timings: row.timings,
    authorisedUsers: row.authorised_users,
    specialConditions: row.special_conditions,
    latitude: row.latitude === null ? null : String(row.latitude),
    longitude: row.longitude === null ? null : String(row.longitude),
    coordinatesVerified: row.coordinates_verified,
    isPublished: row.is_published,
    sourcePage: row.source_page,
    sourceNote: row.source_note,
  };
}

/** ------------------------------- buildings ------------------------------ */

export async function listBuildings() {
  if (!isSupabaseConfigured) return demo.getBuildings();

  try {
    const { data, error } = await supabase
      .from('buildings')
      .select('code, name, zone, kind, note')
      .order('code', { ascending: true });

    if (error) throw toAppError(error);
    const buildings = (data || []).map(mapBuildingRow);
    return buildings.length ? buildings : demo.getBuildings();
  } catch (error) {
    throw toAppError(error);
  }
}

/** ---------------------------- parking locations -------------------------- */

export async function listParkingLocations({ includeUnpublished = false } = {}) {
  if (!isSupabaseConfigured) return demo.listLocations({ includeUnpublished });

  try {
    let query = supabase.from('parking_locations').select(LOCATION_SELECT).order('code');
    if (!includeUnpublished) query = query.eq('is_published', true);

    const { data, error } = await query;
    if (error) throw toAppError(error);
    return (data || []).map(mapLocationRow);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function getParkingLocation(id) {
  if (!isSupabaseConfigured) return demo.getLocation(id);

  try {
    const { data, error } = await supabase
      .from('parking_locations')
      .select(LOCATION_SELECT)
      .eq('id', id)
      .maybeSingle();

    if (error) throw toAppError(error);
    return mapLocationRow(data);
  } catch (error) {
    throw toAppError(error);
  }
}

/** ------------------------------ admin writes ---------------------------- */

export async function createParkingLocation(values) {
  if (!isSupabaseConfigured) {
    return demo.createLocation({
      ...values,
      latitude: values.latitude === '' ? null : Number(values.latitude),
      longitude: values.longitude === '' ? null : Number(values.longitude),
      categoryLabel: values.category,
    });
  }

  const parsed = parseWithSchema(parkingSchema, { servesBuildingCodes: [], ...values });
  if (!parsed.success) {
    throw new AppError('Please check the information you entered.', {
      code: ERROR_CODES.validation,
      fieldErrors: parsed.fieldErrors,
    });
  }

  try {
    const { data, error } = await supabase.rpc('admin_save_parking', {
      p_id: null,
      p_payload: toRpcPayload(values),
    });
    if (error) throw toAppError(error);
    return mapLocationRow(data);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function updateParkingLocation(id, values) {
  if (!isSupabaseConfigured) {
    return demo.updateLocation(id, {
      ...values,
      latitude: values.latitude === '' ? null : Number(values.latitude),
      longitude: values.longitude === '' ? null : Number(values.longitude),
      categoryLabel: values.category,
    });
  }

  const idCheck = uuidSchema.safeParse(id);
  if (!idCheck.success) {
    throw new AppError('That parking area could not be found.', { code: ERROR_CODES.notFound });
  }

  const parsed = parseWithSchema(parkingSchema, { servesBuildingCodes: [], ...values });
  if (!parsed.success) {
    throw new AppError('Please check the information you entered.', {
      code: ERROR_CODES.validation,
      fieldErrors: parsed.fieldErrors,
    });
  }

  try {
    const { data, error } = await supabase.rpc('admin_save_parking', {
      p_id: id,
      p_payload: toRpcPayload(values),
    });
    if (error) throw toAppError(error);
    return mapLocationRow(data);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function deleteParkingLocation(id) {
  if (!isSupabaseConfigured) {
    demo.deleteLocation(id);
    return;
  }

  const idCheck = uuidSchema.safeParse(id);
  if (!idCheck.success) {
    throw new AppError('That parking area could not be found.', { code: ERROR_CODES.notFound });
  }

  try {
    const { error } = await supabase.rpc('admin_delete_parking', { p_id: id });
    if (error) throw toAppError(error);
  } catch (error) {
    throw toAppError(error);
  }
}

/** ------------------------------ availability ---------------------------- */

export async function setParkingAvailability(id, { status, note = '' }) {
  if (!isSupabaseConfigured) return demo.setAvailability(id, { status, note });

  const idCheck = uuidSchema.safeParse(id);
  if (!idCheck.success) {
    throw new AppError('That parking area could not be found.', { code: ERROR_CODES.notFound });
  }

  const parsed = parseWithSchema(availabilitySchema, { status, note });
  if (!parsed.success) {
    throw new AppError('Please check the information you entered.', {
      code: ERROR_CODES.validation,
      fieldErrors: parsed.fieldErrors,
    });
  }

  try {
    const { data, error } = await supabase.rpc('admin_set_availability', {
      p_parking_location_id: id,
      p_status: parsed.data.status,
      p_note: parsed.data.note || null,
    });
    if (error) throw toAppError(error);
    return {
      status: data.status,
      note: data.note,
      source: data.source,
      updatedAt: data.updated_at,
    };
  } catch (error) {
    throw toAppError(error);
  }
}

/** -------------------------------- statistics ---------------------------- */

export async function getDashboardStats() {
  if (!isSupabaseConfigured) return demo.getStats();

  try {
    const [locationsResult, feedbackResult] = await Promise.all([
      supabase.from('parking_locations').select('id, is_published, coordinates_verified, category'),
      supabase.from('feedback').select('id, status'),
    ]);

    if (locationsResult.error) throw toAppError(locationsResult.error);
    if (feedbackResult.error) throw toAppError(feedbackResult.error);

    const locations = locationsResult.data || [];
    const feedback = feedbackResult.data || [];

    const { data: statuses, error: statusError } = await supabase
      .from('parking_status')
      .select('parking_location_id, status');
    if (statusError) throw toAppError(statusError);

    const statusById = new Map((statuses || []).map((row) => [row.parking_location_id, row.status]));
    const availability = { available: 0, occupied: 0, unknown: 0, unverified: 0 };
    locations.forEach((location) => {
      const status = statusById.get(location.id) || 'unverified';
      availability[status] = (availability[status] || 0) + 1;
    });

    return {
      total: locations.length,
      published: locations.filter((item) => item.is_published).length,
      verifiedCoordinates: locations.filter((item) => item.coordinates_verified).length,
      availability,
      feedbackNew: feedback.filter((item) => item.status === 'new').length,
      feedbackTotal: feedback.length,
    };
  } catch (error) {
    throw toAppError(error);
  }
}
