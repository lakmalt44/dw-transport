/**
 * Employee Lifecycle, Offboarding & Account Security Types
 * Gully Bowser & Wastewater Management System
 */

export type EmploymentStatus =
  | 'active'
  | 'resigned'
  | 'absent_without_notice' // AWOL
  | 'terminated'
  | 'suspended'
  | 'on_leave'
  | 'inactive'; // Archived

export type AccountStatus =
  | 'no_account'
  | 'active'
  | 'suspended'
  | 'blocked'
  | 'deleted';

export type OffboardingSettlementStatus =
  | 'pending'
  | 'settled'
  | 'disputed'
  | 'waived';

export type AssetReturnStatus =
  | 'pending'
  | 'returned_complete'
  | 'returned_damaged'
  | 'lost_deducted'
  | 'not_applicable';

export type SecurityEventType =
  | 'account_suspended'
  | 'account_blocked'
  | 'account_reactivated'
  | 'session_revoked'
  | 'tokens_invalidated'
  | 'post_block_login_rejected'
  | 'post_block_api_rejected'
  | 'offline_sync_rejected'
  | 'account_deleted';

export interface Employee {
  id: string;
  tenantId: string;
  employeeNumber: string;
  userId?: string | null; // Optional linked Supabase auth profile ID
  fullName: string;
  callingName: string;
  employeeType: 'driver' | 'helper' | 'office_assistant' | 'office_staff' | 'supervisor' | 'accountant' | 'branch_manager' | 'other';
  nicNumber: string;
  contactPhone: string;
  emergencyContactPhone?: string | null;
  residentialAddress?: string | null;
  branchId?: string | null;
  assignedVehicleId?: string | null;
  
  // Lifecycle & Status fields
  employmentStatus: EmploymentStatus;
  accountStatus: AccountStatus;
  employmentStartDate: string;
  lastWorkingDate?: string | null;
  employmentEndDate?: string | null;
  reasonForLeaving?: string | null;
  noticeReceived: boolean;
  noticeDate?: string | null;
  effectiveTerminationDate?: string | null;
  adminNotes?: string | null;
  supportingDocumentUrl?: string | null;

  // Account Security Audit
  blockedAt?: string | null;
  blockedBy?: string | null;
  blockReason?: string | null;

  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeEmploymentPeriod {
  id: string;
  tenantId: string;
  employeeId: string;
  periodNumber: number; // 1, 2, 3 for re-hired staff
  startDate: string;
  endDate?: string | null;
  lastWorkingDate?: string | null;
  status: EmploymentStatus;
  reasonForLeaving?: string | null;
  noticeReceived: boolean;
  noticeDate?: string | null;
  effectiveTerminationDate?: string | null;
  assignedRole?: string | null;
  assignedBranchId?: string | null;
  assignedVehicleId?: string | null;
  adminNotes?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeOffboardingChecklist {
  id: string;
  tenantId: string;
  employeeId: string;
  employmentPeriodId: string;
  initiatedBy: string;
  offboardingDate: string;
  lastWorkingDate: string;
  reasonForLeaving: string;
  noticeReceived: boolean;
  noticeDate?: string | null;

  // STRICT THREE-ACCOUNT SEPARATION (Never combine or auto-offset)
  companyPayableBalanceLkr: number; // Account A: Cash collected on road pending handover
  employeeLoanBalanceLkr: number;    // Account B: Outstanding loan principal + interest
  salaryAdvanceBalanceLkr: number;   // Account C: Outstanding salary wage advance
  finalSalarySettlementLkr: number;  // Prorated salary earned in final period
  settlementStatus: OffboardingSettlementStatus;

  // Asset & Hardware Handover
  vehicleReturned: AssetReturnStatus;
  keysReturned: AssetReturnStatus;
  fuelCardReturned: AssetReturnStatus;
  uniformSafetyGearReturned: AssetReturnStatus;
  companyDeviceReturned: AssetReturnStatus;

  // Operational Task Verification
  pendingJobsCount: number;
  unapprovedExpensesCount: number;
  allOperationalTasksCleared: boolean;

  // Sign-off & Audit
  isCompleted: boolean;
  completedBy?: string | null;
  completedAt?: string | null;
  adminNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeAccountSecurityEvent {
  id: string;
  tenantId: string;
  employeeId: string;
  authUserId?: string | null;
  eventType: SecurityEventType;
  performedBy: string;
  reason: string;
  sessionRevokedCount: number;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface OffboardingValidationResult {
  isValid: boolean;
  hasOutstandingFinancials: boolean;
  hasOutstandingAssets: boolean;
  hasPendingOperationalTasks: boolean;
  issues: string[];
  summary: {
    companyPayableBalanceLkr: number;
    employeeLoanBalanceLkr: number;
    salaryAdvanceBalanceLkr: number;
    finalSalarySettlementLkr: number;
  };
}
