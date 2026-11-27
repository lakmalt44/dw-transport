/**
 * Runtime Supabase Client Factory (CommonJS)
 * Gully Bowser & Wastewater Management System
 *
 * Uses @supabase/supabase-js when installed, or falls back to the built-in
 * zero-dependency PostgREST + GoTrue client in packages/database/src/supabase-http-client.js.
 * Supports modern Supabase keys (sb_publishable_..., sb_secret_...) and legacy JWT keys.
 */

const { SupabaseRestClient, isOpaqueSupabaseKey } = require('./supabase-http-client');
const { validateSupabaseConfig, getDatabaseConfig } = require('./env');

function loadOfficialSdk() {
  try {
    return require('@supabase/supabase-js');
  } catch {
    return null;
  }
}

function createSdkOrRestClient(supabaseUrl, apiKey, options = {}) {
  const sdk = loadOfficialSdk();
  if (sdk && typeof sdk.createClient === 'function') {
    return sdk.createClient(supabaseUrl, apiKey, options);
  }
  return new SupabaseRestClient(supabaseUrl, apiKey, options);
}

function createBrowserClient(supabaseUrl, supabasePublicKey) {
  if (!supabaseUrl || !supabasePublicKey) {
    throw new Error('Supabase URL and Publishable/Anon Key are required to initialize browser client.');
  }
  if (String(supabasePublicKey).trim().startsWith('sb_secret_')) {
    throw new Error('FATAL SECURITY VIOLATION: Secret key (sb_secret_...) cannot run in a browser or public client!');
  }
  const client = createSdkOrRestClient(supabaseUrl, supabasePublicKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
  Object.defineProperty(client, '_dwClientMode', { value: 'browser_anon', enumerable: false });
  return client;
}

function createUserClient(supabaseUrl, supabasePublicKey, accessToken) {
  if (!supabaseUrl || !supabasePublicKey || !accessToken) {
    throw new Error('Supabase URL, Publishable/Anon Key, and user Access Token are required to initialize user-scoped client.');
  }
  if (String(supabasePublicKey).trim().startsWith('sb_secret_')) {
    throw new Error('FATAL SECURITY VIOLATION: Secret key (sb_secret_...) cannot be passed as public client key.');
  }
  if (isOpaqueSupabaseKey(accessToken)) {
    throw new Error('SECURITY_VIOLATION: Opaque API key cannot substitute for an authenticated user JWT accessToken.');
  }
  return createSdkOrRestClient(supabaseUrl, supabasePublicKey, {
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

function createAdminClient(supabaseUrl, secretOrServiceRoleKey) {
  if (!supabaseUrl || !secretOrServiceRoleKey) {
    throw new Error('Supabase URL and Secret / Service Role Key are required for admin client.');
  }
  if (typeof window !== 'undefined') {
    throw new Error('FATAL SECURITY VIOLATION: Admin client with Secret / Service Role Key cannot run in a browser!');
  }
  if (String(secretOrServiceRoleKey).trim().startsWith('sb_publishable_')) {
    throw new Error('Invalid admin key: Publishable key (sb_publishable_...) cannot initialize admin client.');
  }
  return createSdkOrRestClient(supabaseUrl, secretOrServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}

async function testSupabaseConnection(client) {
  const targetClient = client || (() => {
    const cfg = getDatabaseConfig();
    validateSupabaseConfig(cfg, { requireServiceRole: false });
    const key = cfg.supabaseServiceRoleKey || cfg.supabaseAnonKey;
    return cfg.supabaseServiceRoleKey
      ? createAdminClient(cfg.supabaseUrl, key)
      : createBrowserClient(cfg.supabaseUrl, key);
  })();

  const { error, status } = await targetClient
    .from('tenants')
    .select('id')
    .limit(1);

  if (error) {
    const isAnonClient = targetClient && targetClient._dwClientMode === 'browser_anon';
    if (isAnonClient && error.code === '42501') {
      return {
        ok: true,
        status: status || error.status || 401,
        code: 'RLS_OR_ANON_RESTRICTED',
        message: 'Connected to Supabase PostgREST endpoint with valid publishable/anon key (anonymous table read denied by PostgreSQL RLS/grants, as expected).'
      };
    }
    return {
      ok: false,
      status: status || error.status || 500,
      code: error.code || 'CONNECTION_FAILED',
      message: error.message || 'Failed to query Supabase database.'
    };
  }

  return {
    ok: true,
    status: status || 200,
    message: 'Connected to Supabase PostgREST endpoint.'
  };
}

module.exports = {
  createBrowserClient,
  createUserClient,
  createAdminClient,
  testSupabaseConnection
};
