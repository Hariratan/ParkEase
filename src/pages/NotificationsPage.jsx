import { Link } from 'react-router-dom';
import {
  BellRing,
  CalendarCheck,
  CalendarX2,
  CheckCheck,
  Clock3,
  History,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { ListSkeleton } from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useNotifications } from '../hooks/useNotifications';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../lib/constants';
import { classNames, formatDateTime } from '../lib/format';

const KIND_META = {
  booking_confirmed: { icon: CalendarCheck, tone: 'success', label: 'Booking confirmed' },
  booking_reminder: { icon: Clock3, tone: 'warning', label: 'Expiry reminder' },
  booking_expired: { icon: CalendarX2, tone: 'neutral', label: 'Booking expired' },
  booking_released: { icon: History, tone: 'info', label: 'Slot released' },
  booking_extended: { icon: Clock3, tone: 'accent', label: 'Booking extended' },
  booking_cancelled: { icon: TriangleAlert, tone: 'danger', label: 'Booking cancelled' },
};

export default function NotificationsPage() {
  useDocumentTitle('Notifications');
  const { isAuthenticated } = useAuth();
  const { notifications, unread, loading, error, refresh, markAllRead } = useNotifications({
    enabled: isAuthenticated,
    pollMs: 60_000,
  });

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', to: ROUTES.dashboard }, { label: 'Notifications' }]}
        eyebrow="Your activity"
        title="Notifications"
        description="Booking confirmations, reminders, extensions and expiry notices. These are yours only — the administrator Telegram channel is separate."
        actions={
          <>
            <Button variant="ghost" icon={RefreshCw} onClick={() => refresh()} loading={loading}>
              Refresh
            </Button>
            <Button
              variant="outline"
              icon={CheckCheck}
              onClick={markAllRead}
              disabled={unread === 0}
            >
              Mark all read
            </Button>
          </>
        }
      />

      <Card className="mx-auto max-w-3xl">
        <CardHeader
          title="Recent notifications"
          icon={BellRing}
          action={unread > 0 ? <Badge tone="accent">{unread} unread</Badge> : null}
        />
        <CardBody>
          {loading && notifications.length === 0 ? (
            <ListSkeleton rows={4} />
          ) : error && notifications.length === 0 ? (
            <EmptyState
              tone="error"
              icon={TriangleAlert}
              title="Notifications could not load"
              description={error.message}
              action={<Button variant="outline" onClick={() => refresh()}>Try again</Button>}
            />
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={BellRing}
              title="Nothing here yet"
              description="You will see a confirmation when you book a slot, a reminder before it ends, and a notice when it expires."
              action={<Button to={ROUTES.find}>Find parking</Button>}
            />
          ) : (
            <ul className="divide-y divide-surface-border">
              {notifications.map((item) => {
                const meta = KIND_META[item.kind] || { icon: BellRing, tone: 'neutral', label: 'Notification' };
                const Icon = meta.icon;
                const isUnread = !item.readAt;
                return (
                  <li key={item.id} className={classNames('flex gap-3 py-3.5', isUnread && 'bg-mustard-50/40')}>
                    <span
                      className={classNames(
                        'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted text-navy-700',
                        isUnread && 'bg-white',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={classNames('text-sm text-ink', isUnread ? 'font-semibold' : 'font-medium')}>
                          {item.title}
                        </p>
                        {isUnread ? <Badge tone="accent" size="sm">New</Badge> : null}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-ink-muted">{item.body}</p>
                      <p className="mt-1 text-[11px] text-ink-faint">
                        {formatDateTime(item.createdAt)}
                        {item.bookingId ? (
                          <>
                            {' · '}
                            <Link
                              to={ROUTES.bookings}
                              className="font-semibold text-navy-700 underline-offset-2 hover:underline"
                            >
                              View booking
                            </Link>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </>
  );
}
