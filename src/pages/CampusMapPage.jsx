import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, LocateFixed, MapPin, Navigation, TriangleAlert } from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import CampusMap from '../components/map/CampusMap';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Alert from '../components/ui/Alert';
import Spinner from '../components/ui/Spinner';
import { ErrorState } from '../components/ui/EmptyState';
import { AvailabilityBadge, CategoryBadge, VehicleChip } from '../components/shared/Badges';
import { useParkingData } from '../hooks/useParkingData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useToast } from '../context/ToastContext';
import { ACCESS_MAP, ROUTES } from '../lib/constants';
import { formatCoordinates, truncate } from '../lib/format';
import { userPositionFromGeolocation } from '../lib/geo';

export default function CampusMapPage() {
  useDocumentTitle('Campus map');
  const { locations, buildingsByCode, loading, error, reload } = useParkingData();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [selectedId, setSelectedId] = useState(searchParams.get('focus') || null);
  const [userPosition, setUserPosition] = useState(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const focus = searchParams.get('focus');
    if (focus) setSelectedId(focus);
  }, [searchParams]);

  const selected = useMemo(
    () => locations.find((location) => location.id === selectedId) || null,
    [locations, selectedId],
  );

  const handleSelect = (id) => {
    setSelectedId(id);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set('focus', id);
        else next.delete('focus');
        return next;
      },
      { replace: true },
    );
  };

  const locateUser = () => {
    if (!('geolocation' in navigator)) {
      toast.error('Location not available', 'This browser does not expose a location service.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = userPositionFromGeolocation(position);
        setUserPosition(next);
        setLocating(false);
        if (next) {
          toast.success(
            'Position added to the map',
            `Accurate to about ${Math.round(next.accuracy || 0)} m. It is used on this screen only.`,
          );
        }
      },
      () => {
        setLocating(false);
        toast.warning(
          'Location permission declined',
          'You can still browse the map and open any parking area.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  return (
    <>
      <PageHeader
        eyebrow="Campus map"
        title="See every parking area on the map"
        description="Select a pin to read its rules and recorded status. Pins stay dashed while a parking area has no verified coordinates."
        actions={
          <>
            <Button variant="outline" icon={LocateFixed} onClick={locateUser} loading={locating}>
              {userPosition ? 'Update my position' : 'Show my position'}
            </Button>
            <Button to={ROUTES.find} icon={ArrowRight} variant="primary">
              List view
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {error ? (
            <ErrorState title="The map data could not be loaded" description={error} onRetry={reload} />
          ) : loading ? (
            <div className="flex h-[420px] items-center justify-center rounded-2xl border border-surface-border bg-white">
              <Spinner className="h-8 w-8" label="Loading campus map" />
            </div>
          ) : (
            <CampusMap
              locations={locations}
              buildingsByCode={buildingsByCode}
              selectedId={selectedId}
              onSelect={handleSelect}
              userPosition={userPosition}
              heightClass="h-[440px] sm:h-[520px]"
            />
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-ink-muted sm:hidden">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#067647]" aria-hidden="true" />
              Available
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#b42318]" aria-hidden="true" />
              Occupied
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1b3a5f]" aria-hidden="true" />
              Unknown
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-ink-faint" aria-hidden="true" />
              Approximate
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <Badge tone="warning" icon={TriangleAlert}>
              Coordinates not verified
            </Badge>
            <span>
              Marker positions are approximate placeholders. An administrator can set real
              coordinates per area in the admin console.
            </span>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          {selected ? (
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <CategoryBadge category={selected.category} />
                <AvailabilityBadge location={selected} />
              </div>
              <h2 className="mt-2.5 text-lg font-semibold leading-snug text-ink">{selected.name}</h2>
              <p className="mt-1 text-sm text-ink-muted">{selected.location}</p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {(selected.vehicleTypes || []).map((type) => (
                  <VehicleChip key={type} type={type} size="sm" />
                ))}
              </div>

              <dl className="mt-4 space-y-2 border-t border-surface-border pt-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Coordinates</dt>
                  <dd className="text-right font-medium text-ink">
                    {formatCoordinates(selected.latitude, selected.longitude)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Access</dt>
                  <dd className="text-right font-medium text-ink">
                      {ACCESS_MAP[selected.accessScope]?.label || selected.accessScope}
                    </dd>
                </div>
              </dl>

              <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-ink-faint">
                {truncate(selected.rules, 160)}
              </p>

              <Button to={ROUTES.parking(selected.id)} variant="primary" className="mt-4 w-full" iconRight={ArrowRight}>
                Open full details
              </Button>
            </Card>
          ) : (
            <Card className="p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <MapPin className="h-4 w-4 text-navy-600" aria-hidden="true" />
                No area selected
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                Tap a pin to see the parking name, vehicle types and recorded status here. You can also
                pick an area from the list below.
              </p>
              <Button to={ROUTES.find} variant="outline" className="mt-4 w-full">
                Filter the list instead
              </Button>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-surface-border px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">All recorded areas</h2>
              <span className="text-xs text-ink-faint">{locations.length}</span>
            </div>
            <ul className="max-h-[320px] divide-y divide-surface-border overflow-y-auto">
              {locations.map((location) => (
                <li key={location.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(location.id)}
                    className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition hover:bg-surface-sunken/60 ${
                      location.id === selectedId ? 'bg-navy-50/70' : ''
                    }`}
                  >
                    <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-ink">{location.name}</span>
                      <span className="block truncate text-[11px] text-ink-muted">{location.location}</span>
                    </span>
                    <span className="shrink-0 text-[10px] font-bold text-ink-faint">{location.parkingCode}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Alert tone="info" title="Directions">
            Walking directions open from a parking area’s detail page once its coordinates are marked
            verified. Until then ParkEase will not guess a route.
          </Alert>

          <p className="text-center text-[11px] text-ink-faint">
            Map data ©{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              className="underline underline-offset-2"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap
            </a>{' '}
            contributors.
          </p>
        </div>
      </div>
    </>
  );
}
