import { classNames } from '../../lib/format';

export default function Spinner({ className, label = 'Loading' }) {
  return (
    <span className="inline-flex items-center gap-2" role="status">
      <span
        className={classNames(
          'inline-block h-5 w-5 animate-spin rounded-full border-2 border-navy-200 border-t-navy-700',
          className,
        )}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoader({ label = 'Loading ParkEase…' }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
      <Spinner className="h-8 w-8" label={label} />
      <p className="text-sm font-medium text-ink-muted">{label}</p>
    </div>
  );
}

export function Skeleton({ className }) {
  return (
    <div
      className={classNames(
        'animate-pulse rounded-xl bg-gradient-to-r from-surface-muted via-surface-sunken to-surface-muted',
        className,
      )}
      aria-hidden="true"
    />
  );
}

export function ParkingCardSkeleton() {
  return (
    <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <Skeleton className="mt-4 h-4 w-56" />
      <Skeleton className="mt-2 h-4 w-44" />
      <div className="mt-5 flex gap-2">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <Skeleton className="mt-5 h-10 w-full" />
    </div>
  );
}

export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-4 rounded-xl border border-surface-border bg-white p-4"
        >
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-8 w-24" />
        </div>
      ))}
    </div>
  );
}
