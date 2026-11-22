import { forwardRef, useId } from 'react';
import { AlertCircle } from 'lucide-react';
import { classNames } from '../../lib/format';

const baseField =
  'block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint transition-colors focus:outline-none focus:ring-2 focus:ring-navy-300 disabled:cursor-not-allowed disabled:bg-surface-sunken';

function FieldShell({ id, label, hint, error, required, children, className, hideLabel }) {
  return (
    <div className={classNames('space-y-1.5', className)}>
      <label
        htmlFor={id}
        className={classNames(
          'flex items-center gap-1 text-sm font-medium text-ink',
          hideLabel && 'sr-only',
        )}
      >
        {label}
        {required ? (
          <span className="text-danger-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1 text-xs font-medium text-danger-600">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-ink-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input(
  { label, hint, error, required, className, id, hideLabel, icon: Icon, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id || `input-${autoId}`;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;

  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      hideLabel={hideLabel}
    >
      <div className="relative">
        {Icon ? (
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden="true"
          />
        ) : null}
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={classNames(
            baseField,
            Icon && 'pl-9',
            error
              ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-100'
              : 'border-surface-border hover:border-navy-200 focus:border-navy-400',
            className,
          )}
          {...rest}
        />
      </div>
    </FieldShell>
  );
});

export const Select = forwardRef(function Select(
  { label, hint, error, required, className, id, hideLabel, children, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id || `select-${autoId}`;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;

  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      hideLabel={hideLabel}
    >
      <select
        ref={ref}
        id={fieldId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={classNames(
          baseField,
          'cursor-pointer pr-8',
          error
            ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-100'
            : 'border-surface-border hover:border-navy-200 focus:border-navy-400',
          className,
        )}
        {...rest}
      >
        {children}
      </select>
    </FieldShell>
  );
});

export const Textarea = forwardRef(function Textarea(
  { label, hint, error, required, className, id, hideLabel, rows = 4, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id || `textarea-${autoId}`;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;

  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      hideLabel={hideLabel}
    >
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={classNames(
          baseField,
          'resize-y leading-relaxed',
          error
            ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-100'
            : 'border-surface-border hover:border-navy-200 focus:border-navy-400',
          className,
        )}
        {...rest}
      />
    </FieldShell>
  );
});

export function Checkbox({ label, hint, error, className, id, ...rest }) {
  const autoId = useId();
  const fieldId = id || `checkbox-${autoId}`;
  return (
    <div className={className}>
      <div className="flex items-start gap-2.5">
        <input
          id={fieldId}
          type="checkbox"
          className="mt-0.5 h-4 w-4 rounded border-surface-border text-navy-800 accent-navy-800 focus:ring-navy-300"
          aria-invalid={error ? 'true' : undefined}
          {...rest}
        />
        <label htmlFor={fieldId} className="text-sm leading-relaxed text-ink-soft">
          {label}
        </label>
      </div>
      {error ? <p className="mt-1 pl-6 text-xs font-medium text-danger-600">{error}</p> : null}
      {!error && hint ? <p className="mt-1 pl-6 text-xs text-ink-faint">{hint}</p> : null}
    </div>
  );
}
