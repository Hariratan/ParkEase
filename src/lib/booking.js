/**
 * Pure booking helpers.
 *
 * Everything here is deterministic and unit-tested; the database remains the
 * only source of truth for availability, durations and expiry.
 */

export const VEHICLE_BOOKING_TYPES = [
  {
    value: 'four-wheeler',
    label: 'Four Wheeler',
    short: 'Cars',
    codePrefix: 'C',
    description: 'Cars, SUVs and vans',
  },
  {
    value: 'two-wheeler',
    label: 'Two Wheeler',
    short: 'Bikes',
    codePrefix: 'B',
    description: 'Scooters, motorcycles and mopeds',
  },
];

export const BOOKING_VEHICLE_LABELS = VEHICLE_BOOKING_TYPES.reduce((acc, item) => {
  acc[item.value] = item.label;
  return acc;
}, {});

export const SLOT_STATUS = {
  available: {
    label: 'Available',
    legend: 'Available',
    tone: 'success',
    description: 'free to book',
  },
  booked: {
    label: 'Booked',
    legend: 'Booked',
    tone: 'danger',
    description: 'booked by another student',
  },
  held: {
    label: 'On hold',
    legend: 'On hold',
    tone: 'warning',
    description: 'being confirmed by another student',
  },
  myhold: {
    label: 'Selected',
    legend: 'Your selection',
    tone: 'accent',
    description: 'selected by you',
  },
  inactive: {
    label: 'Out of service',
    legend: 'Out of service',
    tone: 'neutral',
    description: 'not available for booking',
  },
};

/** Visual state of one slot, combining the server status with ownership. */
export function slotVisualState(slot) {
  if (!slot) return 'inactive';
  if (slot.heldByMe) return 'myhold';
  if (slot.status === 'held') return 'held';
  if (slot.status === 'booked') return 'booked';
  if (slot.status === 'inactive') return 'inactive';
  return 'available';
}

export function slotLabel(code) {
  return String(code || '').replace(/^([CB])0*(\d+)$/, (_, prefix, number) => `${prefix}${number.padStart(3, '0')}`);
}

/** 1…max as selectable durations, capped to a sane number of chips. */
export function durationOptions(minHours = 1, maxHours = 6) {
  const min = Math.max(1, Number(minHours) || 1);
  const max = Math.min(24, Math.max(min, Number(maxHours) || min));
  const options = [];
  for (let hours = min; hours <= max; hours += 1) options.push(hours);
  return options;
}

/** Remaining milliseconds, never negative. */
export function remainingMs(expiresAt, now = Date.now()) {
  if (!expiresAt) return 0;
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return 0;
  return Math.max(0, end - now);
}

/** mm:ss for the hold countdown. */
export function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** "2h 15m left" for a booking. */
export function formatDurationLeft(ms) {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60000));
  if (totalMinutes === 0) return 'Ended';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min left`;
  if (minutes === 0) return `${hours}h left`;
  return `${hours}h ${minutes}m left`;
}

export function paginate(items, page, perPage) {
  const list = Array.isArray(items) ? items : [];
  const size = Math.max(1, perPage);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return {
    items: list.slice(start, start + size),
    page: current,
    pages,
    total: list.length,
    from: list.length === 0 ? 0 : start + 1,
    to: Math.min(start + size, list.length),
  };
}

export function summariseSlots(slots = []) {
  return slots.reduce(
    (acc, slot) => {
      const state = slotVisualState(slot);
      acc[state] = (acc[state] || 0) + 1;
      return acc;
    },
    { available: 0, booked: 0, held: 0, myhold: 0, inactive: 0 },
  );
}

export const BOOKING_STATUS = {
  active: { label: 'Active', tone: 'success' },
  expired: { label: 'Expired', tone: 'neutral' },
  released: { label: 'Released', tone: 'info' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export function bookingStatusMeta(status) {
  return BOOKING_STATUS[status] || { label: 'Unknown', tone: 'neutral' };
}

/** Extensions allowed from the current state: 1…min(maxExtension, headroom). */
export function extensionOptions({ durationHours, maxDurationHours, maxExtensionHours }) {
  const used = Number(durationHours) || 0;
  const cap = Math.min(Number(maxExtensionHours) || 0, (Number(maxDurationHours) || 0) - used);
  if (cap < 1) return [];
  return Array.from({ length: cap }, (_, index) => index + 1);
}

/** A stable key for one confirmation attempt (server-side idempotency). */
export function createIdempotencyKey() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `bk-${crypto.randomUUID()}`;
    }
  } catch {
    // fall through to the timestamp key
  }
  return `bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Local time on the user's device, labelled as such by the caller. */
export function formatClock(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatBookingWindow(startsAt, expiresAt) {
  if (!startsAt || !expiresAt) return '—';
  return `${formatClock(startsAt)} – ${formatClock(expiresAt)}`;
}
