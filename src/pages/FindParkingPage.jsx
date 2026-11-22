import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bike,
  Building2,
  Car,
  ChevronDown,
  ListFilter,
  Map as MapIcon,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import PageHeader from '../components/shared/PageHeader';
import ParkingCard from '../components/shared/ParkingCard';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { ParkingCardSkeleton } from '../components/ui/Spinner';
import EmptyState, { ErrorState } from '../components/ui/EmptyState';
import Alert from '../components/ui/Alert';
import { useParkingData } from '../hooks/useParkingData';
import { useDebouncedValue, useDocumentTitle } from '../hooks/useDocumentTitle';
import {
  ACCESS_SCOPES,
  AVAILABILITY_STATUSES,
  PARKING_CATEGORIES,
  ROUTES,
  VEHICLE_TYPES,
} from '../lib/constants';
import { filterAndRankParking, hasActiveFilters } from '../lib/parkingFilters';
import { parseWithSchema, searchParamsSchema } from '../lib/schemas';
import { classNames } from '../lib/format';

const SORTS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'category', label: 'Category' },
];

const VEHICLE_ICONS = { 'two-wheeler': Bike, 'four-wheeler': Car };

export default function FindParkingPage() {
  useDocumentTitle('Find parking');
  const { locations, buildings, buildingsByCode, loading, error, reload } = useParkingData();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL parameters are untrusted input: parse, trim and allow-list them before
  // they reach the filter engine.
  const parsedParams = parseWithSchema(searchParamsSchema, Object.fromEntries(searchParams));

  const filters = {
    query: parsedParams.data?.q || '',
    vehicleType: parsedParams.data?.vehicle || '',
    buildingCode: parsedParams.data?.building || '',
    category: parsedParams.data?.category || '',
    accessScope: parsedParams.data?.access || '',
    availability: parsedParams.data?.availability || '',
  };
  const sort = parsedParams.data?.sort || 'recommended';

  const [queryInput, setQueryInput] = useState(filters.query);
  const debouncedQuery = useDebouncedValue(queryInput, 250);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (debouncedQuery === filters.query) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (debouncedQuery) next.set('q', debouncedQuery);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuery]);

  const setFilter = (key, value) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  };

  const activeFilters = { ...filters, query: debouncedQuery };

  const results = useMemo(() => {
    const filtered = filterAndRankParking(locations, buildingsByCode, activeFilters);
    if (sort === 'name') return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'category') {
      return [...filtered].sort(
        (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
      );
    }
    return filtered;
  }, [locations, buildingsByCode, activeFilters, sort]);

  const academicBuildings = useMemo(
    () => [...buildings].sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true })),
    [buildings],
  );

  const resetAll = () => {
    setQueryInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const anyFilter = hasActiveFilters(activeFilters);

  const filterCount = [
    filters.vehicleType,
    filters.buildingCode,
    filters.category,
    filters.accessScope,
    filters.availability,
  ].filter(Boolean).length;

  const filterPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
          <SlidersHorizontal className="h-4 w-4 text-navy-600" aria-hidden="true" />
          Filters
          {filterCount ? (
            <span className="rounded-full bg-navy-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {filterCount}
            </span>
          ) : null}
        </h2>
        <p className="text-xs leading-relaxed text-ink-faint">
          Narrow the list to areas that accept your vehicle and serve your block.
        </p>
      </div>

      <div>
        <label htmlFor="filter-query" className="mb-1.5 block text-sm font-medium text-ink">
          Search
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden="true"
          />
          <input
            id="filter-query"
            type="search"
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value.slice(0, 80))}
            placeholder="Block 25, P-13, Gate 1-A…"
            maxLength={80}
            className="block w-full rounded-xl border border-surface-border bg-white py-2.5 pl-9 pr-3 text-sm placeholder:text-ink-faint focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
          />
          {queryInput ? (
            <button
              type="button"
              onClick={() => setQueryInput('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-faint hover:bg-surface-muted"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Vehicle type</legend>
        <div className="space-y-1.5">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-ink-soft hover:bg-surface-sunken">
            <input
              type="radio"
              name="vehicle"
              checked={!filters.vehicleType}
              onChange={() => setFilter('vehicle', '')}
              className="h-4 w-4 accent-navy-800"
            />
            Any vehicle
          </label>
          {VEHICLE_TYPES.map((type) => {
            const Icon = VEHICLE_ICONS[type.value] || Bike;
            return (
              <label
                key={type.value}
                className={classNames(
                  'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-sunken',
                  type.value === 'bicycle' ? 'cursor-not-allowed opacity-50' : 'text-ink-soft',
                )}
              >
                <input
                  type="radio"
                  name="vehicle"
                  value={type.value}
                  checked={filters.vehicleType === type.value}
                  onChange={() => setFilter('vehicle', type.value)}
                  disabled={type.value === 'bicycle'}
                  className="h-4 w-4 accent-navy-800"
                />
                <Icon className="h-4 w-4 text-ink-faint" aria-hidden="true" />
                {type.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor="filter-building" className="mb-1.5 block text-sm font-medium text-ink">
          Academic building
        </label>
        <div className="relative">
          <Building2
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden="true"
          />
          <select
            id="filter-building"
            value={filters.buildingCode}
            onChange={(event) => setFilter('building', event.target.value)}
            className="block w-full appearance-none rounded-xl border border-surface-border bg-white py-2.5 pl-9 pr-8 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
          >
            <option value="">Any building</option>
            {academicBuildings.map((building) => (
              <option key={building.code} value={building.code}>
                {building.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="filter-category" className="mb-1.5 block text-sm font-medium text-ink">
          Parking category
        </label>
        <select
          id="filter-category"
          value={filters.category}
          onChange={(event) => setFilter('category', event.target.value)}
          className="block w-full appearance-none rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
        >
          <option value="">All categories</option>
          {PARKING_CATEGORIES.map((category) => (
            <option key={category.value} value={category.value}>
              {category.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="filter-access" className="mb-1.5 block text-sm font-medium text-ink">
          Access permissions
        </label>
        <select
          id="filter-access"
          value={filters.accessScope}
          onChange={(event) => setFilter('access', event.target.value)}
          className="block w-full appearance-none rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
        >
          <option value="">Any access</option>
          {ACCESS_SCOPES.map((scope) => (
            <option key={scope.value} value={scope.value}>
              {scope.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="filter-availability" className="mb-1.5 block text-sm font-medium text-ink">
          Recorded status
        </label>
        <select
          id="filter-availability"
          value={filters.availability}
          onChange={(event) => setFilter('availability', event.target.value)}
          className="block w-full appearance-none rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
        >
          <option value="">Any status</option>
          {AVAILABILITY_STATUSES.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label}
            </option>
          ))}
        </select>
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        icon={RotateCcw}
        onClick={resetAll}
        disabled={!anyFilter}
      >
        Reset filters
      </Button>
    </div>
  );

  return (
    <>
      <PageHeader
        eyebrow="Parking finder"
        title="Find parking near your block"
        description="Filter by vehicle, building and access. Each result shows who may use the area and when the status was last recorded."
        actions={
          <Button to={ROUTES.map} variant="outline" icon={MapIcon}>
            Map view
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <aside className="hidden lg:block">
          <Card className="sticky top-20 p-5">{filterPanel}</Card>
        </aside>

        <div>
          <div className="mb-4 lg:hidden">
            <Button
              variant="outline"
              className="w-full justify-between"
              onClick={() => setMobileFiltersOpen((value) => !value)}
              icon={ListFilter}
            >
              Filters {filterCount ? `(${filterCount})` : ''}
              <ChevronDown
                className={classNames('h-4 w-4 transition', mobileFiltersOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </Button>
            {mobileFiltersOpen ? (
              <Card className="mt-3 p-5">{filterPanel}</Card>
            ) : null}
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-ink">
              {loading ? 'Loading parking areas…' : `${results.length} area${results.length === 1 ? '' : 's'} found`}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="sort" className="text-xs font-medium text-ink-muted">
                Sort
              </label>
              <select
                id="sort"
                value={sort}
                onChange={(event) => setFilter('sort', event.target.value === 'recommended' ? '' : event.target.value)}
                className="rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs font-medium focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
              >
                {SORTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {anyFilter ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {filters.query ? (
                <FilterChip label={`“${filters.query}”`} onRemove={() => setQueryInput('')} />
              ) : null}
              {filters.vehicleType ? (
                <FilterChip
                  label={VEHICLE_TYPES.find((type) => type.value === filters.vehicleType)?.label || filters.vehicleType}
                  onRemove={() => setFilter('vehicle', '')}
                />
              ) : null}
              {filters.buildingCode ? (
                <FilterChip
                  label={buildingsByCode[filters.buildingCode]?.name || filters.buildingCode}
                  onRemove={() => setFilter('building', '')}
                />
              ) : null}
              {filters.category ? (
                <FilterChip
                  label={PARKING_CATEGORIES.find((item) => item.value === filters.category)?.label}
                  onRemove={() => setFilter('category', '')}
                />
              ) : null}
              {filters.accessScope ? (
                <FilterChip
                  label={ACCESS_SCOPES.find((item) => item.value === filters.accessScope)?.label}
                  onRemove={() => setFilter('access', '')}
                />
              ) : null}
              {filters.availability ? (
                <FilterChip
                  label={AVAILABILITY_STATUSES.find((item) => item.value === filters.availability)?.label}
                  onRemove={() => setFilter('availability', '')}
                />
              ) : null}
              <button
                type="button"
                onClick={resetAll}
                className="text-xs font-semibold text-navy-700 underline-offset-2 hover:underline"
              >
                Clear all
              </button>
            </div>
          ) : null}

          {error ? (
            <ErrorState title="Parking areas could not be loaded" description={error} onRetry={reload} />
          ) : loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1, 2, 3].map((index) => (
                <ParkingCardSkeleton key={index} />
              ))}
            </div>
          ) : results.length ? (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {results.map((location) => (
                  <ParkingCard key={location.id} location={location} buildingsByCode={buildingsByCode} />
                ))}
              </div>
              <div className="mt-6">
                <Alert tone="info" title="Status is recorded, not live">
                  A green “Available” badge means an administrator recorded free spaces — not that a
                  sensor detected them. Check the last-updated time on the detail page before relying on
                  it.
                </Alert>
              </div>
            </>
          ) : (
            <EmptyState
              title="No parking areas match these filters"
              description="Try removing the building, category or access filter, or search for a block number instead."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" onClick={resetAll} icon={RotateCcw}>
                    Reset filters
                  </Button>
                  <Button variant="outline" to={ROUTES.map} icon={MapIcon}>
                    Browse the map
                  </Button>
                </div>
              }
            />
          )}
        </div>
      </div>
    </>
  );
}

function FilterChip({ label, onRemove }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-ink-soft ring-1 ring-surface-border">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="rounded-full p-0.5 text-ink-faint transition hover:bg-surface-muted hover:text-ink"
        aria-label={`Remove filter ${label}`}
      >
        <X className="h-3 w-3" aria-hidden="true" />
      </button>
    </span>
  );
}
