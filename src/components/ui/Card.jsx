import { classNames } from '../../lib/format';

const TONES = {
  light: 'border-surface-border bg-white',
  dark: 'border-navy-800 bg-navy-950 text-white',
  muted: 'border-surface-border bg-surface-sunken/70',
};

export default function Card({ children, className, as: Tag = 'div', tone = 'light', ...rest }) {
  return (
    <Tag
      className={classNames(
        'rounded-2xl border shadow-card',
        TONES[tone] || TONES.light,
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({ title, description, action, icon: Icon, className }) {
  return (
    <div className={classNames('flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon ? (
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink sm:text-lg">{title}</h2>
          {description ? (
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p>
          ) : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function CardBody({ children, className }) {
  return <div className={classNames('px-5 pb-5 sm:px-6 sm:pb-6', className)}>{children}</div>;
}

export function CardFooter({ children, className }) {
  return (
    <div
      className={classNames(
        'flex flex-wrap items-center justify-between gap-3 border-t border-surface-border px-5 py-4 sm:px-6',
        className,
      )}
    >
      {children}
    </div>
  );
}
