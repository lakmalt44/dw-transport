/**
 * Employee Lifecycle & Status Validator
 * Gully Bowser & Wastewater Management System
 */

const VALID_EMPLOYMENT_STATUS_TRANSITIONS = {
  active: ['suspended', 'on_leave', 'resigned', 'absent_without_notice', 'terminated', 'inactive'],
  on_leave: ['active', 'resigned', 'absent_without_notice', 'terminated'],
  suspended: ['active', 'terminated', 'resigned', 'inactive'],
  resigned: ['inactive', 'active'], // 'active' only through formal re-employment
  absent_without_notice: ['active', 'terminated', 'inactive'],
  terminated: ['inactive', 'active'], // 'active' only through formal re-employment
  inactive: ['active'] // 'active' only through formal re-employment
};

const TERMINATED_STATUSES = ['resigned', 'absent_without_notice', 'terminated', 'inactive'];

function canTransitionEmploymentStatus(currentStatus, targetStatus) {
  if (currentStatus === targetStatus) return true;
  const allowed = VALID_EMPLOYMENT_STATUS_TRANSITIONS[currentStatus];
  return Boolean(allowed && allowed.includes(targetStatus));
}

function validateEmploymentTransition(employee, targetStatus, actor = {}, details = {}) {
  if (!employee) {
    throw new Error('Employee record is required for status transition.');
  }

  const currentStatus = employee.employmentStatus || 'active';

  // Invariant: Do not automatically classify an employee as resigned simply because they stopped logging in
  if (details.isAutomaticSystemDetection && targetStatus === 'resigned') {
    throw new Error(
      'System Invariant Violation: Employees cannot be automatically marked as resigned. An authorized Admin must determine and record the status.'
    );
  }

  // Authorization check
  if (actor.role !== 'tenant_owner' && actor.role !== 'admin') {
    throw new Error(`Unauthorized: User ${actor.userId || 'unknown'} does not have permissions to modify employment status.`);
  }

  if (!canTransitionEmploymentStatus(currentStatus, targetStatus)) {
    throw new Error(
      `Illegal employment status transition: Employee ${employee.employeeNumber} cannot move from '${currentStatus}' to '${targetStatus}'.`
    );
  }

  // For termination / resignation / AWOL, validate required fields
  if (['resigned', 'terminated', 'absent_without_notice'].includes(targetStatus)) {
    if (!details.reasonForLeaving && targetStatus !== 'absent_without_notice') {
      throw new Error(`A valid reason for leaving is required when marking an employee as '${targetStatus}'.`);
    }
    if (targetStatus === 'resigned' && details.noticeReceived && !details.noticeDate) {
      throw new Error('Notice date is required when notice received status is true.');
    }
  }

  return {
    valid: true,
    previousStatus: currentStatus,
    newStatus: targetStatus,
    effectiveDate: details.effectiveDate || new Date().toISOString().split('T')[0],
    lastWorkingDate: details.lastWorkingDate || null,
    reasonForLeaving: details.reasonForLeaving || (targetStatus === 'absent_without_notice' ? 'Absent Without Notice (AWOL)' : null),
    noticeReceived: Boolean(details.noticeReceived),
    noticeDate: details.noticeDate || null,
    adminNotes: details.adminNotes || null,
    updatedBy: actor.userId,
    updatedAt: new Date().toISOString()
  };
}

function canSafeDeleteEmployee(employee, dependencies = {}) {
  if (!employee) {
    return { canDelete: false, reason: 'Employee record not found.' };
  }

  const hasHistory =
    Boolean(dependencies.hasPayrollHistory) ||
    Boolean(dependencies.hasCompletedJobs) ||
    Boolean(dependencies.hasLoans) ||
    Boolean(dependencies.hasAdvances) ||
    Boolean(dependencies.hasHandovers) ||
    Boolean(dependencies.hasFuelLogs) ||
    Boolean(dependencies.hasEpfEtfRecords);

  if (hasHistory) {
    return {
      canDelete: false,
      reason: `Safe Delete Rejected: Employee ${employee.employeeNumber} has permanent financial, operational, or payroll records. Historical records must remain intact. The employee can only be offboarded, blocked, or archived.`
    };
  }

  return {
    canDelete: true,
    reason: 'Employee has zero historical dependencies and may be safely removed.'
  };
}

function validateReemployment(employee, newPeriodData = {}, actor = {}) {
  if (!employee) {
    throw new Error('Employee record is required for re-employment.');
  }

  if (!TERMINATED_STATUSES.includes(employee.employmentStatus)) {
    throw new Error(
      `Cannot re-employ active or suspended employee ${employee.employeeNumber}. Current status is '${employee.employmentStatus}'.`
    );
  }

  if (actor.role !== 'tenant_owner' && actor.role !== 'admin') {
    throw new Error('Unauthorized: Only Tenant Owner or Admin can re-employ a former employee.');
  }

  if (!newPeriodData.startDate) {
    throw new Error('New employment start date is required for re-employment.');
  }

  return {
    employeeId: employee.id,
    newStatus: 'active',
    startDate: newPeriodData.startDate,
    assignedRole: newPeriodData.assignedRole || employee.employeeType,
    assignedBranchId: newPeriodData.branchId || null,
    assignedVehicleId: newPeriodData.vehicleId || null,
    adminNotes: newPeriodData.adminNotes || 'Re-employed former staff member',
    reemployedBy: actor.userId,
    reemployedAt: new Date().toISOString()
  };
}

module.exports = {
  VALID_EMPLOYMENT_STATUS_TRANSITIONS,
  TERMINATED_STATUSES,
  canTransitionEmploymentStatus,
  validateEmploymentTransition,
  canSafeDeleteEmployee,
  validateReemployment
};
