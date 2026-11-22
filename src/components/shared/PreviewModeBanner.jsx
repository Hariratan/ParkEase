import { useState } from 'react';
import { FlaskConical, X } from 'lucide-react';
import { DEMO_ACCOUNTS } from '../../lib/config';
import { useAuth } from '../../context/AuthContext';

/**
 * Clearly labels the preview data mode. It disappears as soon as
 * VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are configured.
 */
export default function PreviewModeBanner() {
  const { isPreview } = useAuth();
  const [open, setOpen] = useState(true);

  if (!isPreview || !open) return null;

  return (
    <div className="border-b border-mustard-200 bg-mustard-50">
      <div className="mx-auto flex max-w-content items-start gap-3 px-4 py-2.5 sm:px-6">
        <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-mustard-700" aria-hidden="true" />
        <p className="flex-1 text-xs leading-relaxed text-mustard-900 sm:text-[13px]">
          <span className="font-semibold">Preview mode — no database connected.</span>{' '}
          <span className="hidden sm:inline">The app is showing the brochure dataset stored in your browser. </span>
          Sign in with{' '}
          <span className="font-mono font-semibold">{DEMO_ACCOUNTS.student.email}</span> /{' '}
          <span className="font-mono font-semibold">{DEMO_ACCOUNTS.student.password}</span> or, as
          administrator,{' '}
          <span className="font-mono font-semibold">{DEMO_ACCOUNTS.admin.email}</span>.
          <span className="hidden sm:inline">
            {' '}Add your Supabase URL and publishable key to <span className="font-mono">.env</span> to
            use the real database, accounts and Row Level Security.
          </span>
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded p-1 text-mustard-700 transition hover:bg-mustard-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mustard-500"
          aria-label="Dismiss preview notice"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
