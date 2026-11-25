/**
 * Booking service — every call goes through a validated Postgres function.
 *
 * The browser never decides availability, expiry or ownership: those live in
 * supabase/migrations/0010_parking_bookings.sql. This layer only maps requests
 * and turns database errors into messages a student can act on.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { AppError, ERROR_CODES, toAppError } from '../lib/errors';

const PREVIEW_MESSAGE =
  'Slot booking works when ParkEase is connected to its Supabase project. You are viewing the offline preview.';

/** Messages written for students by the booking functions. */
const SAFE_BOOKING_MESSAGE =
  /^(You already have|You need to sign in|That slot|That booking|Your slot hold|Your booking|Choose a|This booking|That would make|Another booking|Slot booking is|You can only|You do not have permission|Please check|Cannot reduce|Cannot set|Delete at most|Select at least|Confirm your email|A slot and its new state)/i;

function toBookingError(error) {
  const message = String(error?.message || '');
  if (SAFE_BOOKING_MESSAGE.test(message) && message.length <= 180) {
    const code = String(error?.hint || '').includes('already_booked')
      ? ERROR_CODES.conflict
      : String(error?.hint || '').includes('slot_taken')
        ? ERROR_CODES.conflict
        : ERROR_CODES.validation;
    return new AppError(message, { code, cause: error });
  }
  return toAppError(error);
}

function requireBackend() {
  if (!isSupabaseConfigured || !supabase) {
    throw new AppError(PREVIEW_MESSAGE, { code: ERROR_CODES.unknown });
  }
}

async function callRpc(fn, args) {
  requireBackend();
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw toBookingError(error);
    return data;
  } catch (error) {
    throw error instanceof AppError ? error : toBookingError(error);
  }
}

/** Slot grid + counts + my hold/booking, for one area and vehicle type. */
export async function getBookingBoard(locationId, vehicleType) {
  return callRpc('get_booking_board', {
    p_parking_location_id: locationId,
    p_vehicle_type: vehicleType,
  });
}

export async function createBookingHold(slotId) {
  return callRpc('create_booking_hold', { p_slot_id: slotId });
}

export async function releaseBookingHold(holdId) {
  return callRpc('release_booking_hold', { p_hold_id: holdId });
}

export async function confirmBooking(holdId, durationHours, idempotencyKey) {
  return callRpc('confirm_booking', {
    p_hold_id: holdId,
    p_duration_hours: durationHours,
    p_idempotency_key: idempotencyKey,
  });
}

export async function getMyBookings(limit = 20) {
  return callRpc('get_my_bookings', { p_history_limit: limit });
}

export async function releaseBooking(bookingId) {
  return callRpc('release_booking', { p_booking_id: bookingId });
}

export async function extendBooking(bookingId, extraHours) {
  return callRpc('extend_booking', { p_booking_id: bookingId, p_extra_hours: extraHours });
}

export async function listNotifications(limit = 30) {
  return callRpc('list_my_notifications', { p_limit: limit });
}

export async function markNotificationsRead(notificationId = null) {
  return callRpc('mark_notifications_read', { p_notification_id: notificationId });
}

export async function adminListBookings(status = null, limit = 50) {
  return callRpc('admin_list_bookings', { p_status: status, p_limit: limit });
}

export async function adminCancelBooking(bookingId, reason = null) {
  return callRpc('admin_cancel_booking', { p_booking_id: bookingId, p_reason: reason });
}

export async function adminUpdateBookingSettings(payload) {
  return callRpc('admin_update_booking_settings', { p_payload: payload });
}

/**
 * Archive historical bookings. The database refuses an active or still-running
 * booking per row and reports every skip, so the caller can show exactly what
 * happened instead of guessing.
 *
 * @returns {Promise<{requested:number, deletedCount:number, deletedIds:string[],
 *   skipped:Array<{id:string, slotCode:string|null, reason:string}>, result:string}>}
 */
export async function adminDeleteBookings(bookingIds, reason = null) {
  const ids = Array.isArray(bookingIds) ? bookingIds.filter(Boolean) : [];
  if (ids.length === 0) {
    throw new AppError('Select at least one booking to delete.', {
      code: ERROR_CODES.validation,
    });
  }
  return callRpc('admin_delete_bookings', {
    p_booking_ids: ids,
    p_reason: reason ?? null,
  });
}

export async function adminSetSlotActive(slotId, active) {
  return callRpc('admin_set_slot_active', { p_slot_id: slotId, p_active: active });
}

/** Current booking configuration (read-only for the admin form). */
export async function getBookingSettings() {
  requireBackend();
  try {
    const { data, error } = await supabase.from('booking_settings').select('*').maybeSingle();
    if (error) throw toBookingError(error);
    return data;
  } catch (error) {
    throw error instanceof AppError ? error : toBookingError(error);
  }
}

export { PREVIEW_MESSAGE };
