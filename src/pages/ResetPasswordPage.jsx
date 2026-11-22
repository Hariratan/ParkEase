import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import AuthShell from '../components/shared/AuthShell';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import { Input } from '../components/ui/Field';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validatePasswordField } from '../lib/validation';
import { ROUTES } from '../lib/constants';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ResetPasswordPage() {
  useDocumentTitle('Choose a new password');
  const { updatePassword, isPreview } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [values, setValues] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (field) => (event) => {
    setValues((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    const passwordError = validatePasswordField(values.password);
    if (passwordError) nextErrors.password = passwordError;
    if (values.password !== values.confirmPassword) {
      nextErrors.confirmPassword = 'The two passwords do not match.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      const result = await updatePassword(values.password);
      if (result?.preview) {
        toast.info('Preview mode', 'Password changes need a connected Supabase project.');
        navigate(ROUTES.login);
        return;
      }
      toast.success('Password updated', 'Sign in with your new password.');
      navigate(ROUTES.login, { replace: true });
    } catch (error) {
      setFormError(error.message || 'The password could not be updated.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Open this page from the reset link in your email, then set a password you have not used before."
    >
      {isPreview ? (
        <Alert tone="warning" className="mb-4" title="Preview mode">
          Password reset emails are sent by Supabase. In preview mode there is no mailbox, so this form
          cannot change a password.
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <Alert tone="danger" title="Could not update the password">{formError}</Alert> : null}

        <Input
          label="New password"
          type="password"
          name="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={values.password}
          onChange={update('password')}
          error={errors.password}
          hint="Use 8 or more characters with at least one letter and one number."
          required
        />

        <Input
          label="Confirm new password"
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="Repeat the new password"
          value={values.confirmPassword}
          onChange={update('confirmPassword')}
          error={errors.confirmPassword}
          required
        />

        <Button type="submit" className="w-full" size="lg" loading={loading} icon={KeyRound}>
          {loading ? 'Updating…' : 'Update password'}
        </Button>

        <Button to={ROUTES.login} variant="ghost" className="w-full">
          Back to sign in
        </Button>
      </form>
    </AuthShell>
  );
}
