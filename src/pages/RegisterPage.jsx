import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import AuthShell from '../components/shared/AuthShell';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import { Checkbox, Input, Select } from '../components/ui/Field';
import ResendVerification from '../components/shared/ResendVerification';
import TurnstileField, { isTurnstileEnabled } from '../components/shared/TurnstileField';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateRegisterForm } from '../lib/validation';
import { normalizeEmail } from '../services/authService';
import { ROUTES, VEHICLE_TYPES } from '../lib/constants';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const EMPTY = {
  fullName: '',
  email: '',
  registrationNumber: '',
  vehiclePreference: 'two-wheeler',
  password: '',
  confirmPassword: '',
  acceptTerms: false,
};

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const { signUp, isPreview } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);

  // Turnstile is optional: without VITE_TURNSTILE_SITE_KEY nothing renders and
  // the flow is identical to before.
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaRun, setCaptchaRun] = useState(0);

  const update = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validation = validateRegisterForm(values);
    setErrors(validation.errors);
    if (!validation.valid) return;

    if (isTurnstileEnabled && !captchaToken) {
      setFormError('Complete the verification challenge before creating the account.');
      return;
    }

    setLoading(true);
    setFormError('');
    try {
      const result = await signUp({ ...values, email: normalizeEmail(values.email), captchaToken });
      if (result.needsEmailConfirmation) {
        setPendingEmail(normalizeEmail(values.email));
        setAlreadyRegistered(Boolean(result.alreadyRegistered));
        return;
      }
      toast.success('Account created', 'Your profile is ready. Choose a block and start searching.');
      navigate(ROUTES.dashboard, { replace: true });
    } catch (error) {
      setFormError(error.message || 'The account could not be created.');
      setCaptchaToken('');
      setCaptchaRun((value) => value + 1);
    } finally {
      setLoading(false);
    }
  };

  if (pendingEmail) {
    return (
      <AuthShell
        title="Check your inbox"
        subtitle={`Your account needs one more step: confirm the email address ${pendingEmail}.`}
      >
        <Alert tone="info" title={alreadyRegistered ? 'This address already has an account' : 'One more step'}>
          {alreadyRegistered
            ? 'We did not send a new message automatically, because this address is already registered. Sign in with your password — or, if the account is still unconfirmed, resend the verification email below.'
            : 'Open the verification link we just sent. Verification links expire; when yours does, resend it below rather than signing up again.'}
        </Alert>

        <div className="mt-5">
          <ResendVerification email={pendingEmail} />
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button to={ROUTES.login} variant="primary">
            Go to sign in
          </Button>
          <Button to={ROUTES.home} variant="outline">
            Back to overview
          </Button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-ink-faint">
          Unconfirmed accounts cannot hold or book a slot until the address is confirmed.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your student account"
      subtitle="A student account lets you save a vehicle preference, keep recently viewed areas and send feedback."
      footer={
        <p className="text-sm text-ink-muted">
          Already registered?{' '}
          <Link to={ROUTES.login} className="font-semibold text-navy-700 underline-offset-2 hover:underline">
            Sign in instead
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <Alert tone="danger" title="Could not create the account">{formError}</Alert> : null}

        <Input
          label="Full name"
          name="fullName"
          autoComplete="name"
          placeholder="As printed on your ID card"
          value={values.fullName}
          onChange={update('fullName')}
          error={errors.fullName}
          required
        />

        <Input
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@example.com"
          value={values.email}
          onChange={update('email')}
          error={errors.email}
          hint="Use an address you can open — the verification link and password resets go here."
          required
        />

        <Input
          label="Registration number"
          name="registrationNumber"
          inputMode="numeric"
          placeholder="e.g. 12304463"
          value={values.registrationNumber}
          onChange={update('registrationNumber')}
          error={errors.registrationNumber}
          hint="Optional. Stored on your profile only; it is never shown publicly."
        />

        <Select
          label="Usual vehicle"
          name="vehiclePreference"
          value={values.vehiclePreference}
          onChange={update('vehiclePreference')}
          error={errors.vehiclePreference}
          hint="Used to pre-select the vehicle filter in the finder."
        >
          {VEHICLE_TYPES.map((type) => (
            <option key={type.value} value={type.value} disabled={type.value === 'bicycle'}>
              {type.label}
              {type.value === 'bicycle' ? ' — not listed in campus parking source' : ''}
            </option>
          ))}
        </Select>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={values.password}
            onChange={update('password')}
            error={errors.password}
            required
          />
          <Input
            label="Confirm password"
            type="password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Repeat the password"
            value={values.confirmPassword}
            onChange={update('confirmPassword')}
            error={errors.confirmPassword}
            required
          />
        </div>

        <Checkbox
          label="I understand that parking information is advisory and that I must follow campus signage and security instructions."
          checked={values.acceptTerms}
          onChange={update('acceptTerms')}
          error={errors.acceptTerms}
        />

        <TurnstileField key={captchaRun} onToken={setCaptchaToken} action="signup" />

        <Button type="submit" className="w-full" size="lg" loading={loading} icon={UserPlus}>
          {loading ? 'Creating account…' : 'Create account'}
        </Button>

        {isPreview ? (
          <p className="rounded-lg bg-surface-sunken px-3 py-2 text-xs leading-relaxed text-ink-muted">
            Preview mode: the account is stored in this browser only. With Supabase configured, the
            same form creates a real authenticated account.
          </p>
        ) : null}
      </form>
    </AuthShell>
  );
}
