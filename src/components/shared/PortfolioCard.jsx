import { ArrowUpRight, Sparkles } from 'lucide-react';
import { appInfo } from '../../lib/config';
import { classNames } from '../../lib/format';

/**
 * The developer portfolio, as a card rather than a bare text link.
 *
 * The URL lives in one place: appInfo.portfolioUrl (src/lib/config.js). Both the
 * site footer and the student dashboard render this component, so there is no
 * second copy of the address to keep in sync.
 *
 * `variant="dark"` is for the navy footer, `variant="light"` for page content.
 */
export default function PortfolioCard({ variant = 'dark', className }) {
  const dark = variant === 'dark';

  return (
    <a
      href={appInfo.portfolioUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={classNames(
        'group flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        dark
          ? 'border-white/10 bg-white/[0.04] hover:-translate-y-0.5 hover:border-mustard-400/40 hover:bg-white/[0.08] focus-visible:ring-mustard-400 focus-visible:ring-offset-navy-950'
          : 'border-surface-border bg-white hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-card focus-visible:ring-navy-400 focus-visible:ring-offset-surface-sunken',
        className,
      )}
    >
      <span
        className={classNames(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition',
          dark
            ? 'bg-mustard-400/15 text-mustard-300 ring-mustard-400/30'
            : 'bg-mustard-50 text-mustard-700 ring-mustard-200',
        )}
        aria-hidden="true"
      >
        <Sparkles className="h-5 w-5" />
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={classNames(
            'block text-sm font-semibold leading-tight',
            dark ? 'text-white' : 'text-ink',
          )}
        >
          My Portfolio
        </span>
        <span
          className={classNames(
            'mt-0.5 block text-xs leading-snug',
            dark ? 'text-navy-300' : 'text-ink-muted',
          )}
        >
          Explore my work and projects
        </span>
      </span>

      <span
        className={classNames(
          'inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition',
          dark
            ? 'bg-mustard-400 text-navy-950 group-hover:bg-mustard-300'
            : 'bg-navy-900 text-white group-hover:bg-navy-800',
        )}
      >
        Visit
        <ArrowUpRight
          className="h-3.5 w-3.5 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>

      <span className="sr-only">Visit Portfolio (opens in a new tab)</span>
    </a>
  );
}
