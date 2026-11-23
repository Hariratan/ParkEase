import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Ban, Check, Lock } from 'lucide-react';
import { classNames } from '../../lib/format';
import { paginate, SLOT_STATUS, slotVisualState } from '../../lib/booking';

const STATE_CLASSES = {
  available:
    'border-success-100 bg-success-50 text-success-700 hover:border-success-600 hover:bg-success-100 focus-visible:ring-success-600',
  booked:
    'border-danger-100 bg-danger-50 text-danger-700 cursor-not-allowed opacity-90',
  held: 'border-warning-100 bg-warning-50 text-warning-700 cursor-not-allowed',
  myhold:
    'border-mustard-400 bg-mustard-100 text-navy-900 ring-2 ring-mustard-400 shadow-sm',
  inactive: 'border-surface-border bg-surface-muted text-ink-faint cursor-not-allowed',
};

const LEGEND_ORDER = ['available', 'booked', 'myhold', 'held', 'inactive'];

function LegendDot({ state }) {
  const dot = {
    available: 'bg-success-600',
    booked: 'bg-danger-600',
    held: 'bg-warning-600',
    myhold: 'bg-mustard-400',
    inactive: 'bg-ink-faint',
  }[state];

  return (
    <span className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
      <span className={classNames('h-2.5 w-2.5 rounded-full', dot)} aria-hidden="true" />
      {SLOT_STATUS[state].legend}
    </span>
  );
}

/**
 * The slot grid. Every cell is still decided by the server status; the local
 * `selectedId` only mirrors the caller's current hold so the UI can react
 * instantly.
 */
export default function SlotGrid({
  slots = [],
  selectedId,
  onSelect,
  disabled = false,
  perPage = 60,
  emptyMessage = 'No slots are configured for this vehicle type yet.',
}) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [slots.length]);

  const view = useMemo(() => paginate(slots, page, perPage), [slots, page, perPage]);

  if (!slots.length) {
    return (
      <p className="rounded-xl border border-dashed border-surface-border bg-surface-sunken/60 px-4 py-8 text-center text-sm text-ink-muted">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {LEGEND_ORDER.map((state) => (
          <LegendDot key={state} state={state} />
        ))}
      </div>

      <div
        className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12"
        role="group"
        aria-label="Parking slots"
      >
        {view.items.map((slot) => {
          const state = slotVisualState(slot);
          const selectable = state === 'available' || state === 'myhold';
          const isSelected = selectedId ? slot.id === selectedId : state === 'myhold';
          const isInteractive = selectable && !disabled;

          return (
            <button
              key={slot.id}
              type="button"
              disabled={!isInteractive}
              aria-pressed={isSelected}
              aria-label={`Slot ${slot.code}, ${SLOT_STATUS[state].description}${
                isSelected ? ', selected' : ''
              }`}
              title={`${slot.code} · ${SLOT_STATUS[state].label}`}
              onClick={() => isInteractive && onSelect?.(slot)}
              className={classNames(
                'group relative flex aspect-square flex-col items-center justify-center rounded-xl border text-[13px] font-semibold transition',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1',
                STATE_CLASSES[isSelected && state !== 'booked' ? 'myhold' : state],
                isInteractive && 'hover:-translate-y-0.5 hover:shadow-card',
              )}
            >
              <span className="sr-only">{SLOT_STATUS[state].label}</span>
              <span aria-hidden="true">{slot.code}</span>
              {state === 'inactive' ? (
                <Ban className="mt-0.5 h-3 w-3 opacity-70" aria-hidden="true" />
              ) : state === 'booked' ? (
                <Lock className="mt-0.5 h-3 w-3 opacity-70" aria-hidden="true" />
              ) : isSelected ? (
                <Check className="mt-0.5 h-3 w-3" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          Showing {view.from}–{view.to} of {view.total} slots
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={view.page <= 1}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-surface-border bg-white text-ink-soft transition hover:border-navy-300 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Previous page of slots"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="px-2 text-xs font-semibold text-ink-soft">
            {view.page} / {view.pages}
          </span>
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(view.pages, current + 1))}
            disabled={view.page >= view.pages}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-surface-border bg-white text-ink-soft transition hover:border-navy-300 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Next page of slots"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
