import { useEffect, useState } from 'react';
import { Search, ShieldCheck, TriangleAlert } from 'lucide-react';
import PageHeader from '../../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import { ConfirmDialog } from '../../components/ui/Modal';
import { ListSkeleton } from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useToast } from '../../context/ToastContext';
import { adminCancelBooking, adminListBookings } from '../../services/bookingService';
import { BOOKING_VEHICLE_LABELS, bookingStatusMeta } from '../../lib/booking';
import { classNames, formatDateTime } from '../../lib/format';

const FILTERS = [
  { value: null, label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'released', label: 'Released' },
  { value: 'cancelled', label: 'Cancelled' },
];

export default function AdminBookingsPage() {
  useDocumentTitle('Bookings · Admin');
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [target, setTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const load = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const payload = await adminListBookings(status, 100);
      setRows(payload?.bookings || []);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const handleCancel = async () => {
    if (!target) return;
    setCancelling(true);
    try {
      await adminCancelBooking(target.id, 'cancelled from the admin console');
      toast.success('Booking cancelled', 'The slot is available again.');
      setTarget(null);
      await load({ silent: true });
    } catch (err) {
      toast.error('Could not cancel', err.message);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Slot bookings"
        description="Every confirmed booking across the campus. Cancelling one frees its slot immediately."
        actions={
          <Button variant="outline" onClick={() => load()} loading={loading}>
            Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.label}
            type="button"
            onClick={() => setStatus(filter.value)}
            aria-pressed={status === filter.value}
            className={classNames(
              'rounded-full border px-3.5 py-1.5 text-sm font-semibold transition',
              status === filter.value
                ? 'border-navy-900 bg-navy-900 text-white'
                : 'border-surface-border bg-white text-ink-soft hover:border-navy-300',
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {error ? (
        <Alert tone="danger" title="Bookings could not load">
          {error.message}
        </Alert>
      ) : null}

      <Card>
        <CardHeader
          title={`${rows.length} booking${rows.length === 1 ? '' : 's'}`}
          description="Newest first. Student names and registration numbers are shown to administrators only."
          icon={ShieldCheck}
        />
        <CardBody>
          {loading && rows.length === 0 ? (
            <ListSkeleton rows={5} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No bookings in this view"
              description="Try another filter, or wait for students to book a slot."
            />
          ) : (
            <div className="-mx-5 overflow-x-auto sm:-mx-6">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-y border-surface-border bg-surface-sunken/70 text-xs uppercase tracking-wide text-ink-faint">
                    <th className="px-5 py-2.5 font-semibold sm:px-6">Student</th>
                    <th className="px-3 py-2.5 font-semibold">Slot</th>
                    <th className="px-3 py-2.5 font-semibold">Area</th>
                    <th className="px-3 py-2.5 font-semibold">Window</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-5 py-2.5 text-right font-semibold sm:px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {rows.map((row) => {
                    const meta = bookingStatusMeta(row.status);
                    return (
                      <tr key={row.id} className="align-top">
                        <td className="px-5 py-3 sm:px-6">
                          <p className="font-semibold text-ink">{row.studentName}</p>
                          <p className="text-xs text-ink-muted">{row.studentEmail}</p>
                          {row.registrationNumber ? (
                            <p className="text-xs text-ink-faint">Reg. {row.registrationNumber}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-ink">{row.slotCode}</p>
                          <p className="text-xs text-ink-muted">
                            {BOOKING_VEHICLE_LABELS[row.vehicleType] || row.vehicleType}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-ink-soft">{row.areaName}</td>
                        <td className="px-3 py-3 text-xs text-ink-muted">
                          <p>{formatDateTime(row.startsAt)}</p>
                          <p>to {formatDateTime(row.expiresAt)}</p>
                          {row.extendedCount > 0 ? (
                            <p className="mt-0.5 text-ink-faint">extended ×{row.extendedCount}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={meta.tone} size="sm">
                            {meta.label}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-right sm:px-6">
                          {row.status === 'active' ? (
                            <Button size="sm" variant="outline" onClick={() => setTarget(row)}>
                              Cancel
                            </Button>
                          ) : (
                            <span className="text-xs text-ink-faint">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        onConfirm={handleCancel}
        loading={cancelling}
        title="Cancel this booking?"
        description={
          target
            ? `${target.studentName} · slot ${target.slotCode} at ${target.areaName}. The student is notified and the slot is freed immediately.`
            : ''
        }
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
      >
        <p className="flex items-start gap-2 text-sm text-ink-muted">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" aria-hidden="true" />
          Use this for genuine problems (wrong vehicle, security instruction). Every cancellation is
          written to the booking audit trail.
        </p>
      </ConfirmDialog>
    </>
  );
}
