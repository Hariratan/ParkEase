import L from 'leaflet';

/**
 * Circular HTML pins are used instead of Leaflet's default marker image, which
 * avoids bundler asset issues and lets the app show availability at a glance.
 */
export function buildPinIcon({ label, status = 'unknown', selected = false, placeholder = false }) {
  const classes = [
    'parkease-pin',
    `parkease-pin--${status}`,
    selected ? 'parkease-pin--selected' : '',
    placeholder ? 'parkease-pin--placeholder' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return L.divIcon({
    className: 'parkease-pin-wrapper !bg-transparent !border-0',
    html: `<span class="${classes}" aria-hidden="true">${label}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

export function buildUserIcon() {
  return L.divIcon({
    className: '!bg-transparent !border-0',
    html: '<span class="parkease-user-dot" aria-hidden="true"></span>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}
