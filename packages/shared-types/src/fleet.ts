/**
 * Fleet, Stock Tanks & Disposal Types
 * Gully Bowser & Wastewater Management System
 */

export interface Vehicle {
  id: string;
  tenantId: string;
  registrationNumber: string;
  vehicleType: string;
  make: string;
  model: string;
  manufactureYear?: number | null;
  tankCapacityLiters: number;
  fuelType: string;
  currentOdometerKm: number;
  assignedDriverId?: string | null;
  assignedHelperId?: string | null;
  customerTurnSalaryRateLkr: number;
  stockTankTurnSalaryRateLkr: number;
  isOperational: boolean;
  isActive: boolean;
}

export interface DisposalSite {
  id: string;
  tenantId: string;
  siteCode: string;
  name: string;
  siteType: 'municipal_plant' | 'private_treatment_yard' | 'agricultural_garden' | 'company_holding_tank';
  locationAddress: string;
  chargeBasis: 'per_trip' | 'per_liter' | 'monthly_contract' | 'free';
  standardFeeLkr: number;
  isActive: boolean;
}

export interface StockTank {
  id: string;
  tenantId: string;
  tankCode: string;
  tankName: string;
  location: string;
  maxCapacityLiters: number;
  currentVolumeLiters: number;
  warningThresholdLiters?: number | null;
  criticalThresholdLiters?: number | null;
  lastMeasuredAt: string;
  isActive: boolean;
}

export interface WasteMovement {
  id: string;
  tenantId: string;
  movementType: 'bowser_to_site' | 'bowser_to_yard_tank' | 'yard_tank_to_garden' | 'yard_tank_to_plant' | 'direct_disposal';
  sourceType: 'customer_job' | 'stock_tank';
  sourceJobId?: string | null;
  sourceTankId?: string | null;
  destinationType: 'disposal_site' | 'stock_tank' | 'garden';
  destinationSiteId?: string | null;
  destinationTankId?: string | null;
  vehicleId: string;
  driverId: string;
  helperId?: string | null;
  volumeLiters: number;
  movementDate: string;
  disposalFeePaidLkr: number;
  driverTurnSalaryRateLkr: number;
  isTurnSalaryCredited: boolean;
}
