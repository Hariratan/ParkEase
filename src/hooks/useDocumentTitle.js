import { useEffect, useState } from 'react';

/** Sets the browser tab title for the current page. */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ParkEase` : 'ParkEase — Where Did I Park?';
  }, [title]);
}

/** Debounces a quickly-changing value (search boxes, filters). */
export function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
