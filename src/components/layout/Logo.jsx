import { Link } from 'react-router-dom';
import { classNames } from '../../lib/format';

export default function Logo({ variant = 'dark', to = '/', showText = true, className }) {
  const textColor = variant === 'light' ? 'text-white' : 'text-navy-900';
  const subColor = variant === 'light' ? 'text-navy-200' : 'text-ink-faint';

  return (
    <Link
      to={to}
      className={classNames(
        'inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400 focus-visible:ring-offset-2',
        className,
      )}
      aria-label="ParkEase home"
    >
      <span
        className={classNames(
          'relative flex h-10 w-10 items-center justify-center rounded-xl',
          variant === 'light' ? 'bg-white/10 ring-1 ring-white/20' : 'bg-navy-900',
        )}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
          <path
            d="M8 19V6.8c0-.5.4-.8.8-.8H14a4 4 0 0 1 0 8h-3"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="16.8" cy="17.6" r="2" fill="#F7B733" />
        </svg>
      </span>
      {showText ? (
        <span className="flex flex-col leading-none">
          <span className={classNames('text-[17px] font-bold tracking-tight', textColor)}>
            ParkEase
          </span>
          <span className={classNames('mt-1 text-[10px] font-semibold uppercase tracking-[0.14em]', subColor)}>
            LPU Campus · P07
          </span>
        </span>
      ) : null}
    </Link>
  );
}
