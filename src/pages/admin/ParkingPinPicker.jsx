import { useState } from 'react';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { campusMapConfig } from '../../lib/config';
import { buildPinIcon } from '../../components/map/pinIcon';
import Button from '../../components/ui/Button';
import { Crosshair } from 'lucide-react';

function ClickHandler({ onPick }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

/**
 * Small map used by administrators to set verified coordinates.
 * A click places the pin; the numbers can also be typed in the form.
 */
export default function ParkingPinPicker({ latitude, longitude, onChange, label }) {
  const hasPoint = latitude !== '' && latitude != null && longitude !== '' && longitude != null;
  const center = hasPoint
    ? [Number(latitude), Number(longitude)]
    : [campusMapConfig.center.lat, campusMapConfig.center.lng];

  const [mapKey, setMapKey] = useState(0);

  const handlePick = (lat, lng) => {
    onChange({
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
      coordinatesVerified: true,
    });
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">{label || 'Pick the position on the map'}</p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={Crosshair}
            onClick={() => {
              onChange({ latitude: '', longitude: '', coordinatesVerified: false });
              setMapKey((key) => key + 1);
            }}
          >
            Clear pin
          </Button>
        </div>
      </div>

      <div className="h-[260px] overflow-hidden rounded-xl border border-surface-border">
        <MapContainer
          key={mapKey}
          center={center}
          zoom={hasPoint ? 17 : campusMapConfig.zoom}
          scrollWheelZoom={false}
          className="h-full w-full"
        >
          <TileLayer url={campusMapConfig.tileUrl} attribution={campusMapConfig.attribution} />
          <ClickHandler onPick={handlePick} />
          {hasPoint ? (
            <Marker
              position={[Number(latitude), Number(longitude)]}
              icon={buildPinIcon({ label: 'P', selected: true })}
            />
          ) : null}
        </MapContainer>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-faint">
        Tap the map to place the parking area. Only set a verified position when campus security has
        confirmed it — the map you see is OpenStreetMap, not an official campus plan.
      </p>
    </div>
  );
}
