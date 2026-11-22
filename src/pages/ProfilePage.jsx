import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Mail, Save, ShieldCheck, UserRound } from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import { Input, Select } from '../components/ui/Field';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateProfileForm } from '../lib/validation';
import { ROUTES, VEHICLE_TYPES } from '../lib/constants';
import { formatDate, initials } from '../lib/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ProfilePage() {
  useDocumentTitle('My profile');
  const { profile, isAdmin, updateProfile, signOut, isPreview } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [values, setValues] = useState({
    fullName: profile?.full_name || '',
    registrationNumber: profile?.registration_number || '',
    vehiclePreference: profile?.vehicle_preference || 'two-wheeler',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setValues({
      fullName: profile?.full_name || '',
      registrationNumber: profile?.registration_number || '',
      vehiclePreference: profile?.vehicle_preference || 'two-wheeler',
    });
  }, [profile]);

  const update = (field) => (event) => {
    setValues((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validation = validateProfileForm(values);
    setErrors(validation.errors);
    if (!validation.valid) return;

    setSaving(true);
    setFormError('');
    try {
      await updateProfile(values);
      toast.success('Profile saved', 'Your vehicle preference is used to pre-select filters.');
    } catch (error) {
      setFormError(error.message || 'Your profile could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.home, { replace: true });
  };

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Your name, registration number and vehicle preference. Your email is managed by authentication and cannot be edited here."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Personal details" icon={UserRound} />
          <CardBody className="pt-0">
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {formError ? <Alert tone="danger" title="Could not save">{formError}</Alert> : null}

              <Input
                label="Full name"
                value={values.fullName}
                onChange={update('fullName')}
                error={errors.fullName}
                autoComplete="name"
                required
              />

              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink" htmlFor="profile-email">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
                    aria-hidden="true"
                  />
                  <input
                    id="profile-email"
                    type="email"
                    value={profile?.email || ''}
                    readOnly
                    disabled
                    className="block w-full rounded-xl border border-surface-border bg-surface-sunken py-2.5 pl-9 pr-3 text-sm text-ink-muted"
                  />
                </div>
                <p className="mt-1 text-xs text-ink-faint">
                  Contact the administrator if this address needs to change.
                </p>
              </div>

              <Input
                label="Registration number"
                value={values.registrationNumber}
                onChange={update('registrationNumber')}
                error={errors.registrationNumber}
                placeholder="e.g. 12509973"
                inputMode="numeric"
                hint="Optional. Visible only to you and administrators."
              />

              <Select
                label="Usual vehicle"
                value={values.vehiclePreference}
                onChange={update('vehiclePreference')}
                error={errors.vehiclePreference}
                hint="Pre-selects the vehicle switch on your dashboard."
              >
                {VEHICLE_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </Select>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button type="submit" loading={saving} icon={Save}>
                  {saving ? 'Saving…' : 'Save changes'}
                </Button>
                <Button type="button" variant="outline" to={ROUTES.dashboard}>
                  Back to dashboard
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="bg-navy-950 p-5 text-white">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-mustard-400 text-base font-bold text-navy-950">
                  {initials(profile?.full_name || profile?.email || 'P')}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold">{profile?.full_name || 'ParkEase user'}</p>
                  <p className="truncate text-xs text-navy-300">{profile?.email}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge tone={isAdmin ? 'accent' : 'inverse'} icon={isAdmin ? ShieldCheck : undefined}>
                  {isAdmin ? 'Administrator' : 'Student'}
                </Badge>
                {isPreview ? <Badge tone="inverse">Preview account</Badge> : null}
              </div>
            </div>
            <CardBody className="pt-4">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Registration no.</dt>
                  <dd className="font-medium text-ink">{profile?.registration_number || 'Not provided'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Vehicle preference</dt>
                  <dd className="font-medium text-ink">
                    {VEHICLE_TYPES.find((type) => type.value === profile?.vehicle_preference)?.label ||
                      'Not set'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Member since</dt>
                  <dd className="font-medium text-ink">{formatDate(profile?.created_at)}</dd>
                </div>
              </dl>

              <div className="mt-5 space-y-2 border-t border-surface-border pt-4">
                <Button to={ROUTES.forgotPassword} variant="outline" className="w-full" icon={KeyRound}>
                  Change password
                </Button>
                {isAdmin ? (
                  <Button to={ROUTES.admin} variant="subtle" className="w-full" icon={ShieldCheck}>
                    Open admin console
                  </Button>
                ) : null}
                <Button variant="ghost" className="w-full" icon={LogOut} onClick={handleSignOut}>
                  Sign out
                </Button>
              </div>
            </CardBody>
          </Card>

          <Alert tone="info" title="What we store">
            Your name, email, optional registration number and vehicle preference. Recently viewed
            areas are kept in this browser only. Feedback you send is stored with your account so an
            administrator can reply to it.
          </Alert>
        </div>
      </div>
    </>
  );
}
