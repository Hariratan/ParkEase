import { useEffect, useMemo, useState } from 'react';
import { Inbox, LifeBuoy, Mail, MessageSquare, TriangleAlert } from 'lucide-react';
import PageHeader from '../../components/shared/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import {
  listAdminProblems,
  listAdminSurveys,
  listFeedback,
  updateFeedbackStatus,
} from '../../services/feedbackService';
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES } from '../../lib/constants';
import { classNames, formatDateTime } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const STATUS_TONE = { new: 'neutral', in_review: 'info', resolved: 'success' };
const SEVERITY_TONE = { High: 'danger', Medium: 'warning', Low: 'success' };

const TABS = [
  { id: 'surveys', label: 'Feedback surveys', icon: MessageSquare },
  { id: 'problems', label: 'Problem reports', icon: LifeBuoy },
  { id: 'legacy', label: 'Legacy feedback', icon: Mail },
];

function statusLabel(status) {
  return FEEDBACK_STATUSES.find((entry) => entry.value === status)?.label || status;
}

export default function AdminFeedbackPage() {
  useDocumentTitle('Feedback');
  const toast = useToast();

  const [tab, setTab] = useState('surveys');
  const [surveys, setSurveys] = useState([]);
  const [problems, setProblems] = useState([]);
  const [items, setItems] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    Promise.all([listAdminSurveys(), listAdminProblems(), listFeedback()])
      .then(([surveyRows, problemRows, legacyRows]) => {
        if (!active) return;
        setSurveys(surveyRows);
        setProblems(problemRows);
        setItems(legacyRows);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Feedback could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadToken]);

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const matchesStatus = statusFilter ? item.status === statusFilter : true;
        const matchesCategory = categoryFilter ? item.category === categoryFilter : true;
        return matchesStatus && matchesCategory;
      }),
    [items, statusFilter, categoryFilter],
  );

  const handleStatus = async (item, status) => {
    setUpdating(true);
    try {
      const updated = await updateFeedbackStatus(item.id, status);
      setItems((current) => current.map((entry) => (entry.id === item.id ? updated : entry)));
      setSelected((current) => (current?.id === item.id ? updated : current));
      toast.success('Feedback updated', `Marked as ${status.replace('_', ' ')}.`);
    } catch (err) {
      toast.error('Could not update the feedback', err.message);
    } finally {
      setUpdating(false);
    }
  };

  const counts = useMemo(
    () =>
      items.reduce(
        (acc, item) => {
          acc[item.status] = (acc[item.status] || 0) + 1;
          return acc;
        },
        { new: 0, in_review: 0, resolved: 0 },
      ),
    [items],
  );

  const newSurveyCount = surveys.filter((row) => row.status === 'new').length;
  const newProblemCount = problems.filter((row) => row.status === 'new').length;

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Student feedback"
        description="Surveys and problem reports from the new Feedback page, plus the earlier free-text messages."
        actions={
          <Button variant="outline" onClick={() => setReloadToken((token) => token + 1)}>
            Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((entry) => {
          const Icon = entry.icon;
          const count =
            entry.id === 'surveys'
              ? surveys.length
              : entry.id === 'problems'
                ? problems.length
                : items.length;
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => setTab(entry.id)}
              aria-pressed={tab === entry.id}
              className={classNames(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition',
                tab === entry.id
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-surface-border bg-white text-ink-soft hover:border-navy-300',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {entry.label}
              <span
                className={classNames(
                  'rounded-full px-1.5 text-[11px]',
                  tab === entry.id ? 'bg-white/15 text-white' : 'bg-surface-sunken text-ink-muted',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {!loading && !error ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">New surveys</p>
            <p className="mt-1 text-2xl font-bold text-ink">{newSurveyCount}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">New problems</p>
            <p className="mt-1 text-2xl font-bold text-ink">{newProblemCount}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
              Legacy messages
            </p>
            <p className="mt-1 text-2xl font-bold text-ink">{items.length}</p>
          </Card>
        </div>
      ) : null}

      {error ? (
        <ErrorState
          title="Feedback could not be loaded"
          description={error}
          onRetry={() => setReloadToken((token) => token + 1)}
        />
      ) : loading ? (
        <div className="space-y-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : tab === 'surveys' ? (
        surveys.length ? (
          <div className="space-y-3">
            {surveys.map((item) => (
              <Card key={item.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-ink">{item.student_name}</h2>
                      <Badge size="sm" tone={STATUS_TONE[item.status] || 'neutral'}>
                        {statusLabel(item.status)}
                      </Badge>
                      {item.sheetsSynced ? (
                        <Badge size="sm" tone="success">
                          In sheet
                        </Badge>
                      ) : (
                        <Badge size="sm" tone="warning">
                          Sheet copy pending
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-ink-faint">
                      {item.student_email} · {formatDateTime(item.created_at)}
                    </p>

                    <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
                      {[
                        ['Overall experience', item.overall],
                        ['Ease of use', item.ease],
                        ['UI design', item.ui],
                        ['Feature usefulness', item.usefulness],
                        ['Would recommend', item.recommend],
                      ].map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-3 border-b border-dashed border-surface-border pb-1 sm:border-0 sm:pb-0">
                          <dt className="text-ink-faint">{label}</dt>
                          <dd className="text-right font-medium text-ink-soft">{value}</dd>
                        </div>
                      ))}
                    </dl>

                    {item.suggestions ? (
                      <p className="mt-3 rounded-lg bg-surface-sunken/70 p-3 text-xs leading-relaxed text-ink-soft">
                        “{item.suggestions}”
                      </p>
                    ) : null}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="px-6 py-12 text-center">
            <MessageSquare className="mx-auto h-7 w-7 text-ink-faint" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-ink">No surveys yet</p>
            <p className="mt-1 text-xs text-ink-muted">
              A student’s “Give Feedback” submission appears here the moment it is saved.
            </p>
          </Card>
        )
      ) : tab === 'problems' ? (
        problems.length ? (
          <div className="space-y-3">
            {problems.map((item) => (
              <Card key={item.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-ink">{item.category}</h2>
                      <Badge size="sm" tone={SEVERITY_TONE[item.severity] || 'neutral'}>
                        {item.severity}
                      </Badge>
                      <Badge size="sm" tone={STATUS_TONE[item.status] || 'neutral'}>
                        {statusLabel(item.status)}
                      </Badge>
                      {item.sheetsSynced ? (
                        <Badge size="sm" tone="success">
                          In sheet
                        </Badge>
                      ) : (
                        <Badge size="sm" tone="warning">
                          Sheet copy pending
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-ink-faint">
                      {item.student_name} · {item.student_email} · {formatDateTime(item.created_at)}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft">{item.description}</p>
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-faint">
                      <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.contact
                        ? 'Student allows an administrator to contact them.'
                        : 'Student asked not to be contacted.'}
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="px-6 py-12 text-center">
            <LifeBuoy className="mx-auto h-7 w-7 text-ink-faint" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-ink">No problem reports yet</p>
            <p className="mt-1 text-xs text-ink-muted">
              A student’s “Raise a Problem” report appears here the moment it is saved.
            </p>
          </Card>
        )
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            {FEEDBACK_STATUSES.map((status) => (
              <Card key={status.value} className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
                  {status.label}
                </p>
                <p className="mt-1 text-2xl font-bold text-ink">{counts[status.value] || 0}</p>
              </Card>
            ))}
          </div>

          <Card className="mb-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filter by status"
                className="rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
              >
                <option value="">All statuses</option>
                {FEEDBACK_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                aria-label="Filter by category"
                className="rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
              >
                <option value="">All categories</option>
                {FEEDBACK_CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </div>
          </Card>

          {filtered.length ? (
            <div className="space-y-3">
              {filtered.map((item) => {
                const category = FEEDBACK_CATEGORIES.find((entry) => entry.value === item.category);
                return (
                  <Card key={item.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-semibold text-ink">{item.subject}</h2>
                          <Badge size="sm" tone={STATUS_TONE[item.status] || 'neutral'}>
                            {statusLabel(item.status)}
                          </Badge>
                          {item.is_sample ? (
                            <Badge size="sm" tone="warning">
                              Sample
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                          {item.message}
                        </p>
                        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-faint">
                          <span className="font-medium text-ink-soft">{item.author_name}</span>
                          <span aria-hidden="true">·</span>
                          <span>{category?.label || item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateTime(item.created_at)}</span>
                          {item.parking_label ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.parking_label}</span>
                            </>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={() => setSelected(item)}>
                          Read
                        </Button>
                        {item.status !== 'resolved' ? (
                          <Button
                            variant="subtle"
                            size="sm"
                            onClick={() => handleStatus(item, 'resolved')}
                            disabled={updating}
                          >
                            Resolve
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleStatus(item, 'in_review')}
                            disabled={updating}
                          >
                            Reopen
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="px-6 py-12 text-center">
              <Inbox className="mx-auto h-7 w-7 text-ink-faint" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-ink">No feedback in this view</p>
              <p className="mt-1 text-xs text-ink-muted">
                Change the filters, or wait for students to submit something new.
              </p>
            </Card>
          )}

          <Alert tone="info" className="mt-5" title="Replying to a student">
            ParkEase does not send email from inside the app. Use the student’s email address, and only
            when they ticked the contact box, from your official mailbox.
          </Alert>
        </>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.subject || 'Feedback'}
        description={selected ? `${selected.author_name} · ${formatDateTime(selected.created_at)}` : ''}
        footer={
          selected ? (
            <>
              <Button variant="outline" onClick={() => setSelected(null)}>
                Close
              </Button>
              {selected.status !== 'in_review' ? (
                <Button
                  variant="subtle"
                  onClick={() => handleStatus(selected, 'in_review')}
                  loading={updating}
                >
                  Mark in review
                </Button>
              ) : null}
              {selected.status !== 'resolved' ? (
                <Button onClick={() => handleStatus(selected, 'resolved')} loading={updating}>
                  Mark resolved
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Message</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">{selected.message}</p>
            </div>
            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <p>
                <span className="text-ink-faint">Student</span>
                <br />
                {selected.author_name}
              </p>
              <p>
                <span className="text-ink-faint">Email</span>
                <br />
                {selected.author_email || 'Not recorded'}
              </p>
              <p>
                <span className="text-ink-faint">Contact allowed</span>
                <br />
                {selected.contact_ok ? 'Yes' : 'No'}
              </p>
              <p>
                <span className="text-ink-faint">Submitted</span>
                <br />
                {formatDateTime(selected.created_at)}
              </p>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
