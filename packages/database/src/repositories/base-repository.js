/**
 * Base Repository Helpers, Error Mapping, and Tenant Validation
 * Gully Bowser & Wastewater Management System
 */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class RepositoryError extends Error {
  constructor(message, code = 'DATABASE_ERROR', statusCode = 500, details = null) {
    super(message);
    this.name = 'RepositoryError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

function isValidUuid(val) {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

function requireTenantId(tenantId) {
  if (!tenantId || !isValidUuid(tenantId)) {
    throw new RepositoryError(
      'Valid tenant UUID is required for tenant-isolated database operations.',
      'TENANT_CONTEXT_REQUIRED',
      400
    );
  }
  return tenantId.trim();
}

function handleSupabaseError(error, contextMessage = 'Database operation failed') {
  if (!error) return;
  const msg = error.message || contextMessage;
  const code = error.code || 'DATABASE_ERROR';

  if (msg.includes('SECURITY_VIOLATION') || error.status === 403 || code === '42501') {
    throw new RepositoryError(`${contextMessage}: ${msg}`, 'RLS_OR_SECURITY_VIOLATION', 403, error.details);
  }
  if (error.status === 401) {
    throw new RepositoryError(`${contextMessage}: Authentication required or expired.`, 'UNAUTHORIZED', 401, error.details);
  }
  if (code === '23505') {
    throw new RepositoryError(`${contextMessage}: Duplicate record conflict (${msg}).`, 'DUPLICATE_RECORD', 409, error.details);
  }
  if (code === '23503' || code === '23502' || code === '23514' || code === '22P02') {
    throw new RepositoryError(`${contextMessage}: Constraint validation failed (${msg}).`, 'VALIDATION_ERROR', 400, error.details);
  }
  throw new RepositoryError(`${contextMessage}: ${msg}`, code, error.status || 500, error.details);
}

function toNumber(val, fallback = 0) {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = {
  RepositoryError,
  isValidUuid,
  requireTenantId,
  handleSupabaseError,
  toNumber
};
