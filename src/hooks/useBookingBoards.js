import { useCallback, useEffect, useRef, useState } from 'react';
import { getBookingBoard } from '../services/bookingService';

export const BOOKING_POLL_MS = 20_000;

/**
 * Loads the slot board for both vehicle types of one area, and keeps it fresh
 * with a controlled poll (paused while the tab is hidden). Availability is
 * always re-read from the database — never derived from local state.
 */
export function useBookingBoards(locationId) {
  const [boards, setBoards] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const activeRef = useRef(true);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!locationId) return;
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const [four, two] = await Promise.all([
          getBookingBoard(locationId, 'four-wheeler'),
          getBookingBoard(locationId, 'two-wheeler'),
        ]);
        if (!activeRef.current) return;
        setBoards({ 'four-wheeler': four, 'two-wheeler': two });
        setError(null);
      } catch (err) {
        if (!activeRef.current) return;
        if (!silent) setError(err);
      } finally {
        if (!activeRef.current) return;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [locationId],
  );

  useEffect(() => {
    activeRef.current = true;
    load();

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load({ silent: true });
    }, BOOKING_POLL_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible') load({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      activeRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  return { boards, loading, error, refreshing, reload: load };
}

/** Ticks once a second while `active` so countdowns stay live. */
export function useTicker(active = true, intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [active, intervalMs]);

  return now;
}
