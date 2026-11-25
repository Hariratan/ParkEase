import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bike,
  CalendarCheck,
  Building2,
  Car,
  Compass,
  History,
  Map as MapIcon,
  MapPin,
  Search,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import ParkingCard from '../components/shared/ParkingCard';
import PortfolioCard from '../components/shared/PortfolioCard';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Alert from '../components/ui/Alert';
import { ParkingCardSkeleton, Skeleton } from '../components/ui/Spinner';
import { ErrorState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useParkingData } from '../hooks/useParkingData';
import { useRecentViews } from '../hooks/useRecentViews';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useTicker } from '../hooks/useBookingBoards';
import { getMyBookings } from '../services/bookingService';
import { BOOKING_VEHICLE_LABELS, formatDurationLeft, remainingMs } from '../lib/booking';
import { filterAndRankParking } from '../lib/parkingFilters';
import { summariseAvailability } from '../lib/availability';
import { appInfo } from '../lib/config';
import { ROUTES, VEHICLE_TYPES } from '../lib/constants';
import { classNames } from '../lib/format';

const VEHICLE_ICONS = { 'two-wheeler': Bike, 'four-wheeler': Car };

/** Compact "you are parked now" strip; hidden when there is no active booking. */
function ActiveBookingStrip() {
  const [booking, setBooking] = useState(null);
  const now = useTicker(Boolean(booking));

  useEffect(() => {
    let alive = true;
    getMyBookings(1)
      .then((payload) => {
        if (alive) setBooking(payload?.active || null);
      })
      .catch(() => {
        // The dashboard still works without booking data.
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!booking) return null;

  const left = remainingMs(booking.expiresAt, now);

  return (
    <Card tone="dark" className="mb-6 animate-fade-up">
      <CardBody className="flex flex-wrap items-center justify-between gap-4 py-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-mustard-300">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-mustard-300">
              Active booking
            </p>
            <p className="mt-1 text-base font-semibold text-white">
              Slot {booking.slotCode} · {booking.areaName}
            </p>
            <p className="text-xs text-navy-200">
              {BOOKING_VEHICLE_LABELS[booking.vehicleType] || booking.vehicleType} ·{' '}
              {formatDurationLeft(left)}
            </p>
          </div>
        </div>
        <Button to={ROUTES.bookings} variant="accent" size="sm" icon={ArrowRight}>
          Manage booking
        </Button>
      </CardBody>
    </Card>
  );
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard');
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { locations, buildings, buildingsByCode, loading, error, reload } = useParkingData();
  const { entries: recent, clear: clearRecent } = useRecentViews();

  const [vehicle, setVehicle] = useState(profile?.vehicle_preference || 'two-wheeler');
  const [buildingCode, setBuildingCode] = useState('');

  const counts = useMemo(() => summariseAvailability(locations), [locations]);

  const recommended = useMemo(
    () =>
      filterAndRankParking(locations, buildingsByCode, { vehicleType: vehicle, buildingCode }).slice(0, 3),
    [locations, buildingsByCode, vehicle, buildingCode],
  );

  const recentLocations = useMemo(
    () =>
      recent
        .map((entry) => locations.find((location) => location.id === entry.id))
        .filter(Boolean)
        .slice(0, 4),
    [recent, locations],
  );

  const academicBuildings = useMemo(
    () =>
      buildings
        .filter((building) => building.kind === 'academic')
        .sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true })),
    [buildings],
  );

  const firstName = (profile?.full_name || '').trim().split(/\s+/)[0] || '';

  const submitSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (vehicle) params.set('vehicle', vehicle);
    if (buildingCode) params.set('building', buildingCode);
    navigate(`${ROUTES.find}${params.toString() ? `?${params.toString()}` : ''}`);
  };

  return (
    <>
      <PageHeader
        eyebrow="Student dashboard"
        title={firstName ? `Welcome back, ${firstName}!` : 'Welcome back!'}
        description="Ready to find your parking spot today? Pick your vehicle and your next block, then compare the areas that accept you."
        actions={
          <Button to={ROUTES.map} variant="outline" icon={MapIcon}>
            Campus map
          </Button>
        }
      />

      <ActiveBookingStrip />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Search panel */}
        <Card className="self-start overflow-hidden">
          <div className="hero-glow px-5 py-5 sm:px-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-mustard-300">
              <Search className="h-4 w-4" aria-hidden="true" />
              Start a search
            </div>
            <h2 className="mt-1.5 text-lg font-semibold text-white">
              Where is your next class?
            </h2>
          </div>
          <CardBody className="pt-5">
            <form onSubmit={submitSearch} className="space-y-4">
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-ink">Vehicle type</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {VEHICLE_TYPES.map((type) => {
                    const Icon = VEHICLE_ICONS[type.value] || Bike;
                    const disabled = type.value === 'bicycle';
                    return (
                      <label
                        key={type.value}
                        className={classNames(
                          'flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
                          vehicle === type.value
                            ? 'border-navy-700 bg-navy-50 text-navy-900 ring-1 ring-navy-700'
                            : 'border-surface-border bg-white text-ink-soft hover:border-navy-300',
                          disabled && 'cursor-not-allowed opacity-50',
                        )}
                        title={disabled ? 'No bicycle parking is recorded in the campus source' : type.description}
                      >
                        <input
                          type="radio"
                          name="vehicle"
                          value={type.value}
                          checked={vehicle === type.value}
                          onChange={() => setVehicle(type.value)}
                          disabled={disabled}
                          className="sr-only"
                        />
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        {type.label}
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-ink-faint">
                  Bicycle parking is not recorded in the campus source, so it cannot be selected yet.
                </p>
              </fieldset>

              <div>
                <label htmlFor="dashboard-building" className="mb-1.5 block text-sm font-medium text-ink">
                  Academic building
                </label>
                <div className="relative">
                  <Building2
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
                    aria-hidden="true"
                  />
                  <select
                    id="dashboard-building"
                    value={buildingCode}
                    onChange={(event) => setBuildingCode(event.target.value)}
                    className="block w-full appearance-none rounded-xl border border-surface-border bg-white py-2.5 pl-9 pr-3 text-sm text-ink focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
                  >
                    <option value="">Any building</option>
                    {academicBuildings.map((building) => (
                      <option key={building.code} value={building.code}>
                        {building.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Button type="submit" className="w-full" size="lg" iconRight={ArrowRight}>
                Show suitable parking
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* Status summary */}
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Campus status at a glance"
              description="What administrators have recorded right now."
            />
            <CardBody className="pt-0">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-success-50 p-3">
                  <p className="text-xs font-semibold text-success-700">Available</p>
                  <p className="mt-1 text-2xl font-bold text-success-700">{counts.available}</p>
                </div>
                <div className="rounded-xl bg-danger-50 p-3">
                  <p className="text-xs font-semibold text-danger-700">Occupied</p>
                  <p className="mt-1 text-2xl font-bold text-danger-700">{counts.occupied}</p>
                </div>
                <div className="rounded-xl bg-surface-muted p-3">
                  <p className="text-xs font-semibold text-ink-soft">Unknown</p>
                  <p className="mt-1 text-2xl font-bold text-ink">{counts.unknown}</p>
                </div>
                <div className="rounded-xl bg-warning-50 p-3">
                  <p className="text-xs font-semibold text-warning-700">Unverified</p>
                  <p className="mt-1 text-2xl font-bold text-warning-700">{counts.unverified}</p>
                </div>
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-faint">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Status is entered manually by the parking team. There are no sensors, gates or cameras
                feeding this figure.
              </p>
            </CardBody>
          </Card>

          <Card tone="dark">
            <CardBody className="pt-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-mustard-300">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-white">Check the access rule</h2>
                  <p className="mt-1 text-sm leading-relaxed text-navy-300">
                    Reserved, designated and VIP areas are not student parking. Every card shows who may
                    use the area before you walk over.
                  </p>
                  <Link
                    to={`${ROUTES.find}?access=students`}
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-mustard-300 hover:text-mustard-200"
                  >
                    Show student parking only
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Recommended */}
      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              Suggested for {VEHICLE_TYPES.find((type) => type.value === vehicle)?.label.toLowerCase() || 'you'}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Student-accessible areas first, with unrecorded status shown honestly.
            </p>
          </div>
          <Link
            to={ROUTES.find}
            className="rounded text-sm font-semibold text-navy-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
          >
            See all areas
          </Link>
        </div>

        {error ? (
          <ErrorState
            title="Parking data could not be loaded"
            description={error}
            onRetry={reload}
          />
        ) : loading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <ParkingCardSkeleton key={index} />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {recommended.map((location) => (
              <ParkingCard key={location.id} location={location} buildingsByCode={buildingsByCode} />
            ))}
          </div>
        )}
      </section>

      {/* Recently viewed */}
      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-ink-faint" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-ink">Recently viewed</h2>
          </div>
          {recentLocations.length ? (
            <button
              type="button"
              onClick={clearRecent}
              className="rounded text-xs font-medium text-ink-muted transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
            >
              Clear history
            </button>
          ) : null}
        </div>

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : recentLocations.length ? (
          <Card>
            <ul className="divide-y divide-surface-border">
              {recentLocations.map((location) => (
                <li key={location.id}>
                  <Link
                    to={ROUTES.parking(location.id)}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-surface-sunken/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">{location.name}</span>
                        <span className="block truncate text-xs text-ink-muted">{location.location}</span>
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <div className="rounded-2xl border border-dashed border-surface-border bg-surface-sunken/40 px-5 py-8 text-center">
            <Compass className="mx-auto h-6 w-6 text-ink-faint" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-ink">No parking areas viewed yet</p>
            <p className="mt-1 text-xs text-ink-muted">
              Open any parking area and it will appear here for quick access next time.
            </p>
            <Button to={ROUTES.find} variant="outline" size="sm" className="mt-4">
              Browse parking areas
            </Button>
          </div>
        )}
      </section>

      <div className="mt-8">
        <Alert tone="info" title="A note on the data">
          Parking records come from the university security brochure and are maintained by
          administrators. Capacities and live occupancy were never published, so they are not shown.
          Follow campus signage if it differs from this app.
        </Alert>
      </div>

      {/*
        Portfolio and course credits. The desktop footer shows the same block on the
        right, immediately above the faculty mentor; the app layout hides the footer
        on small screens (the bottom navigation replaces it), so this keeps the same
        information available on a phone.
      */}
      <section className="mt-8 lg:hidden" aria-label="Developer portfolio and course credits">
        <PortfolioCard variant="light" />
        <div className="mt-3 space-y-1 text-xs leading-relaxed text-ink-muted">
          <p>
            <span className="font-semibold text-ink-soft">Faculty Mentor:</span> {appInfo.facultyMentor}
          </p>
          <p>
            <span className="font-semibold text-ink-soft">Academic Session:</span> {appInfo.session}
          </p>
        </div>
      </section>
    </>
  );
}
