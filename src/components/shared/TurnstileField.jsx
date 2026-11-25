// src/components/shared/TurnstileField.jsx
import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

/**
 * Cloudflare Turnstile, opt-in.
 *
 * Set VITE_TURNSTILE_SITE_KEY to the widget's public site key and enable
 * CAPTCHA in Supabase (Authentication → Attack Protection) with the matching
 * secret key. When the variable is absent this component renders nothing and
 * the auth calls behave exactly as before, so an existing deployment is never
 * changed by the upgrade.
 *
 * The token is verified by Supabase, never here: this component only renders the
 * challenge and hands the token to the form.
 */
const SITE_KEY = String(import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();
const SCRIPT_ID = 'cf-turnstile-script';
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const isTurnstileEnabled = Boolean(SITE_KEY);

export default function TurnstileField({ onToken, action = 'signup', className }) {
  const containerRef = useRef(null);
  const widgetId = useRef(null);
  const callback = useRef(onToken);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    callback.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!isTurnstileEnabled || !containerRef.current) return undefined;

    let cancelled = false;

    const render = () => {
      if (cancelled || !window.turnstile || !containerRef.current) return;
      try {
        widgetId.current = window.turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          action,
          theme: 'light',
          callback: (token) => callback.current?.(token),
          'expired-callback': () => callback.current?.(''),
          'error-callback': () => {
            callback.current?.('');
            setFailed(true);
          },
        });
      } catch {
        setFailed(true);
      }
    };

    if (window.turnstile) {
      render();
    } else {
      let script = document.getElementById(SCRIPT_ID);
      if (!script) {
        script = document.createElement('script');
        script.id = SCRIPT_ID;
        script.src = SCRIPT_URL;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', render, { once: true });
    }

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          // Widget already gone: nothing to clean up.
        }
        widgetId.current = null;
      }
    };
  }, [action]);

  if (!isTurnstileEnabled) return null;

  return (
    <div className={className}>
      <div ref={containerRef} className="min-h-[65px]" />
      {failed ? (
        <p className="mt-1 flex items-start gap-1.5 text-xs font-medium text-danger-600">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          The verification challenge could not load. Allow challenges.cloudflare.com and reload the page.
        </p>
      ) : (
        <p className="mt-1 text-xs text-ink-faint">
          Protected by Cloudflare Turnstile. No account detail is sent to the challenge.
        </p>
      )}
    </div>
  );
}
