/**
 * Platform & Multi-Tenant Types
 * Gully Bowser & Wastewater Management System
 */

export type SubscriptionStatus = 'active' | 'overdue' | 'grace_period' | 'read_only' | 'suspended' | 'cancelled' | 'renewed';

export interface Tenant {
  id: string;
  businessName: string;
  legalName?: string | null;
  businessRegistrationNumber?: string | null;
  taxIdentificationNumber?: string | null;
  contactEmail: string;
  contactPhone: string;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  province?: string | null;
  postalCode?: string | null;
  country?: string | null;
  subscriptionStatus: SubscriptionStatus;
  gracePeriodEndsAt?: string | null;
  readOnlyMode: boolean;
  isPilotTenant: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  id: string;
  tierName: 'Silver' | 'Gold' | 'Premium';
  monthlyFeeLkr: number;
  maxVehicles: number;
  maxUsers: number;
  maxBranches: number;
  storageLimitMb: number;
  isActive: boolean;
}

export interface BusinessProfile {
  id: string;
  tenantId: string;
  companyName: string;
  brandName?: string | null;
  registrationNumber?: string | null;
  vatNumber?: string | null;
  taxIdentificationNumber?: string | null;
  primaryPhone: string;
  email: string;
  addressLine1: string;
  city: string;
  district: string;
}
