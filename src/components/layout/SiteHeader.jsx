import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarCheck,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  MessageSquare,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import Logo from './Logo';
import Button from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { ROUTES } from '../../lib/constants';
import { classNames, initials } from '../../lib/format';
import { useNotifications } from '../../hooks/useNotifications';

const STUDENT_LINKS = [
  { to: ROUTES.dashboard, label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: ROUTES.find, label: 'Find parking', icon: Search },
  { to: ROUTES.map, label: 'Campus map', icon: Map },
  { to: ROUTES.bookings, label: 'My bookings', icon: CalendarCheck },
  { to: ROUTES.feedback, label: 'Feedback', icon: MessageSquare },
];

export default function SiteHeader({ variant = 'public' }) {
  const { isAuthenticated, isAdmin, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const { unread } = useNotifications({ enabled: isAuthenticated, pollMs: 120_000 });

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.home, { replace: true });
  };

  const isApp = variant === 'app';

  return (
    <header className="sticky top-0 z-[1000] border-b border-surface-border bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-content items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Logo />
          {isApp ? (
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
              {STUDENT_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    classNames(
                      'rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400',
                      isActive
                        ? 'bg-navy-50 text-navy-800'
                        : 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
                    )
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              {isAdmin ? (
                <NavLink
                  to={ROUTES.admin}
                  className={({ isActive }) =>
                    classNames(
                      'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400',
                      isActive
                        ? 'bg-navy-50 text-navy-800'
                        : 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
                    )
                  }
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Admin
                </NavLink>
              ) : null}
            </nav>
          ) : (
            <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
              {isAuthenticated ? (
                <>
                  <Link
                    to={ROUTES.dashboard}
                    className="text-sm font-medium text-ink-muted transition hover:text-ink"
                  >
                    Dashboard
                  </Link>
                  <Link
                    to={ROUTES.find}
                    className="text-sm font-medium text-ink-muted transition hover:text-ink"
                  >
                    Find parking
                  </Link>
                  <Link
                    to={ROUTES.map}
                    className="text-sm font-medium text-ink-muted transition hover:text-ink"
                  >
                    Campus map
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to={ROUTES.home}
                    className="text-sm font-medium text-ink-muted transition hover:text-ink"
                  >
                    Overview
                  </Link>
                  <Link
                    to="/#how-it-works"
                    className="text-sm font-medium text-ink-muted transition hover:text-ink"
                  >
                    How it works
                  </Link>
                  <Link
                    to="/#features"
                    className="text-sm font-medium text-ink-muted transition hover:text-ink"
                  >
                    Features
                  </Link>
                </>
              )}
            </nav>
          )}
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          {isAuthenticated ? (
            <>
              {isAdmin ? (
                <Button to={ROUTES.admin} variant="outline" size="sm" icon={ShieldCheck}>
                  Admin console
                </Button>
              ) : null}
              <Link
                to={ROUTES.notifications}
                className="relative rounded-lg p-2 text-ink-muted transition hover:bg-surface-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
                {unread > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-mustard-400 px-1 text-[10px] font-bold text-navy-950">
                    {unread > 9 ? '9+' : unread}
                  </span>
                ) : null}
              </Link>
              <Link
                to={ROUTES.profile}
                className="flex items-center gap-2 rounded-full border border-surface-border px-2.5 py-1.5 text-sm font-medium text-ink transition hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-[11px] font-bold text-white">
                  {initials(profile?.full_name || profile?.email || 'P')}
                </span>
                <span className="max-w-[9rem] truncate">{profile?.full_name || 'Profile'}</span>
              </Link>
              <Button variant="ghost" size="sm" icon={LogOut} onClick={handleSignOut}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Button to={ROUTES.login} variant="ghost" size="sm">
                Sign in
              </Button>
              <Button to={ROUTES.register} variant="primary" size="sm">
                Create account
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="rounded-lg p-2 text-ink transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400 sm:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
        >
          {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {open ? (
        <div id="mobile-menu" className="border-t border-surface-border bg-white px-4 py-4 sm:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {(isApp
              ? STUDENT_LINKS
              : isAuthenticated
                ? STUDENT_LINKS
                : [
                    { to: ROUTES.home, label: 'Overview', icon: LayoutDashboard },
                    { to: ROUTES.find, label: 'Find parking', icon: Search },
                    { to: ROUTES.map, label: 'Campus map', icon: Map },
                  ]
            ).map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  classNames(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium',
                    isActive ? 'bg-navy-50 text-navy-800' : 'text-ink-soft hover:bg-surface-sunken',
                  )
                }
              >
                <link.icon className="h-4 w-4" aria-hidden="true" />
                {link.label}
              </NavLink>
            ))}
            {isAdmin ? (
              <NavLink
                to={ROUTES.admin}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-soft hover:bg-surface-sunken"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Admin console
              </NavLink>
            ) : null}
          </nav>

          <div className="mt-4 space-y-2 border-t border-surface-border pt-4">
            {isAuthenticated ? (
              <>
                <Button to={ROUTES.profile} variant="outline" className="w-full" icon={UserRound}>
                  My profile
                </Button>
                <Button variant="ghost" className="w-full" icon={LogOut} onClick={handleSignOut}>
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Button to={ROUTES.login} variant="outline" className="w-full">
                  Sign in
                </Button>
                <Button to={ROUTES.register} className="w-full">
                  Create account
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
