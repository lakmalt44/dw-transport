/**
 * Supabase Client Factory with Strict Security Guardrails
 * Gully Bowser & Wastewater Management System
 *
 * Compatible with @supabase/supabase-js v2 and both modern Supabase opaque keys
 * (sb_publishable_..., sb_secret_...) as well as legacy JWT keys (eyJ...).
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseClientConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  serviceRoleKey?: string;
}

/**
 * Creates a browser or client-side Supabase client using publishable/anon key.
 * Strictly forbids secret / service-role key usage in client bundles.
 */
export function createBrowserClient(supabaseUrl: string, supabaseAnonKey: string): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase URL and Publishable/Anon Key are required to initialize browser client.');
  }
  if (supabaseAnonKey.trim().startsWith('sb_secret_')) {
    throw new Error('FATAL SECURITY VIOLATION: Secret key (sb_secret_...) cannot be used in browser clients!');
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
}

/**
 * Creates a per-request user-scoped Supabase client using an authenticated user's JWT.
 * Enforces all PostgreSQL RLS policies for that user on every query and mutation.
 */
export function createUserClient(
  supabaseUrl: string,
  supabaseAnonKey: string,
  accessToken: string
): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey || !accessToken) {
    throw new Error('Supabase URL, Publishable/Anon Key, and Access Token are required to initialize user client.');
  }
  if (supabaseAnonKey.trim().startsWith('sb_secret_')) {
    throw new Error('FATAL SECURITY VIOLATION: Secret key (sb_secret_...) cannot be passed as public client key.');
  }
  if (accessToken.startsWith('sb_publishable_') || accessToken.startsWith('sb_secret_')) {
    throw new Error('SECURITY_VIOLATION: Opaque API key cannot be used as an authenticated user JWT accessToken.');
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}

/**
 * Creates a mobile client configuration for React Native / Expo.
 * Accepts a custom storage adapter (e.g. Expo SecureStore).
 */
export function createMobileClient(
  supabaseUrl: string,
  supabaseAnonKey: string,
  storageAdapter?: unknown
): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase URL and Publishable/Anon Key are required to initialize mobile client.');
  }
  if (supabaseAnonKey.trim().startsWith('sb_secret_')) {
    throw new Error('FATAL SECURITY VIOLATION: Secret key (sb_secret_...) cannot be embedded in mobile apps!');
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: storageAdapter as any,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false
    }
  });
}

/**
 * Creates a server-side administrative Supabase client using Secret / Service Role key.
 * MUST ONLY be called in secure server environments (Node.js API, Next.js Server Actions).
 */
export function createAdminClient(supabaseUrl: string, serviceRoleKey: string): SupabaseClient {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase URL and Secret / Service Role Key are required for admin client.');
  }

  // Guard against browser execution
  if (typeof window !== 'undefined') {
    throw new Error('FATAL SECURITY VIOLATION: Admin client with Secret / Service Role Key cannot run in a browser!');
  }
  if (serviceRoleKey.trim().startsWith('sb_publishable_')) {
    throw new Error('Invalid admin key: Publishable key (sb_publishable_...) cannot initialize admin client.');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}
