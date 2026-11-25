import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { isSafeAnchorHash } from '../../lib/authLinks';

/**
 * Resets scroll position on navigation (keeps hash links working).
 *
 * Supabase sends the student back with `#access_token=…&refresh_token=…`.
 * That is not a valid CSS selector, and `document.querySelector()` throws on
 * it — during the first render commit, which unmounts the whole app and leaves
 * a blank page until a manual refresh. So the hash is checked before it is used,
 * and the lookup is wrapped as a second line of defence.
 */
export default function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (isSafeAnchorHash(hash)) {
      try {
        const target = document.querySelector(hash);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      } catch {
        // A hash that passes the pattern but is still not a usable selector:
        // fall through to the top of the page rather than breaking the render.
      }
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [pathname, hash]);

  return null;
}
