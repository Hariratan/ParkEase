import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import AuthShell from '../components/shared/AuthShell';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabaseClient';
import { isSupabaseConfigured } from '../lib/config';
import {
  describeAuthLinkError,
  hasAuthParams,
  readAuthLink,
} from '../lib/authLinks';
import { ROUTES } from '../lib/constants';

/** Types supabase.auth.verifyOtp() accepts, for a custom email template. */
const OTP_TYPES = new Set(['signup', 'invite', 'recovery', 'email_change', 'email']);

/** How long to wait for the session the Supabase client is still restoring. */
const WAIT_MS = 9000;

/**
 * The page Supabase returns to after "Confirm email address".
 *
 * It owns the whole hand-off: read the URL, finish the exchange if the link
 * needs it, wait for the session, load the profile, then send the student to the
 * right dashboard exactly once. Every branch renders something — the blank page
 * this replaces came from a crash in ScrollToTop on the `#access_token` hash,
 * not from a missing session.
 */
export default function AuthCallbackPage() {
  useDocumentTitle('Confirming your email');
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  const [state, setState] = useState('working');
  const [problem, setProblem] = useState(null);
  const finished = useRef(false);

  // Captured once, before the Supabase client (which also reads this URL)
  // finishes restoring the session.
  const link = useMemo(
    () =>
      readAuthLink({
        hash: typeof window === 'undefined' ? '' : window.location.hash,
        search: typeof window === 'undefined' ? '' : window.location.search,
      }),
    [],
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setState('error');
      setProblem({
        title: 'This page needs the ParkEase database',
        message: 'Email confirmation only happens when Supabase is connected. Sign in to continue.',
      });
      return undefined;
    }

    let cancelled = false;
    let redirectTimer;

    const succeed = (profile) => {
      if (cancelled || finished.current) return;
      finished.current = true;
      setState('success');
      const target =
        link.type === 'recovery'
          ? ROUTES.resetPassword
          : profile?.role === 'admin'
            ? ROUTES.admin
            : ROUTES.dashboard;
      // Let the confirmation be visible for a beat, then move on. replace:true
      // keeps the token URL out of the history so Back cannot re-trigger it.
      redirectTimer = window.setTimeout(() => navigate(target, { replace: true }), 650);
    };

    const fail = (title, message) => {
      if (cancelled || finished.current) return;
      finished.current = true;
      setProblem({ title, message });
      setState('error');
    };

    /**
     * Wait for the session: the client restores `#access_token` asynchronously
     * on load, and the profile row is read after that. Polling covers both
     * without a race, and every wait has a ceiling.
     */
    const waitForProfile = async (budgetMs) => {
      const started = Date.now();
      let delay = 200;

      while (!cancelled && Date.now() - started < budgetMs) {
        const profile = await refreshProfile();
        if (profile) return profile;
        await new Promise((resolve) => window.setTimeout(resolve, delay));
        delay = Math.min(Math.round(delay * 1.6), 1200);
      }

      return null;
    };

    (async () => {
      try {
        // A customised email template can hand us a token hash instead of a
        // session. Finish that exchange explicitly; nothing else can.
        if (link.tokenHash) {
          const type = OTP_TYPES.has(link.type) ? link.type : 'signup';
          const { error: otpError } = await supabase.auth.verifyOtp({
            token_hash: link.tokenHash,
            type,
          });
          if (otpError) {
            fail(
              'That verification link is invalid or has expired',
              'Verification links work once and expire. Sign in to receive a fresh one.',
            );
            return;
          }
        } else if (link.code) {
          const { error: codeError } = await supabase.auth.exchangeCodeForSession(link.code);
          if (codeError) {
            fail(
              'That verification link is invalid or has expired',
              'Verification links work once and expire. Sign in to receive a fresh one.',
            );
            return;
          }
        }

        const linkProblem = describeAuthLinkError(link);

        if (linkProblem) {
          // The link may be a second click while the first one already signed
          // this browser in. A real session wins over the error parameters.
          const existing = await refreshProfile();
          if (existing) {
            succeed(existing);
            return;
          }
          fail(linkProblem.title, linkProblem.message);
          return;
        }

        const profile = await waitForProfile(WAIT_MS);
        if (profile) {
          succeed(profile);
          return;
        }

        if (!hasAuthParams(link)) {
          fail(
            'There is nothing to confirm here',
            'Open the confirmation link from your email. If you have already confirmed your address, sign in as usual.',
          );
          return;
        }

        fail(
          'We could not finish confirming your email',
          'The link may have expired, or it was opened in a different browser from the one you signed up in. Sign in once — if the address is still unconfirmed, the sign-in screen sends a fresh link.',
        );
      } catch {
        fail(
          'We could not finish confirming your email',
          'Something interrupted the confirmation. Sign in and try again; nothing was lost.',
        );
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(redirectTimer);
    };
  }, [link, navigate, refreshProfile]);

  const title =
    state === 'success' ? 'Email confirmed' : state === 'error' ? 'That link did not work' : 'Confirming your email';

  return (
    <AuthShell
      title={title}
      subtitle={
        state === 'success'
          ? 'Your account is verified and you are signed in.'
          : state === 'error'
            ? 'Nothing is wrong with your account — the link just could not be used.'
            : 'One moment while we verify the link and sign you in.'
      }
    >
      {state === 'working' ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-surface-border bg-white px-6 py-10 text-center shadow-card">
          <Loader2 className="h-8 w-8 animate-spin text-navy-700" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-ink">Verifying your link…</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              This usually takes a second. Do not close this tab.
            </p>
          </div>
        </div>
      ) : null}

      {state === 'success' ? (
        <div className="space-y-4">
          <Alert tone="success" title="Your email address is confirmed">
            You are signed in. Taking you to your dashboard now — no refresh needed.
          </Alert>
          <div className="flex items-center gap-2 text-sm text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Redirecting…
          </div>
        </div>
      ) : null}

      {state === 'error' ? (
        <div className="space-y-4">
          <Alert tone="danger" title={problem?.title || 'The link could not be used'}>
            {problem?.message}
          </Alert>

          <div className="flex flex-wrap gap-2">
            <Button to={ROUTES.login} variant="primary" icon={MailCheck}>
              Go to sign in
            </Button>
            <Button to={ROUTES.home} variant="outline">
              Back to overview
            </Button>
          </div>

          <p className="text-xs leading-relaxed text-ink-faint">
            On the sign-in screen, an unconfirmed account shows a “Resend verification email” button.
            If you already confirmed this address, signing in is all you need.
          </p>
        </div>
      ) : null}

      {state === 'success' ? (
        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-ink-faint">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          You can close this tab once the dashboard opens.
        </p>
      ) : null}
    </AuthShell>
  );
}
