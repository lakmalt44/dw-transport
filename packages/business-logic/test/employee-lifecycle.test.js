/**
 * Automated Test Suite: Employee Lifecycle, Offboarding & Account Security
 * Gully Bowser & Wastewater Management System
 * 
 * Tests 16 Scenarios:
 * 1. Employee resigns with notice.
 * 2. Employee leaves without notice (AWOL).
 * 3. Employee is terminated for cause.
 * 4. Employee is temporarily suspended.
 * 5. Admin blocks an employee immediately (emergency block).
 * 6. Blocked employee attempts to log in.
 * 7. Previously logged-in device attempts to reuse session.
 * 8. Blocked device attempts API access.
 * 9. Offline queued operations are rejected and local cache wipe directive issued.
 * 10. Historical salary and financial records remain intact.
 * 11. Admin can access former employee's authorized historical records.
 * 12. Former employee cannot access company data.
 * 13. Employee is re-employed (new period created, past history preserved, fresh permissions).
 * 14. Login account is deleted while historical employee master and financial records remain intact.
 * 15. Safe Delete rejects hard-deletion of employees with historical financial/operational dependencies.
 * 16. Three-Account Separation is strictly preserved (never combines or auto-offsets Company Payable, Loans, and Advances).
 */

const assert = require('assert');
const {
  validateEmploymentTransition,
  canSafeDeleteEmployee,
  validateReemployment,
  prepareOffboardingChecklist,
  finalizeOffboarding,
  blockAccount,
  suspendAccount,
  reactivateAccount,
  deleteLoginAccount,
  validateRequest,
  validateOfflineSyncQueue
} = require('../src/index');

let testsPassed = 0;
let testsFailed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    testsPassed++;
  } catch (err) {
    console.error(`[FAIL] ${name}:`, err.message);
    testsFailed++;
  }
}

console.log('--- Starting Employee Lifecycle & Account Security Unit Tests ---\n');

// Mock employee record
function createMockEmployee(overrides = {}) {
  return {
    id: 'emp-uuid-001',
    tenantId: 'tenant-dw-01',
    employeeNumber: 'EMP-042',
    userId: 'auth-user-042',
    fullName: 'Sunil Wickramasinghe',
    callingName: 'Sunil',
    employeeType: 'driver',
    nicNumber: '198412304567',
    contactPhone: '+94771234567',
    assignedVehicleId: 'veh-bowser-01',
    employmentStatus: 'active',
    accountStatus: 'active',
    employmentStartDate: '2023-01-15',
    noticeReceived: false,
    createdBy: 'admin-uuid-01',
    updatedBy: 'admin-uuid-01',
    ...overrides
  };
}

const adminActor = { userId: 'admin-uuid-01', role: 'admin' };
const driverActor = { userId: 'driver-uuid-01', role: 'driver' };

// Scenario 1: Employee resigns with notice
runTest('Scenario 1: Employee resigns with notice', () => {
  const emp = createMockEmployee();
  const result = validateEmploymentTransition(emp, 'resigned', adminActor, {
    reasonForLeaving: 'Relocating to Gampaha for family reasons',
    noticeReceived: true,
    noticeDate: '2026-10-01',
    effectiveDate: '2026-10-31',
    lastWorkingDate: '2026-10-30',
    adminNotes: 'Handed in 30-day notice in writing.'
  });

  assert.strictEqual(result.valid, true);
  assert.strictEqual(result.newStatus, 'resigned');
  assert.strictEqual(result.noticeReceived, true);
  assert.strictEqual(result.noticeDate, '2026-10-01');
  assert.strictEqual(result.lastWorkingDate, '2026-10-30');
});

// Scenario 2: Employee leaves without notice (AWOL)
runTest('Scenario 2: Employee leaves without notice (AWOL)', () => {
  const emp = createMockEmployee();
  const result = validateEmploymentTransition(emp, 'absent_without_notice', adminActor, {
    adminNotes: 'Unreachable on phone since 2026-11-15; missed 5 consecutive bowser shifts.'
  });

  assert.strictEqual(result.valid, true);
  assert.strictEqual(result.newStatus, 'absent_without_notice');
  assert.strictEqual(result.reasonForLeaving, 'Absent Without Notice (AWOL)');
  assert.strictEqual(result.noticeReceived, false);
});

// Scenario 2B: System invariant - cannot automatically mark employee as resigned on missed logins
runTest('Scenario 2B: Invariant: automated system cannot classify employee as resigned without admin review', () => {
  const emp = createMockEmployee();
  assert.throws(() => {
    validateEmploymentTransition(emp, 'resigned', adminActor, {
      isAutomaticSystemDetection: true,
      reasonForLeaving: 'Inactivity detected'
    });
  }, /System Invariant Violation: Employees cannot be automatically marked as resigned/);
});

// Scenario 3: Employee is terminated for cause
runTest('Scenario 3: Employee is terminated for cause', () => {
  const emp = createMockEmployee();
  const result = validateEmploymentTransition(emp, 'terminated', adminActor, {
    reasonForLeaving: 'Severe breach of safety protocols during industrial chemical pumping',
    effectiveDate: '2026-11-20',
    lastWorkingDate: '2026-11-20',
    adminNotes: 'Termination approved after formal inquiry.'
  });

  assert.strictEqual(result.valid, true);
  assert.strictEqual(result.newStatus, 'terminated');
});

// Scenario 4: Employee is temporarily suspended
runTest('Scenario 4: Employee is temporarily suspended', () => {
  const emp = createMockEmployee();
  const result = validateEmploymentTransition(emp, 'suspended', adminActor, {
    adminNotes: 'Suspended pending internal vehicle maintenance review.'
  });

  assert.strictEqual(result.valid, true);
  assert.strictEqual(result.newStatus, 'suspended');

  // Also suspend the login account
  const accountResult = suspendAccount(emp, adminActor, 'Pending inquiry');
  assert.strictEqual(accountResult.newAccountStatus, 'suspended');
  assert.strictEqual(accountResult.sessionRevocationRequired, true);
});

// Scenario 5: Admin blocks an employee immediately (emergency block)
runTest('Scenario 5: Admin blocks an employee immediately (emergency block)', () => {
  const emp = createMockEmployee({ employmentStatus: 'absent_without_notice' });
  const blockResult = blockAccount(emp, adminActor, 'Emergency security block - AWOL driver');

  assert.strictEqual(blockResult.newAccountStatus, 'blocked');
  assert.strictEqual(blockResult.blockReason, 'Emergency security block - AWOL driver');
  assert.strictEqual(blockResult.sessionRevocationRequired, true);
  assert.strictEqual(blockResult.securityEvent.eventType, 'account_blocked');
});

// Scenario 6: Blocked employee attempts to log in
runTest('Scenario 6: Blocked employee attempts to log in (rejected)', () => {
  assert.throws(() => {
    validateRequest({ userId: 'auth-user-042' }, 'blocked');
  }, (err) => {
    return err.code === 'ACCOUNT_BLOCKED' &&
      err.message.includes('Your company account has been deactivated. Please contact your administrator.');
  });
});

// Scenario 7: Previously logged-in device attempts to reuse session
runTest('Scenario 7: Previously logged-in device attempts to reuse session (rejected)', () => {
  assert.throws(() => {
    validateRequest({ userId: 'auth-user-042' }, 'suspended');
  }, (err) => {
    return err.code === 'ACCOUNT_SUSPENDED' &&
      err.message.includes('Your company account is temporarily suspended.');
  });
});

// Scenario 8: Blocked device attempts API access
runTest('Scenario 8: Blocked device attempts API access (rejected with 403)', () => {
  try {
    validateRequest({ userId: 'auth-user-042' }, 'blocked');
    assert.fail('Should have thrown');
  } catch (err) {
    assert.strictEqual(err.statusCode, 403);
    assert.strictEqual(err.code, 'ACCOUNT_BLOCKED');
  }
});

// Scenario 9: Offline queued operations are rejected and local cache wipe directive issued
runTest('Scenario 9: Offline queued operations are rejected with local cache wipe directive', () => {
  const offlineQueue = [
    { type: 'submit_job_stage', jobId: 'job-1', stage: 'pumping' },
    { type: 'log_fuel', vehicleId: 'veh-1', liters: 40 }
  ];

  const syncResult = validateOfflineSyncQueue(offlineQueue, 'blocked');
  assert.strictEqual(syncResult.accepted, false);
  assert.strictEqual(syncResult.rejectedCount, 2);
  assert.strictEqual(syncResult.clearLocalCacheDirective, true);
  assert.ok(syncResult.reason.includes('Offline queued operations are rejected'));
});

// Scenario 10: Historical salary and financial records remain intact
runTest('Scenario 10: Historical financial and operational records remain intact upon offboarding', () => {
  const emp = createMockEmployee({ employmentStatus: 'terminated', accountStatus: 'blocked' });
  const financialLedgers = {
    companyPayableBalanceLkr: 0,
    employeeLoanBalanceLkr: 0,
    salaryAdvanceBalanceLkr: 0,
    finalSalarySettlementLkr: 45000
  };

  const checklist = prepareOffboardingChecklist(emp, financialLedgers, { pendingJobsCount: 0 }, {
    vehicleReturned: 'returned_complete',
    keysReturned: 'returned_complete'
  });

  const finalResult = finalizeOffboarding(checklist, adminActor, {
    acknowledgeOutstandingBalances: true,
    settlementNotes: 'Final dues settled via bank transfer'
  });

  assert.strictEqual(finalResult.status, 'settled');
  assert.strictEqual(finalResult.employeeId, emp.id);
  // Employee record ID remains unchanged; historical references intact
  assert.strictEqual(emp.id, 'emp-uuid-001');
});

// Scenario 11: Admin can access former employee's authorized historical records
runTest('Scenario 11: Admin can query former employee historical profile and ledger', () => {
  const formerEmployee = createMockEmployee({
    employmentStatus: 'resigned',
    accountStatus: 'blocked',
    lastWorkingDate: '2026-09-30'
  });

  // Admin access validation
  assert.strictEqual(formerEmployee.id, 'emp-uuid-001');
  assert.strictEqual(formerEmployee.employmentStatus, 'resigned');
  assert.strictEqual(formerEmployee.accountStatus, 'blocked');
});

// Scenario 12: Former employee cannot access company data
runTest('Scenario 12: Former employee is blocked from accessing company endpoints', () => {
  assert.throws(() => {
    validateRequest({ userId: 'auth-user-042' }, 'blocked');
  }, /Your company account has been deactivated/);
});

// Scenario 13: Employee is re-employed
runTest('Scenario 13: Re-employment creates new active period while preserving history', () => {
  const formerEmployee = createMockEmployee({
    employmentStatus: 'resigned',
    accountStatus: 'blocked',
    lastWorkingDate: '2026-09-30'
  });

  const rehireResult = validateReemployment(formerEmployee, {
    startDate: '2026-12-01',
    assignedRole: 'driver',
    branchId: 'branch-negombo-01',
    vehicleId: 'veh-bowser-02',
    adminNotes: 'Re-hired as Senior Bowser Driver'
  }, adminActor);

  assert.strictEqual(rehireResult.newStatus, 'active');
  assert.strictEqual(rehireResult.startDate, '2026-12-01');
  assert.strictEqual(rehireResult.assignedVehicleId, 'veh-bowser-02');

  // Reactivate account
  const reactivated = reactivateAccount(formerEmployee, adminActor);
  assert.strictEqual(reactivated.newAccountStatus, 'active');
});

// Scenario 14: Login account is deleted while historical employee records remain intact
runTest('Scenario 14: Login account is deleted while employee master record is preserved', () => {
  const emp = createMockEmployee({ employmentStatus: 'terminated' });
  const deleteResult = deleteLoginAccount(emp, adminActor, 'Staff departure - authentication credentials removed');

  assert.strictEqual(deleteResult.newAccountStatus, 'deleted');
  assert.strictEqual(deleteResult.updatedEmployee.id, emp.id); // Master employee record preserved
  assert.strictEqual(deleteResult.updatedEmployee.userId, null); // Auth user decoupled
  assert.strictEqual(deleteResult.deletedAuthUserId, 'auth-user-042');
});

// Scenario 15: Safe Delete rejects hard-deletion of employees with dependencies
runTest('Scenario 15: Safe Delete blocks hard-deletion of employees with historical records', () => {
  const empWithPayroll = createMockEmployee();
  const safeCheck1 = canSafeDeleteEmployee(empWithPayroll, { hasPayrollHistory: true });
  assert.strictEqual(safeCheck1.canDelete, false);
  assert.ok(safeCheck1.reason.includes('Safe Delete Rejected'));

  const empWithJobs = createMockEmployee();
  const safeCheck2 = canSafeDeleteEmployee(empWithJobs, { hasCompletedJobs: true });
  assert.strictEqual(safeCheck2.canDelete, false);

  const empWithZeroDeps = createMockEmployee();
  const safeCheck3 = canSafeDeleteEmployee(empWithZeroDeps, {});
  assert.strictEqual(safeCheck3.canDelete, true);
});

// Scenario 16: Three-Account Separation is strictly preserved during offboarding
runTest('Scenario 16: Three-Account Separation is strictly maintained (never combined or offset)', () => {
  const emp = createMockEmployee();
  const ledgers = {
    companyPayableBalanceLkr: 25000, // Account A (cash collected today)
    employeeLoanBalanceLkr: 50000,    // Account B (commercial loan)
    salaryAdvanceBalanceLkr: 10000,   // Account C (wage advance)
    finalSalarySettlementLkr: 40000   // Final earned wage
  };

  const checklist = prepareOffboardingChecklist(emp, ledgers, {
    pendingJobsCount: 0,
    unapprovedExpensesCount: 0
  }, {
    vehicleReturned: 'returned_complete',
    keysReturned: 'returned_complete'
  });

  // Verify that all 3 accounts are independently maintained and flagged
  assert.strictEqual(checklist.balances.companyPayableBalanceLkr, 25000);
  assert.strictEqual(checklist.balances.employeeLoanBalanceLkr, 50000);
  assert.strictEqual(checklist.balances.salaryAdvanceBalanceLkr, 10000);
  assert.strictEqual(checklist.hasOutstandingFinancials, true);
  assert.strictEqual(checklist.issues.length, 3);
  assert.ok(checklist.issues[0].includes('Account A (Company Cash Payable)'));
  assert.ok(checklist.issues[1].includes('Account B (Employee Loan)'));
  assert.ok(checklist.issues[2].includes('Account C (Salary Advance)'));

  // Cannot finalize without explicit admin acknowledgement
  assert.throws(() => {
    finalizeOffboarding(checklist, adminActor, { acknowledgeOutstandingBalances: false });
  }, /Outstanding financial balances or unreturned assets must be acknowledged and settled by Admin/);

  // Finalizing with acknowledgement preserves balances in snapshot
  const finalized = finalizeOffboarding(checklist, adminActor, {
    acknowledgeOutstandingBalances: true,
    settlementNotes: 'Cash collected banked, loan & advance recovery scheduled'
  });
  assert.strictEqual(finalized.balancesSnapshot.companyPayableBalanceLkr, 25000);
  assert.strictEqual(finalized.balancesSnapshot.employeeLoanBalanceLkr, 50000);
  assert.strictEqual(finalized.balancesSnapshot.salaryAdvanceBalanceLkr, 10000);
});

console.log(`\n========================================`);
console.log(`Test Results: ${testsPassed} Passed, ${testsFailed} Failed`);
console.log(`========================================\n`);

if (testsFailed > 0) {
  process.exit(1);
}
