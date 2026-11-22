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
      global: {
        headers: { 'x-application-name': 'parkease-p07' },
      },
    })
  : null;

export { isSupabaseConfigured };
