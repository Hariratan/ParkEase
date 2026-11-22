import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EyeOff, Pencil, Plus, Search, SquareParking, Trash2 } from 'lucide-react';
import PageHeader from '../../components/shared/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Alert from '../../components/ui/Alert';
import { ListSkeleton } from '../../components/ui/Spinner';
import EmptyState, { ErrorState } from '../../components/ui/EmptyState';
import { ConfirmDialog } from '../../components/ui/Modal';
import { AvailabilityBadge, CategoryBadge } from '../../components/shared/Badges';
import { deleteParkingLocation } from '../../services/parkingService';
import { useParkingData } from '../../hooks/useParkingData';
import { useToast } from '../../context/ToastContext';
import { ROUTES } from '../../lib/constants';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function AdminParkingListPage() {
  useDocumentTitle('Parking areas');
  const { locations, buildingsByCode, loading, error, reload } = useParkingData({
    includeUnpublished: true,
  });
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return locations;
    return locations.filter((location) =>
      [location.name, location.code, location.parkingCode, location.location]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [locations, query]);

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteParkingLocation(pendingDelete.id);
      toast.success('Parking area deleted', `${pendingDelete.name} was removed.`);
      setPendingDelete(null);
      reload();
    } catch (err) {
      toast.error('Could not delete the area', err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Parking areas"
        description="Create, edit or remove the parking records students see. Unpublished areas stay hidden from the student app."
        actions={
          <Button to={ROUTES.adminParkingNew} icon={Plus}>
            Add parking area
          </Button>
        }
      />

      <Card className="mb-4 p-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, code or location…"
            aria-label="Search parking areas"
            className="block w-full rounded-xl border border-surface-border bg-white py-2.5 pl-9 pr-3 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
          />
        </div>
      </Card>

      {error ? (
        <ErrorState title="Parking areas could not be loaded" description={error} onRetry={reload} />
      ) : loading ? (
        <ListSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={SquareParking}
          title={query ? 'No areas match that search' : 'No parking areas yet'}
          description={
            query
              ? 'Try a parking code such as P-13, or part of the block name.'
              : 'Add the first area, or run the seed script from the database setup guide.'
          }
          action={
            query ? (
              <Button variant="outline" onClick={() => setQuery('')}>
                Clear search
              </Button>
            ) : (
              <Button to={ROUTES.adminParkingNew} icon={Plus}>
                Add parking area
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Parking areas in the database</caption>
              <thead className="border-b border-surface-border bg-surface-sunken/60 text-xs uppercase tracking-wide text-ink-faint">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Area</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Category</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Building</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {filtered.map((location) => (
                  <tr key={location.id} className="align-top hover:bg-surface-sunken/40">
                    <td className="px-4 py-3">
                      <Link
                        to={ROUTES.adminParkingEdit(location.id)}
                        className="font-semibold text-ink hover:text-navy-700"
                      >
                        {location.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                        <span className="font-mono">{location.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{location.location}</span>
                        {!location.isPublished ? (
                          <Badge size="sm" tone="neutral" icon={EyeOff}>
                            Hidden
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <CategoryBadge category={location.category} />
                    </td>
                    <td className="px-4 py-3 text-ink-soft">
                      {buildingsByCode[location.primaryBuildingCode]?.name || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <AvailabilityBadge location={location} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          to={ROUTES.adminParkingEdit(location.id)}
                          variant="outline"
                          size="sm"
                          icon={Pencil}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          onClick={() => setPendingDelete(location)}
                          aria-label={`Delete ${location.name}`}
                          className="text-danger-600 hover:bg-danger-50"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-surface-border md:hidden">
            {filtered.map((location) => (
              <li key={location.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={ROUTES.adminParkingEdit(location.id)}
                    className="text-sm font-semibold leading-snug text-ink"
                  >
                    {location.name}
                  </Link>
                  <AvailabilityBadge location={location} />
                </div>
                <p className="mt-1 text-xs text-ink-muted">{location.location}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <CategoryBadge category={location.category} />
                  {!location.isPublished ? (
                    <Badge size="sm" tone="neutral" icon={EyeOff}>
                      Hidden
                    </Badge>
                  ) : null}
                </div>
                <div className="mt-3 flex gap-2">
                  <Button
                    to={ROUTES.adminParkingEdit(location.id)}
                    variant="outline"
                    size="sm"
                    icon={Pencil}
                    className="flex-1"
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    onClick={() => setPendingDelete(location)}
                    className="text-danger-600 hover:bg-danger-50"
                    aria-label={`Delete ${location.name}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Alert tone="info" className="mt-4" title="Deleting a parking area">
        Deletion also removes its recorded status. Historical student feedback that referenced the area
        stays in the feedback queue.
      </Alert>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete this parking area?"
        description={pendingDelete ? `${pendingDelete.name} (${pendingDelete.code}) will be removed for all students.` : ''}
        confirmLabel="Delete area"
        cancelLabel="Keep it"
      >
        <p className="text-sm leading-relaxed text-ink-muted">
          This cannot be undone from the app. If you only want to hide it temporarily, edit the area and
          switch off “Published” instead.
        </p>
      </ConfirmDialog>
    </>
  );
}
