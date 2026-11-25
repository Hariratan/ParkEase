import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Car, Bike, Info, RefreshCw, Save, Settings2, SquareParking } from 'lucide-react';
import PageHeader from '../../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Badge from '../../components/ui/Badge';
import { Checkbox, Input, Select } from '../../components/ui/Field';
import { PageLoader } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useToast } from '../../context/ToastContext';
import { useParkingData } from '../../hooks/useParkingData';
import {
  adminSetSlotActive,
  adminUpdateBookingSettings,
  getBookingBoard,
  getBookingSettings,
} from '../../services/bookingService';
import { BOOKING_VEHICLE_LABELS, slotVisualState } from '../../lib/booking';
import { classNames } from '../../lib/format';

const NUMBER_FIELDS = [
  { key: 'fourWheelerCapacity', label: 'Four-wheeler slots per area', hint: 'C001 upward. Raising it creates the extra slots; lowering it takes the extra slots out of service.', min: 1, max: 500 },
  { key: 'twoWheelerCapacity', label: 'Two-wheeler slots per area', hint: 'B001 upward. Raising it creates the extra slots; lowering it takes the extra slots out of service.', min: 1, max: 500 },
  { key: 'maxDurationHours', label: 'Maximum booking length (hours)', hint: 'Applies to new bookings and to extensions.', min: 1, max: 24 },
  { key: 'minDurationHours', label: 'Minimum booking length (hours)', min: 1, max: 12 },
  { key: 'maxExtensionHours', label: 'Maximum extension per booking (hours)', min: 1, max: 12 },
  { key: 'holdMinutes', label: 'Slot hold (minutes)', hint: 'How long a selected slot is reserved before confirmation.', min: 1, max: 30 },
  { key: 'reminderMinutes', label: 'Expiry reminder (minutes before)', hint: 'The required reminder is 60 minutes.', min: 5, max: 240 },
];

/** Map a booking_settings row to the form state. */
function readSettings(settings) {
  return {
    bookingEnabled: Boolean(settings?.booking_enabled),
    fourWheelerCapacity: settings?.four_wheeler_capacity ?? 100,
    twoWheelerCapacity: settings?.two_wheeler_capacity ?? 150,
    minDurationHours: settings?.min_duration_hours ?? 1,
    maxDurationHours: settings?.max_duration_hours ?? 6,
    maxExtensionHours: settings?.max_extension_hours ?? 3,
    holdMinutes: settings?.hold_minutes ?? 3,
    reminderMinutes: settings?.reminder_minutes ?? 60,
  };
}

/**
 * Client-side guard so an empty or non-numeric box never reaches the database.
 * The database repeats every rule; this only saves a round trip.
 */
function validateForm(form) {
  for (const field of NUMBER_FIELDS) {
    const value = form[field.key];
    if (!Number.isInteger(value) || value < field.min || value > field.max) {
      return `${field.label}: enter a whole number between ${field.min} and ${field.max}.`;
    }
  }
  if (form.minDurationHours > form.maxDurationHours) {
    return 'The minimum booking length cannot be longer than the maximum.';
  }
  return null;
}

function SlotAdminGrid({ slots, onToggle, busyId }) {
  return (
    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 md:grid-cols-12">
      {slots.map((slot) => {
        const state = slotVisualState(slot);
        const inactive = state === 'inactive';
        const locked = state === 'booked' || state === 'held';
        return (
          <button
            key={slot.id}
            type="button"
            disabled={busyId === slot.id}
            onClick={() => onToggle(slot, state)}
            title={`${slot.code} · ${inactive ? 'out of service' : state === 'booked' ? 'booked' : state === 'held' ? 'on hold' : 'available'} · ${locked ? 'in use — cannot be taken out of service' : inactive ? 'click to bring it back into service' : 'click to take it out of service'}`}
            className={classNames(
              'rounded-lg border px-1 py-1.5 text-[11px] font-semibold transition',
              inactive
                ? 'border-dashed border-surface-border bg-surface-muted text-ink-faint'
                : state === 'booked'
                  ? 'border-danger-100 bg-danger-50 text-danger-700'
                  : state === 'held'
                    ? 'border-warning-100 bg-warning-50 text-warning-700'
                    : 'border-success-100 bg-success-50 text-success-700',
              busyId === slot.id && 'opacity-50',
              locked && 'cursor-not-allowed',
            )}
          >
            {slot.code}
          </button>
        );
      })}
    </div>
  );
}

export default function AdminBookingSettingsPage() {
  useDocumentTitle('Booking settings · Admin');
  const toast = useToast();
  const { locations, loading: catalogueLoading } = useParkingData({ includeUnpublished: true });

  const [form, setForm] = useState(null);
  const [savedForm, setSavedForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const [areaId, setAreaId] = useState('');
  const [vehicle, setVehicle] = useState('four-wheeler');
  const [board, setBoard] = useState(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [busySlot, setBusySlot] = useState(null);
  // A ref as well, because two clicks can land in the same render frame before
  // the disabled attribute is repainted.
  const inFlightSlot = useRef(null);

  const loadSettings = useCallback(async () => {
    const settings = await getBookingSettings();
    const next = readSettings(settings);
    setForm(next);
    setSavedForm(next);
    setError(null);
    return next;
  }, []);

  useEffect(() => {
    loadSettings()
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, [loadSettings]);

  useEffect(() => {
    if (!areaId && locations.length) setAreaId(locations[0].id);
  }, [areaId, locations]);

  const loadBoard = useCallback(async () => {
    if (!areaId) return;
    setBoardLoading(true);
    try {
      const payload = await getBookingBoard(areaId, vehicle);
      setBoard(payload);
    } catch (err) {
      setError(err);
    } finally {
      setBoardLoading(false);
    }
  }, [areaId, vehicle]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const totals = useMemo(() => (board ? board.counts : null), [board]);

  const capacityChanged = Boolean(
    form && savedForm && (
      form.fourWheelerCapacity !== savedForm.fourWheelerCapacity ||
      form.twoWheelerCapacity !== savedForm.twoWheelerCapacity
    ),
  );

  const handleSave = async (event) => {
    event.preventDefault();
    setSaveError(null);

    const validationMessage = validateForm(form);
    if (validationMessage) {
      setSaveError(validationMessage);
      return;
    }

    setSaving(true);
    const previous = savedForm;
    try {
      // The function reconciles the slots with the new capacity inside the same
      // transaction: either both change, or neither does and we show why.
      const updated = await adminUpdateBookingSettings(form);
      const next = readSettings(updated);
      setForm(next);
      setSavedForm(next);
      await loadBoard();

      const reduced =
        next.fourWheelerCapacity < previous.fourWheelerCapacity ||
        next.twoWheelerCapacity < previous.twoWheelerCapacity;

      toast.success(
        'Booking settings saved',
        reduced
          ? 'Extra slots above the new capacity are now out of service. Existing bookings are untouched.'
          : 'New bookings use these values immediately.',
      );
    } catch (err) {
      // Reload the stored values so the form cannot keep showing a change that
      // the database refused.
      setSaveError(err.message);
      try {
        await loadSettings();
        await loadBoard();
      } catch {
        // A read failure here must not hide the write error we are showing.
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSlot = async (slot, state) => {
    if (inFlightSlot.current) return;

    if (state === 'booked' || state === 'held') {
      toast.error(
        'That slot is in use',
        `${slot.code} is ${state === 'booked' ? 'booked' : 'on hold'}. Cancel or release it first, then take the slot out of service.`,
      );
      return;
    }

    // status comes from the database: 'inactive' means is_active = false.
    const nextActive = state === 'inactive';

    inFlightSlot.current = slot.id;
    setBusySlot(slot.id);
    try {
      const updated = await adminSetSlotActive(slot.id, nextActive);
      const row = Array.isArray(updated) ? updated[0] : updated;
      const active = typeof row?.is_active === 'boolean' ? row.is_active : nextActive;
      await loadBoard();
      toast.success(
        active ? 'Slot back in service' : 'Slot taken out of service',
        active
          ? `${slot.code} can be booked again.`
          : `${slot.code} is hidden from students. Existing bookings were not touched.`,
      );
    } catch (err) {
      toast.error('Could not update the slot', err.message);
      await loadBoard();
    } finally {
      inFlightSlot.current = null;
      setBusySlot(null);
    }
  };

  if (loading) return <PageLoader label="Loading booking settings…" />;

  if (error && !form) {
    return (
      <Alert tone="danger" title="Booking settings could not load">
        {error.message}
      </Alert>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Booking settings"
        description="Capacities, durations and holds. These values are enforced by the database, not just the form."
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card as="form" onSubmit={handleSave}>
          <CardHeader title="Rules" icon={Settings2} description="Applies to every parking area." />
          <CardBody className="space-y-4">
            <Checkbox
              label="Slot booking is open"
              hint="Turning this off hides the board and blocks new holds and bookings."
              checked={form.bookingEnabled}
              onChange={(event) => setForm({ ...form, bookingEnabled: event.target.checked })}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              {NUMBER_FIELDS.map((field) => (
                <Input
                  key={field.key}
                  label={field.label}
                  hint={field.hint}
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={1}
                  value={form[field.key]}
                  onChange={(event) => {
                    const raw = event.target.value;
                    setForm({ ...form, [field.key]: raw === '' ? '' : Number(raw) });
                    setSaveError(null);
                  }}
                  required
                />
              ))}
            </div>

            {saveError ? (
              <Alert tone="danger" title="Change not saved">
                {saveError}
              </Alert>
            ) : null}

            <Alert tone="info" icon={Info}>
              Raising a capacity creates the extra slots. Lowering it takes the highest-numbered unused
              slots out of service — slot codes and booking history are kept. If a slot above the new
              capacity is booked or on hold, the change is refused and the slot is named, so this form
              can never disagree with the database.
              {capacityChanged ? ' Saving now applies the new capacity.' : ''}
            </Alert>

            <div className="flex justify-end">
              <Button type="submit" icon={Save} loading={saving}>
                Save settings
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Slots"
            icon={SquareParking}
            description="Click a slot to take it out of service, and click it again to bring it back."
            action={
              <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadBoard} loading={boardLoading}>
                Refresh
              </Button>
            }
          />
          <CardBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Parking area"
                value={areaId}
                onChange={(event) => setAreaId(event.target.value)}
                disabled={catalogueLoading}
              >
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.code} · {location.name}
                  </option>
                ))}
              </Select>
              <Select
                label="Vehicle type"
                value={vehicle}
                onChange={(event) => setVehicle(event.target.value)}
              >
                <option value="four-wheeler">Four-wheeler (C…)</option>
                <option value="two-wheeler">Two-wheeler (B…)</option>
              </Select>
            </div>

            {totals ? (
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge tone="success" icon={Car}>
                  {totals.available} available
                </Badge>
                <Badge tone="danger">{totals.booked} booked</Badge>
                <Badge tone="warning">{totals.held} on hold</Badge>
                <Badge>{totals.inactive} out of service</Badge>
                <Badge tone="info" icon={Bike}>
                  {BOOKING_VEHICLE_LABELS[vehicle]} · {totals.total} total
                </Badge>
              </div>
            ) : null}

            {board ? (
              <SlotAdminGrid slots={board.slots} onToggle={handleToggleSlot} busyId={busySlot} />
            ) : boardLoading ? (
              <p className="text-sm text-ink-muted">Loading slots…</p>
            ) : null}

            <p className="text-xs leading-relaxed text-ink-faint">
              Booked and held slots cannot be deactivated while they are in use — cancel or release the
              booking first. A slot beyond the current capacity can only be reactivated after the
              capacity is raised. Every change is written to the booking audit trail.
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
