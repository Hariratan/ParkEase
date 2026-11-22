import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import PageHeader from '../../components/shared/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/Field';
import { PageLoader } from '../../components/ui/Spinner';
import { AccessBadge } from '../../components/shared/Badges';
import ParkingPinPicker from './ParkingPinPicker';
import { useParkingData } from '../../hooks/useParkingData';
import { useToast } from '../../context/ToastContext';
import { createParkingLocation, updateParkingLocation } from '../../services/parkingService';
import {
  ACCESS_SCOPES,
  BUILDING_KIND_LABELS,
  PARKING_CATEGORIES,
  ROUTES,
  ZONE_LABELS,
} from '../../lib/constants';
import { validateParkingForm } from '../../lib/validation';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const EMPTY = {
  name: '',
  code: '',
  parkingCode: '',
  category: 'day',
  accessScope: 'students',
  location: '',
  primaryBuildingCode: '',
  servesBuildingCodes: [],
  vehicleTypes: ['two-wheeler', 'four-wheeler'],
  rules: '',
  timings: '',
  authorisedUsers: '',
  specialConditions: '',
  latitude: '',
  longitude: '',
  coordinatesVerified: false,
  isPublished: true,
  sourcePage: '',
  sourceNote: '',
};

const VEHICLE_OPTIONS = [
  { value: 'two-wheeler', label: 'Two-wheeler' },
  { value: 'four-wheeler', label: 'Four-wheeler' },
  { value: 'bicycle', label: 'Bicycle' },
  { value: 'ambulance', label: 'Ambulance' },
  { value: 'not-specified', label: 'Not specified in source' },
];

export default function AdminParkingFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  useDocumentTitle(isEdit ? 'Edit parking area' : 'New parking area');

  const { locations, buildings, loading, reload } = useParkingData({ includeUnpublished: true });
  const navigate = useNavigate();
  const toast = useToast();

  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [buildingQuery, setBuildingQuery] = useState('');

  const existing = useMemo(() => locations.find((location) => location.id === id), [locations, id]);

  useEffect(() => {
    if (!existing) return;
    setValues({
      name: existing.name || '',
      code: existing.code || '',
      parkingCode: existing.parkingCode || '',
      category: existing.category || 'day',
      accessScope: existing.accessScope || 'students',
      location: existing.location || '',
      primaryBuildingCode: existing.primaryBuildingCode || '',
      servesBuildingCodes: existing.servesBuildingCodes || [],
      vehicleTypes: existing.vehicleTypes || [],
      rules: existing.rules || '',
      timings: existing.timings || '',
      authorisedUsers: existing.authorisedUsers || '',
      specialConditions: existing.specialConditions || '',
      latitude: existing.latitude != null ? String(existing.latitude) : '',
      longitude: existing.longitude != null ? String(existing.longitude) : '',
      coordinatesVerified: Boolean(existing.coordinatesVerified),
      isPublished: existing.isPublished !== false,
      sourcePage: existing.sourcePage || '',
      sourceNote: existing.sourceNote || '',
    });
  }, [existing]);

  const update = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const toggleVehicle = (type) => {
    setValues((current) => {
      const next = current.vehicleTypes.includes(type)
        ? current.vehicleTypes.filter((item) => item !== type)
        : [...current.vehicleTypes, type];
      return { ...current, vehicleTypes: next };
    });
    setErrors((current) => ({ ...current, vehicleTypes: undefined }));
  };

  const toggleBuilding = (code) => {
    setValues((current) => {
      const next = current.servesBuildingCodes.includes(code)
        ? current.servesBuildingCodes.filter((item) => item !== code)
        : [...current.servesBuildingCodes, code];
      return {
        ...current,
        servesBuildingCodes: next,
        primaryBuildingCode: current.primaryBuildingCode || code,
      };
    });
  };

  const groupedBuildings = useMemo(() => {
    const needle = buildingQuery.trim().toLowerCase();
    const filtered = buildings.filter((building) =>
      needle ? `${building.name} ${building.code}`.toLowerCase().includes(needle) : true,
    );
    return filtered.reduce((acc, building) => {
      const zone = ZONE_LABELS[building.zone] || 'Other';
      acc[zone] = acc[zone] || [];
      acc[zone].push(building);
      return acc;
    }, {});
  }, [buildings, buildingQuery]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validation = validateParkingForm(values);
    setErrors(validation.errors);
    if (!validation.valid) {
      const firstField = Object.keys(validation.errors)[0];
      document.getElementById(`parking-${firstField}`)?.focus?.();
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      if (isEdit) {
        await updateParkingLocation(id, values);
        toast.success('Parking area updated', 'Students see the change immediately.');
      } else {
        await createParkingLocation(values);
        toast.success('Parking area created', 'It is published and visible to students.');
      }
      reload();
      navigate(ROUTES.adminParking);
    } catch (error) {
      setFormError(error.message || 'The parking area could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  if (isEdit && loading) return <PageLoader label="Loading parking area…" />;

  if (isEdit && !loading && !existing) {
    return (
      <>
        <PageHeader title="Parking area not found" />
        <Alert tone="danger" title="That record no longer exists">
          It may have been deleted. Return to the parking list to check.
        </Alert>
        <Button to={ROUTES.adminParking} variant="outline" className="mt-4" icon={ArrowLeft}>
          Back to parking areas
        </Button>
      </>
    );
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Admin', to: ROUTES.admin },
          { label: 'Parking areas', to: ROUTES.adminParking },
          { label: isEdit ? 'Edit' : 'New' },
        ]}
        eyebrow={isEdit ? 'Edit record' : 'New record'}
        title={isEdit ? values.name || 'Edit parking area' : 'Add a parking area'}
        description="Only record what a campus source or the parking team can confirm. Leave a field blank rather than guessing."
        actions={
          <Button to={ROUTES.adminParking} variant="outline" icon={ArrowLeft}>
            Cancel
          </Button>
        }
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError ? <Alert tone="danger" title="Could not save">{formError}</Alert> : null}

        <Card>
          <CardHeader title="Identity" description="How the area appears in search results and cards." />
          <CardBody className="grid gap-4 pt-0 sm:grid-cols-2">
            <Input
              id="parking-name"
              label="Area name"
              value={values.name}
              onChange={update('name')}
              error={errors.name}
              placeholder="Day parking P-13 — Outside Western Gate"
              required
            />
            <Input
              id="parking-code"
              label="Parking code"
              value={values.code}
              onChange={update('code')}
              error={errors.code}
              placeholder="P-13"
              required
            />
            <Select
              id="parking-category"
              label="Category"
              value={values.category}
              onChange={update('category')}
              error={errors.category}
              required
            >
              {PARKING_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </Select>
            <Select
              id="parking-accessScope"
              label="Who may use it"
              value={values.accessScope}
              onChange={update('accessScope')}
              error={errors.accessScope}
              hint={ACCESS_SCOPES.find((scope) => scope.value === values.accessScope)?.description}
              required
            >
              {ACCESS_SCOPES.map((scope) => (
                <option key={scope.value} value={scope.value}>
                  {scope.label}
                </option>
              ))}
            </Select>
            <Input
              id="parking-location"
              label="Campus location description"
              value={values.location}
              onChange={update('location')}
              error={errors.location}
              placeholder="Outside Western Gate"
              className="sm:col-span-2"
              required
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Vehicles and buildings"
            description="Vehicle types decide which filter shows this area; buildings decide which block searches include it."
          />
          <CardBody className="space-y-5 pt-0">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink">Vehicle types</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {VEHICLE_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-surface-border px-3 py-2 text-sm text-ink-soft hover:bg-surface-sunken"
                  >
                    <input
                      type="checkbox"
                      checked={values.vehicleTypes.includes(option.value)}
                      onChange={() => toggleVehicle(option.value)}
                      className="h-4 w-4 rounded accent-navy-800"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
              {errors.vehicleTypes ? (
                <p className="mt-1.5 text-xs font-medium text-danger-600">{errors.vehicleTypes}</p>
              ) : null}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                id="parking-primaryBuildingCode"
                label="Primary building"
                value={values.primaryBuildingCode}
                onChange={(event) =>
                  setValues((current) => ({ ...current, primaryBuildingCode: event.target.value }))
                }
                hint="The building shown first on cards and details."
              >
                <option value="">No primary building</option>
                {buildings.map((building) => (
                  <option key={building.code} value={building.code}>
                    {building.name}
                  </option>
                ))}
              </Select>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink" htmlFor="building-filter">
                  Filter buildings
                </label>
                <input
                  id="building-filter"
                  type="search"
                  value={buildingQuery}
                  onChange={(event) => setBuildingQuery(event.target.value)}
                  placeholder="Find a block…"
                  className="block w-full rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-navy-300"
                />
                <p className="mt-1 text-xs text-ink-faint">
                  {values.servesBuildingCodes.length} building
                  {values.servesBuildingCodes.length === 1 ? '' : 's'} selected
                </p>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto rounded-xl border border-surface-border p-3">
              {Object.entries(groupedBuildings).map(([zone, zoneBuildings]) => (
                <div key={zone} className="mb-3 last:mb-0">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                    {zone} · {BUILDING_KIND_LABELS[zoneBuildings[0]?.kind] || ''}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {zoneBuildings.map((building) => (
                      <label
                        key={building.code}
                        className="flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 text-xs text-ink-soft hover:bg-surface-sunken"
                      >
                        <input
                          type="checkbox"
                          checked={values.servesBuildingCodes.includes(building.code)}
                          onChange={() => toggleBuilding(building.code)}
                          className="h-3.5 w-3.5 rounded accent-navy-800"
                        />
                        {building.name}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              {!Object.keys(groupedBuildings).length ? (
                <p className="py-3 text-center text-xs text-ink-muted">No buildings match that search.</p>
              ) : null}
            </div>

            <div className="flex items-center gap-2 text-xs text-ink-muted">
              Preview access label: <AccessBadge scope={values.accessScope} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Rules and timings"
            description="Copy the source wording where possible. Students rely on this before walking over."
          />
          <CardBody className="grid gap-4 pt-0">
            <Textarea
              id="parking-rules"
              label="Parking rules"
              value={values.rules}
              onChange={update('rules')}
              rows={3}
              placeholder="Who may park here, and under what conditions."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="parking-timings"
                label="Timings"
                value={values.timings}
                onChange={update('timings')}
                placeholder="e.g. 07:00–19:00, or 24 hours"
                hint="Leave blank if the source does not state a window."
              />
              <Input
                id="parking-authorisedUsers"
                label="Authorised users (source wording)"
                value={values.authorisedUsers}
                onChange={update('authorisedUsers')}
                placeholder="Day scholar students with academics in Blocks 15–38"
              />
            </div>
            <Input
              id="parking-specialConditions"
              label="Special conditions"
              value={values.specialConditions}
              onChange={update('specialConditions')}
              placeholder="Event-only parking, escort required…"
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Coordinates"
            description="Optional. Without verified coordinates the map pin stays a labelled placeholder."
          />
          <CardBody className="space-y-4 pt-0">
            <ParkingPinPicker
              latitude={values.latitude}
              longitude={values.longitude}
              onChange={(next) => setValues((current) => ({ ...current, ...next }))}
              label="Position"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="parking-latitude"
                label="Latitude"
                value={values.latitude}
                onChange={(event) =>
                  setValues((current) => ({ ...current, latitude: event.target.value }))
                }
                error={errors.latitude}
                placeholder="31.253000"
                inputMode="decimal"
              />
              <Input
                id="parking-longitude"
                label="Longitude"
                value={values.longitude}
                onChange={(event) =>
                  setValues((current) => ({ ...current, longitude: event.target.value }))
                }
                error={errors.longitude}
                placeholder="75.703000"
                inputMode="decimal"
              />
            </div>
            <Checkbox
              label="These coordinates are verified by the campus parking team"
              checked={values.coordinatesVerified}
              onChange={(event) =>
                setValues((current) => ({ ...current, coordinatesVerified: event.target.checked }))
              }
              hint="Enables walking directions and a solid map pin. Leave off for placeholders."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Source and visibility" />
          <CardBody className="grid gap-4 pt-0 sm:grid-cols-2">
            <Input
              id="parking-sourcePage"
              label="Source page"
              value={values.sourcePage}
              onChange={update('sourcePage')}
              placeholder="e.g. 162"
              hint="The printed page this record came from, when there is one."
            />
            <Input
              id="parking-sourceNote"
              label="Source note"
              value={values.sourceNote}
              onChange={update('sourceNote')}
              placeholder="Document or team that confirmed this record"
            />
            <Checkbox
              className="sm:col-span-2"
              label="Published — visible to students"
              checked={values.isPublished}
              onChange={(event) =>
                setValues((current) => ({ ...current, isPublished: event.target.checked }))
              }
              hint="Switch off to keep the record while hiding it from the student app."
            />
          </CardBody>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={saving} icon={Save} size="lg">
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create parking area'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => navigate(ROUTES.adminParking)}>
            Cancel
          </Button>
        </div>
      </form>
    </>
  );
}
