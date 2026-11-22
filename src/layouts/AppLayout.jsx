import { Outlet } from 'react-router-dom';
import SiteHeader from '../components/layout/SiteHeader';
import SiteFooter from '../components/layout/SiteFooter';
import BottomNav from '../components/layout/BottomNav';
import PreviewModeBanner from '../components/shared/PreviewModeBanner';

export default function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-surface-sunken">
      <PreviewModeBanner />
      <SiteHeader variant="app" />
      <main id="main-content" className="flex-1 pb-20 lg:pb-0">
        <div className="mx-auto max-w-content px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </div>
      </main>
      <div className="hidden lg:block">
        <SiteFooter compact />
      </div>
      <BottomNav />
    </div>
  );
}
