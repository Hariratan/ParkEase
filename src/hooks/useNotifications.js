import { useCallback, useEffect, useRef, useState } from 'react';
import { listNotifications, markNotificationsRead } from '../services/bookingService';

/**
 * Small notification feed for the header bell and the notifications page.
 * Polls slowly and only while the tab is visible and the user is signed in.
 */
export function useNotifications({ enabled = true, pollMs = 90_000 } = {}) {
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState(null);
  const activeRef = useRef(true);

  const refresh = useCallback(
    async ({ silent = false } = {}) => {
      if (!enabled) return;
      if (!silent) setLoading(true);
      try {
        const payload = await listNotifications(20);
        if (!activeRef.current) return;
        setNotifications(payload?.notifications || []);
        setUnread(payload?.unread || 0);
        setError(null);
      } catch (err) {
        if (!activeRef.current) return;
        if (!silent) setError(err);
      } finally {
        if (activeRef.current) setLoading(false);
      }
    },
    [enabled],
  );

  const markAllRead = useCallback(async () => {
    if (!enabled) return;
    setUnread(0);
    setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
    try {
      await markNotificationsRead(null);
    } catch {
      // The next poll corrects the state.
    }
  }, [enabled]);

  useEffect(() => {
    activeRef.current = true;
    if (!enabled) {
      setLoading(false);
      return undefined;
    }

    refresh();

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh({ silent: true });
    }, pollMs);

    return () => {
      activeRef.current = false;
      window.clearInterval(timer);
    };
  }, [enabled, pollMs, refresh]);

  return { notifications, unread, loading, error, refresh, markAllRead };
}
