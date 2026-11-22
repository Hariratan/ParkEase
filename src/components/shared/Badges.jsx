import { Bike, Car, Ambulance, CircleHelp, Bike as BicycleIcon } from 'lucide-react';
import Badge from '../ui/Badge';
import { ACCESS_MAP, CATEGORY_MAP, VEHICLE_LABELS } from '../../lib/constants';
import { resolveAvailability } from '../../lib/availability';
import { classNames } from '../../lib/format';

const VEHICLE_ICONS = {
  'two-wheeler': Bike,
  'four-wheeler': Car,
  bicycle: BicycleIcon,
  ambulance: Ambulance,
  'not-specified': CircleHelp,
};

export function VehicleChip({ type, size = 'md' }) {
  const Icon = VEHICLE_ICONS[type] || CircleHelp;
  return (
    <Badge size={size} tone="neutral" icon={Icon}>
      {VEHICLE_LABELS[type] || type}
    </Badge>
  );
}

export function AvailabilityBadge({ location, showIcon = true }) {
  const availability = resolveAvailability(location);
  return (
    <Badge tone={availability.tone} dot={!showIcon}>
      {availability.label}
    </Badge>
  );
}

export function CategoryBadge({ category }) {
  const meta = CATEGORY_MAP[category];
  return <Badge tone={meta?.tone || 'neutral'}>{meta?.label || category}</Badge>;
}

export function AccessBadge({ scope }) {
  const meta = ACCESS_MAP[scope];
  return <Badge tone={meta?.tone || 'neutral'}>{meta?.label || scope}</Badge>;
}

export function StatusDot({ status, className }) {
  const tone = resolveAvailability({ availability: { status } }).tone;
  const colors = {
    success: 'bg-success-600',
    danger: 'bg-danger-600',
    warning: 'bg-warning-600',
    neutral: 'bg-ink-faint',
    info: 'bg-navy-500',
    accent: 'bg-mustard-500',
  };
  return (
    <span
      className={classNames('inline-block h-2 w-2 rounded-full', colors[tone] || colors.neutral, className)}
      aria-hidden="true"
    />
  );
}
