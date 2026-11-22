import { AVAILABILITY_MAP } from './constants';
import { isStale } from './format';

/**
 * Normalise the availability block of a parking location.
 * Never invents a status: an area with no record is "unknown" and one that
 * was only imported from the source is "unverified".
 */
export function resolveAvailability(location) {
  const raw = location?.availability || {};
  const status = AVAILABILITY_MAP[raw.status] ? raw.status : 'unknown';
  const meta = AVAILABILITY_MAP[status];

  // An imported record is not a status update: nobody has confirmed it yet, so
  // no "last updated" time is shown for it.
  const isStatusUpdate = status !== 'unverified';

  return {
    status,
    label: meta.label,
    description: meta.description,
    tone: meta.tone,
    note: raw.note || '',
    source: raw.source || '',
    updatedAt: isStatusUpdate ? raw.updatedAt || null : null,
    updatedBy: raw.updatedBy || null,
    isStale: status === 'available' || status === 'occupied' ? isStale(raw.updatedAt) : false,
    isRecorded: Boolean(raw.updatedAt),
    isActionable: status === 'available' || status === 'occupied',
  };
}

export function availabilitySummaryText(location) {
  const availability = resolveAvailability(location);
  if (availability.status === 'available') {
    return availability.isStale
      ? 'Recorded as available, but the update is older than a day.'
      : 'Recorded as available by an administrator.';
  }
  if (availability.status === 'occupied') {
    return 'Recorded as full by an administrator.';
  }
  if (availability.status === 'unverified') {
    return 'No current status has been recorded for this area.';
  }
  return 'Availability is unknown. This is not live sensor data.';
}

export function summariseAvailability(locations = []) {
  const counts = { available: 0, occupied: 0, unknown: 0, unverified: 0 };
  locations.forEach((location) => {
    const status = resolveAvailability(location).status;
    counts[status] += 1;
  });
  return counts;
}
