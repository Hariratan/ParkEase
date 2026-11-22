import { Component } from 'react';
import { TriangleAlert } from 'lucide-react';

/**
 * Catches render errors so a broken screen never leaves the student with a
 * blank white page. The detail is logged for the browser console only.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    // No error reporting service is configured. Keep the diagnostic minimal and
    // development-only so production consoles never carry payloads or stack data.
    if (import.meta.env.DEV) {
      console.error('[ParkEase] render error', error?.name || 'Error');
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-sunken px-4">
        <div className="w-full max-w-md rounded-2xl border border-surface-border bg-white p-6 text-center shadow-card">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger-600">
            <TriangleAlert className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-lg font-bold text-ink">Something broke on this screen</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            The page could not finish loading. Reloading usually fixes it. If it keeps happening,
            send feedback with what you were doing.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
            >
              Reload the app
            </button>
            <a
              href="/app/feedback"
              className="rounded-xl border border-surface-border px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-sunken"
            >
              Send feedback
            </a>
          </div>
        </div>
      </div>
    );
  }
}
