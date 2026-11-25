import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  ClipboardList,
  MapPinOff,
  MessageSquare,
  Plus,
  SquareParking,
  Users,
} from 'lucide-react';
import PageHeader from '../../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import { Skeleton } from '../../components/ui/Spinner';
import { getDashboardStats } from '../../services/parkingService';
import { listAdminProblems, listAdminSurveys, listFeedback } from '../../services/feedbackService';
import { FEEDBACK_STATUSES, ROUTES } from '../../lib/constants';
import { formatDateTime } from '../../lib/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function AdminDashboardPage() {
  useDocumentTitle('Admin overview');
  const [stats, setStats] = useState(null);
  const [feedback, setFeedback] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([getDashboardStats(), listFeedback(), listAdminSurveys(20), listAdminProblems(20)])
      .then(([statsResult, feedbackResult, surveyRows, problemRows]) => {
        if (!active) return;

        // Recent submissions across all three sources, newest first.
        const legacy = feedbackResult.map((item) => ({ ...item, kind: 'legacy' }));
        const surveys = surveyRows.map((item) => ({
          id: `survey-${item.id}`,
          kind: 'survey',
          subject: 'Feedback survey',
          message: item.suggestions || `Overall ${item.overall} · ${item.recommend}`,
          author_name: item.student_name,
          status: item.status,
          created_at: item.created_at,
        }));
        const problems = problemRows.map((item) => ({
          id: `problem-${item.id}`,
          kind: 'problem',
          subject: `Problem: ${item.category}`,
          message: item.description,
          author_name: item.student_name,
          status: item.status,
          created_at: item.created_at,
        }));

        const merged = [...surveys, ...problems, ...legacy]
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, 4);

        const newSubmissions =
          surveyRows.filter((row) => row.status === 'new').length +
          problemRows.filter((row) => row.status === 'new').length;

        setStats({
          ...statsResult,
          feedbackNew: (statsResult.feedbackNew || 0) + newSubmissions,
          feedbackTotal: (statsResult.feedbackTotal || 0) + surveyRows.length + problemRows.length,
        });
        setFeedback(merged);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Dashboard data could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const cards = stats
    ? [
        {
          label: 'Parking areas',
          value: stats.total,
          hint: `${stats.published} published`,
          icon: SquareParking,
          tone: 'bg-navy-50 text-navy-700',
        },
        {
          label: 'Recorded available',
          value: stats.availability.available || 0,
          hint: 'Manual updates',
          icon: Activity,
          tone: 'bg-success-50 text-success-600',
        },
        {
          label: 'Recorded occupied',
          value: stats.availability.occupied || 0,
          hint: 'Manual updates',
          icon: ClipboardList,
          tone: 'bg-danger-50 text-danger-600',
        },
        {
          label: 'Unknown or unverified',
          value: (stats.availability.unknown || 0) + (stats.availability.unverified || 0),
          hint: 'No current record',
          icon: MapPinOff,
          tone: 'bg-warning-50 text-warning-700',
        },
        {
          label: 'New feedback',
          value: stats.feedbackNew,
          hint: `${stats.feedbackTotal} total submissions`,
          icon: MessageSquare,
          tone: 'bg-mustard-50 text-mustard-700',
        },
      ]
    : [];

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Parking operations overview"
        description="Everything students see comes from here: parking records, rules and the status you record. Changes apply immediately."
        actions={
          <>
            <Button to={ROUTES.adminAvailability} variant="outline" icon={Activity}>
              Update status
            </Button>
            <Button to={ROUTES.adminParkingNew} icon={Plus}>
              Add parking area
            </Button>
          </>
        }
      />

      {error ? (
        <Alert tone="danger" title="Could not load statistics">
          {error}
        </Alert>
      ) : null}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {cards.map((card) => (
              <Card key={card.label} className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase leading-snug tracking-wide text-ink-faint sm:text-xs">
                      {card.label}
                    </p>
                    <p className="mt-2 text-2xl font-bold text-ink sm:text-3xl">{card.value}</p>
                    <p className="mt-1 text-xs text-ink-muted">{card.hint}</p>
                  </div>
                  <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:flex ${card.tone}`}>
                    <card.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
              </Card>
            ))}
          </div>

          {stats.verifiedCoordinates < stats.total ? (
            <Alert tone="warning" className="mt-5" title="Coordinates still unverified">
              {stats.total - stats.verifiedCoordinates} of {stats.total} areas have no verified
              coordinates, so their map pins are placeholders. Add coordinates from the parking edit
              screen when they are confirmed by campus security.
            </Alert>
          ) : (
            <Alert tone="success" className="mt-5" title="All areas have verified coordinates">
              Map pins reflect recorded campus coordinates and walking directions are available.
            </Alert>
          )}
        </>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent feedback"
            description="Newest student submissions."
            action={
              <Link
                to={ROUTES.adminFeedback}
                className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 underline-offset-2 hover:underline"
              >
                All feedback
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          />
          <CardBody className="pt-0">
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : feedback.length ? (
              <ul className="divide-y divide-surface-border">
                {feedback.map((item) => {
                  const status = FEEDBACK_STATUSES.find((entry) => entry.value === item.status);
                  return (
                    <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold leading-snug text-ink">{item.subject}</p>
                        <Badge
                          size="sm"
                          tone={
                            item.status === 'resolved' ? 'success' : item.status === 'in_review' ? 'info' : 'neutral'
                          }
                        >
                          {status?.label || item.status}
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">{item.message}</p>
                      <p className="mt-1.5 text-[11px] text-ink-faint">
                        {item.author_name} · {formatDateTime(item.created_at)}
                        {item.parking_label ? ` · ${item.parking_label}` : ''}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-lg bg-surface-sunken px-3 py-6 text-center text-sm text-ink-muted">
                No feedback submitted yet.
              </p>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Recorded status breakdown" icon={Activity} />
            <CardBody className="pt-0">
              <ul className="space-y-3">
                {[
                  { label: 'Available', value: stats?.availability.available || 0, color: 'bg-success-600' },
                  { label: 'Occupied', value: stats?.availability.occupied || 0, color: 'bg-danger-600' },
                  { label: 'Unknown', value: stats?.availability.unknown || 0, color: 'bg-ink-faint' },
                  { label: 'Unverified', value: stats?.availability.unverified || 0, color: 'bg-mustard-500' },
                ].map((row) => {
                  const total = stats?.availability
                    ? Object.values(stats.availability).reduce((sum, value) => sum + value, 0) || 1
                    : 1;
                  const percent = Math.round((row.value / total) * 100);
                  return (
                    <li key={row.label}>
                      <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
                        <span>{row.label}</span>
                        <span>
                          {row.value} · {percent}%
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-muted">
                        <div className={`h-full rounded-full ${row.color}`} style={{ width: `${percent}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 text-[11px] leading-relaxed text-ink-faint">
                “Unverified” means the record came from the brochure and nobody has confirmed the
                current state. “Unknown” means an administrator deliberately cleared it.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Quick actions" icon={Building2} />
            <CardBody className="grid gap-2 pt-0 sm:grid-cols-2">
              <Button to={ROUTES.adminParking} variant="outline" className="justify-start" icon={SquareParking}>
                Manage areas
              </Button>
              <Button to={ROUTES.adminAvailability} variant="outline" className="justify-start" icon={Activity}>
                Update status
              </Button>
              <Button to={ROUTES.adminFeedback} variant="outline" className="justify-start" icon={MessageSquare}>
                Review feedback
              </Button>
              <Button to={ROUTES.dashboard} variant="outline" className="justify-start" icon={Users}>
                Student view
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
