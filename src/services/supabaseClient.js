import { createClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from '../lib/config';

/**
 * Single Supabase client for the whole app.
 *
 * The publishable key (sb_publishable_…) is safe to ship to a browser because
 * Row Level Security decides what a signed-in user may read or write. A
 * service_role key must never appear here.
 */
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'parkease-auth',
      },
      // No custom global headers: a browser cross-origin call must pass a CORS
      // preflight, and every extra header has to be allow-listed by the target.
      // `x-application-name` was rejected by the Edge Function's preflight, which
      // stopped the Google Sheets call before it was ever sent. The SDK's own
      // headers (apikey, authorization, content-type, x-client-info) are allowed.
    })
  : null;

export { isSupabaseConfigured };
