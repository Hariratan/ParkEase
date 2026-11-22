import { useCallback, useEffect, useState } from 'react';
import { readJSON, writeJSON } from '../lib/storage';

const KEY = 'recent-views-v1';
const MAX = 6;

/**
 * "Recently viewed parking areas" for the dashboard. Stores only parking ids
 * and timestamps in the browser — no personal data leaves the device.
 */
export function useRecentViews() {
  const [entries, setEntries] = useState(() => readJSON(KEY, []));

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key && event.key.endsWith(KEY)) setEntries(readJSON(KEY, []));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const record = useCallback((id) => {
    if (!id) return;
    const current = readJSON(KEY, []);
    const next = [
      { id, viewedAt: new Date().toISOString() },
      ...current.filter((entry) => entry.id !== id),
    ].slice(0, MAX);
    writeJSON(KEY, next);
    setEntries(next);
  }, []);

  const clear = useCallback(() => {
    writeJSON(KEY, []);
    setEntries([]);
  }, []);

  return { entries, record, clear };
}
