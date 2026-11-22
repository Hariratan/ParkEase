import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, MessageSquare, Send } from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import { Checkbox, Input, Select, Textarea } from '../components/ui/Field';
import { Skeleton } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listMyFeedback, submitFeedback } from '../services/feedbackService';
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES, ROUTES } from '../lib/constants';
import { formatDateTime } from '../lib/format';
import { validateFeedbackForm } from '../lib/validation';
import { useParkingData } from '../hooks/useParkingData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const EMPTY = {
  category: 'experience',
  subject: '',
  message: '',
  parkingLocationId: '',
  contactOk: true,
};

export default function FeedbackPage() {
  useDocumentTitle('Feedback');
  const { profile, isPreview } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const { locations } = useParkingData();

  const prefillId = searchParams.get('parking') || '';

  const [values, setValues] = useState({ ...EMPTY, parkingLocationId: prefillId });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    setValues((current) => ({ ...current, parkingLocationId: prefillId }));
  }, [prefillId]);

  useEffect(() => {
    let active = true;
    if (!profile?.id) {
      setHistoryLoading(false);
      return undefined;
    }
    setHistoryLoading(true);
    listMyFeedback(profile.id)
      .then((items) => {
        if (active) setHistory(items);
      })
      .catch(() => {
        if (active) setHistory([]);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.id, submitted]);

  const locationOptions = useMemo(
    () => [...locations].sort((a, b) => a.name.localeCompare(b.name)),
    [locations],
  );

  const update = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validation = validateFeedbackForm(values);
    setErrors(validation.errors);
    if (!validation.valid) return;

    setSubmitting(true);
    setFormError('');
    try {
      const parking = locations.find((item) => item.id === values.parkingLocationId);
      await submitFeedback(
        {
          category: values.category,
          subject: values.subject,
          message: values.message,
          parkingLocationId: values.parkingLocationId || null,
          parkingLabel: parking?.name || null,
          contactOk: values.contactOk,
        },
        profile,
      );
      toast.success('Feedback sent', 'The parking administrators will see it in their queue.');
      setSubmitted((value) => !value);
      setValues({ ...EMPTY, parkingLocationId: '' });
    } catch (error) {
      setFormError(error.message || 'Your feedback could not be submitted.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Student feedback"
        title="Tell us what parking is really like"
        description="Report a full row, a missing sign, an incorrect rule or an idea. Submissions go to the parking administrators for review."
        actions={
          <Button to={ROUTES.find} variant="outline">
            Back to the finder
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Send feedback"
            description="One subject and a clear description is enough. Do not include personal details of other people."
            icon={MessageSquare}
          />
          <CardBody className="pt-0">
            {isPreview ? (
              <Alert tone="warning" className="mb-4" title="Preview mode">
                Submissions are saved in this browser only. With Supabase configured they go to the
                <span className="font-mono"> feedback </span>
                table and are protected by Row Level Security.
              </Alert>
            ) : null}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {formError ? <Alert tone="danger" title="Could not send feedback">{formError}</Alert> : null}

              <Select
                label="What kind of feedback is this?"
                value={values.category}
                onChange={update('category')}
                error={errors.category}
                required
              >
                {FEEDBACK_CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </Select>

              <Select
                label="Parking area (optional)"
                value={values.parkingLocationId}
                onChange={update('parkingLocationId')}
                hint="Link the feedback to a specific area so it can be fixed faster."
              >
                <option value="">Not about one specific area</option>
                {locationOptions.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </Select>

              <Input
                label="Subject"
                value={values.subject}
                onChange={update('subject')}
                error={errors.subject}
                placeholder="e.g. Two-wheeler row full near Block 25 at 10am"
                maxLength={100}
                required
              />

              <Textarea
                label="Description"
                value={values.message}
                onChange={update('message')}
                error={errors.message}
                rows={6}
                maxLength={1000}
                placeholder="What did you experience? Include the time, the area and what would help."
                hint={`${values.message.length}/1000 characters`}
                required
              />

              <Checkbox
                label="I am happy for an administrator to contact me about this feedback by email."
                checked={values.contactOk}
                onChange={update('contactOk')}
              />

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" loading={submitting} icon={Send}>
                  {submitting ? 'Sending…' : 'Send feedback'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setValues({ ...EMPTY, parkingLocationId: '' });
                    setErrors({});
                    setFormError('');
                  }}
                >
                  Clear form
                </Button>
              </div>

              {submitted ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-success-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Sent. It appears in your history below.
                </p>
              ) : null}
            </form>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Your feedback" description="Statuses update as administrators review submissions." />
            <CardBody className="pt-0">
              {historyLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : history.length ? (
                <ul className="space-y-3">
                  {history.map((item) => {
                    const status = FEEDBACK_STATUSES.find((entry) => entry.value === item.status);
                    return (
                      <li key={item.id} className="rounded-xl border border-surface-border p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold leading-snug text-ink">{item.subject}</p>
                          <Badge
                            tone={
                              item.status === 'resolved' ? 'success' : item.status === 'in_review' ? 'info' : 'neutral'
                            }
                            size="sm"
                          >
                            {status?.label || item.status}
                          </Badge>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                          {item.message}
                        </p>
                        <p className="mt-2 text-[11px] text-ink-faint">
                          {formatDateTime(item.created_at)}
                          {item.parking_label ? ` · ${item.parking_label}` : ''}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-xl border border-dashed border-surface-border bg-surface-sunken/40 px-4 py-8 text-center">
                  <p className="text-sm font-medium text-ink">No feedback sent yet</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Anything you submit will be listed here with its review status.
                  </p>
                </div>
              )}
            </CardBody>
          </Card>

          <Alert tone="info" title="What makes a useful report">
            Say where, when and what you saw — for example “Block 25 rear row, 10:15 am, full, no
            sign”. Reports about rules are checked against the campus parking source before any
            change.
          </Alert>
        </div>
      </div>
    </>
  );
}
