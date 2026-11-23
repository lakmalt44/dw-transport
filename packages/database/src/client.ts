/**
 * Supabase Client Factory with Strict Security Guardrails
 * Gully Bowser & Wastewater Management System
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseClientConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  serviceRoleKey?: string;
}

/**
 * Creates a browser or client-side Supabase client using anon key.
 * Strictly forbids service-role key usage in client bundles.
 */
export function createBrowserClient(supabaseUrl: string, supabaseAnonKey: string): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase URL and Anon Key are required to initialize browser client.');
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
 * Creates a mobile client configuration for React Native / Expo.
 * Accepts a custom storage adapter (e.g. Expo SecureStore).
 */
export function createMobileClient(
  supabaseUrl: string,
  supabaseAnonKey: string,
  storageAdapter?: unknown
): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase URL and Anon Key are required to initialize mobile client.');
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
 * Creates a server-side administrative Supabase client using Service Role key.
 * MUST ONLY be called in secure server environments (Node.js API, Next.js Server Actions).
 */
export function createAdminClient(supabaseUrl: string, serviceRoleKey: string): SupabaseClient {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase URL and Service Role Key are required for admin client.');
  }

  // Guard against browser execution
  if (typeof window !== 'undefined') {
    throw new Error('FATAL SECURITY VIOLATION: Admin client with Service Role Key cannot run in a browser!');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}
