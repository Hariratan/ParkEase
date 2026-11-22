import { useCallback, useEffect, useMemo, useState } from 'react';
import { listBuildings, listParkingLocations } from '../services/parkingService';

/**
 * Loads the parking catalogue once per screen and exposes lookups by building
 * code. Handles loading, retry and friendly error text for every consumer.
 */
export function useParkingData({ includeUnpublished = false } = {}) {
  const [locations, setLocations] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([listParkingLocations({ includeUnpublished }), listBuildings()])
      .then(([parking, buildingList]) => {
        if (!active) return;
        setLocations(parking);
        setBuildings(buildingList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Parking data could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [includeUnpublished, reloadToken]);

  const buildingsByCode = useMemo(
    () =>
      buildings.reduce((acc, building) => {
        acc[building.code] = building;
        return acc;
      }, {}),
    [buildings],
  );

  const locationsById = useMemo(
    () =>
      locations.reduce((acc, location) => {
        acc[location.id] = location;
        return acc;
      }, {}),
    [locations],
  );

  return { locations, buildings, buildingsByCode, locationsById, loading, error, reload };
}
