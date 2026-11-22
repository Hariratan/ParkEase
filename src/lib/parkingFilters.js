const AVAILABILITY_WEIGHT = {
  available: 0,
  unknown: 1,
  unverified: 2,
  occupied: 3,
};

const ACCESS_WEIGHT = {
  students: 0,
  mixed: 1,
  staff: 2,
  residents: 2,
  visitors: 3,
  vendors: 3,
  restricted: 4,
};

function normalize(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function buildingNamesFor(location, buildingsByCode) {
  return (location.servesBuildingCodes || [])
    .map((code) => {
      const building = buildingsByCode?.[code];
      return building ? `${building.name} ${building.note || ''}` : code;
    })
    .join(' ');
}

/**
 * Searchable text for one parking area. Kept pure so it can be unit tested.
 */
export function buildSearchIndex(location, buildingsByCode = {}) {
  return normalize(
    [
      location.name,
      location.code,
      location.parkingCode,
      location.location,
      location.categoryLabel,
      location.rules,
      location.authorisedUsers,
      location.timings,
      buildingNamesFor(location, buildingsByCode),
    ]
      .filter(Boolean)
      .join(' '),
  );
}

export function matchesQuery(location, query, buildingsByCode = {}) {
  const needle = normalize(query);
  if (!needle) return true;
  const haystack = buildSearchIndex(location, buildingsByCode);
  return needle.split(' ').every((token) => haystack.includes(token));
}

export function matchesVehicle(location, vehicleType) {
  if (!vehicleType) return true;
  const types = location.vehicleTypes || [];
  return types.includes(vehicleType) || types.includes('not-specified');
}

export function matchesBuilding(location, buildingCode) {
  if (!buildingCode) return true;
  return (location.servesBuildingCodes || []).includes(buildingCode);
}

export function matchesCategory(location, category) {
  if (!category) return true;
  return location.category === category;
}

export function matchesAccess(location, accessScope) {
  if (!accessScope) return true;
  return location.accessScope === accessScope;
}

export function matchesAvailability(location, availabilityStatus) {
  if (!availabilityStatus) return true;
  return (location.availability?.status || 'unknown') === availabilityStatus;
}

export function matchesFilters(location, filters = {}, buildingsByCode = {}) {
  return (
    matchesQuery(location, filters.query, buildingsByCode) &&
    matchesVehicle(location, filters.vehicleType) &&
    matchesBuilding(location, filters.buildingCode) &&
    matchesCategory(location, filters.category) &&
    matchesAccess(location, filters.accessScope) &&
    matchesAvailability(location, filters.availability)
  );
}

function scoreLocation(location, filters = {}) {
  let score = 0;
  const availability = location.availability?.status || 'unknown';
  // Access matters more than a stale status: a restricted area a student may not
  // use should never outrank a student-accessible one.
  score += (AVAILABILITY_WEIGHT[availability] ?? 2) * 8;
  score += (ACCESS_WEIGHT[location.accessScope] ?? 3) * 14;

  if (filters.vehicleType) {
    const types = location.vehicleTypes || [];
    if (types.includes(filters.vehicleType)) score -= 6;
    if (types.includes('not-specified')) score += 3;
  }
  if (location.coordinatesVerified) score -= 2;
  if (location.category === 'day') score -= 1;
  return score;
}

/**
 * Filter + rank parking areas for the student finder.
 * Pure function: no network, no storage, easy to test.
 */
export function filterAndRankParking(locations = [], buildingsByCode = {}, filters = {}) {
  return locations
    .filter((location) => matchesFilters(location, filters, buildingsByCode))
    .map((location) => ({ location, score: scoreLocation(location, filters) }))
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return String(a.location.name).localeCompare(String(b.location.name));
    })
    .map((entry) => entry.location);
}

export function hasActiveFilters(filters = {}) {
  return Boolean(
    filters.query ||
      filters.vehicleType ||
      filters.buildingCode ||
      filters.category ||
      filters.accessScope ||
      filters.availability,
  );
}
