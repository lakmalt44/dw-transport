/**
 * Customers, Service Zones & Pricing Types
 * Gully Bowser & Wastewater Management System
 */

export interface Customer {
  id: string;
  tenantId: string;
  customerCode: string;
  customerType: 'residential' | 'commercial' | 'industrial' | 'municipal' | 'hospital' | 'hotel';
  name: string;
  contactPerson?: string | null;
  primaryPhone: string;
  secondaryPhone?: string | null;
  email?: string | null;
  billingAddress: string;
  serviceAddress: string;
  city: string;
  district: string;
  latitude?: number | null;
  longitude?: number | null;
  paymentTermsDays: number;
  currentOutstandingBalanceLkr: number;
  isActive: boolean;
}

export interface ServiceZone {
  id: string;
  tenantId: string;
  zoneCode: string;
  zoneName: string;
  baseCity: string;
  district: string;
  baseDistanceRadiusKm: number;
  perKmExtraRateLkr: number;
  isActive: boolean;
}

export interface PricingRule {
  id: string;
  tenantId: string;
  ruleName: string;
  customerType: 'residential' | 'commercial' | 'industrial' | 'municipal' | 'all';
  pricingModel: 'per_load' | 'per_liter' | 'fixed_contract' | 'hourly';
  basePriceLkr: number;
  standardCapacityLiters: number;
  hoseExtensionPerFootLkr: number;
  isActive: boolean;
}
