import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { classNames } from '../../lib/format';

const VARIANTS = {
  primary: 'bg-navy-900 text-white hover:bg-navy-800 active:bg-navy-950 shadow-sm',
  accent: 'bg-mustard-400 text-navy-950 hover:bg-mustard-300 active:bg-mustard-500 shadow-sm',
  outline:
    'border border-surface-border bg-white text-ink hover:border-navy-300 hover:bg-surface-sunken',
  ghost: 'text-ink-soft hover:bg-surface-muted hover:text-ink',
  subtle: 'bg-navy-50 text-navy-800 hover:bg-navy-100',
  danger: 'bg-danger-600 text-white hover:bg-danger-700',
  link: 'text-navy-700 underline-offset-4 hover:underline',
};

const SIZES = {
  sm: 'h-9 gap-1.5 px-3 text-sm',
  md: 'h-11 gap-2 px-4 text-sm',
  lg: 'h-12 gap-2 px-6 text-base',
  icon: 'h-10 w-10 justify-center',
};

const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    to,
    href,
    loading = false,
    disabled = false,
    className,
    type = 'button',
    icon: Icon,
    iconRight: IconRight,
    ...rest
  },
  ref,
) {
  const classes = classNames(
    'inline-flex select-none items-center justify-center rounded-xl font-semibold transition-colors duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400 focus-visible:ring-offset-2',
    'disabled:cursor-not-allowed disabled:opacity-60',
    VARIANTS[variant] || VARIANTS.primary,
    SIZES[size] || SIZES.md,
    className,
  );

  const content = (
    <>
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="h-4 w-4" aria-hidden="true" />
      ) : null}
      {children}
      {IconRight && !loading ? <IconRight className="h-4 w-4" aria-hidden="true" /> : null}
    </>
  );

  if (to) {
    return (
      <Link ref={ref} to={to} className={classes} {...rest}>
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a ref={ref} href={href} className={classes} {...rest}>
        {content}
      </a>
    );
  }

  return (
    <button ref={ref} type={type} className={classes} disabled={disabled || loading} {...rest}>
      {content}
    </button>
  );
});

export default Button;
