import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import Logo from '../layout/Logo';
import { ROUTES } from '../../lib/constants';
import { appInfo } from '../../lib/config';

export default function AuthShell({ title, subtitle, children, footer, aside }) {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-content gap-0 lg:grid-cols-[0.95fr_1.05fr] lg:gap-12 lg:px-6">
      <div className="hidden py-10 lg:block">
        <div className="hero-glow relative flex h-full flex-col justify-between overflow-hidden rounded-3xl p-8">
          <div className="surface-grid absolute inset-0 opacity-10" aria-hidden="true" />
          <div className="relative">
            <Logo variant="light" />
            <h2 className="mt-10 text-2xl font-bold leading-snug text-white">
              The right parking area, before the walk.
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-navy-200">
              Save your vehicle preference, see which areas serve your block, and keep track of the
              status administrators last recorded.
            </p>

            <ul className="mt-8 space-y-3 text-sm text-navy-100">
              {[
                'Vehicle and building filters that respect access rules',
                'Campus map with approximate pins clearly labelled',
                'Feedback straight to the parking administrators',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mustard-300" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-10 rounded-xl bg-white/5 p-4 text-xs leading-relaxed text-navy-300 ring-1 ring-white/10">
            <ShieldCheck className="mb-2 h-4 w-4 text-mustard-300" aria-hidden="true" />
            Your account only stores your name, email, optional registration number and vehicle
            preference. Passwords are handled by Supabase Authentication.
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-center py-10">
        <div className="mx-auto w-full max-w-md px-4 sm:px-0">
          <Link
            to={ROUTES.home}
            className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-ink-muted transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to overview
          </Link>

          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-mustard-700">
              {appInfo.projectId} · {appInfo.projectTitle}
            </p>
            <h1 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
            {subtitle ? <p className="mt-2 text-sm leading-relaxed text-ink-muted">{subtitle}</p> : null}
          </div>

          <div className="mt-7">{children}</div>

          {aside ? <div className="mt-6">{aside}</div> : null}

          {footer ? <div className="mt-6 border-t border-surface-border pt-5">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}
