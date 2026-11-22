import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, TriangleAlert, X, XCircle } from 'lucide-react';
import { classNames } from '../lib/format';

const ToastContext = createContext(null);

const TONE_STYLES = {
  success: {
    icon: CheckCircle2,
    ring: 'ring-success-100',
    iconColor: 'text-success-600',
  },
  error: {
    icon: XCircle,
    ring: 'ring-danger-100',
    iconColor: 'text-danger-600',
  },
  warning: {
    icon: TriangleAlert,
    ring: 'ring-warning-100',
    iconColor: 'text-warning-600',
  },
  info: {
    icon: Info,
    ring: 'ring-navy-100',
    iconColor: 'text-navy-600',
  },
};

let counter = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const addToast = useCallback(
    ({ title, description = '', tone = 'info', duration = 5000 }) => {
      counter += 1;
      const id = `toast-${counter}`;
      setToasts((current) => [...current.slice(-3), { id, title, description, tone }]);
      const timer = window.setTimeout(() => dismiss(id), duration);
      timers.current.set(id, timer);
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((timer) => window.clearTimeout(timer));
      map.clear();
    };
  }, []);

  const value = useMemo(
    () => ({
      addToast,
      dismissToast: dismiss,
      success: (title, description) => addToast({ title, description, tone: 'success' }),
      error: (title, description) => addToast({ title, description, tone: 'error', duration: 7000 }),
      info: (title, description) => addToast({ title, description, tone: 'info' }),
      warning: (title, description) => addToast({ title, description, tone: 'warning' }),
    }),
    [addToast, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-20 z-[1200] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:right-6 sm:left-auto sm:items-end"
        role="region"
        aria-label="Notifications"
      >
        {toasts.map((toast) => {
          const tone = TONE_STYLES[toast.tone] || TONE_STYLES.info;
          const Icon = tone.icon;
          return (
            <div
              key={toast.id}
              role="status"
              className={classNames(
                'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-white p-4 shadow-lift ring-1 animate-fade-up',
                tone.ring,
              )}
            >
              <Icon className={classNames('mt-0.5 h-5 w-5 shrink-0', tone.iconColor)} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{toast.title}</p>
                {toast.description ? (
                  <p className="mt-0.5 text-sm leading-snug text-ink-muted">{toast.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="rounded-md p-1 text-ink-faint transition hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside a ToastProvider');
  return context;
}
