import { Outlet } from 'react-router-dom';
import SiteHeader from '../components/layout/SiteHeader';
import SiteFooter from '../components/layout/SiteFooter';
import PreviewModeBanner from '../components/shared/PreviewModeBanner';

export default function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-surface-sunken">
      <PreviewModeBanner />
      <SiteHeader variant="public" />
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
