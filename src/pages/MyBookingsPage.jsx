import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  Bike,
  CalendarClock,
  CalendarX2,
  Car,
  CheckCircle2,
  Clock3,
  History,
  MapPin,
  RefreshCw,
  Timer,
  TriangleAlert,
} from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Alert from '../components/ui/Alert';
import { ConfirmDialog } from '../components/ui/Modal';
import { ListSkeleton, PageLoader } from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import { useTicker } from '../hooks/useBookingBoards';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useToast } from '../context/ToastContext';
import { extendBooking, getMyBookings, releaseBooking } from '../services/bookingService';
import {
  BOOKING_VEHICLE_LABELS,
  bookingStatusMeta,
  extensionOptions,
  formatDurationLeft,
  remainingMs,
} from '../lib/booking';
import { ROUTES } from '../lib/constants';
import { classNames, formatDateTime } from '../lib/format';

const VEHICLE_ICONS = { 'four-wheeler': Car, 'two-wheeler': Bike };

function ActiveBookingCard({ booking, settings, onChanged }) {
  const now = useTicker(true);
  const left = remainingMs(booking.expiresAt, now);
  const [extending, setExtending] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [error, setError] = useState(null);
  const toast = useToast();

  const options = extensionOptions({
    durationHours: booking.durationHours,
    maxDurationHours: settings.maxDurationHours,
    maxExtensionHours: settings.maxExtensionHours,
  });

  const handleExtend = async (hours) => {
    setError(null);
    setExtending(true);
    try {
      await extendBooking(booking.id, hours);
      toast.success('Booking extended', `Added ${hours} hour${hours === 1 ? '' : 's'}.`);
      await onChanged();
    } catch (err) {
      setError(err);
    } finally {
      setExtending(false);
    }
  };

  const handleRelease = async () => {
    setError(null);
    try {
      await releaseBooking(booking.id);
      toast.success('Slot released', 'The slot is available to other students again.');
      setConfirmRelease(false);
      await onChanged();
    } catch (err) {
      setError(err);
      setConfirmRelease(false);
    }
  };

  const urgent = left < 15 * 60_000;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-surface-border bg-navy-950 px-5 py-4 text-white sm:px-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-mustard-300">Active booking</p>
          <p className="mt-1 flex items-center gap-2 text-lg font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
              {(() => {
                const Icon = VEHICLE_ICONS[booking.vehicleType] || Car;
                return <Icon className="h-4 w-4" aria-hidden="true" />;
              })()}
            </span>
            Slot {booking.slotCode}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-navy-200">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <Link to={ROUTES.parking(booking.areaId)} className="underline-offset-2 hover:underline">
              {booking.areaName}
            </Link>
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wide text-navy-300">Time left</p>
          <p
            className={classNames(
              'mt-1 text-2xl font-bold tabular-nums',
              urgent ? 'text-mustard-300' : 'text-white',
            )}
            aria-live="polite"
          >
            {formatDurationLeft(left)}
          </p>
        </div>
      </div>

      <CardBody className="space-y-4">
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            ['Vehicle', BOOKING_VEHICLE_LABELS[booking.vehicleType] || booking.vehicleType],
            ['Booked from', formatDateTime(booking.startsAt)],
            ['Expires at', formatDateTime(booking.expiresAt)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-surface-border bg-surface-sunken/60 p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{label}</dt>
              <dd className="mt-1 text-sm font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>

        {urgent ? (
          <Alert tone="warning" icon={TriangleAlert}>
            This booking ends in under 15 minutes. Extend it now if you still need the slot.
          </Alert>
        ) : null}

        {error ? (
          <Alert tone="danger" title="That did not work">
            {error.message}
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
              Extend booking
            </p>
            {options.length ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {options.map((hours) => (
                  <Button
                    key={hours}
                    size="sm"
                    variant="outline"
                    onClick={() => handleExtend(hours)}
                    disabled={extending}
                    icon={Clock3}
                  >
                    +{hours}h
                  </Button>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-ink-muted">
                This booking is already at the maximum length ({settings.maxDurationHours} hours).
              </p>
            )}
          </div>
          <Button variant="danger" icon={CalendarX2} onClick={() => setConfirmRelease(true)}>
            Release slot
          </Button>
        </div>

        <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-faint">
          <BellRing className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          You will be reminded {settings.reminderMinutes} minutes before expiry, and the slot frees itself
          automatically when the booking ends.
        </p>
      </CardBody>

      <ConfirmDialog
        open={confirmRelease}
        onClose={() => setConfirmRelease(false)}
        onConfirm={handleRelease}
        title="Release this slot?"
        description="The slot becomes available to other students immediately. You can book again afterwards."
        confirmLabel="Release slot"
        cancelLabel="Keep booking"
      />
    </Card>
  );
}

export default function MyBookingsPage() {
  useDocumentTitle('My bookings');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const payload = await getMyBookings(30);
      setData(payload);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load({ silent: true });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const history = data?.history || [];
  const perPage = 8;
  const pages = Math.max(1, Math.ceil(history.length / perPage));
  const currentPage = Math.min(page, pages);
  const visible = history.slice((currentPage - 1) * perPage, currentPage * perPage);

  const settings = data?.settings || { maxDurationHours: 6, maxExtensionHours: 3, reminderMinutes: 60 };

  const stats = useMemo(() => {
    const completed = history.filter((row) => row.status !== 'active').length;
    return { total: history.length, completed };
  }, [history]);

  if (loading && !data) return <PageLoader label="Loading your bookings…" />;

  if (error && !data) {
    return (
      <EmptyState
        tone="error"
        icon={TriangleAlert}
        title="Your bookings could not load"
        description={error.message}
        action={
          <Button variant="outline" icon={RefreshCw} onClick={() => load()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', to: ROUTES.dashboard }, { label: 'My bookings' }]}
        eyebrow="Parking"
        title="My bookings"
        description="Your active slot, the time left, and everything you have booked before."
        actions={
          <>
            <Button variant="ghost" icon={RefreshCw} onClick={() => load()} loading={loading}>
              Refresh
            </Button>
            <Button to={ROUTES.find} icon={ArrowRight}>
              Book a slot
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {data?.active ? (
            <ActiveBookingCard booking={data.active} settings={settings} onChanged={() => load({ silent: true })} />
          ) : (
            <Card>
              <CardBody className="flex flex-col items-start gap-4 py-8 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-sunken text-navy-700">
                    <CalendarClock className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-base font-semibold text-ink">No active booking</p>
                    <p className="mt-1 text-sm text-ink-muted">
                      Pick a parking area and reserve a slot in a few taps.
                    </p>
                  </div>
                </div>
                <Button to={ROUTES.find} icon={ArrowRight}>
                  Find parking
                </Button>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Booking history"
              description={`${stats.total} booking${stats.total === 1 ? '' : 's'} on this account.`}
              icon={History}
            />
            <CardBody>
              {history.length === 0 ? (
                <EmptyState
                  icon={CalendarX2}
                  title="Nothing booked yet"
                  description="Your finished, released and expired bookings will appear here."
                  action={<Button to={ROUTES.find}>Find a parking area</Button>}
                />
              ) : (
                <>
                  <ul className="divide-y divide-surface-border">
                    {visible.map((row) => {
                      const meta = bookingStatusMeta(row.status);
                      return (
                        <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                              Slot {row.slotCode}
                              <Badge tone={meta.tone} size="sm">
                                {meta.label}
                              </Badge>
                            </p>
                            <p className="mt-0.5 truncate text-xs text-ink-muted">
                              {row.areaName} · {BOOKING_VEHICLE_LABELS[row.vehicleType] || row.vehicleType}
                            </p>
                          </div>
                          <div className="text-right text-xs text-ink-muted">
                            <p>{formatDateTime(row.startsAt)}</p>
                            <p>to {formatDateTime(row.expiresAt)}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {pages > 1 ? (
                    <div className="mt-4 flex items-center justify-between">
                      <p className="text-xs text-ink-muted">
                        Page {currentPage} of {pages}
                      </p>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPage((value) => Math.max(1, value - 1))}
                          disabled={currentPage <= 1}
                        >
                          Previous
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPage((value) => Math.min(pages, value + 1))}
                          disabled={currentPage >= pages}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Booking rules" icon={CheckCircle2} />
            <CardBody>
              <ul className="space-y-2.5 text-sm text-ink-soft">
                {[
                  'One active booking per account, across all parking areas.',
                  `A slot is held for 3 minutes while you confirm.`,
                  `Maximum booking length is ${settings.maxDurationHours} hours.`,
                  `You can extend up to ${settings.maxExtensionHours} hours before expiry, if the slot is free.`,
                  `Reminders arrive ${settings.reminderMinutes} minutes before expiry.`,
                  'The slot frees itself automatically when the booking ends.',
                ].map((rule) => (
                  <li key={rule} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-600" aria-hidden="true" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card tone="muted">
            <CardBody className="space-y-2 py-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Timer className="h-4 w-4 text-navy-600" aria-hidden="true" />
                Booked and finished: {stats.completed}
              </p>
              <p className="text-xs leading-relaxed text-ink-muted">
                Times are shown on this device's clock. The database stores everything in UTC and decides
                when a booking actually expires.
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
