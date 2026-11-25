// src/pages/ForgotPasswordPage.jsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck, Send } from 'lucide-react';
import AuthShell from '../components/shared/AuthShell';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import { Input } from '../components/ui/Field';
import TurnstileField, { isTurnstileEnabled } from '../components/shared/TurnstileField';
import { useAuth } from '../context/AuthContext';
import { normalizeEmail } from '../services/authService';
import { validateEmailField } from '../lib/validation';
import { ROUTES } from '../lib/constants';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ForgotPasswordPage() {
  useDocumentTitle('Reset your password');
  const { requestPasswordReset, isPreview } = useAuth();

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaRun, setCaptchaRun] = useState(0);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const emailError = validateEmailField(email);
    setError(emailError || '');
    if (emailError) return;

    if (isTurnstileEnabled && !captchaToken) {
      setFormError('Complete the verification challenge, then send the link again.');
      return;
    }

    setLoading(true);
    setFormError('');
    try {
      const result = await requestPasswordReset(normalizeEmail(email), captchaToken);
      setSent(true);
      if (result?.preview) {
        setFormError('');
      }
    } catch (err) {
      setFormError(err.message || 'The reset email could not be sent.');
      setCaptchaToken('');
      setCaptchaRun((value) => value + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email address on your account and we will send a secure reset link."
      footer={
        <p className="text-sm text-ink-muted">
          Remembered it?{' '}
          <Link to={ROUTES.login} className="font-semibold text-navy-700 underline-offset-2 hover:underline">
            Back to sign in
          </Link>
        </p>
      }
    >
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success" title="Reset link prepared">
            {isPreview
              ? 'Preview mode has no email service. Configure Supabase to send real reset emails to your students.'
              : `If an account exists for ${normalizeEmail(email)}, a reset link is on its way. Open it on this device to choose a new password. If it does not arrive, check the spam folder before asking for another.`}
          </Alert>
          <Button to={ROUTES.login} variant="primary" className="w-full">
            Return to sign in
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError ? <Alert tone="danger" title="Could not send the email">{formError}</Alert> : null}

          <Input
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="your.name@lpu.co.in"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError('');
              setFormError('');
            }}
            error={error}
            required
            icon={MailCheck}
          />

          <TurnstileField key={captchaRun} onToken={setCaptchaToken} action="password-reset" />

          <Button type="submit" className="w-full" size="lg" loading={loading} icon={Send}>
            {loading ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
