/**
 * Custom Financial Reports & Audit Log Types
 * Gully Bowser & Wastewater Management System
 */

export interface CustomFinancialReport {
  id: string;
  tenantId: string;
  reportNumber: string;
  reportTitle: string;
  dateFilterMode: 'single_date' | 'custom_range' | 'multi_date_picker' | 'specific_months';
  startDate?: string | null;
  endDate?: string | null;
  includedDateList?: string[] | null;
  revenueCashAmountLkr: number;
  operationalExpensesAmountLkr: number;
  crewSalariesAmountLkr: number;
  netOperatingBalanceLkr: number;
  frozenReportData: Record<string, unknown>;
  createdAt: string;
}

export interface TenantAuditLog {
  id: string;
  tenantId: string;
  actorId?: string | null;
  action: string;
  entityName: string;
  entityId?: string | null;
  changes?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
}
