import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Bike,
  Building2,
  Car,
  Clock3,
  Compass,
  Database,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Users,
} from 'lucide-react';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import { appInfo } from '../lib/config';
import { ROUTES } from '../lib/constants';
import { parkingLocations } from '../data/parkingDataset';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const FEATURES = [
  {
    icon: Search,
    title: 'Filter by what you actually drive',
    body: 'Two-wheeler, four-wheeler or bicycle, plus academic block, parking category and who the area is open to.',
  },
  {
    icon: Building2,
    title: 'Building-wise guidance',
    body: 'Every area is linked to the blocks it serves, so you can start from your next class instead of searching the whole campus.',
  },
  {
    icon: MapPin,
    title: 'One campus map',
    body: 'OpenStreetMap markers for each parking area, with the selected location highlighted and its rules beside the map.',
  },
  {
    icon: BadgeCheck,
    title: 'Honest availability',
    body: 'Available, occupied, unknown or unverified — with the time of the last update. No sensors are claimed, no numbers are invented.',
  },
  {
    icon: ShieldCheck,
    title: 'Rules before you walk',
    body: 'Access restrictions, timing windows and who may use each area are shown before you set off, not after you arrive.',
  },
  {
    icon: Users,
    title: 'Student feedback loop',
    body: 'Report a full row, a missing sign or a suggestion. Administrators review submissions in the same system.',
  },
];

const STEPS = [
  {
    title: 'Create your student account',
    body: 'Register with your email and usual vehicle type. Your preferences are stored with your profile.',
  },
  {
    title: 'Choose vehicle and building',
    body: 'Pick where your next class is. ParkEase lists the areas that serve that block and accept your vehicle.',
  },
  {
    title: 'Compare rules and status',
    body: 'Check access, timings and the recorded availability before you leave — each with a last-updated time.',
  },
  {
    title: 'Open the map and go',
    body: 'See the area on the campus map. Once verified coordinates are added, one tap opens walking directions.',
  },
];

const BENEFITS = [
  'Less circling around a block looking for a two-wheeler row',
  'Know before you go whether an area is restricted to staff or visitors',
  'A single place to check rules instead of asking in a group chat',
  'Clear feedback channel when a sign, rule or area is wrong',
];

export default function LandingPage() {
  useDocumentTitle('Campus parking, sorted');

  const previewLocations = parkingLocations
    .filter((location) => location.category === 'day')
    .slice(0, 3);

  return (
    <>
      {/* Hero */}
      <section className="hero-glow relative overflow-hidden">
        <div className="surface-grid absolute inset-0 opacity-[0.15]" aria-hidden="true" />
        <div className="relative mx-auto max-w-content px-4 pb-16 pt-14 sm:px-6 sm:pb-20 sm:pt-20">
          <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="animate-fade-up">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="inverse" icon={Sparkles}>
                  LPU · {appInfo.course}
                </Badge>
                <Badge tone="accent">Project {appInfo.projectId}</Badge>
              </div>

              <h1 className="mt-5 text-3xl font-bold leading-[1.1] text-white sm:text-5xl">
                Know where to park
                <span className="block text-mustard-300">before you leave your room.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-navy-100 sm:text-lg">
                ParkEase turns the campus parking rules into a simple search: your vehicle, your
                academic block, the areas that actually accept you — with the rules, timings and the
                last recorded status in one place.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button to={ROUTES.find} variant="accent" size="lg" iconRight={ArrowRight}>
                  Find parking
                </Button>
                <Button
                  to="/#how-it-works"
                  variant="outline"
                  size="lg"
                  className="border-white/25 bg-white/5 text-white hover:border-white/40 hover:bg-white/10"
                >
                  See how it works
                </Button>
              </div>

              <dl className="mt-9 grid max-w-lg grid-cols-3 gap-3 border-t border-white/10 pt-6">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-300">
                    Parking records
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-white">{parkingLocations.length}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-300">
                    Categories
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-white">6</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-300">
                    Live sensors
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-mustard-300">None</dd>
                </div>
              </dl>
            </div>

            {/* Product preview card */}
            <div className="relative animate-fade-up lg:justify-self-end">
              <div className="absolute -inset-6 rounded-[2rem] bg-mustard-400/10 blur-2xl" aria-hidden="true" />
              <Card className="relative w-full max-w-md overflow-hidden border-white/10 bg-white shadow-lift">
                <div className="flex items-center justify-between gap-2 border-b border-surface-border bg-surface-sunken/70 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white">
                      <Compass className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-ink">Day parking near Block 25</p>
                      <p className="text-[11px] text-ink-muted">Two-wheeler · recorded status</p>
                    </div>
                  </div>
                  <Badge tone="success" size="sm" dot>
                    Available
                  </Badge>
                </div>

                <ul className="divide-y divide-surface-border">
                  {previewLocations.map((location) => (
                    <li key={location.id} className="flex items-start gap-3 px-5 py-3.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
                        {location.vehicleTypes.includes('two-wheeler') ? (
                          <Bike className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Car className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-ink">{location.name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                          {location.location} · page {location.sourcePage}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="flex items-center gap-2 border-t border-surface-border bg-mustard-50/60 px-5 py-3 text-[11px] leading-snug text-mustard-900">
                  <TriangleAlert className="h-4 w-4 shrink-0 text-mustard-700" aria-hidden="true" />
                  Status is entered by administrators — this is not live sensor data.
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-content scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-mustard-700">
            What it does
          </p>
          <h2 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">
            Built around the way students actually arrive
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            The parking tables are thorough, but they live in a PDF. ParkEase keeps the same
            information, makes it searchable, and links every area to the blocks it serves.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <Card key={feature.title} className="p-5 transition-shadow hover:shadow-lift">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                <feature.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-ink">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{feature.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 border-y border-surface-border bg-white">
        <div className="mx-auto max-w-content px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-mustard-700">
                How it works
              </p>
              <h2 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">
                Four steps from your hostel to a parking row
              </h2>
            </div>
            <Button to={ROUTES.register} variant="outline" iconRight={ArrowRight}>
              Create your account
            </Button>
          </div>

          <ol className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative rounded-2xl border border-surface-border bg-surface-sunken/60 p-5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-sm font-bold text-white">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-4 text-sm font-semibold text-ink">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Benefits + data transparency */}
      <section className="mx-auto max-w-content px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-6 sm:p-8">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mustard-50 text-mustard-700">
              <Clock3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-xl font-bold text-ink">For students, in practice</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              A parking search should take seconds, not a walk across campus.
            </p>
            <ul className="mt-5 space-y-3">
              {BENEFITS.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2.5 text-sm text-ink-soft">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-success-600" aria-hidden="true" />
                  {benefit}
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Button to={ROUTES.find} variant="primary" size="sm" icon={Navigation}>
                Open the finder
              </Button>
            </div>
          </Card>

          <Card tone="dark" className="flex flex-col justify-between overflow-hidden p-6 text-navy-200 sm:p-8">
            <div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-mustard-300">
                <Database className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-xl font-bold text-white">
                Where the information comes from
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-navy-300">
                Parking areas, categories, authorised users and timing windows are transcribed from
                the university security brochure, with the printed page recorded for every entry.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-navy-300">
                The brochure does not publish capacities, live occupancy or coordinates. ParkEase does
                not guess them: availability is recorded manually by administrators, and map pins
                stay labelled as approximate until verified coordinates are entered.
              </p>
            </div>
            <div className="mt-6 space-y-2 border-t border-white/10 pt-5 text-xs text-navy-400">
              <p className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mustard-400" aria-hidden="true" />
                Row Level Security protects student profiles, feedback and administrator actions.
              </p>
              <p className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-mustard-400" aria-hidden="true" />
                Parking rules can change during events. Always follow campus signage and security
                instructions.
              </p>
            </div>
          </Card>
        </div>
      </section>

      {/* CTA band */}
      <section className="border-t border-surface-border bg-white">
        <div className="mx-auto flex max-w-content flex-col items-start justify-between gap-5 px-4 py-12 sm:px-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-bold text-ink sm:text-2xl">
              Your next class is in Block 25. Where do you park?
            </h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              Open the finder, choose two-wheeler and Block 25, and compare the areas that accept you.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button to={ROUTES.register} variant="primary" size="lg">
              Create account
            </Button>
            <Button to={ROUTES.login} variant="outline" size="lg">
              Sign in
            </Button>
          </div>
        </div>
      </section>

      <section className="bg-surface-sunken">
        <div className="mx-auto max-w-content px-4 py-8 text-center text-xs leading-relaxed text-ink-faint sm:px-6">
          <p>
            ParkEase · {appInfo.projectId} {appInfo.projectTitle} · {appInfo.university} ·{' '}
            {appInfo.course} · Section {appInfo.section} · Faculty mentor {appInfo.facultyMentor}
          </p>
          <p className="mt-1">
            Team lead: {appInfo.teamLead.name} ({appInfo.teamLead.registrationNumber}) —{' '}
            {appInfo.teamLead.role}.{' '}
            <Link to={ROUTES.feedback} className="font-medium text-navy-700 underline-offset-2 hover:underline">
              Send feedback
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
