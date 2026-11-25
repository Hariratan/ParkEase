import { Link } from 'react-router-dom';
import { MapPin, ShieldCheck } from 'lucide-react';
import Logo from './Logo';
import PortfolioCard from '../shared/PortfolioCard';
import { appInfo } from '../../lib/config';
import { ROUTES } from '../../lib/constants';

/**
 * Site footer.
 *
 * The bottom-right block is the one the student dashboard shows under its
 * content: the developer portfolio card first, then the faculty mentor and the
 * academic session — the order the project owner asked for, on desktop and on
 * mobile.
 */
export default function SiteFooter({ compact = false }) {
  return (
    <footer className="mt-auto border-t border-navy-800 bg-navy-950 text-navy-200">
      <div className="mx-auto max-w-content px-4 pb-8 pt-12 sm:px-6">
        <div
          className={
            compact
              ? 'grid gap-8'
              : 'grid gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]'
          }
        >
          <div className={compact ? '' : 'lg:pr-8'}>
            <Logo variant="light" />
            <p className="mt-5 max-w-md text-sm leading-relaxed text-navy-300">
              {appInfo.tagline} Parking information is transcribed from campus records and maintained
              by administrators — it is advisory, not a guarantee of a free space.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-navy-300 ring-1 ring-white/10">
              <ShieldCheck className="h-4 w-4 text-mustard-400" aria-hidden="true" />
              Student accounts · Row Level Security · No live sensor data claimed
            </p>
          </div>

          {!compact ? (
            <>
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-navy-400">Explore</h2>
                <ul className="mt-4 space-y-2.5 text-sm">
                  <li>
                    <Link to={ROUTES.find} className="text-navy-200 transition hover:text-white">
                      Find parking
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.map} className="text-navy-200 transition hover:text-white">
                      Campus map
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.feedback} className="text-navy-200 transition hover:text-white">
                      Send feedback
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.register} className="text-navy-200 transition hover:text-white">
                      Create an account
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-navy-400">Project</h2>
                <ul className="mt-4 space-y-3 text-sm text-navy-300">
                  <li className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-mustard-400" aria-hidden="true" />
                    <span>
                      {appInfo.university}
                      <br />
                      {appInfo.address}
                    </span>
                  </li>
                  <li className="text-xs leading-relaxed text-navy-400">
                    {appInfo.course}
                    <br />
                    {appInfo.projectId} · {appInfo.projectTitle}
                  </li>
                </ul>
              </div>
            </>
          ) : null}
        </div>

        <div className="mt-10 flex flex-col gap-6 border-t border-white/10 pt-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5 text-xs text-navy-400">
            <p>
              © {new Date().getFullYear()} {appInfo.name} · {appInfo.projectId}{' '}
              {appInfo.projectTitle}
            </p>
            <p className="text-navy-500">
              {appInfo.university} · {appInfo.course}
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 sm:max-w-md lg:items-end">
            <PortfolioCard variant="dark" className="sm:max-w-sm" />
            <div className="space-y-1 text-xs leading-relaxed text-navy-400 lg:text-right">
              <p>
                <span className="text-navy-200">Faculty Mentor:</span> {appInfo.facultyMentor}
              </p>
              <p>
                <span className="text-navy-200">Academic Session:</span> {appInfo.session}
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
