import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import AuthShell from '../components/shared/AuthShell';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import { Input } from '../components/ui/Field';
import ResendVerification from '../components/shared/ResendVerification';
import TurnstileField, { isTurnstileEnabled } from '../components/shared/TurnstileField';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateLoginForm } from '../lib/validation';
import { safeRedirectPath } from '../lib/errors';
import { DEMO_ACCOUNTS } from '../lib/config';
import { ROUTES } from '../lib/constants';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function LoginPage() {
  useDocumentTitle('Sign in');
  const { signIn, isPreview } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);

  // Turnstile tokens are single-use, so a remount gives the next attempt a
  // fresh challenge. Without the site key these stay inert.
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaRun, setCaptchaRun] = useState(0);

  // Only a same-origin path is honoured, so a crafted link cannot bounce the
  // user to another site after sign-in.
  const redirectTo = safeRedirectPath(location.state?.from);

  const update = (field) => (event) => {
    setValues((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
    setUnconfirmed(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validation = validateLoginForm(values);
    setErrors(validation.errors);
    if (!validation.valid) return;

    if (isTurnstileEnabled && !captchaToken) {
      setFormError('Complete the verification challenge, then sign in again.');
      return;
    }

    setLoading(true);
    setFormError('');
    setUnconfirmed(false);
    try {
      const profile = await signIn({ ...values, captchaToken });
      toast.success('Signed in', `Welcome back${profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}.`);
      if (redirectTo) navigate(redirectTo, { replace: true });
      else navigate(profile?.role === 'admin' ? ROUTES.admin : ROUTES.dashboard, { replace: true });
    } catch (error) {
      const message = error.message || 'Unable to sign in. Please check your details and try again.';
      setFormError(message);
      setUnconfirmed(/confirm your email address/i.test(message));
      setCaptchaToken('');
      setCaptchaRun((value) => value + 1);
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (type) => {
    setValues({ ...DEMO_ACCOUNTS[type] });
    setErrors({});
    setFormError('');
  };

  return (
    <AuthShell
      title="Sign in to ParkEase"
      subtitle="Use the email address you registered with. Parking data is the same for every student account."
      footer={
        <p className="text-sm text-ink-muted">
          New here?{' '}
          <Link to={ROUTES.register} className="font-semibold text-navy-700 underline-offset-2 hover:underline">
            Create a student account
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <Alert tone="danger" title="Could not sign in">{formError}</Alert> : null}

        {unconfirmed ? (
          <ResendVerification email={values.email} />
        ) : null}

        <Input
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="your.name@lpu.co.in"
          value={values.email}
          onChange={update('email')}
          error={errors.email}
          required
        />

        <div>
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={values.password}
            onChange={update('password')}
            error={errors.password}
            required
          />
          <div className="mt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-ink-muted transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
            >
              {showPassword ? (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {showPassword ? 'Hide password' : 'Show password'}
            </button>
            <Link
              to={ROUTES.forgotPassword}
              className="rounded text-xs font-semibold text-navy-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <TurnstileField key={captchaRun} onToken={setCaptchaToken} action="login" />

        <Button type="submit" className="w-full" size="lg" loading={loading} icon={LogIn}>
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      {isPreview ? (
        <div className="mt-6 rounded-xl border border-mustard-200 bg-mustard-50/70 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-mustard-800">
            Preview mode accounts
          </p>
          <p className="mt-1 text-xs leading-relaxed text-mustard-900">
            No Supabase project is connected yet, so these local accounts stand in for real ones.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => fillDemo('student')}>
              Use student account
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => fillDemo('admin')}>
              Use admin account
            </Button>
          </div>
        </div>
      ) : null}

      <p className="mt-6 text-center text-xs leading-relaxed text-ink-faint">
        Signed in as an administrator? The console is available from the header after sign in.
      </p>
    </AuthShell>
  );
}
