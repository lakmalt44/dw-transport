/**
 * Database Error Types & Handling
 * Gully Bowser & Wastewater Management System
 */

export class DatabaseError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(message: string, code = 'DATABASE_ERROR', statusCode = 500, details?: unknown) {
    super(message);
    this.name = 'DatabaseError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class TenantIsolationError extends DatabaseError {
  constructor(message = 'Access denied: Tenant isolation policy violation.') {
    super(message, 'TENANT_ISOLATION_VIOLATION', 403);
    this.name = 'TenantIsolationError';
  }
}

export class AccountDeactivatedError extends DatabaseError {
  public readonly purgeCache: boolean;

  constructor(message = 'Your company account has been deactivated. Please contact your administrator.') {
    super(message, 'ACCOUNT_DEACTIVATED', 403);
    this.name = 'AccountDeactivatedError';
    this.purgeCache = true;
  }
}

export class SubscriptionReadOnlyError extends DatabaseError {
  constructor(message = 'Write operation rejected: Subscription is in READ_ONLY mode.') {
    super(message, 'SUBSCRIPTION_READ_ONLY', 403);
    this.name = 'SubscriptionReadOnlyError';
  }
}
