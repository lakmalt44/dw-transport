/**
 * Repository Interfaces and Query Helpers
 * Gully Bowser & Wastewater Management System
 */

import { SupabaseClient } from '@supabase/supabase-js';

export interface ITenantRepository {
  getTenantById(id: string): Promise<any>;
  getBusinessProfile(tenantId: string): Promise<any>;
  isSubscriptionReadOnly(tenantId: string): Promise<boolean>;
}

export class TenantRepository implements ITenantRepository {
  constructor(private client: SupabaseClient) {}

  async getTenantById(id: string) {
    const { data, error } = await this.client
      .from('tenants')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  }

  async getBusinessProfile(tenantId: string) {
    const { data, error } = await this.client
      .from('business_profile')
      .select('*')
      .eq('tenant_id', tenantId)
      .single();
    if (error) throw error;
    return data;
  }

  async isSubscriptionReadOnly(tenantId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('tenants')
      .select('subscription_status, read_only_mode')
      .eq('id', tenantId)
      .single();
    if (error || !data) return true;
    return data.subscription_status === 'read_only' || data.read_only_mode === true;
  }
}

export class EmployeeRepository {
  constructor(private client: SupabaseClient) {}

  async getEmployeeById(tenantId: string, employeeId: string) {
    const { data, error } = await this.client
      .from('employees')
      .select('*, employee_salary_profiles(*)')
      .eq('tenant_id', tenantId)
      .eq('id', employeeId)
      .single();
    if (error) throw error;
    return data;
  }

  async listEmployees(tenantId: string, status?: string) {
    let query = this.client
      .from('employees')
      .select('*')
      .eq('tenant_id', tenantId);

    if (status) {
      query = query.eq('employment_status', status);
    }
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }
}

// Re-export modular persistent repositories implemented in ./repositories/
// eslint-disable-next-line @typescript-eslint/no-var-requires
const persistentRepos = require('./repositories/index.js');
export const {
  RepositoryError,
  CustomersRepository,
  BookingsRepository,
  JobsRepository,
  FleetRepository,
  InvoicesRepository,
  PaymentsRepository,
  CashHandoversRepository,
  FuelLogsRepository
} = persistentRepos;
