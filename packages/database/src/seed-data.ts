/**
 * Pilot Seed Dataset: DW Transport Services (Pvt) Ltd
 * Gully Bowser & Wastewater Management System
 */

import {
  Customer,
  Vehicle,
  DisposalSite,
  StockTank,
  Job,
  JobStage,
  Invoice,
  Payment,
  CashHandover,
  FuelLog,
  ServiceZone,
  PricingRule
} from '@dw/shared-types';

export const PILOT_TENANT_ID = 't0000000-0000-0000-0000-000000000001';

export interface PilotDriver {
  id: string;
  tenantId: string;
  fullName: string;
  callingName: string;
  employeeNumber: string;
  phone: string;
  nicNumber: string;
  drivingLicenseNumber: string;
  assignedVehicleReg: string;
  status: 'active' | 'on_leave' | 'inactive';
}

export const PILOT_DRIVERS: PilotDriver[] = [
  {
    id: 'e0000000-0000-0000-0000-000000000001',
    tenantId: PILOT_TENANT_ID,
    fullName: 'Kamal Chaminda Perera',
    callingName: 'Kamal Perera',
    employeeNumber: 'EMP-001',
    phone: '+94772345678',
    nicNumber: '198512345678',
    drivingLicenseNumber: 'B-8765432',
    assignedVehicleReg: 'WP-DAF-7821',
    status: 'active'
  },
  {
    id: 'e0000000-0000-0000-0000-000000000002',
    tenantId: PILOT_TENANT_ID,
    fullName: 'Nimal Ranjith Silva',
    callingName: 'Nimal Silva',
    employeeNumber: 'EMP-002',
    phone: '+94773456789',
    nicNumber: '199023456789',
    drivingLicenseNumber: 'B-9876543',
    assignedVehicleReg: 'WP-LY-4490',
    status: 'active'
  }
];

export const PILOT_VEHICLES: Vehicle[] = [
  {
    id: 'v0000000-0000-0000-0000-000000000001',
    tenantId: PILOT_TENANT_ID,
    registrationNumber: 'WP-DAF-7821',
    vehicleType: 'gully_bowser',
    make: 'Isuzu',
    model: 'Forward 5000L',
    manufactureYear: 2018,
    tankCapacityLiters: 5000,
    fuelType: 'diesel',
    currentOdometerKm: 48250,
    assignedDriverId: 'e0000000-0000-0000-0000-000000000001',
    customerTurnSalaryRateLkr: 1000.0,
    stockTankTurnSalaryRateLkr: 500.0,
    isOperational: true,
    isActive: true
  },
  {
    id: 'v0000000-0000-0000-0000-000000000002',
    tenantId: PILOT_TENANT_ID,
    registrationNumber: 'WP-LY-4490',
    vehicleType: 'gully_bowser',
    make: 'Mitsubishi',
    model: 'Fuso 6000L',
    manufactureYear: 2020,
    tankCapacityLiters: 6000,
    fuelType: 'diesel',
    currentOdometerKm: 36100,
    assignedDriverId: 'e0000000-0000-0000-0000-000000000002',
    customerTurnSalaryRateLkr: 1000.0,
    stockTankTurnSalaryRateLkr: 500.0,
    isOperational: true,
    isActive: true
  }
];

export const PILOT_CUSTOMERS: Customer[] = [
  {
    id: 'c0000000-0000-0000-0000-000000000001',
    tenantId: PILOT_TENANT_ID,
    customerCode: 'CUST-001',
    customerType: 'commercial',
    name: 'Ja-Ela Food Processing Factory',
    contactPerson: 'Mr. Rohan Dias (Operations Mgr)',
    primaryPhone: '+94712345678',
    secondaryPhone: '+94112233445',
    email: 'ops@jaelafoods.lk',
    billingAddress: 'Plot 14, Industrial Zone, Ekala, Ja-Ela',
    serviceAddress: 'Plot 14, Industrial Zone, Ekala, Ja-Ela',
    city: 'Ja-Ela',
    district: 'Gampaha',
    paymentTermsDays: 15,
    currentOutstandingBalanceLkr: 0,
    isActive: true
  },
  {
    id: 'c0000000-0000-0000-0000-000000000002',
    tenantId: PILOT_TENANT_ID,
    customerCode: 'CUST-002',
    customerType: 'hotel',
    name: 'Blue Ocean Hotel & Banquet Hall',
    contactPerson: 'Mrs. Nilmini Fernando',
    primaryPhone: '+94765432100',
    secondaryPhone: '+94312223344',
    email: 'info@blueoceanhotel.lk',
    billingAddress: '45 Beach Road, Pamunugama',
    serviceAddress: '45 Beach Road, Pamunugama',
    city: 'Pamunugama',
    district: 'Gampaha',
    paymentTermsDays: 7,
    currentOutstandingBalanceLkr: 25000.0,
    isActive: true
  },
  {
    id: 'c0000000-0000-0000-0000-000000000003',
    tenantId: PILOT_TENANT_ID,
    customerCode: 'CUST-003',
    customerType: 'residential',
    name: 'Sunimal Wickramasinghe Residence',
    contactPerson: 'Mr. Sunimal Wickramasinghe',
    primaryPhone: '+94778901234',
    email: 'sunimal.w@gmail.com',
    billingAddress: '88 Temple Road, Kandana',
    serviceAddress: '88 Temple Road, Kandana',
    city: 'Kandana',
    district: 'Gampaha',
    paymentTermsDays: 0, // Cash on service
    currentOutstandingBalanceLkr: 0,
    isActive: true
  },
  {
    id: 'c0000000-0000-0000-0000-000000000004',
    tenantId: PILOT_TENANT_ID,
    customerCode: 'CUST-004',
    customerType: 'hospital',
    name: 'Wattala Medicare Nursing Home',
    contactPerson: 'Maintenance Engineer Perera',
    primaryPhone: '+94112930400',
    secondaryPhone: '+94771122334',
    email: 'maintenance@wattalamedicare.lk',
    billingAddress: '210 Negombo Road, Wattala',
    serviceAddress: '210 Negombo Road, Wattala',
    city: 'Wattala',
    district: 'Gampaha',
    paymentTermsDays: 30,
    currentOutstandingBalanceLkr: 42000.0,
    isActive: true
  }
];

export const PILOT_DISPOSAL_SITES: DisposalSite[] = [
  {
    id: 's0000000-0000-0000-0000-000000000001',
    tenantId: PILOT_TENANT_ID,
    siteCode: 'WDB-RADDOLUGAMA',
    name: 'Water Board Treatment Plant Raddolugama',
    siteType: 'municipal_plant',
    locationAddress: 'Raddolugama Treatment Complex, Raddolugama',
    chargeBasis: 'per_trip',
    standardFeeLkr: 1500.0,
    isActive: true
  },
  {
    id: 's0000000-0000-0000-0000-000000000002',
    tenantId: PILOT_TENANT_ID,
    siteCode: 'WDB-EKALA',
    name: 'Water Board Treatment Plant Ekala',
    siteType: 'municipal_plant',
    locationAddress: 'Industrial Zone Ekala, Ja-Ela',
    chargeBasis: 'per_trip',
    standardFeeLkr: 1800.0,
    isActive: true
  },
  {
    id: 's0000000-0000-0000-0000-000000000003',
    tenantId: PILOT_TENANT_ID,
    siteCode: 'JA-ELA-GARDEN',
    name: 'Ja-Ela Agricultural Sludge Discharge Garden',
    siteType: 'agricultural_garden',
    locationAddress: 'Kandana Road, Ja-Ela',
    chargeBasis: 'free',
    standardFeeLkr: 0.0,
    isActive: true
  }
];

export const PILOT_STOCK_TANKS: StockTank[] = [
  {
    id: 'k0000000-0000-0000-0000-000000000001',
    tenantId: PILOT_TENANT_ID,
    tankCode: 'TANK-01',
    tankName: 'Yard Holding Tank A',
    location: 'Ja-Ela Depot',
    maxCapacityLiters: 20000,
    currentVolumeLiters: 4500,
    warningThresholdLiters: 16000,
    criticalThresholdLiters: 19000,
    lastMeasuredAt: '2026-11-24T08:00:00Z',
    isActive: true
  },
  {
    id: 'k0000000-0000-0000-0000-000000000002',
    tenantId: PILOT_TENANT_ID,
    tankCode: 'TANK-02',
    tankName: 'Yard Holding Tank B',
    location: 'Ja-Ela Depot',
    maxCapacityLiters: 30000,
    currentVolumeLiters: 8000,
    warningThresholdLiters: 24000,
    criticalThresholdLiters: 28500,
    lastMeasuredAt: '2026-11-24T08:00:00Z',
    isActive: true
  }
];

export const PILOT_SERVICE_ZONES: ServiceZone[] = [
  {
    id: 'z0000000-0000-0000-0000-000000000001',
    tenantId: PILOT_TENANT_ID,
    zoneCode: 'ZONE-JAELA',
    zoneName: 'Ja-Ela & Kandana Central',
    baseCity: 'Ja-Ela',
    district: 'Gampaha',
    baseDistanceRadiusKm: 10,
    perKmExtraRateLkr: 250.0,
    isActive: true
  },
  {
    id: 'z0000000-0000-0000-0000-000000000002',
    tenantId: PILOT_TENANT_ID,
    zoneCode: 'ZONE-COASTAL',
    zoneName: 'Wattala & Pamunugama Coastal',
    baseCity: 'Wattala',
    district: 'Gampaha',
    baseDistanceRadiusKm: 15,
    perKmExtraRateLkr: 300.0,
    isActive: true
  }
];

export const PILOT_PRICING_RULES: PricingRule[] = [
  {
    id: 'p0000000-0000-0000-0000-000000000001',
    tenantId: PILOT_TENANT_ID,
    ruleName: 'Standard Commercial 5000L Load',
    customerType: 'commercial',
    pricingModel: 'per_load',
    basePriceLkr: 19000.0,
    standardCapacityLiters: 5000,
    hoseExtensionPerFootLkr: 150.0,
    isActive: true
  },
  {
    id: 'p0000000-0000-0000-0000-000000000002',
    tenantId: PILOT_TENANT_ID,
    ruleName: 'Residential Septic Tank Gully Service',
    customerType: 'residential',
    pricingModel: 'per_load',
    basePriceLkr: 14000.0,
    standardCapacityLiters: 4000,
    hoseExtensionPerFootLkr: 100.0,
    isActive: true
  }
];

export const PILOT_JOBS: Job[] = [
  {
    id: 'j0000000-0000-0000-0000-000000000001',
    tenantId: PILOT_TENANT_ID,
    jobNumber: 'DW-JOB-2026-001',
    customerId: 'c0000000-0000-0000-0000-000000000001',
    vehicleId: 'v0000000-0000-0000-0000-000000000001',
    driverId: 'e0000000-0000-0000-0000-000000000001',
    disposalSiteId: 's0000000-0000-0000-0000-000000000001',
    jobDate: '2026-11-24',
    loadsCompleted: 2,
    litersPumped: 10000,
    serviceStatus: 'completed',
    customerTurnSalaryRateLkr: 1000.0,
    driverSalaryTurnCredited: true,
    preSuctionPhotoUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=400&q=80',
    postSuctionPhotoUrl: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=400&q=80'
  },
  {
    id: 'j0000000-0000-0000-0000-000000000002',
    tenantId: PILOT_TENANT_ID,
    jobNumber: 'DW-JOB-2026-002',
    customerId: 'c0000000-0000-0000-0000-000000000002',
    vehicleId: 'v0000000-0000-0000-0000-000000000002',
    driverId: 'e0000000-0000-0000-0000-000000000002',
    disposalSiteId: 's0000000-0000-0000-0000-000000000002',
    jobDate: '2026-11-24',
    loadsCompleted: 1,
    litersPumped: 6000,
    serviceStatus: 'pumping',
    customerTurnSalaryRateLkr: 1000.0,
    driverSalaryTurnCredited: false,
    preSuctionPhotoUrl: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=400&q=80'
  },
  {
    id: 'j0000000-0000-0000-0000-000000000003',
    tenantId: PILOT_TENANT_ID,
    jobNumber: 'DW-JOB-2026-003',
    customerId: 'c0000000-0000-0000-0000-000000000003',
    vehicleId: 'v0000000-0000-0000-0000-000000000001',
    driverId: 'e0000000-0000-0000-0000-000000000001',
    jobDate: '2026-11-24',
    loadsCompleted: 0,
    litersPumped: 0,
    serviceStatus: 'scheduled',
    customerTurnSalaryRateLkr: 1000.0,
    driverSalaryTurnCredited: false
  }
];

export const PILOT_JOB_STAGES: JobStage[] = [
  {
    id: 'stg-001',
    tenantId: PILOT_TENANT_ID,
    jobId: 'j0000000-0000-0000-0000-000000000001',
    stageName: 'dispatched',
    stageTimestamp: '2026-11-24T07:30:00Z',
    odometerKm: 48210
  },
  {
    id: 'stg-002',
    tenantId: PILOT_TENANT_ID,
    jobId: 'j0000000-0000-0000-0000-000000000001',
    stageName: 'arrived_on_site',
    stageTimestamp: '2026-11-24T08:00:00Z',
    odometerKm: 48225
  },
  {
    id: 'stg-003',
    tenantId: PILOT_TENANT_ID,
    jobId: 'j0000000-0000-0000-0000-000000000001',
    stageName: 'suction_completed',
    stageTimestamp: '2026-11-24T09:30:00Z',
    odometerKm: 48225
  },
  {
    id: 'stg-004',
    tenantId: PILOT_TENANT_ID,
    jobId: 'j0000000-0000-0000-0000-000000000001',
    stageName: 'discharge_completed',
    stageTimestamp: '2026-11-24T10:45:00Z',
    odometerKm: 48250
  }
];

export const PILOT_INVOICES: Invoice[] = [
  {
    id: 'inv-001',
    tenantId: PILOT_TENANT_ID,
    invoiceNumber: 'INV-2026-001',
    customerId: 'c0000000-0000-0000-0000-000000000001',
    jobId: 'j0000000-0000-0000-0000-000000000001',
    issueDate: '2026-11-24',
    dueDate: '2026-12-09',
    subtotalLkr: 38000.0, // 2 loads @ 19,000
    discountLkr: 0.0,
    taxLkr: 0.0,
    totalAmountLkr: 38000.0,
    paidAmountLkr: 38000.0,
    outstandingBalanceLkr: 0.0,
    paymentStatus: 'paid'
  },
  {
    id: 'inv-002',
    tenantId: PILOT_TENANT_ID,
    invoiceNumber: 'INV-2026-002',
    customerId: 'c0000000-0000-0000-0000-000000000002',
    issueDate: '2026-11-20',
    dueDate: '2026-11-27',
    subtotalLkr: 25000.0,
    discountLkr: 0.0,
    taxLkr: 0.0,
    totalAmountLkr: 25000.0,
    paidAmountLkr: 0.0,
    outstandingBalanceLkr: 25000.0,
    paymentStatus: 'unpaid'
  }
];

export const PILOT_PAYMENTS: Payment[] = [
  {
    id: 'pay-001',
    tenantId: PILOT_TENANT_ID,
    paymentNumber: 'PAY-2026-001',
    customerId: 'c0000000-0000-0000-0000-000000000001',
    paymentDate: '2026-11-24',
    amountLkr: 38000.0,
    allocatedAmountLkr: 38000.0,
    unallocatedAmountLkr: 0.0,
    paymentMethod: 'cash',
    collectedByDriverId: 'e0000000-0000-0000-0000-000000000001',
    isPreviousPendingCollection: false,
    currentJobId: 'j0000000-0000-0000-0000-000000000001'
  }
];

export const PILOT_CASH_HANDOVERS: CashHandover[] = [
  {
    id: 'hnd-001',
    tenantId: PILOT_TENANT_ID,
    handoverNumber: 'HND-2026-001',
    driverId: 'e0000000-0000-0000-0000-000000000001',
    shiftDate: '2026-11-24',
    totalCashCollectedLkr: 38000.0,
    deductionsApprovedOnRoadLkr: 0.0,
    netCashHandedOverLkr: 38000.0,
    verificationStatus: 'verified'
  }
];

export const PILOT_FUEL_LOGS: FuelLog[] = [
  {
    id: 'fuel-001',
    tenantId: PILOT_TENANT_ID,
    vehicleId: 'v0000000-0000-0000-0000-000000000001',
    driverId: 'e0000000-0000-0000-0000-000000000001',
    refuelDate: '2026-11-24',
    litersFilled: 45.0,
    costPerLiterLkr: 320.0,
    totalCostLkr: 14400.0,
    currentOdometerKm: 48200,
    fuelStationName: 'Ceypetco Filling Station, Ja-Ela',
    isVerified: true
  }
];
