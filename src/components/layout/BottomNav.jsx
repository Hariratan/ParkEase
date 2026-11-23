import { NavLink } from 'react-router-dom';
import { CalendarCheck, LayoutDashboard, Map, Search } from 'lucide-react';
import { ROUTES } from '../../lib/constants';
import { classNames } from '../../lib/format';

const ITEMS = [
  { to: ROUTES.dashboard, label: 'Home', icon: LayoutDashboard, end: true },
  { to: ROUTES.find, label: 'Find', icon: Search },
  { to: ROUTES.map, label: 'Map', icon: Map },
  { to: ROUTES.bookings, label: 'Bookings', icon: CalendarCheck },
];

export default function BottomNav() {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-[1000] border-t border-surface-border bg-white/95 backdrop-blur lg:hidden"
      aria-label="Quick navigation"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-around">
        {ITEMS.map((item) => (
          <li key={item.to} className="flex-1">
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                classNames(
                  'flex flex-col items-center gap-1 px-2 py-2.5 text-[11px] font-semibold transition-colors',
                  isActive ? 'text-navy-800' : 'text-ink-faint hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={classNames(
                      'flex h-8 w-12 items-center justify-center rounded-full transition-colors',
                      isActive ? 'bg-navy-50' : 'bg-transparent',
                    )}
                  >
                    <item.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {item.label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
