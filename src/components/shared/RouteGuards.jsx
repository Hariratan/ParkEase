import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PageLoader } from '../ui/Spinner';
import Button from '../ui/Button';
import { ROUTES } from '../../lib/constants';

export function ProtectedRoute() {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="Checking your session…" />;
  if (!isAuthenticated) {
    return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

export function AdminRoute() {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="Checking administrator access…" />;

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />;
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger-50 text-danger-600">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-ink">Administrator access required</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          Your account does not have the administrator role. If you are part of the campus parking
          team, ask the project owner to grant the role in Supabase. Roles cannot be changed from this
          screen.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button to={ROUTES.dashboard} variant="primary">
            Back to dashboard
          </Button>
          <Button to={ROUTES.find} variant="outline">
            Find parking
          </Button>
        </div>
      </div>
    );
  }

  return <Outlet />;
}

export function GuestOnlyRoute() {
  const { isAuthenticated, isAdmin, loading } = useAuth();

  if (loading) return <PageLoader label="Checking your session…" />;
  if (isAuthenticated) {
    return <Navigate to={isAdmin ? ROUTES.admin : ROUTES.dashboard} replace />;
  }
  return <Outlet />;
}
