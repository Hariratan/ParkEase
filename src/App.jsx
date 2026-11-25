import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ScrollToTop from './components/shared/ScrollToTop';
import ErrorBoundary from './components/shared/ErrorBoundary';
import { AdminRoute, GuestOnlyRoute, ProtectedRoute } from './components/shared/RouteGuards';
import PublicLayout from './layouts/PublicLayout';
import AppLayout from './layouts/AppLayout';
import AdminLayout from './layouts/AdminLayout';
import { AUTH_CALLBACK_PATH, hasAuthParams, readAuthLink } from './lib/authLinks';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import AuthCallbackPage from './pages/AuthCallbackPage';
import DashboardPage from './pages/DashboardPage';
import FindParkingPage from './pages/FindParkingPage';
import CampusMapPage from './pages/CampusMapPage';
import ParkingDetailsPage from './pages/ParkingDetailsPage';
import ProfilePage from './pages/ProfilePage';
import FeedbackPage from './pages/FeedbackPage';
import BookingPage from './pages/BookingPage';
import MyBookingsPage from './pages/MyBookingsPage';
import NotificationsPage from './pages/NotificationsPage';
import NotFoundPage from './pages/NotFoundPage';

import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminParkingListPage from './pages/admin/AdminParkingListPage';
import AdminParkingFormPage from './pages/admin/AdminParkingFormPage';
import AdminAvailabilityPage from './pages/admin/AdminAvailabilityPage';
import AdminFeedbackPage from './pages/admin/AdminFeedbackPage';
import AdminBookingsPage from './pages/admin/AdminBookingsPage';
import AdminBookingSettingsPage from './pages/admin/AdminBookingSettingsPage';

/**
 * Links already sitting in inboxes point at the project's Site URL (usually the
 * root), not at /auth/callback. When such a URL still carries Supabase's auth
 * values, hand it to the callback page so it gets the same loading, error and
 * redirect handling. A URL the Supabase client has already cleaned carries no
 * auth values and is left alone.
 */
function AuthLinkBridge() {
  const navigate = useNavigate();
  const { pathname, hash, search } = useLocation();

  useEffect(() => {
    if (pathname === AUTH_CALLBACK_PATH) return;
    if (pathname !== '/' && pathname !== '/index.html') return;

    const link = readAuthLink({ hash, search });
    if (!hasAuthParams(link)) return;

    navigate({ pathname: AUTH_CALLBACK_PATH, hash, search }, { replace: true });
  }, [pathname, hash, search, navigate]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AuthLinkBridge />
          <ErrorBoundary>
            <ScrollToTop />
            <a href="#main-content" className="skip-link">
              Skip to main content
            </a>
            <Routes>
              <Route element={<PublicLayout />}>
                <Route index element={<LandingPage />} />
                <Route path="auth/callback" element={<AuthCallbackPage />} />
                <Route element={<GuestOnlyRoute />}>
                  <Route path="login" element={<LoginPage />} />
                  <Route path="register" element={<RegisterPage />} />
                </Route>
                <Route path="forgot-password" element={<ForgotPasswordPage />} />
                <Route path="reset-password" element={<ResetPasswordPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="app" element={<DashboardPage />} />
                  <Route path="app/find" element={<FindParkingPage />} />
                  <Route path="app/map" element={<CampusMapPage />} />
                  <Route path="app/parking/:id" element={<ParkingDetailsPage />} />
                  <Route path="app/parking/:id/book" element={<BookingPage />} />
                  <Route path="app/bookings" element={<MyBookingsPage />} />
                  <Route path="app/notifications" element={<NotificationsPage />} />
                  <Route path="app/profile" element={<ProfilePage />} />
                  <Route path="app/feedback" element={<FeedbackPage />} />
                </Route>
              </Route>

              <Route element={<AdminRoute />}>
                <Route path="admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="parking" element={<AdminParkingListPage />} />
                  <Route path="parking/new" element={<AdminParkingFormPage />} />
                  <Route path="parking/:id/edit" element={<AdminParkingFormPage />} />
                  <Route path="availability" element={<AdminAvailabilityPage />} />
                  <Route path="feedback" element={<AdminFeedbackPage />} />
                  <Route path="bookings" element={<AdminBookingsPage />} />
                  <Route path="booking-settings" element={<AdminBookingSettingsPage />} />
                </Route>
              </Route>
            </Routes>
          </ErrorBoundary>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
