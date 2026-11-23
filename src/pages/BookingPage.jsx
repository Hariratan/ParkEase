import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BellRing,
  Bike,
  CalendarCheck,
  Car,
  CheckCircle2,
  Clock3,
  Info,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Alert from '../components/ui/Alert';
import { PageLoader, Skeleton } from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import SlotGrid from '../components/booking/SlotGrid';
import { useBookingBoards, useTicker } from '../hooks/useBookingBoards';
import { useParkingData } from '../hooks/useParkingData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  createBookingHold,
  confirmBooking,
  releaseBookingHold,
} from '../services/bookingService';
import {
  BOOKING_VEHICLE_LABELS,
  createIdempotencyKey,
  durationOptions,
  formatClock,
  formatCountdown,
  formatDurationLeft,
  remainingMs,
  slotVisualState,
  summariseSlots,
  VEHICLE_BOOKING_TYPES,
} from '../lib/booking';
import { ROUTES } from '../lib/constants';
import { classNames, formatDateTime } from '../lib/format';

const VEHICLE_ICONS = { 'four-wheeler': Car, 'two-wheeler': Bike };

const STEPS = ['Vehicle', 'Duration', 'Slot', 'Confirm'];

function StepBar({ current }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:gap-3" aria-label="Booking steps">
      {STEPS.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={classNames(
                'flex h-6 w-6 items-center justify-center rounded-full text-[11px]',
                done && 'bg-success-600 text-white',
                active && 'bg-navy-900 text-white',
                !done && !active && 'bg-surface-muted text-ink-faint',
              )}
              aria-hidden="true"
            >
              {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <span className={classNames(active ? 'text-ink' : 'text-ink-muted')}>{label}</span>
            {index < STEPS.length - 1 ? (
              <span className="hidden h-px w-6 bg-surface-border sm:block" aria-hidden="true" />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function VehicleCard({ type, counts, selected, onSelect, disabled }) {
  const Icon = VEHICLE_ICONS[type.value];
  return (
    <button
      type="button"
      onClick={() => onSelect(type.value)}
      disabled={disabled}
      aria-pressed={selected}
      className={classNames(
        'relative flex w-full flex-col items-start gap-2 rounded-2xl border p-4 text-left transition',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400 focus-visible:ring-offset-2',
        selected
          ? 'border-navy-800 bg-navy-50/60 shadow-card ring-1 ring-navy-800'
          : 'border-surface-border bg-white hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-card',
        disabled && 'cursor-not-allowed opacity-70',
      )}
    >
      {selected ? (
        <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-navy-900 text-white">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      ) : null}
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-sunken text-navy-800">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="text-sm font-semibold text-ink">{type.label}</span>
      <span className="text-xs text-ink-muted">{type.description}</span>
      <span className="mt-1 flex items-baseline gap-1.5">
        <span className="text-lg font-bold text-ink">{counts.available}</span>
        <span className="text-xs text-ink-muted">of {counts.total} free</span>
      </span>
    </button>
  );
}

export default function BookingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const toast = useToast();
  const { locations, loading: catalogueLoading } = useParkingData();

  const location = useMemo(() => locations.find((item) => item.id === id), [locations, id]);
  useDocumentTitle(location ? `Book a slot · ${location.name}` : 'Book a slot');

  const preferred = profile?.vehicle_preference === 'two-wheeler' ? 'two-wheeler' : 'four-wheeler';
  const [vehicleType, setVehicleType] = useState(preferred);
  const [duration, setDuration] = useState(2);

  const { boards, loading, error, refreshing, reload } = useBookingBoards(id);
  const board = boards[vehicleType];
  const fourBoard = boards['four-wheeler'];
  const twoBoard = boards['two-wheeler'];

  const [hold, setHold] = useState(null);
  const [busySlot, setBusySlot] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [confirmed, setConfirmed] = useState(null);
  const idempotencyRef = useRef(null);

  const now = useTicker(Boolean(hold));
  const holdRemaining = hold ? remainingMs(hold.expiresAt, now) : 0;

  // The server's own hold is the source of truth after a refresh.
  useEffect(() => {
    const serverHold = board?.hold;
    if (!serverHold) {
      if (hold) setHold(null);
      return;
    }
    if (!hold || hold.id !== serverHold.id) {
      setHold({ id: serverHold.id, slotId: serverHold.slotId, expiresAt: serverHold.expiresAt });
    }
  }, [board?.hold, hold]);

  useEffect(() => {
    if (hold && holdRemaining === 0) {
      setHold(null);
      idempotencyRef.current = null;
      toast.warning('Slot hold expired', 'Pick a slot again to continue.');
      reload({ silent: true });
    }
  }, [hold, holdRemaining, reload, toast]);

  useEffect(() => {
    if (board?.settings) {
      const { minDurationHours, maxDurationHours } = board.settings;
      setDuration((current) => Math.min(Math.max(current, minDurationHours), maxDurationHours));
    }
  }, [board?.settings]);

  const activeBooking = board?.activeBooking || fourBoard?.activeBooking || twoBoard?.activeBooking || null;
  const slots = board?.slots || [];
  const counts = board?.counts || { total: 0, available: 0, booked: 0, held: 0, inactive: 0 };
  const summary = useMemo(() => summariseSlots(slots), [slots]);
  const selectedSlot = useMemo(
    () => slots.find((slot) => slot.id === hold?.slotId) || null,
    [slots, hold],
  );

  const settings = board?.settings || {
    minDurationHours: 1,
    maxDurationHours: 6,
    maxExtensionHours: 3,
    holdMinutes: 3,
    reminderMinutes: 60,
  };

  const durations = durationOptions(settings.minDurationHours, settings.maxDurationHours);
  const step = confirmed ? 4 : hold ? 3 : duration ? 2 : 1;
  const expectedExpiry = useMemo(() => {
    if (!board) return null;
    const base = new Date(board.serverTime || Date.now()).getTime();
    return new Date(base + duration * 3600_000);
  }, [board, duration]);

  const handleSelectVehicle = (type) => {
    if (type === vehicleType) return;
    setVehicleType(type);
    setActionError(null);
  };

  const handlePickSlot = useCallback(
    async (slot) => {
      if (activeBooking) return;
      if (hold?.slotId === slot.id) return;
      setActionError(null);
      setBusySlot(slot.id);
      try {
        const result = await createBookingHold(slot.id);
        setHold({ id: result.holdId, slotId: result.slotId, expiresAt: result.expiresAt });
        idempotencyRef.current = null;
        await reload({ silent: true });
      } catch (err) {
        setActionError(err);
        await reload({ silent: true });
      } finally {
        setBusySlot(null);
      }
    },
    [activeBooking, hold?.slotId, reload],
  );

  const handleClearHold = async () => {
    if (!hold) return;
    const current = hold;
    setHold(null);
    idempotencyRef.current = null;
    try {
      await releaseBookingHold(current.id);
    } catch {
      // The hold expires on its own; a failure here is not worth blocking the UI.
    }
    await reload({ silent: true });
  };

  const handleConfirm = async () => {
    if (!hold || confirming) return;
    const bookedSlotCode = selectedSlot?.code || null;
    setActionError(null);
    setConfirming(true);
    try {
      if (!idempotencyRef.current) idempotencyRef.current = createIdempotencyKey();
      const booking = await confirmBooking(hold.id, duration, idempotencyRef.current);
      setConfirmed({ ...booking, slot_code: bookedSlotCode });
      setHold(null);
      idempotencyRef.current = null;
      toast.success('Slot booked', 'Your parking slot is confirmed.');
      await reload({ silent: true });
    } catch (err) {
      setActionError(err);
      await reload({ silent: true });
    } finally {
      setConfirming(false);
    }
  };

  if (catalogueLoading || (loading && !board)) {
    return <PageLoader label="Preparing the booking board…" />;
  }

  if (!location) {
    return (
      <EmptyState
        title="That parking area was not found"
        description="It may have been removed, or the link is out of date."
        action={<Button to={ROUTES.find}>Back to the finder</Button>}
      />
    );
  }

  if (error) {
    return (
      <EmptyState
        tone="error"
        title="The booking board could not load"
        description={error.message || 'Please try again in a moment.'}
        action={
          <Button variant="outline" icon={RefreshCw} onClick={() => reload()}>
            Try again
          </Button>
        }
      />
    );
  }

  const vehicleCounts = (type) => {
    const source = type === 'four-wheeler' ? fourBoard : twoBoard;
    return source?.counts || { total: 0, available: 0 };
  };

  if (confirmed) {
    return (
      <>
        <PageHeader
          breadcrumbs={[
            { label: 'Dashboard', to: ROUTES.dashboard },
            { label: 'Parking details', to: ROUTES.parking(location.id) },
            { label: 'Booking' },
          ]}
          eyebrow="Booking confirmed"
          title="Your slot is reserved"
          description={`${location.name} · ${BOOKING_VEHICLE_LABELS[confirmed.vehicle_type] || confirmed.vehicle_type}`}
        />
        <Card className="mx-auto max-w-2xl">
          <CardHeader
            title="Booking confirmed"
            description="The slot is now held for you until it expires. You can extend or release it from My bookings."
            icon={BadgeCheck}
          />
          <CardBody className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              {[
                ['Slot', confirmed.slot_code || selectedSlot?.code || '—'],
                ['Parking area', location.name],
                ['Starts', formatDateTime(confirmed.starts_at)],
                ['Expires', formatDateTime(confirmed.expires_at)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-surface-border bg-surface-sunken/60 p-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{label}</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <Alert tone="info" icon={BellRing}>
              You will get a reminder {settings.reminderMinutes} minutes before this booking expires.
            </Alert>
            <div className="flex flex-wrap gap-2">
              <Button to={ROUTES.bookings} icon={CalendarCheck}>
                View my bookings
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setConfirmed(null);
                  navigate(ROUTES.find);
                }}
              >
                Back to parking
              </Button>
            </div>
          </CardBody>
        </Card>
      </>
    );
  }

  const summaryCard = (
    <Card className="xl:sticky xl:top-24">
      <CardHeader title="Booking summary" icon={CalendarCheck} />
      <CardBody className="space-y-4">
        <div>
          <p className="text-sm font-semibold text-ink">{location.name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {location.location}
          </p>
        </div>

        <dl className="space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-muted">Vehicle</dt>
            <dd className="font-semibold text-ink">{BOOKING_VEHICLE_LABELS[vehicleType]}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-muted">Selected slot</dt>
            <dd>
              {selectedSlot ? (
                <Badge tone="accent">{selectedSlot.code}</Badge>
              ) : (
                <span className="text-xs text-ink-faint">None yet</span>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-muted">Duration</dt>
            <dd className="font-semibold text-ink">{duration} hours</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-muted">Starts</dt>
            <dd className="font-semibold text-ink">{formatClock(board?.serverTime)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-muted">Expected expiry</dt>
            <dd className="font-semibold text-ink">{expectedExpiry ? formatClock(expectedExpiry) : '—'}</dd>
          </div>
        </dl>

        {hold ? (
          <div className="rounded-xl border border-mustard-200 bg-mustard-50 p-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-mustard-800">
              <Timer className="h-4 w-4" aria-hidden="true" />
              Slot held for {formatCountdown(holdRemaining)}
            </p>
            <p className="mt-1 text-xs text-mustard-800/80">
              Confirm before the timer ends, or the slot goes back to other students.
            </p>
            <button
              type="button"
              onClick={handleClearHold}
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-mustard-900 underline underline-offset-2"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Clear selection
            </button>
          </div>
        ) : (
          <p className="flex items-start gap-2 rounded-xl border border-surface-border bg-surface-sunken/60 p-3 text-xs text-ink-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Pick a slot from the grid to hold it for {settings.holdMinutes} minutes while you confirm.
          </p>
        )}

        {actionError ? (
          <Alert tone="danger" title="That did not work">
            {actionError.message}
          </Alert>
        ) : null}

        <Button
          className="w-full"
          size="lg"
          icon={CheckCircle2}
          onClick={handleConfirm}
          loading={confirming}
          disabled={!hold || !selectedSlot || Boolean(activeBooking)}
        >
          Confirm booking
        </Button>

        <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-faint">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Availability is checked by the database at confirmation, so two students can never hold the
          same slot. One active booking per account.
        </p>
      </CardBody>
    </Card>
  );

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', to: ROUTES.dashboard },
          { label: 'Find parking', to: ROUTES.find },
          { label: location.name, to: ROUTES.parking(location.id) },
          { label: 'Book a slot' },
        ]}
        eyebrow="Slot booking"
        title={location.name}
        description={location.location}
        actions={
          <>
            <Button to={ROUTES.parking(location.id)} variant="outline" icon={ArrowLeft}>
              Back to area
            </Button>
            <Button
              variant="ghost"
              icon={RefreshCw}
              onClick={() => reload()}
              loading={refreshing}
            >
              Refresh
            </Button>
          </>
        }
      />

      {activeBooking ? (
        <Alert tone="warning" title="You already have an active booking" className="mb-5">
          A slot at {activeBooking.areaName} is yours until {formatDateTime(activeBooking.expiresAt)}.
          Release it from{' '}
          <Link to={ROUTES.bookings} className="font-semibold underline underline-offset-2">
            My bookings
          </Link>{' '}
          before booking another one.
        </Alert>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Card>
            <CardBody className="flex flex-wrap items-center justify-between gap-4 py-5">
              <StepBar current={step} />
              <p className="text-xs text-ink-faint">
                Updated {refreshing ? 'just now' : 'every 20 seconds'}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Select vehicle type"
              description="Car and bike slots are separate. Counts come straight from the database."
            />
            <CardBody>
              <div className="grid gap-3 sm:grid-cols-2">
                {VEHICLE_BOOKING_TYPES.map((type) => (
                  <VehicleCard
                    key={type.value}
                    type={type}
                    counts={vehicleCounts(type.value)}
                    selected={vehicleType === type.value}
                    onSelect={handleSelectVehicle}
                    disabled={Boolean(activeBooking) || confirming}
                  />
                ))}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Select parking duration"
              description={`Between ${settings.minDurationHours} and ${settings.maxDurationHours} hours.`}
            />
            <CardBody>
              <div className="flex flex-wrap gap-2">
                {durations.map((hours) => (
                  <button
                    key={hours}
                    type="button"
                    onClick={() => setDuration(hours)}
                    aria-pressed={duration === hours}
                    className={classNames(
                      'min-w-[76px] rounded-xl border px-3 py-2.5 text-sm font-semibold transition',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400 focus-visible:ring-offset-1',
                      duration === hours
                        ? 'border-navy-900 bg-navy-900 text-white'
                        : 'border-surface-border bg-white text-ink-soft hover:border-navy-300 hover:bg-surface-sunken',
                    )}
                  >
                    {hours} {hours === 1 ? 'Hour' : 'Hours'}
                  </button>
                ))}
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted">
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                Starts now, expected expiry {expectedExpiry ? formatClock(expectedExpiry) : '—'} · you can
                extend before it ends.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={`Slots · ${BOOKING_VEHICLE_LABELS[vehicleType]}`}
              description={`${counts.available} of ${counts.total} free right now · ${summary.booked} booked · ${summary.inactive} out of service`}
              action={
                <Badge tone={counts.available > 0 ? 'success' : 'danger'} dot>
                  {counts.available > 0 ? 'Slots available' : 'Area full'}
                </Badge>
              }
            />
            <CardBody>
              {board?.settings?.enabled === false ? (
                <Alert tone="warning" title="Booking is closed">
                  An administrator has paused slot booking for now.
                </Alert>
              ) : (
                <>
                  {busySlot ? (
                    <p className="mb-3 text-xs font-medium text-ink-muted" role="status">
                      Holding the selected slot…
                    </p>
                  ) : null}
                  <SlotGrid
                    slots={slots}
                    selectedId={hold?.slotId}
                    onSelect={handlePickSlot}
                    disabled={Boolean(activeBooking) || confirming || board?.settings?.enabled === false}
                  />
                </>
              )}
            </CardBody>
          </Card>

          <div className="xl:hidden">{summaryCard}</div>
        </div>

        <div className="hidden xl:block">{summaryCard}</div>
      </div>
    </>
  );
}
