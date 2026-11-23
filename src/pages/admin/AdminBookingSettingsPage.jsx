import { useCallback, useEffect, useMemo, useState } from 'react';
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
  { key: 'fourWheelerCapacity', label: 'Four-wheeler slots per area', hint: 'C001 upward. Raising it creates the extra slots.', min: 1, max: 500 },
  { key: 'twoWheelerCapacity', label: 'Two-wheeler slots per area', hint: 'B001 upward. Raising it creates the extra slots.', min: 1, max: 500 },
  { key: 'maxDurationHours', label: 'Maximum booking length (hours)', hint: 'Applies to new bookings and to extensions.', min: 1, max: 24 },
  { key: 'minDurationHours', label: 'Minimum booking length (hours)', min: 1, max: 12 },
  { key: 'maxExtensionHours', label: 'Maximum extension per booking (hours)', min: 1, max: 12 },
  { key: 'holdMinutes', label: 'Slot hold (minutes)', hint: 'How long a selected slot is reserved before confirmation.', min: 1, max: 30 },
  { key: 'reminderMinutes', label: 'Expiry reminder (minutes before)', hint: 'The required reminder is 60 minutes.', min: 5, max: 240 },
];

function SlotAdminGrid({ slots, onToggle, busyId }) {
  return (
    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 md:grid-cols-12">
      {slots.map((slot) => {
        const state = slotVisualState(slot);
        const inactive = state === 'inactive';
        return (
          <button
            key={slot.id}
            type="button"
            disabled={busyId === slot.id}
            onClick={() => onToggle(slot)}
            title={`${slot.code} · ${inactive ? 'out of service' : state === 'booked' ? 'booked' : state === 'held' ? 'on hold' : 'available'} · click to ${inactive ? 'activate' : 'deactivate'}`}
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [areaId, setAreaId] = useState('');
  const [vehicle, setVehicle] = useState('four-wheeler');
  const [board, setBoard] = useState(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [busySlot, setBusySlot] = useState(null);

  useEffect(() => {
    getBookingSettings()
      .then((settings) => {
        setForm({
          bookingEnabled: Boolean(settings?.booking_enabled),
          fourWheelerCapacity: settings?.four_wheeler_capacity ?? 100,
          twoWheelerCapacity: settings?.two_wheeler_capacity ?? 150,
          minDurationHours: settings?.min_duration_hours ?? 1,
          maxDurationHours: settings?.max_duration_hours ?? 6,
          maxExtensionHours: settings?.max_extension_hours ?? 3,
          holdMinutes: settings?.hold_minutes ?? 3,
          reminderMinutes: settings?.reminder_minutes ?? 60,
        });
        setError(null);
      })
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, []);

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

  const totals = useMemo(() => {
    if (!board) return null;
    return board.counts;
  }, [board]);

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await adminUpdateBookingSettings(form);
      toast.success('Booking settings saved', 'New bookings use these values immediately.');
      await loadBoard();
    } catch (err) {
      toast.error('Could not save', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSlot = async (slot) => {
    setBusySlot(slot.id);
    try {
      await adminSetSlotActive(slot.id, slot.is_active === false);
      await loadBoard();
      toast.success(
        slot.is_active === false ? 'Slot back in service' : 'Slot taken out of service',
        slot.code,
      );
    } catch (err) {
      toast.error('Could not update the slot', err.message);
    } finally {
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
                  value={form[field.key]}
                  onChange={(event) =>
                    setForm({ ...form, [field.key]: Number(event.target.value) })
                  }
                  required
                />
              ))}
            </div>

            <Alert tone="info" icon={Info}>
              Capacities are prototype values chosen for this project, not verified campus counts. Raising a
              capacity creates the extra slots for every area; lowering it leaves existing slots in place so
              current bookings survive.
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
            description="Click a slot to take it out of service or bring it back."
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
              Booked and held slots cannot be deactivated while they are in use — release or cancel the
              booking first. Every change is written to the booking audit trail.
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
