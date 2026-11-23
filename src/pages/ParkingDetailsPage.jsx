import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Compass,
  MapPin,
  MessageSquare,
  Navigation,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import { PageLoader } from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import CampusMap from '../components/map/CampusMap';
import ParkingCard from '../components/shared/ParkingCard';
import { AccessBadge, AvailabilityBadge, CategoryBadge, VehicleChip } from '../components/shared/Badges';
import { useParkingData } from '../hooks/useParkingData';
import { useRecentViews } from '../hooks/useRecentViews';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { resolveAvailability } from '../lib/availability';
import { directionsUrl, hasVerifiedCoordinates } from '../lib/geo';
import { formatCoordinates, formatDateTime, timeAgo, truncate } from '../lib/format';
import { ACCESS_MAP, ROUTES } from '../lib/constants';

export default function ParkingDetailsPage() {
  const { id } = useParams();
  const { locations, buildingsByCode, loading } = useParkingData();
  const { record } = useRecentViews();
  const [showAllBuildings, setShowAllBuildings] = useState(false);

  const location = useMemo(() => locations.find((item) => item.id === id), [locations, id]);

  useDocumentTitle(location?.name || 'Parking details');

  useEffect(() => {
    if (location) record(location.id);
  }, [location, record]);

  if (loading) return <PageLoader label="Loading parking details…" />;

  if (!location) {
    return (
      <EmptyState
        title="That parking area was not found"
        description="It may have been removed by an administrator, or the link is out of date."
        action={
          <Button to={ROUTES.find} variant="primary">
            Back to the finder
          </Button>
        }
      />
    );
  }

  const availability = resolveAvailability(location);
  const buildings = (location.servesBuildingCodes || [])
    .map((code) => buildingsByCode[code])
    .filter(Boolean);
  const primaryBuilding = buildingsByCode[location.primaryBuildingCode];
  const verified = hasVerifiedCoordinates(location);
  const directionLink = directionsUrl(location);

  const nearby = locations
    .filter(
      (item) =>
        item.id !== location.id &&
        (item.servesBuildingCodes || []).some((code) =>
          (location.servesBuildingCodes || []).includes(code),
        ),
    )
    .slice(0, 2);

  const distanceHint =
    verified && primaryBuilding
      ? 'Coordinates verified — walking directions are available.'
      : 'Coordinates are not verified, so ParkEase does not draw a route. Use the area description and campus signage.';

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', to: ROUTES.dashboard },
          { label: 'Find parking', to: ROUTES.find },
          { label: location.name },
        ]}
        eyebrow={`${location.categoryLabel} · ${location.parkingCode}`}
        title={location.name}
        description={location.location}
        actions={
          <>
            <Button to={ROUTES.find} variant="outline" icon={ArrowLeft}>
              Back
            </Button>
            <Button to={ROUTES.booking(location.id)} variant="accent" icon={CalendarCheck}>
              Book a slot
            </Button>
            <Button
              to={`${ROUTES.feedback}?parking=${location.id}`}
              variant="primary"
              icon={MessageSquare}
            >
              Report an issue
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Area information"
              description={`Recorded from ${location.sourceNote ? 'the campus parking source' : 'administrator data'}${
                location.sourcePage ? ` · printed page ${location.sourcePage}` : ''
              }`}
              icon={ClipboardList}
            />
            <CardBody className="pt-0">
              <div className="flex flex-wrap gap-2">
                <CategoryBadge category={location.category} />
                <AccessBadge scope={location.accessScope} />
                {(location.vehicleTypes || []).map((type) => (
                  <VehicleChip key={type} type={type} size="sm" />
                ))}
              </div>

              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                <Detail label="Where it is" icon={MapPin}>
                  {location.location}
                </Detail>
                <Detail label="Primary building" icon={Building2}>
                  {primaryBuilding ? primaryBuilding.name : 'Not linked to a building'}
                </Detail>
                <Detail label="Timings from source" icon={Clock3}>
                  {location.timings || 'Not stated in the source'}
                </Detail>
                <Detail label="Who may use it" icon={ShieldAlert}>
                  {ACCESS_MAP[location.accessScope]?.label || location.accessScope}
                </Detail>
                <Detail label="Coordinates" icon={Compass}>
                  {formatCoordinates(location.latitude, location.longitude)}
                  {!verified ? (
                    <span className="mt-1 block text-xs font-medium text-warning-700">
                      Not verified — map pin is approximate
                    </span>
                  ) : null}
                </Detail>
                <Detail label="Parking code" icon={ClipboardList}>
                  {location.parkingCode || location.code}
                </Detail>
              </dl>

              {location.servesBuildingCodes?.length ? (
                <div className="mt-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
                    Serves these buildings
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(showAllBuildings ? buildings : buildings.slice(0, 8)).map((building) => (
                      <Link
                        key={building.code}
                        to={`${ROUTES.find}?building=${building.code}`}
                        className="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-ink-soft transition hover:bg-navy-50 hover:text-navy-800"
                      >
                        {building.name}
                      </Link>
                    ))}
                    {buildings.length > 8 && !showAllBuildings ? (
                      <button
                        type="button"
                        onClick={() => setShowAllBuildings(true)}
                        className="rounded-full border border-surface-border px-2.5 py-1 text-xs font-medium text-navy-700 transition hover:bg-navy-50"
                      >
                        +{buildings.length - 8} more
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="mt-5 rounded-lg bg-surface-sunken px-3 py-2 text-xs text-ink-muted">
                  The source does not link this area to a specific building.
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Parking rules and restrictions"
              description="Reproduced from the campus parking source. Campus signage always takes precedence."
              icon={ShieldAlert}
            />
            <CardBody className="pt-0">
              <p className="text-sm leading-relaxed text-ink-soft">{location.rules || 'No rules recorded for this area.'}</p>

              {location.specialConditions ? (
                <div className="mt-4 rounded-xl border border-warning-100 bg-warning-50 p-3 text-sm text-warning-800">
                  <p className="font-semibold">Special condition</p>
                  <p className="mt-0.5 leading-relaxed">{location.specialConditions}</p>
                </div>
              ) : null}

              {location.authorisedUsers ? (
                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
                    Authorised users (source wording)
                  </p>
                  <p className="mt-1 rounded-lg bg-surface-sunken px-3 py-2 text-sm leading-relaxed text-ink-soft">
                    {location.authorisedUsers}
                  </p>
                </div>
              ) : null}

              <p className="mt-4 text-xs leading-relaxed text-ink-faint">
                Source: {location.sourceNote || 'Campus parking records'}
                {location.sourcePage ? ` · printed page ${location.sourcePage}` : ''}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Location on the campus map" icon={Compass} />
            <CardBody className="pt-0">
              <CampusMap
                locations={[location]}
                buildingsByCode={buildingsByCode}
                selectedId={location.id}
                onSelect={() => {}}
                heightClass="h-[300px]"
                showLegend={false}
              />
              <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                {distanceHint}
                {!verified ? ' The dashed pin is a placeholder, not a campus coordinate.' : ''}
              </p>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-surface-border p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-faint">
                  Recorded availability
                </h2>
                <AvailabilityBadge location={location} />
              </div>

              <div className="mt-4 flex items-start gap-3">
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    availability.status === 'available'
                      ? 'bg-success-50 text-success-600'
                      : availability.status === 'occupied'
                        ? 'bg-danger-50 text-danger-600'
                        : 'bg-warning-50 text-warning-600'
                  }`}
                >
                  {availability.status === 'available' ? (
                    <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                  ) : availability.status === 'occupied' ? (
                    <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                  ) : (
                    <TriangleAlert className="h-6 w-6" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <p className="text-base font-semibold text-ink">{availability.label}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                    {availability.description}
                  </p>
                </div>
              </div>

              <dl className="mt-4 space-y-2 border-t border-surface-border pt-3 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Last updated</dt>
                  <dd className="font-medium text-ink">
                    {availability.updatedAt ? formatDateTime(availability.updatedAt) : 'Never'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">How old</dt>
                  <dd className="font-medium text-ink">
                    {availability.updatedAt ? timeAgo(availability.updatedAt) : 'No update recorded'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Source</dt>
                  <dd className="font-medium text-ink">
                    {availability.source === 'manual' ? 'Manual administrator update' : availability.source || 'Not recorded'}
                  </dd>
                </div>
              </dl>

              {availability.note ? (
                <p className="mt-3 rounded-lg bg-surface-sunken px-3 py-2 text-xs leading-relaxed text-ink-muted">
                  {availability.note}
                </p>
              ) : null}
            </div>

            <div className="space-y-2 p-5">
              {directionLink ? (
                <Button href={directionLink} target="_blank" rel="noreferrer" className="w-full" icon={Navigation}>
                  Open walking directions
                </Button>
              ) : (
                <Button variant="outline" className="w-full" icon={Navigation} disabled>
                  Directions unavailable
                </Button>
              )}
              <p className="text-center text-[11px] leading-relaxed text-ink-faint">
                {directionLink
                  ? 'Opens OpenStreetMap in a new tab with verified coordinates.'
                  : 'Directions appear once an administrator marks verified coordinates for this area.'}
              </p>
            </div>
          </Card>

          <Alert tone="warning" title="Not live data">
            ParkEase does not use sensors, cameras or gate counters. This status is whatever an
            administrator last recorded, so a space can fill between the update and your arrival.
          </Alert>

          {nearby.length ? (
            <div>
              <h2 className="mb-3 text-sm font-semibold text-ink">Areas serving the same buildings</h2>
              <div className="space-y-4">
                {nearby.map((item) => (
                  <ParkingCard
                    key={item.id}
                    location={item}
                    buildingsByCode={buildingsByCode}
                    compact
                  />
                ))}
              </div>
            </div>
          ) : null}

          <Card className="bg-surface-sunken/70">
            <CardBody className="pt-5">
              <h2 className="text-sm font-semibold text-ink">Something wrong here?</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Send a correction or a problem report — administrators see it in the feedback queue.
              </p>
              <Button
                to={`${ROUTES.feedback}?parking=${location.id}`}
                variant="outline"
                size="sm"
                className="mt-3"
                icon={MessageSquare}
              >
                Send feedback
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>

      <p className="mt-8 text-center text-[11px] text-ink-faint">
        {truncate(location.name, 60)} · ParkEase {location.code} · Information is advisory
      </p>
    </>
  );
}

function Detail({ label, icon: Icon, children }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{label}</dt>
        <dd className="mt-0.5 text-sm leading-relaxed text-ink">{children}</dd>
      </div>
    </div>
  );
}
