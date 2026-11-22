import { useEffect, useMemo, useState } from 'react';
import { Activity, Check, CircleHelp, Search, TriangleAlert } from 'lucide-react';
import PageHeader from '../../components/shared/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import { ListSkeleton } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import { CategoryBadge } from '../../components/shared/Badges';
import { useParkingData } from '../../hooks/useParkingData';
import { useToast } from '../../context/ToastContext';
import { setParkingAvailability } from '../../services/parkingService';
import { AVAILABILITY_STATUSES, PARKING_CATEGORIES, ROUTES } from '../../lib/constants';
import { formatDateTime, timeAgo } from '../../lib/format';
import { resolveAvailability } from '../../lib/availability';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function AdminAvailabilityPage() {
  useDocumentTitle('Availability');
  const { locations, buildingsByCode, loading, error, reload } = useParkingData({
    includeUnpublished: true,
  });
  const toast = useToast();

  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState({});
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');

  useEffect(() => {
    setDrafts((current) => {
      const next = {};
      locations.forEach((location) => {
        const availability = resolveAvailability(location);
        next[location.id] = current[location.id] || {
          status: availability.status,
          note: availability.note || '',
        };
      });
      return next;
    });
  }, [locations]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return locations.filter((location) => {
      const matchesQuery = needle
        ? `${location.name} ${location.code} ${location.location}`.toLowerCase().includes(needle)
        : true;
      const matchesCategory = category ? location.category === category : true;
      return matchesQuery && matchesCategory;
    });
  }, [locations, query, category]);

  const setDraft = (id, patch) => {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  };

  const save = async (location) => {
    const draft = drafts[location.id];
    if (!draft) return;
    setSaving((current) => ({ ...current, [location.id]: true }));
    try {
      await setParkingAvailability(location.id, {
        status: draft.status,
        note: draft.note,
      });
      toast.success('Status recorded', `${location.name}: ${draft.status}. The time is stored with it.`);
      reload();
    } catch (err) {
      toast.error('Could not update the status', err.message);
    } finally {
      setSaving((current) => ({ ...current, [location.id]: false }));
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Manual availability"
        description="Record what the team currently observes. Each save stores the time and your account as the source — no sensor data is implied."
        actions={
          <Button to={ROUTES.adminParking} variant="outline">
            Manage areas
          </Button>
        }
      />

      <Alert tone="warning" className="mb-5" title="Record only what you can see">
        Choose “Available” or “Occupied” only when someone has checked the area recently. Use
        “Unknown” when no one has. Never enter an estimated number of spaces — the app does not display
        counts, because the campus source has none.
      </Alert>

      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search areas…"
              aria-label="Search parking areas"
              className="block w-full rounded-xl border border-surface-border bg-white py-2.5 pl-9 pr-3 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
            />
          </div>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="Filter by category"
            className="rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
          >
            <option value="">All categories</option>
            {PARKING_CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {error ? (
        <ErrorState title="Parking areas could not be loaded" description={error} onRetry={reload} />
      ) : loading ? (
        <ListSkeleton rows={6} />
      ) : (
        <div className="space-y-3">
          {filtered.map((location) => {
            const availability = resolveAvailability(location);
            const draft = drafts[location.id] || { status: availability.status, note: '' };
            const dirty =
              draft.status !== availability.status || (draft.note || '') !== (availability.note || '');

            return (
              <Card key={location.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">{location.name}</p>
                      <CategoryBadge category={location.category} />
                      {!location.isPublished ? <Badge size="sm">Hidden</Badge> : null}
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">
                      {buildingsByCode[location.primaryBuildingCode]?.name || location.location} ·{' '}
                      {location.code}
                    </p>
                  </div>
                  <div className="text-right text-xs text-ink-muted">
                    <p className="flex items-center justify-end gap-1 font-medium">
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      {availability.label}
                    </p>
                    <p className="mt-0.5">
                      {availability.updatedAt ? timeAgo(availability.updatedAt) : 'No update recorded'}
                    </p>
                    {availability.updatedAt ? (
                      <p className="text-[11px] text-ink-faint">{formatDateTime(availability.updatedAt)}</p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 grid gap-2 lg:grid-cols-[180px_1fr_auto]">
                  <select
                    value={draft.status}
                    onChange={(event) => setDraft(location.id, { status: event.target.value })}
                    aria-label={`Status for ${location.name}`}
                    className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
                  >
                    {AVAILABILITY_STATUSES.map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={draft.note}
                    onChange={(event) => setDraft(location.id, { note: event.target.value })}
                    placeholder="Optional note, e.g. “Checked 10:20, two rows free”"
                    maxLength={240}
                    aria-label={`Note for ${location.name}`}
                    className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      icon={Check}
                      onClick={() => save(location)}
                      loading={Boolean(saving[location.id])}
                      disabled={!dirty}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      icon={CircleHelp}
                      onClick={() =>
                        setDrafts((current) => ({
                          ...current,
                          [location.id]: {
                            status: 'unknown',
                            note: 'Cleared by an administrator; no current observation.',
                          },
                        }))
                      }
                      title="Mark as unknown"
                    >
                      Unknown
                    </Button>
                  </div>
                </div>

                {dirty ? (
                  <p className="mt-2 flex items-center gap-1 text-[11px] font-medium text-mustard-700">
                    <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                    Unsaved change for this area.
                  </p>
                ) : null}
              </Card>
            );
          })}

          {!filtered.length ? (
            <Card className="p-8 text-center text-sm text-ink-muted">
              No parking areas match this filter.
            </Card>
          ) : null}
        </div>
      )}
    </>
  );
}
