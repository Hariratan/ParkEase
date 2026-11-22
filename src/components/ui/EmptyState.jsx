import { SearchX, TriangleAlert } from 'lucide-react';
import { classNames } from '../../lib/format';
import Button from './Button';

export default function EmptyState({
  icon: Icon = SearchX,
  title,
  description,
  action,
  actionLabel,
  onAction,
  className,
  tone = 'neutral',
}) {
  return (
    <div
      className={classNames(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center',
        tone === 'error'
          ? 'border-danger-100 bg-danger-50/40'
          : 'border-surface-border bg-surface-sunken/50',
        className,
      )}
    >
      <span
        className={classNames(
          'flex h-12 w-12 items-center justify-center rounded-full',
          tone === 'error' ? 'bg-danger-50 text-danger-600' : 'bg-white text-navy-500 ring-1 ring-surface-border',
        )}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
      {!action && actionLabel && onAction ? (
        <div className="mt-5">
          <Button variant="outline" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', description, onRetry }) {
  return (
    <EmptyState
      tone="error"
      icon={TriangleAlert}
      title={title}
      description={description}
      action={
        onRetry ? (
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        ) : null
      }
    />
  );
}
