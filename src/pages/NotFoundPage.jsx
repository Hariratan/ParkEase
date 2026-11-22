import { Link } from 'react-router-dom';
import { Compass, Home, MapPin, Search } from 'lucide-react';
import Button from '../components/ui/Button';
import { ROUTES } from '../lib/constants';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center sm:py-28">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-mustard-300">
        <Compass className="h-7 w-7" aria-hidden="true" />
      </span>
      <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-mustard-700">Error 404</p>
      <h1 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">This route is not on the map</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">
        The page you asked for does not exist, or it moved. Try the parking finder or head back to your
        dashboard.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Button to={ROUTES.find} variant="primary" icon={Search}>
          Find parking
        </Button>
        <Button to={ROUTES.dashboard} variant="outline" icon={Home}>
          Dashboard
        </Button>
        <Button to={ROUTES.map} variant="ghost" icon={MapPin}>
          Campus map
        </Button>
      </div>
      <p className="mt-8 text-xs text-ink-faint">
        If a link inside ParkEase led you here, please{' '}
        <Link to={ROUTES.feedback} className="font-medium text-navy-700 underline underline-offset-2">
          send feedback
        </Link>
        .
      </p>
    </div>
  );
}
