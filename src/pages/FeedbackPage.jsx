import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  LifeBuoy,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import { Textarea } from '../components/ui/Field';
import { Skeleton } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import {
  listMySubmissions,
  submitFeedbackSurvey,
  submitProblemReport,
} from '../services/feedbackService';
import {
  CONTACT_PERMISSIONS,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  FEEDBACK_SURVEY_FIELDS,
  PROBLEM_CATEGORIES,
  PROBLEM_SEVERITIES,
  SUGGESTIONS_MAX,
  emptyFeedbackSurvey,
  emptyProblemReport,
  hasErrors,
  validateFeedbackSurvey,
  validateProblemReport,
} from '../lib/feedbackSurvey';
import { ROUTES } from '../lib/constants';
import { classNames, formatDateTime } from '../lib/format';

const MODES = [
  {
    id: 'feedback',
    icon: MessageSquare,
    title: 'Give Feedback',
    description: 'Rate your ParkEase experience and tell us what to improve.',
    points: ['Five quick ratings', 'Optional suggestions', 'Under a minute'],
  },
  {
    id: 'problem',
    icon: LifeBuoy,
    title: 'Raise a Problem',
    description: 'Report something broken or confusing so it can be fixed.',
    points: ['Category and severity', 'What went wrong', 'You choose whether we contact you'],
  },
];

/** A key per form attempt: a retry returns the saved row instead of a duplicate. */
function newSubmissionKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Radio cards: an accessible fieldset of real radio inputs, drawn as selectable
 * cards. The input is the sibling before the label so `peer-checked:` can style
 * the whole card.
 */
function ChoiceCards({
  name,
  legend,
  hint,
  options,
  value,
  onChange,
  error,
  required = false,
  columns = 'sm:grid-cols-2',
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">
        {legend}
        {required ? (
          <span className="ml-1 text-danger-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </legend>
      {hint ? <p className="mt-0.5 text-xs leading-relaxed text-ink-faint">{hint}</p> : null}

      <div className={classNames('mt-2 grid gap-2', columns)}>
        {options.map((option) => {
          const id = `${name}-${slug(option.value)}`;
          const checked = value === option.value;
          return (
            <div key={option.value} className="relative">
              <input
                id={id}
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="peer sr-only"
              />
              <label
                htmlFor={id}
                className="flex h-full cursor-pointer items-start gap-2.5 rounded-xl border border-surface-border bg-white p-3 text-sm transition hover:border-navy-300 peer-checked:border-navy-800 peer-checked:bg-navy-50 peer-checked:ring-1 peer-checked:ring-navy-800 peer-focus-visible:ring-2 peer-focus-visible:ring-navy-400 peer-focus-visible:ring-offset-2"
              >
                <span
                  className={classNames(
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition',
                    checked ? 'border-navy-800 bg-navy-800' : 'border-surface-border bg-white',
                  )}
                  aria-hidden="true"
                >
                  {checked ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium leading-snug text-ink">{option.value}</span>
                  {option.hint ? (
                    <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{option.hint}</span>
                  ) : null}
                </span>
              </label>
            </div>
          );
        })}
      </div>

      {error ? (
        <p className="mt-1.5 text-xs font-medium text-danger-600" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function SuccessPanel({ mode, sheetsSynced, onReset }) {
  return (
    <div className="space-y-4">
      <Alert tone="success" title={mode === 'feedback' ? 'Feedback submitted' : 'Problem reported'}>
        {mode === 'feedback'
          ? 'Thank you — your answers were saved and the parking team can see them.'
          : 'Thank you — your report was saved. The parking team can see it with the status New.'}
      </Alert>

      {!sheetsSynced ? (
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-ink-faint">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-500" aria-hidden="true" />
          Saved in ParkEase. The spreadsheet copy could not be confirmed just now; that does not affect
          your submission.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon={Send} onClick={onReset}>
          Submit another
        </Button>
        <Button to={ROUTES.dashboard} variant="outline">
          Back to dashboard
        </Button>
      </div>
    </div>
  );
}

export default function FeedbackPage() {
  useDocumentTitle('Feedback');
  const { profile, isPreview } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState('');
  const [survey, setSurvey] = useState(emptyFeedbackSurvey);
  const [problem, setProblem] = useState(emptyProblemReport);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyVersion, setHistoryVersion] = useState(0);

  const formRef = useRef(null);
  const submissionKey = useRef(newSubmissionKey());

  const loadHistory = useCallback(() => {
    if (!profile?.id) {
      setHistory([]);
      setHistoryLoading(false);
      return;
    }
    setHistoryLoading(true);
    listMySubmissions(profile.id)
      .then((items) => setHistory(items))
      .catch(() => setHistory([]))
      .finally(() => setHistoryLoading(false));
  }, [profile?.id]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory, historyVersion]);

  const chooseMode = (next) => {
    setMode(next);
    setErrors({});
    setFormError('');
    setSuccess(null);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const resetToOptions = () => {
    setSuccess(null);
    setErrors({});
    setFormError('');
    submissionKey.current = newSubmissionKey();
  };

  const resetForm = () => {
    if (mode === 'feedback') setSurvey(emptyFeedbackSurvey());
    else setProblem(emptyProblemReport());
    setErrors({});
    setFormError('');
    setSuccess(null);
    submissionKey.current = newSubmissionKey();
  };

  const submitSurvey = async (event) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = validateFeedbackSurvey(survey);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      setFormError('Please answer the required questions before submitting.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const result = await submitFeedbackSurvey({
        values: survey,
        profile,
        submissionKey: submissionKey.current,
      });
      setSuccess({ mode: 'feedback', sheetsSynced: result.sheetsSynced });
      setSurvey(emptyFeedbackSurvey());
      submissionKey.current = newSubmissionKey();
      setHistoryVersion((value) => value + 1);
      toast.success('Feedback submitted', 'Thank you — it is saved with your account.');
    } catch (error) {
      setFormError(error.message || 'Your feedback could not be submitted.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitProblem = async (event) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = validateProblemReport(problem);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      setFormError('Please complete the required fields before submitting.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const result = await submitProblemReport({
        values: problem,
        profile,
        submissionKey: submissionKey.current,
      });
      setSuccess({ mode: 'problem', sheetsSynced: result.sheetsSynced });
      setProblem(emptyProblemReport());
      submissionKey.current = newSubmissionKey();
      setHistoryVersion((value) => value + 1);
      toast.success('Problem reported', 'Thank you — the parking team can see it.');
    } catch (error) {
      setFormError(error.message || 'The problem could not be reported.');
    } finally {
      setSubmitting(false);
    }
  };

  const suggestionsLength = String(survey.suggestions || '').length;
  const descriptionLength = String(problem.problemDescription || '').length;

  return (
    <>
      <PageHeader
        eyebrow="Student feedback"
        title="Help us make ParkEase better"
        description="Tell us how the app feels, or report something that is not working. Both go straight to the parking administrators."
        actions={
          <Button to={ROUTES.find} variant="outline">
            Back to the finder
          </Button>
        }
      />

      {isPreview ? (
        <Alert tone="warning" className="mb-6" title="Preview mode">
          Submitting needs the connected Supabase project. You can open both forms and try the
          validation, but nothing is saved in this preview.
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {MODES.map((item) => {
          const Icon = item.icon;
          const selected = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => chooseMode(item.id)}
              aria-pressed={selected}
              className={classNames(
                'group flex h-full flex-col items-start gap-4 rounded-2xl border bg-white p-5 text-left transition sm:p-6',
                selected
                  ? 'border-navy-900 shadow-card ring-1 ring-navy-900'
                  : 'border-surface-border hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-card',
              )}
            >
              <span
                className={classNames(
                  'flex h-11 w-11 items-center justify-center rounded-xl',
                  item.id === 'feedback'
                    ? 'bg-navy-50 text-navy-800 ring-1 ring-navy-100'
                    : 'bg-mustard-50 text-mustard-700 ring-1 ring-mustard-200',
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>

              <div>
                <h2 className="text-base font-semibold text-ink sm:text-lg">{item.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-muted">{item.description}</p>
              </div>

              <ul className="space-y-1.5 text-xs text-ink-muted">
                {item.points.map((point) => (
                  <li key={point} className="flex items-center gap-1.5">
                    <span className="h-1 w-1 rounded-full bg-navy-400" aria-hidden="true" />
                    {point}
                  </li>
                ))}
              </ul>

              <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-navy-800">
                {selected ? 'Selected — form below' : `Choose ${item.title}`}
                <ArrowRight
                  className="h-4 w-4 transition group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div ref={formRef} className="scroll-mt-24">
          {mode ? (
            <Card>
              <CardHeader
                title={mode === 'feedback' ? 'Give Feedback' : 'Raise a Problem'}
                description={
                  mode === 'feedback'
                    ? 'Five quick ratings, plus anything you would like to add.'
                    : 'Tell us what happened and how much it is in your way.'
                }
                icon={mode === 'feedback' ? MessageSquare : LifeBuoy}
                action={
                  <Button size="sm" variant="ghost" onClick={resetToOptions}>
                    Back to options
                  </Button>
                }
              />
              <CardBody className="space-y-5">
                {success && success.mode === mode ? (
                  <SuccessPanel mode={mode} sheetsSynced={success.sheetsSynced} onReset={resetForm} />
                ) : (
                  <>
                    {formError ? (
                      <Alert tone="danger" title="Could not submit">
                        {formError}
                      </Alert>
                    ) : null}

                    <p className="flex items-start gap-1.5 text-xs leading-relaxed text-ink-faint">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-500" aria-hidden="true" />
                      <span>
                        Your name and email come from your ParkEase account, so there is nothing extra to
                        type. Fields marked <span className="font-semibold text-danger-600">*</span> are
                        required.
                      </span>
                    </p>

                    {mode === 'feedback' ? (
                      <form onSubmit={submitSurvey} noValidate className="space-y-6">
                        {FEEDBACK_SURVEY_FIELDS.map((field) => (
                          <ChoiceCards
                            key={field.key}
                            name={field.key}
                            legend={field.label}
                            hint={field.hint}
                            options={field.options}
                            value={survey[field.key]}
                            onChange={(value) => {
                              setSurvey((current) => ({ ...current, [field.key]: value }));
                              setErrors((current) => ({ ...current, [field.key]: undefined }));
                              setFormError('');
                            }}
                            error={errors[field.key]}
                            required
                          />
                        ))}

                        <Textarea
                          label="Suggestions (optional)"
                          value={survey.suggestions}
                          onChange={(event) => {
                            setSurvey((current) => ({ ...current, suggestions: event.target.value }));
                            setErrors((current) => ({ ...current, suggestions: undefined }));
                          }}
                          error={errors.suggestions}
                          rows={4}
                          maxLength={SUGGESTIONS_MAX}
                          placeholder="A feature you want, a screen that confused you, or anything else."
                          hint={`${suggestionsLength}/${SUGGESTIONS_MAX} characters · optional`}
                        />

                        <div className="flex flex-wrap items-center gap-3">
                          <Button type="submit" loading={submitting} disabled={isPreview} icon={Send}>
                            {submitting ? 'Submitting…' : 'Submit Feedback'}
                          </Button>
                          <Button type="button" variant="ghost" onClick={resetForm} disabled={submitting}>
                            Clear form
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <form onSubmit={submitProblem} noValidate className="space-y-6">
                        <ChoiceCards
                          name="problemCategory"
                          legend="Problem category"
                          hint="Pick the closest match."
                          options={PROBLEM_CATEGORIES}
                          value={problem.problemCategory}
                          onChange={(value) => {
                            setProblem((current) => ({ ...current, problemCategory: value }));
                            setErrors((current) => ({ ...current, problemCategory: undefined }));
                            setFormError('');
                          }}
                          error={errors.problemCategory}
                          required
                        />

                        <ChoiceCards
                          name="severity"
                          legend="Severity"
                          hint="How much does this get in your way?"
                          options={PROBLEM_SEVERITIES}
                          value={problem.severity}
                          onChange={(value) => {
                            setProblem((current) => ({ ...current, severity: value }));
                            setErrors((current) => ({ ...current, severity: undefined }));
                            setFormError('');
                          }}
                          error={errors.severity}
                          columns="sm:grid-cols-3"
                          required
                        />

                        <div>
                          <Textarea
                            label="Problem description"
                            value={problem.problemDescription}
                            onChange={(event) => {
                              setProblem((current) => ({
                                ...current,
                                problemDescription: event.target.value,
                              }));
                              setErrors((current) => ({ ...current, problemDescription: undefined }));
                              setFormError('');
                            }}
                            error={errors.problemDescription}
                            rows={5}
                            maxLength={DESCRIPTION_MAX}
                            placeholder="What were you doing, what did you expect, and what happened? Include the page and the time if you remember."
                            hint={`${descriptionLength}/${DESCRIPTION_MAX} characters · at least ${DESCRIPTION_MIN}`}
                            required
                          />
                        </div>

                        <ChoiceCards
                          name="contactPermission"
                          legend="May an administrator contact you about this?"
                          options={CONTACT_PERMISSIONS}
                          value={problem.contactPermission}
                          onChange={(value) => {
                            setProblem((current) => ({ ...current, contactPermission: value }));
                            setErrors((current) => ({ ...current, contactPermission: undefined }));
                            setFormError('');
                          }}
                          error={errors.contactPermission}
                          required
                        />

                        <div className="flex flex-wrap items-center gap-3">
                          <Button type="submit" loading={submitting} disabled={isPreview} icon={Send}>
                            {submitting ? 'Submitting…' : 'Submit Problem Report'}
                          </Button>
                          <Button type="button" variant="ghost" onClick={resetForm} disabled={submitting}>
                            Clear form
                          </Button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardBody className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-50 text-navy-700">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="text-sm font-semibold text-ink">Choose feedback or a problem report</p>
                <p className="max-w-sm text-xs leading-relaxed text-ink-muted">
                  Feedback helps shape the app. A problem report gets a specific fault fixed. Pick
                  either card above to open its form.
                </p>
              </CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Your submissions" description="Newest first. Statuses are updated by the parking team." />
            <CardBody className="pt-0">
              {historyLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : history.length ? (
                <ul className="space-y-3">
                  {history.map((item) => (
                    <li key={`${item.kind}-${item.id}`} className="rounded-xl border border-surface-border p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold leading-snug text-ink">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">{item.detail}</p>
                        </div>
                        <Badge tone={item.kind === 'feedback' ? 'info' : 'warning'} size="sm">
                          {item.kind === 'feedback' ? 'Feedback' : 'Problem'}
                        </Badge>
                      </div>
                      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-faint">
                        <span>{formatDateTime(item.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={classNames(
                            'font-semibold',
                            item.status === 'Resolved' ? 'text-success-700' : 'text-ink-muted',
                          )}
                        >
                          {item.status}
                        </span>
                        {item.sheetsSynced ? (
                          <span className="inline-flex items-center gap-1 text-success-700">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Sheet updated
                          </span>
                        ) : null}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-xl border border-dashed border-surface-border bg-surface-sunken/40 px-4 py-8 text-center">
                  <p className="text-sm font-medium text-ink">Nothing submitted yet</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Feedback and problem reports you send appear here.
                  </p>
                </div>
              )}
            </CardBody>
          </Card>

          <Alert tone="info" title="What makes a useful report">
            Say which page you were on, what you expected and what happened. For a parking area,
            include the block and the time — it makes the report checkable.
          </Alert>

          <Card>
            <CardBody className="flex items-start gap-2.5 py-4">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-ink-muted">
                No screenshots or attachments are collected. Keep personal details of other people out
                of the description.
              </p>
            </CardBody>
          </Card>

          <p className="text-center text-xs text-ink-faint">
            Looking for the parking finder?{' '}
            <Link to={ROUTES.find} className="font-semibold text-navy-700 underline-offset-2 hover:underline">
              Open Find parking
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}
