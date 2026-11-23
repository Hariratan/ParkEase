import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  CalendarCheck,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings2,
  SquareParking,
  X,
} from 'lucide-react';
import { useState } from 'react';
import PreviewModeBanner from '../components/shared/PreviewModeBanner';
import Logo from '../components/layout/Logo';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../lib/constants';
import { classNames, initials } from '../lib/format';

const ADMIN_LINKS = [
  { to: ROUTES.admin, label: 'Overview', icon: LayoutDashboard, end: true },
  { to: ROUTES.adminParking, label: 'Parking areas', icon: SquareParking },
  { to: ROUTES.adminAvailability, label: 'Availability', icon: Activity },
  { to: ROUTES.adminFeedback, label: 'Feedback', icon: MessageSquare },
  { to: ROUTES.adminBookings, label: 'Slot bookings', icon: CalendarCheck },
  { to: ROUTES.adminBookingSettings, label: 'Booking settings', icon: Settings2 },
];

export default function AdminLayout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.home, { replace: true });
  };

  const nav = (
    <nav className="flex flex-1 flex-col gap-1" aria-label="Administration">
      {ADMIN_LINKS.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.end}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            classNames(
              'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mustard-400',
              isActive
                ? 'bg-white/10 text-white ring-1 ring-inset ring-white/10'
                : 'text-navy-300 hover:bg-white/5 hover:text-white',
            )
          }
        >
          <link.icon className="h-4 w-4" aria-hidden="true" />
          {link.label}
        </NavLink>
      ))}
    </nav>
  );

  const sidebarInner = (
    <div className="flex h-full flex-col gap-6 p-4">
      <Logo variant="light" to={ROUTES.admin} />
      {nav}
      <div className="space-y-1 border-t border-white/10 pt-4">
        <NavLink
          to={ROUTES.dashboard}
          className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-navy-300 transition hover:bg-white/5 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Student view
        </NavLink>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-navy-300 transition hover:bg-white/5 hover:text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </button>
        <div className="mt-3 flex items-center gap-2.5 rounded-lg bg-white/5 px-3 py-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-mustard-400 text-xs font-bold text-navy-950">
            {initials(profile?.full_name || 'A')}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold text-white">
              {profile?.full_name || 'Administrator'}
            </span>
            <span className="block truncate text-[11px] text-navy-400">
              <ClipboardList className="mr-1 inline h-3 w-3" aria-hidden="true" />
              Administrator
            </span>
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-sunken">
      <aside className="fixed inset-y-0 left-0 z-[900] hidden w-64 bg-navy-950 lg:block">
        {sidebarInner}
      </aside>

      <div className="lg:pl-64">
        <PreviewModeBanner />
        <header className="sticky top-0 z-[1000] flex h-14 items-center justify-between gap-3 border-b border-surface-border bg-white px-4 lg:hidden">
          <Logo />
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg p-2 text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
            aria-label="Open administration menu"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {open ? (
          <div className="fixed inset-0 z-[1100] lg:hidden">
            <div
              className="absolute inset-0 bg-navy-950/60"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div className="absolute inset-y-0 left-0 w-72 bg-navy-950 shadow-lift">
              <div className="flex justify-end p-3">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-2 text-navy-300 hover:bg-white/10"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="h-[calc(100%-3.5rem)]">{sidebarInner}</div>
            </div>
          </div>
        ) : null}

        <main id="main-content" className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-5xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
