/**
 * Employee Offboarding Engine & Three-Account Balance Verification
 * Gully Bowser & Wastewater Management System
 */

function prepareOffboardingChecklist(employee, financialLedgers = {}, operationalTasks = {}, assets = {}) {
  if (!employee) {
    throw new Error('Employee record is required to prepare offboarding checklist.');
  }

  // 1. STRICT THREE-ACCOUNT SEPARATION
  // Account A: Company Payable / Driver Handover
  const companyPayableBalanceLkr = Number(financialLedgers.companyPayableBalanceLkr) || 0;

  // Account B: Employee Loans
  const employeeLoanBalanceLkr = Number(financialLedgers.employeeLoanBalanceLkr) || 0;

  // Account C: Salary Advances
  const salaryAdvanceBalanceLkr = Number(financialLedgers.salaryAdvanceBalanceLkr) || 0;

  // Final earned prorated salary settlement
  const finalSalarySettlementLkr = Number(financialLedgers.finalSalarySettlementLkr) || 0;

  // 2. Operational Tasks
  const pendingJobsCount = Number(operationalTasks.pendingJobsCount) || 0;
  const unapprovedExpensesCount = Number(operationalTasks.unapprovedExpensesCount) || 0;
  const allOperationalTasksCleared = pendingJobsCount === 0 && unapprovedExpensesCount === 0;

  // 3. Asset Handover
  const vehicleReturned = assets.vehicleReturned || (employee.assignedVehicleId ? 'pending' : 'not_applicable');
  const keysReturned = assets.keysReturned || (employee.assignedVehicleId ? 'pending' : 'not_applicable');
  const fuelCardReturned = assets.fuelCardReturned || 'not_applicable';
  const uniformSafetyGearReturned = assets.uniformSafetyGearReturned || 'not_applicable';
  const companyDeviceReturned = assets.companyDeviceReturned || 'not_applicable';

  const hasOutstandingAssets = [
    vehicleReturned,
    keysReturned,
    fuelCardReturned,
    uniformSafetyGearReturned,
    companyDeviceReturned
  ].some(status => status === 'pending');

  const hasOutstandingFinancials =
    companyPayableBalanceLkr > 0 ||
    employeeLoanBalanceLkr > 0 ||
    salaryAdvanceBalanceLkr > 0;

  const issues = [];
  if (companyPayableBalanceLkr > 0) {
    issues.push(`Account A (Company Cash Payable): LKR ${companyPayableBalanceLkr.toLocaleString()} remains unhanded-over to depot.`);
  }
  if (employeeLoanBalanceLkr > 0) {
    issues.push(`Account B (Employee Loan): Outstanding principal balance of LKR ${employeeLoanBalanceLkr.toLocaleString()} requires settlement.`);
  }
  if (salaryAdvanceBalanceLkr > 0) {
    issues.push(`Account C (Salary Advance): Outstanding wage advance of LKR ${salaryAdvanceBalanceLkr.toLocaleString()} remains unrecovered.`);
  }
  if (pendingJobsCount > 0) {
    issues.push(`Operational: ${pendingJobsCount} assigned jobs must be reassigned or completed before final exit.`);
  }
  if (unapprovedExpensesCount > 0) {
    issues.push(`Operational: ${unapprovedExpensesCount} pending on-road expense slips require supervisor approval.`);
  }
  if (hasOutstandingAssets) {
    issues.push('Assets: One or more assigned physical assets (vehicle/keys/cards/gear) have not been confirmed returned.');
  }

  return {
    employeeId: employee.id,
    employeeNumber: employee.employeeNumber,
    callingName: employee.callingName,
    currentStatus: employee.employmentStatus,
    balances: {
      companyPayableBalanceLkr,
      employeeLoanBalanceLkr,
      salaryAdvanceBalanceLkr,
      finalSalarySettlementLkr
    },
    operational: {
      pendingJobsCount,
      unapprovedExpensesCount,
      allOperationalTasksCleared
    },
    assets: {
      vehicleReturned,
      keysReturned,
      fuelCardReturned,
      uniformSafetyGearReturned,
      companyDeviceReturned
    },
    hasOutstandingFinancials,
    hasOutstandingAssets,
    hasPendingOperationalTasks: !allOperationalTasksCleared,
    issues,
    canCompleteOffboarding: issues.length === 0
  };
}

function finalizeOffboarding(checklist, actor = {}, options = {}) {
  if (!checklist) {
    throw new Error('Checklist is required to finalize offboarding.');
  }

  if (actor.role !== 'tenant_owner' && actor.role !== 'admin') {
    throw new Error('Unauthorized: Only Tenant Owner or Admin can finalize offboarding.');
  }

  // If there are outstanding balances or unreturned assets, admin must explicitly confirm override/waiver/settlement
  if ((checklist.hasOutstandingFinancials || checklist.hasOutstandingAssets) && !options.acknowledgeOutstandingBalances) {
    throw new Error(
      'Cannot finalize offboarding: Outstanding financial balances or unreturned assets must be acknowledged and settled by Admin.'
    );
  }

  return {
    checklistId: checklist.id || 'CHK-' + checklist.employeeNumber,
    employeeId: checklist.employeeId,
    status: 'settled',
    balancesSnapshot: { ...checklist.balances },
    settlementNotes: options.settlementNotes || 'Formal offboarding completed by Admin',
    completedBy: actor.userId,
    completedAt: new Date().toISOString(),
    // Unassigned vehicle from employee
    deassignVehicle: true,
    // Revoke login account
    revokeLoginAccount: true
  };
}

module.exports = {
  prepareOffboardingChecklist,
  finalizeOffboarding
};
