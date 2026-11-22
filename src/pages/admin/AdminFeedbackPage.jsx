import { useEffect, useMemo, useState } from 'react';
import { Inbox, Mail, MessageSquare } from 'lucide-react';
import PageHeader from '../../components/shared/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import { listFeedback, updateFeedbackStatus } from '../../services/feedbackService';
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES } from '../../lib/constants';
import { formatDateTime } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const STATUS_TONE = { new: 'neutral', in_review: 'info', resolved: 'success' };

export default function AdminFeedbackPage() {
  useDocumentTitle('Feedback');
  const toast = useToast();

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
    listFeedback()
      .then((data) => {
        if (active) setItems(data);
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

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Student feedback"
        description="Every submission, with the student’s account so you can follow up when they allowed contact."
        actions={
          <Button variant="outline" onClick={() => setReloadToken((token) => token + 1)}>
            Refresh
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {FEEDBACK_STATUSES.map((status) => (
          <Card key={status.value} className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{status.label}</p>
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
      ) : filtered.length ? (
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
                        {FEEDBACK_STATUSES.find((status) => status.value === item.status)?.label || item.status}
                      </Badge>
                      {item.is_sample ? (
                        <Badge size="sm" tone="warning">
                          Sample
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">{item.message}</p>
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
        ParkEase does not send email from inside the app. Use the student’s email address, and only when
        they ticked the contact box, from your official mailbox.
      </Alert>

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
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">{selected.message}</p>

            <dl className="space-y-2 border-t border-surface-border pt-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Category</dt>
                <dd className="font-medium text-ink">
                  {FEEDBACK_CATEGORIES.find((entry) => entry.value === selected.category)?.label ||
                    selected.category}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Parking area</dt>
                <dd className="text-right font-medium text-ink">{selected.parking_label || 'Not specified'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Contact allowed</dt>
                <dd className="font-medium text-ink">{selected.contact_ok ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Email</dt>
                <dd className="font-medium text-ink">
                  {selected.contact_ok && selected.author_email ? (
                    <a
                      href={`mailto:${selected.author_email}`}
                      className="inline-flex items-center gap-1 text-navy-700 underline underline-offset-2"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      {selected.author_email}
                    </a>
                  ) : (
                    'Not shared'
                  )}
                </dd>
              </div>
            </dl>

            {selected.is_sample ? (
              <div className="rounded-lg bg-warning-50 px-3 py-2 text-xs leading-relaxed text-warning-800">
                <MessageSquare className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                Preview sample — this entry exists only in the browser preview store.
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
