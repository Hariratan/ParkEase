import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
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
import {
  adminCancelBooking,
  adminDeleteBookings,
  adminListBookings,
} from '../../services/bookingService';
import { BOOKING_VEHICLE_LABELS, bookingStatusMeta } from '../../lib/booking';
import { classNames, formatDateTime } from '../../lib/format';

const FILTERS = [
  { value: null, label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'released', label: 'Released' },
  { value: 'cancelled', label: 'Cancelled' },
];

const SKIP_REASONS = {
  active_booking: 'still active',
  still_running: 'still running',
  already_deleted: 'already archived',
  not_found: 'not found',
  not_eligible: 'not eligible',
};

export default function AdminBookingsPage() {
  useDocumentTitle('Bookings · Admin');
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [target, setTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const [selected, setSelected] = useState(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const selectAllRef = useRef(null);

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
    // A filter change starts a new view: an invisible selection must not carry over.
    setSelected(new Set());
    setConfirmDelete(false);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const deletableRows = useMemo(() => rows.filter((row) => row.deletable), [rows]);
  const selectedRows = useMemo(
    () => rows.filter((row) => selected.has(row.id)),
    [rows, selected],
  );
  const allSelected = deletableRows.length > 0 && deletableRows.every((row) => selected.has(row.id));
  const someSelected = deletableRows.some((row) => selected.has(row.id)) && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  const toggleRow = (id) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected((current) => {
      if (allSelected) {
        const next = new Set(current);
        for (const row of deletableRows) next.delete(row.id);
        return next;
      }
      const next = new Set(current);
      for (const row of deletableRows) next.add(row.id);
      return next;
    });
  };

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

  const handleDelete = async () => {
    const ids = [...selected];
    if (ids.length === 0) return;

    setDeleting(true);
    try {
      const result = await adminDeleteBookings(ids, 'archived from the admin console');
      const deleted = result?.deletedCount ?? 0;
      const skipped = result?.skipped ?? [];

      setConfirmDelete(false);
      setSelected(new Set());
      await load({ silent: true });

      if (deleted > 0 && skipped.length === 0) {
        toast.success(
          `${deleted} booking${deleted === 1 ? '' : 's'} deleted`,
          'Removed from the administrator history and from the student’s history.',
        );
      } else if (deleted > 0) {
        const reasons = skipped
          .slice(0, 3)
          .map((item) => `${item.slotCode || 'booking'} — ${SKIP_REASONS[item.reason] || item.reason}`)
          .join('; ');
        toast.warning(
          `${deleted} deleted, ${skipped.length} kept`,
          `${reasons}${skipped.length > 3 ? '…' : ''}. Active or running bookings cannot be deleted.`,
        );
      } else {
        const reasons = skipped
          .slice(0, 3)
          .map((item) => `${item.slotCode || 'booking'} — ${SKIP_REASONS[item.reason] || item.reason}`)
          .join('; ');
        toast.error(
          'Nothing was deleted',
          `${reasons || 'Those records are not eligible.'} Active bookings must be cancelled or released first.`,
        );
      }
    } catch (err) {
      toast.error('Could not delete the selected bookings', err.message);
      await load({ silent: true });
    } finally {
      setDeleting(false);
    }
  };

  const selectedCount = selectedRows.length;
  const deleteLabel = deleting ? 'Deleting…' : `Delete Selected${selectedCount ? ` (${selectedCount})` : ''}`;

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Slot bookings"
        description="Every confirmed booking across the campus. Cancelling one frees its slot immediately; deleting a record removes it from the administrator and student histories."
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
          description="Newest first. Only historical bookings can be selected for deletion."
          icon={ShieldCheck}
          action={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {selectedCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelected(new Set())}
                  className="rounded text-xs font-semibold text-ink-muted underline-offset-2 transition hover:text-ink hover:underline"
                >
                  Clear selection
                </button>
              ) : null}
              <Button
                variant="danger"
                size="sm"
                icon={Trash2}
                disabled={selectedCount === 0 || deleting}
                loading={deleting}
                onClick={() => setConfirmDelete(true)}
              >
                {deleteLabel}
              </Button>
            </div>
          }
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
                    <th scope="col" className="w-10 px-5 py-2.5 sm:px-6">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allSelected}
                        disabled={deletableRows.length === 0}
                        onChange={toggleAll}
                        aria-label="Select all deletable bookings"
                        title="Select all deletable bookings"
                        className="h-4 w-4 rounded border-surface-border accent-navy-800 disabled:opacity-40"
                      />
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Student</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Slot</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Area</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Window</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                    <th scope="col" className="px-5 py-2.5 text-right font-semibold sm:px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {rows.map((row) => {
                    const meta = bookingStatusMeta(row.status);
                    const isSelected = selected.has(row.id);
                    return (
                      <tr
                        key={row.id}
                        className={classNames('align-top', isSelected && 'bg-navy-50/40')}
                      >
                        <td className="px-5 py-3 sm:px-6">
                          {row.deletable ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleRow(row.id)}
                              aria-label={`Select booking ${row.slotCode} for ${row.studentName}`}
                              className="h-4 w-4 rounded border-surface-border accent-navy-800"
                            />
                          ) : (
                            <span
                              className="text-xs text-ink-faint"
                              title="An active booking cannot be deleted. Cancel or release it first."
                            >
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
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

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => (deleting ? null : setConfirmDelete(false))}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete selected bookings?"
        description={`Are you sure you want to delete ${selectedCount} selected booking record${selectedCount === 1 ? '' : 's'}?`}
        confirmLabel="Confirm Deletion"
        cancelLabel="Cancel"
      >
        <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
          <p>
            These records will no longer appear in the administrator&apos;s booking history or the
            respective students&apos; booking history. This operation cannot be undone through the
            dashboard.
          </p>
          <p className="flex items-start gap-2 text-ink-soft">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" aria-hidden="true" />
            Active and still-running bookings are kept automatically. Each deletion records your account,
            the booking reference and the time in the administrator audit trail.
          </p>
          {selectedRows.length > 0 ? (
            <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg bg-surface-sunken/70 p-2 text-xs">
              {selectedRows.slice(0, 20).map((row) => (
                <li key={row.id}>
                  {row.studentName} · {row.slotCode} · {row.areaName}
                </li>
              ))}
              {selectedRows.length > 20 ? <li>…and {selectedRows.length - 20} more</li> : null}
            </ul>
          ) : null}
        </div>
      </ConfirmDialog>
    </>
  );
}
