/**
 * Authentication, Profiles & RBAC Types
 * Gully Bowser & Wastewater Management System
 */

export type AccountStatus = 'active' | 'suspended' | 'blocked' | 'deleted';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  callingName?: string | null;
  phoneNumber: string;
  nicNumber?: string | null;
  drivingLicenseNumber?: string | null;
  avatarUrl?: string | null;
  accountStatus: AccountStatus;
  isSuperAdmin: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface TenantRole {
  id: string;
  tenantId: string;
  roleKey: 'tenant_owner' | 'admin' | 'driver' | 'helper' | 'accountant' | string;
  roleName: string;
  description?: string | null;
  isSystemDefault: boolean;
  isActive: boolean;
}

export interface TenantMembership {
  id: string;
  tenantId: string;
  userId: string;
  roleId: string;
  branchId?: string | null;
  isDefaultTenant: boolean;
  isActive: boolean;
}

export interface PermissionDefinition {
  id: string;
  module: string;
  action: string;
  name: string;
  description?: string | null;
}
