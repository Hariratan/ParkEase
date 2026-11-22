import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, Marker, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { Navigation, X } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { campusMapConfig } from '../../lib/config';
import { ROUTES } from '../../lib/constants';
import { mapPosition } from '../../lib/geo';
import { resolveAvailability } from '../../lib/availability';
import { buildPinIcon, buildUserIcon } from './pinIcon';
import { AccessBadge, VehicleChip } from '../shared/Badges';

function MapController({ selectedPosition, focusSignal }) {
  const map = useMap();

  useEffect(() => {
    if (!selectedPosition) return;
    map.flyTo([selectedPosition.lat, selectedPosition.lng], Math.max(map.getZoom(), 16), {
      duration: 0.6,
    });
  }, [map, selectedPosition, focusSignal]);

  return null;
}

function MapAutoResize() {
  const map = useMap();

  useEffect(() => {
    // Leaflet measures its container once; grid/flex layouts settle later.
    const resize = () => map.invalidateSize();
    const timer = window.setTimeout(resize, 150);
    const observer = new ResizeObserver(resize);
    if (map.getContainer()) observer.observe(map.getContainer());
    window.addEventListener('resize', resize);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [map]);

  return null;
}

function MapEvents({ onMapClick }) {
  useMapEvents({
    click: () => onMapClick?.(),
  });
  return null;
}

export default function CampusMap({
  locations = [],
  buildingsByCode = {},
  selectedId = null,
  onSelect,
  userPosition = null,
  heightClass = 'h-[420px]',
  showLegend = true,
}) {
  const total = locations.length;

  const markers = useMemo(
    () =>
      locations.map((location, index) => {
        const availability = resolveAvailability(location);
        return {
          location,
          position: mapPosition(location, index, total),
          status: availability.status,
        };
      }),
    [locations, total],
  );

  const selected = markers.find((marker) => marker.location.id === selectedId);

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-surface-border bg-white ${heightClass}`}>
      <MapContainer
        center={[campusMapConfig.center.lat, campusMapConfig.center.lng]}
        zoom={campusMapConfig.zoom}
        scrollWheelZoom={false}
        className="h-full w-full"
        attributionControl
      >
        <TileLayer
          url={campusMapConfig.tileUrl}
          attribution={campusMapConfig.attribution}
          maxZoom={19}
        />
        <MapAutoResize />
        <MapController selectedPosition={selected?.position} focusSignal={selectedId} />
        <MapEvents onMapClick={() => onSelect?.(null)} />

        {userPosition ? (
          <Marker position={[userPosition.lat, userPosition.lng]} icon={buildUserIcon()}>
            <Tooltip direction="top">Your reported position</Tooltip>
          </Marker>
        ) : null}

        {markers.map(({ location, position, status }) => {
          const rawLabel = String(location.parkingCode || location.code || 'P')
            .replace(/^P-?/i, '')
            .slice(0, 4);
          const label = rawLabel || 'P';
          const building = buildingsByCode[location.primaryBuildingCode];
          return (
            <Marker
              key={location.id}
              position={[position.lat, position.lng]}
              icon={buildPinIcon({
                label,
                status,
                selected: location.id === selectedId,
                placeholder: position.isPlaceholder,
              })}
              eventHandlers={{ click: () => onSelect?.(location.id) }}
            >
              <Tooltip direction="top" offset={[0, -12]} opacity={1}>
                <span className="font-semibold">{location.name}</span>
              </Tooltip>
              <Popup>
                <div className="min-w-[200px]">
                  <p className="text-sm font-semibold text-ink">{location.name}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{location.location}</p>
                  {building ? (
                    <p className="mt-1 text-xs text-ink-muted">Near {building.name}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(location.vehicleTypes || []).slice(0, 2).map((type) => (
                      <VehicleChip key={type} type={type} size="sm" />
                    ))}
                  </div>
                  {position.isPlaceholder ? (
                    <p className="mt-2 rounded bg-warning-50 px-2 py-1 text-[11px] font-medium text-warning-700">
                      Approximate position — coordinates not verified
                    </p>
                  ) : null}
                  <Link
                    to={ROUTES.parking(location.id)}
                    className="mt-2 inline-block text-xs font-semibold text-navy-700 underline underline-offset-2"
                  >
                    Open parking details
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {showLegend ? (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[500] hidden rounded-xl border border-surface-border bg-white/95 px-3 py-2 text-[11px] shadow-card backdrop-blur sm:block">
          <p className="mb-1.5 flex items-center gap-1 font-semibold text-ink">
            <Navigation className="h-3 w-3 text-navy-600" aria-hidden="true" />
            Map key
          </p>
          <ul className="space-y-1 text-ink-muted">
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#067647]" aria-hidden="true" />
              Recorded available
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#b42318]" aria-hidden="true" />
              Recorded occupied
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1b3a5f]" aria-hidden="true" />
              Status unknown / unverified
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-ink-faint" aria-hidden="true" />
              Approximate position
            </li>
          </ul>
        </div>
      ) : null}

      {selected ? (
        <div className="absolute right-3 top-3 z-[500] max-w-[15rem] rounded-xl border border-surface-border bg-white/95 p-3 text-xs shadow-card backdrop-blur">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold leading-snug text-ink">{selected.location.name}</p>
            <button
              type="button"
              onClick={() => onSelect?.(null)}
              className="rounded p-0.5 text-ink-faint hover:bg-surface-muted"
              aria-label="Clear selection"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-1.5">
            <AccessBadge scope={selected.location.accessScope} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
