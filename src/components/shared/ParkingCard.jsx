import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Clock, MapPin, ShieldAlert } from 'lucide-react';
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import { AccessBadge, AvailabilityBadge, CategoryBadge, VehicleChip } from './Badges';
import { resolveAvailability } from '../../lib/availability';
import { timeAgo, truncate } from '../../lib/format';
import { ROUTES } from '../../lib/constants';

export default function ParkingCard({ location, buildingsByCode = {}, compact = false }) {
  const availability = resolveAvailability(location);
  const building = buildingsByCode[location.primaryBuildingCode];
  const extraBuildings = (location.servesBuildingCodes || []).length;

  return (
    <Card className="group flex h-full flex-col overflow-hidden transition-shadow hover:shadow-lift">
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryBadge category={location.category} />
              {location.accessScope === 'restricted' ? (
                <Badge tone="danger" size="sm" icon={ShieldAlert}>
                  Restricted
                </Badge>
              ) : null}
            </div>
            <h3 className="mt-2.5 text-base font-semibold leading-snug text-ink">
              <Link
                to={ROUTES.parking(location.id)}
                className="rounded transition hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
              >
                {location.name}
              </Link>
            </h3>
          </div>
          <AvailabilityBadge location={location} />
        </div>

        <dl className="mt-3 space-y-1.5 text-sm text-ink-muted">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
            <dd className="leading-snug">{truncate(location.location, compact ? 70 : 110)}</dd>
          </div>
          <div className="flex items-start gap-2">
            <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
            <dd className="leading-snug">
              {building ? building.name : 'Building not recorded'}
              {extraBuildings > 1 ? (
                <span className="text-ink-faint"> · serves {extraBuildings} buildings</span>
              ) : null}
            </dd>
          </div>
          {!compact && availability.updatedAt ? (
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
              <dd className="leading-snug">Status updated {timeAgo(availability.updatedAt)}</dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {(location.vehicleTypes || []).map((type) => (
            <VehicleChip key={type} type={type} size="sm" />
          ))}
          {!compact ? <AccessBadge scope={location.accessScope} /> : null}
        </div>

        {!compact && location.rules ? (
          <p className="mt-3 line-clamp-2 border-t border-surface-border pt-3 text-xs leading-relaxed text-ink-muted">
            {location.rules}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-surface-border bg-surface-sunken/50 px-5 py-3">
        <Link
          to={ROUTES.parking(location.id)}
          className="inline-flex items-center gap-1.5 rounded text-sm font-semibold text-navy-700 transition hover:text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
        >
          View details
          <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        <Link
          to={`${ROUTES.map}?focus=${location.id}`}
          className="rounded text-xs font-medium text-ink-muted transition hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
        >
          Show on map
        </Link>
      </div>
    </Card>
  );
}
