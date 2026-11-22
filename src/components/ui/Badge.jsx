import { classNames } from '../../lib/format';

const TONES = {
  neutral: 'bg-surface-muted text-ink-soft ring-surface-border',
  info: 'bg-navy-50 text-navy-700 ring-navy-100',
  success: 'bg-success-50 text-success-700 ring-success-100',
  warning: 'bg-warning-50 text-warning-700 ring-warning-100',
  danger: 'bg-danger-50 text-danger-700 ring-danger-100',
  accent: 'bg-mustard-50 text-mustard-700 ring-mustard-100',
  inverse: 'bg-white/10 text-white ring-white/20',
};

const SIZES = {
  sm: 'px-2 py-0.5 text-[11px]',
  md: 'px-2.5 py-1 text-xs',
};

export default function Badge({
  children,
  tone = 'neutral',
  size = 'md',
  icon: Icon,
  className,
  dot = false,
}) {
  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1.5 rounded-full font-semibold ring-1 ring-inset',
        TONES[tone] || TONES.neutral,
        SIZES[size] || SIZES.md,
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
