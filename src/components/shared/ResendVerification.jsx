// src/components/shared/ResendVerification.jsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Button from '../ui/Button';
import { useToast } from '../../context/ToastContext';
import { resendVerificationEmail } from '../../services/authService';

/**
 * "Send the verification email again" with a visible cooldown.
 *
 * The database owns the real cooldown (consume_verification_resend); this button
 * only mirrors it so the person sees why nothing happens for two minutes. It is
 * used on the sign-in screen (unconfirmed account) and on the sign-up screen
 * ("check your inbox").
 */
export default function ResendVerification({ email, className }) {
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const timer = useRef(null);

  const startCooldown = useCallback((seconds) => {
    const safe = Math.max(1, Math.round(Number(seconds) || 120));
    setRemaining(safe);
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      setRemaining((current) => {
        if (current <= 1) {
          window.clearInterval(timer.current);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => () => window.clearInterval(timer.current), []);

  const handleClick = async () => {
    if (sending || remaining > 0) return;
    setSending(true);
    try {
      const result = await resendVerificationEmail(email);
      if (result?.preview) {
        toast.info('Preview mode', 'No email is sent until Supabase is connected.');
        return;
      }
      startCooldown(result?.retryAfterSeconds ?? 120);
      toast.success(
        'Verification email sent',
        'Open the newest message in your inbox. Check the spam folder if it does not arrive.',
      );
    } catch (err) {
      toast.error('Could not send the verification email', err.message);
      if (err?.code === 'rate_limit') startCooldown(120);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={className}>
      <Button
        type="button"
        variant="outline"
        onClick={handleClick}
        loading={sending}
        disabled={sending || remaining > 0}
        icon={RefreshCw}
        className="w-full"
      >
        {remaining > 0
          ? `Resend available in ${remaining}s`
          : sending
            ? 'Sending…'
            : 'Resend verification email'}
      </Button>
      <p className="mt-2 text-center text-xs leading-relaxed text-ink-faint">
        One message every two minutes, and never more than five an hour for the same address.
      </p>
    </div>
  );
}
