import { Link } from 'react-router-dom';
import { Mail, MapPin, ShieldCheck } from 'lucide-react';
import Logo from './Logo';
import { appInfo } from '../../lib/config';
import { ROUTES } from '../../lib/constants';

export default function SiteFooter({ compact = false }) {
  return (
    <footer className="mt-auto border-t border-navy-800 bg-navy-950 text-navy-200">
      <div className="mx-auto max-w-content px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo variant="light" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-navy-300">
              {appInfo.tagline} Parking information is transcribed from campus records and maintained
              by administrators — it is advisory, not a guarantee of a free space.
            </p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-navy-300 ring-1 ring-white/10">
              <ShieldCheck className="h-4 w-4 text-mustard-400" aria-hidden="true" />
              Student accounts · Row Level Security · No live sensor data claimed
            </p>
          </div>

          {!compact ? (
            <>
              <div>
                <h2 className="text-sm font-semibold text-white">Explore</h2>
                <ul className="mt-3 space-y-2 text-sm">
                  <li>
                    <Link to={ROUTES.find} className="transition hover:text-white">
                      Find parking
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.map} className="transition hover:text-white">
                      Campus map
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.feedback} className="transition hover:text-white">
                      Send feedback
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.register} className="transition hover:text-white">
                      Create an account
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-white">Project</h2>
                <ul className="mt-3 space-y-2 text-sm text-navy-300">
                  <li className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-mustard-400" aria-hidden="true" />
                    <span>
                      {appInfo.university}
                      <br />
                      {appInfo.course} · Section {appInfo.section}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-mustard-400" aria-hidden="true" />
                    <span>
                      {appInfo.teamLead.name} ({appInfo.teamLead.registrationNumber})
                      <br />
                      {appInfo.teamLead.role}
                    </span>
                  </li>
                </ul>
              </div>
            </>
          ) : null}
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-white/10 pt-5 text-xs text-navy-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} ParkEase · {appInfo.projectId} {appInfo.projectTitle}
          </p>
          <p>
            Faculty mentor: {appInfo.facultyMentor} · Academic session {appInfo.session}
          </p>
        </div>
      </div>
    </footer>
  );
}
