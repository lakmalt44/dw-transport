/**
 * Environment Loader & Database Configuration Validator
 * Gully Bowser & Wastewater Management System
 *
 * Strictly forbids printing secret values or falling back silently when
 * DW_STORAGE_MODE=supabase is explicitly requested.
 * Supports modern Supabase opaque keys (sb_publishable_..., sb_secret_...)
 * as well as legacy JWT keys (eyJ...).
 */

const fs = require('fs');
const path = require('path');

class ConfigurationError extends Error {
  constructor(message, missingKeys = [], code = 'CONFIGURATION_ERROR') {
    super(message);
    this.name = 'ConfigurationError';
    this.code = code;
    this.statusCode = code === 'SECURITY_VIOLATION' ? 403 : 503;
    this.missingKeys = missingKeys;
  }
}

/**
 * Loads .env and .env.local from workspace root if present without overwriting
 * variables already set in process.env. Never logs secret values.
 */
function loadEnvFiles(startDir = process.cwd()) {
  const candidates = [];
  let dir = path.resolve(startDir);
  for (let i = 0; i < 4; i++) {
    candidates.push(path.join(dir, '.env'));
    candidates.push(path.join(dir, '.env.local'));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  for (const filePath of candidates) {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

function getKeyFormat(value) {
  if (!value) return 'empty';
  const trimmed = String(value).trim();
  if (trimmed.startsWith('sb_publishable_')) return 'publishable';
  if (trimmed.startsWith('sb_secret_')) return 'secret';
  if (trimmed.startsWith('eyJ') && trimmed.split('.').length === 3) return 'legacy_jwt';
  return 'opaque_or_custom';
}

function isPlaceholderValue(value) {
  if (!value) return true;
  const trimmed = String(value).trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower.includes('example_anon_key') ||
    lower.includes('example_service_role_key') ||
    lower.includes('your-project-ref') ||
    lower.includes('<your-') ||
    lower.startsWith('your_') ||
    lower.startsWith('replace_with_') ||
    lower.startsWith('sb_publishable_your_') ||
    lower.startsWith('sb_publishable_<') ||
    lower.startsWith('sb_secret_your_') ||
    lower.startsWith('sb_secret_<')
  );
}

function getDatabaseConfig(env = process.env) {
  const rawMode = (env.DW_STORAGE_MODE || 'memory').trim().toLowerCase();
  if (rawMode !== 'memory' && rawMode !== 'supabase') {
    throw new ConfigurationError(
      `Invalid DW_STORAGE_MODE "${rawMode}". Expected "memory" or "supabase".`,
      ['DW_STORAGE_MODE']
    );
  }

  const supabaseUrl = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const supabaseAnonKey = (
    env.SUPABASE_ANON_KEY ||
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();
  const supabaseServiceRoleKey = (
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();
  const tenantId = (env.DW_TENANT_ID || '').trim();

  return {
    storageMode: rawMode,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    tenantId
  };
}

function validateSupabaseConfig(config = getDatabaseConfig(), options = {}) {
  const { requireServiceRole = false } = options;
  const missing = [];

  if (isPlaceholderValue(config.supabaseUrl)) {
    missing.push('SUPABASE_URL');
  } else {
    try {
      const parsed = new URL(config.supabaseUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Invalid protocol');
      }
    } catch {
      throw new ConfigurationError(
        'Invalid SUPABASE_URL format. Expected a valid http:// or https:// URL.',
        ['SUPABASE_URL']
      );
    }
  }

  if (isPlaceholderValue(config.supabaseAnonKey)) {
    missing.push('SUPABASE_ANON_KEY');
  } else if (config.supabaseAnonKey.startsWith('sb_secret_')) {
    throw new ConfigurationError(
      'SECURITY_VIOLATION: A secret key (sb_secret_...) must NEVER be assigned to SUPABASE_ANON_KEY / SUPABASE_PUBLISHABLE_KEY / NEXT_PUBLIC_*. Place sb_publishable_... there instead.',
      ['SUPABASE_ANON_KEY'],
      'SECURITY_VIOLATION'
    );
  }

  if (requireServiceRole && isPlaceholderValue(config.supabaseServiceRoleKey)) {
    missing.push('SUPABASE_SERVICE_ROLE_KEY');
  } else if (config.supabaseServiceRoleKey && config.supabaseServiceRoleKey.startsWith('sb_publishable_')) {
    throw new ConfigurationError(
      'Invalid SUPABASE_SERVICE_ROLE_KEY: A publishable key (sb_publishable_...) cannot be used as the trusted server secret key.',
      ['SUPABASE_SERVICE_ROLE_KEY']
    );
  }

  if (missing.length > 0) {
    throw new ConfigurationError(
      `Supabase configuration incomplete for DW_STORAGE_MODE=supabase. Missing or placeholder environment variable(s): ${missing.join(', ')}. Configure .env before starting in supabase mode.`,
      missing
    );
  }

  return true;
}

module.exports = {
  ConfigurationError,
  loadEnvFiles,
  getDatabaseConfig,
  validateSupabaseConfig,
  isPlaceholderValue,
  getKeyFormat
};
