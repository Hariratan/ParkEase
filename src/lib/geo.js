import { campusMapConfig } from './config';

const EARTH_RADIUS_M = 6371000;

export function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance in metres. */
export function distanceInMetres(a, b) {
  if (!a || !b) return null;
  const lat1 = Number(a.lat ?? a.latitude);
  const lng1 = Number(a.lng ?? a.longitude);
  const lat2 = Number(b.lat ?? b.latitude);
  const lng2 = Number(b.lng ?? b.longitude);
  if ([lat1, lng1, lat2, lng2].some((value) => !Number.isFinite(value))) return null;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h)));
}

export function formatDistance(metres) {
  if (metres == null) return null;
  if (metres < 1000) return `${metres} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

/**
 * Deterministic placeholder position for a parking area that has no verified
 * coordinates. Pins are laid out on a readable grid around the approximate map
 * centre, ALWAYS labelled as approximate, and administrators replace them with
 * real coordinates in the admin console.
 */
export function placeholderPosition(index, total = 35) {
  const { center } = campusMapConfig;
  const columns = Math.max(1, Math.ceil(Math.sqrt(Math.max(total, 1))));
  const rows = Math.max(1, Math.ceil(Math.max(total, 1) / columns));
  const spacing = 0.0024; // roughly 260 m between placeholder pins
  const col = index % columns;
  const row = Math.floor(index / columns);

  return {
    lat: center.lat + (row - (rows - 1) / 2) * spacing,
    lng: center.lng + (col - (columns - 1) / 2) * spacing * 1.2,
  };
}

export function hasVerifiedCoordinates(location) {
  return Boolean(
    location?.coordinatesVerified &&
      Number.isFinite(Number(location.latitude)) &&
      Number.isFinite(Number(location.longitude)),
  );
}

export function mapPosition(location, index = 0, total = 35) {
  if (hasVerifiedCoordinates(location)) {
    return {
      lat: Number(location.latitude),
      lng: Number(location.longitude),
      isPlaceholder: false,
    };
  }
  return { ...placeholderPosition(index, total), isPlaceholder: true };
}

export function directionsUrl(location) {
  if (!hasVerifiedCoordinates(location)) return null;
  const lat = Number(location.latitude);
  const lng = Number(location.longitude);
  return `https://www.openstreetmap.org/directions?from=&to=${lat}%2C${lng}#map=18/${lat}/${lng}`;
}

export function userPositionFromGeolocation(position) {
  if (!position?.coords) return null;
  const { latitude, longitude, accuracy } = position.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { lat: latitude, lng: longitude, accuracy };
}
