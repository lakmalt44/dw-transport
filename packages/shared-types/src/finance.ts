/**
 * Invoicing, Payments, Handovers & Fleet Expense Types
 * Gully Bowser & Wastewater Management System
 */

export interface Invoice {
  id: string;
  tenantId: string;
  invoiceNumber: string;
  customerId: string;
  jobId?: string | null;
  sourceQuotationId?: string | null;
  issueDate: string;
  dueDate: string;
  subtotalLkr: number;
  discountLkr: number;
  taxLkr: number;
  totalAmountLkr: number;
  paidAmountLkr: number;
  outstandingBalanceLkr: number;
  paymentStatus: 'unpaid' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled' | 'refunded';
}

export interface Payment {
  id: string;
  tenantId: string;
  paymentNumber: string;
  customerId: string;
  paymentDate: string;
  amountLkr: number;
  allocatedAmountLkr: number;
  unallocatedAmountLkr: number;
  paymentMethod: 'cash' | 'cheque' | 'bank_transfer' | 'online_card';
  collectedByDriverId?: string | null;
  isPreviousPendingCollection: boolean;
  currentJobId?: string | null;
}

export interface CashHandover {
  id: string;
  tenantId: string;
  handoverNumber: string;
  driverId: string;
  shiftDate: string;
  totalCashCollectedLkr: number;
  deductionsApprovedOnRoadLkr: number;
  netCashHandedOverLkr: number;
  verificationStatus: 'pending' | 'verified' | 'discrepancy_reported' | 'rejected';
}

export interface FuelLog {
  id: string;
  tenantId: string;
  vehicleId: string;
  driverId: string;
  refuelDate: string;
  litersFilled: number;
  costPerLiterLkr: number;
  totalCostLkr: number;
  currentOdometerKm: number;
  fuelStationName: string;
  isVerified: boolean;
}
