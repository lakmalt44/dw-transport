/**
 * Enterprise Payroll, EPF/ETF & VAT Types
 * Gully Bowser & Wastewater Management System
 */

export interface SalaryPeriod {
  id: string;
  tenantId: string;
  periodCode: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  startDate: string;
  endDate: string;
  isClosed: boolean;
}

export interface PayrollRun {
  id: string;
  tenantId: string;
  runNumber: string;
  salaryPeriodId: string;
  runDate: string;
  totalEmployees: number;
  grossEarningsTotalLkr: number;
  netPayoutTotalLkr: number;
  status: 'draft' | 'under_review' | 'approved' | 'disbursed' | 'cancelled';
}

export interface PayrollItem {
  id: string;
  tenantId: string;
  payrollRunId: string;
  employeeId: string;
  basicSalaryLkr: number;
  customerTurnsCount: number;
  customerTurnsEarnedLkr: number;
  stockTankTurnsCount: number;
  stockTankTurnsEarnedLkr: number;
  grossEarningsLkr: number;
  epfEmployee8Lkr: number;
  epfEmployer12Lkr: number;
  etfEmployer3Lkr: number;
  totalDeductionsLkr: number;
  netSalaryPayableLkr: number;
}

export interface EmployeeLoan {
  id: string;
  tenantId: string;
  loanNumber: string;
  employeeId: string;
  principalAmountLkr: number;
  totalRepayableLkr: number;
  installmentAmountLkr: number;
  totalRepaidLkr: number;
  outstandingBalanceLkr: number;
  status: 'pending_approval' | 'active' | 'repaid' | 'written_off' | 'suspended';
}

export interface SalaryAdvance {
  id: string;
  tenantId: string;
  advanceNumber: string;
  employeeId: string;
  advanceAmountLkr: number;
  recoveredAmountLkr: number;
  outstandingBalanceLkr: number;
  status: 'pending' | 'approved' | 'disbursed' | 'fully_recovered' | 'cancelled';
}
