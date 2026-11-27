/**
 * Account Security & Session Revocation Manager
 * Gully Bowser & Wastewater Management System
 */

function blockAccount(employee, actor = {}, reason = 'Administrative account block') {
  if (!employee) {
    throw new Error('Employee record is required to block account.');
  }

  if (actor.role !== 'tenant_owner' && actor.role !== 'admin') {
    throw new Error('Unauthorized: Only Tenant Owner or Admin can block an account.');
  }

  if (!reason || reason.trim() === '') {
    throw new Error('A mandatory reason is required to block an employee login account.');
  }

  const now = new Date().toISOString();

  return {
    employeeId: employee.id,
    authUserId: employee.userId || null,
    previousAccountStatus: employee.accountStatus || 'active',
    newAccountStatus: 'blocked',
    blockedAt: now,
    blockedBy: actor.userId,
    blockReason: reason.trim(),
    sessionRevocationRequired: Boolean(employee.userId),
    securityEvent: {
      eventType: 'account_blocked',
      performedBy: actor.userId,
      reason: reason.trim(),
      sessionRevokedCount: employee.userId ? 1 : 0, // Mock session count
      createdAt: now
    }
  };
}

function suspendAccount(employee, actor = {}, reason = 'Temporary administrative suspension') {
  if (!employee) {
    throw new Error('Employee record is required to suspend account.');
  }

  if (actor.role !== 'tenant_owner' && actor.role !== 'admin') {
    throw new Error('Unauthorized: Only Tenant Owner or Admin can suspend an account.');
  }

  const now = new Date().toISOString();

  return {
    employeeId: employee.id,
    authUserId: employee.userId || null,
    previousAccountStatus: employee.accountStatus || 'active',
    newAccountStatus: 'suspended',
    suspendedAt: now,
    suspendedBy: actor.userId,
    suspendReason: reason,
    sessionRevocationRequired: Boolean(employee.userId),
    securityEvent: {
      eventType: 'account_suspended',
      performedBy: actor.userId,
      reason,
      sessionRevokedCount: employee.userId ? 1 : 0,
      createdAt: now
    }
  };
}

function reactivateAccount(employee, actor = {}) {
  if (!employee) {
    throw new Error('Employee record is required to reactivate account.');
  }

  if (actor.role !== 'tenant_owner' && actor.role !== 'admin') {
    throw new Error('Unauthorized: Only Tenant Owner or Admin can reactivate an account.');
  }

  const now = new Date().toISOString();

  return {
    employeeId: employee.id,
    authUserId: employee.userId || null,
    previousAccountStatus: employee.accountStatus,
    newAccountStatus: 'active',
    reactivatedAt: now,
    reactivatedBy: actor.userId,
    securityEvent: {
      eventType: 'account_reactivated',
      performedBy: actor.userId,
      reason: 'Administrative account reactivation',
      sessionRevokedCount: 0,
      createdAt: now
    }
  };
}

function deleteLoginAccount(employee, actor = {}, reason = 'Authentication account removal') {
  if (!employee) {
    throw new Error('Employee record is required to delete login account.');
  }

  if (actor.role !== 'tenant_owner' && actor.role !== 'admin') {
    throw new Error('Unauthorized: Only high-level Tenant Owner or Admin can delete an authentication account.');
  }

  const now = new Date().toISOString();

  return {
    employeeId: employee.id,
    deletedAuthUserId: employee.userId || null,
    previousAccountStatus: employee.accountStatus,
    newAccountStatus: 'deleted',
    // Invariant: Employee record is preserved, userId is set to null
    updatedEmployee: {
      ...employee,
      userId: null,
      accountStatus: 'deleted',
      updatedAt: now
    },
    securityEvent: {
      eventType: 'account_deleted',
      performedBy: actor.userId,
      reason,
      sessionRevokedCount: employee.userId ? 1 : 0,
      createdAt: now
    }
  };
}

function validateRequest(authContext = {}, accountStatus = 'active') {
  if (accountStatus === 'blocked') {
    const error = new Error('Your company account has been deactivated. Please contact your administrator.');
    error.code = 'ACCOUNT_BLOCKED';
    error.statusCode = 403;
    throw error;
  }

  if (accountStatus === 'suspended') {
    const error = new Error('Your company account is temporarily suspended. Please contact your administrator.');
    error.code = 'ACCOUNT_SUSPENDED';
    error.statusCode = 403;
    throw error;
  }

  if (accountStatus === 'deleted') {
    const error = new Error('Authentication error: Login account has been deleted.');
    error.code = 'ACCOUNT_DELETED';
    error.statusCode = 401;
    throw error;
  }

  return { allowed: true, userId: authContext.userId };
}

function validateOfflineSyncQueue(queuedOperations = [], accountStatus = 'active') {
  if (accountStatus === 'blocked' || accountStatus === 'suspended' || accountStatus === 'deleted') {
    return {
      accepted: false,
      rejectedCount: queuedOperations.length,
      reason: `Account is '${accountStatus}'. Offline queued operations are rejected to prevent bypassing revoked permissions.`,
      clearLocalCacheDirective: true
    };
  }

  return {
    accepted: true,
    rejectedCount: 0,
    acceptedCount: queuedOperations.length,
    clearLocalCacheDirective: false
  };
}

module.exports = {
  blockAccount,
  suspendAccount,
  reactivateAccount,
  deleteLoginAccount,
  validateRequest,
  validateOfflineSyncQueue
};
