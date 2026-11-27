/**
 * Customers Persistent Repository (`public.customers`)
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, RepositoryError } = require('./base-repository');

function mapCustomerFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    customerCode: row.customer_code,
    customerType: row.customer_type,
    name: row.name,
    contactPerson: row.contact_person ?? null,
    primaryPhone: row.primary_phone,
    secondaryPhone: row.secondary_phone ?? null,
    email: row.email ?? null,
    billingAddress: row.billing_address,
    serviceAddress: row.service_address,
    city: row.city,
    district: row.district,
    province: row.province ?? null,
    latitude: row.latitude !== null && row.latitude !== undefined ? toNumber(row.latitude, null) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? toNumber(row.longitude, null) : null,
    paymentTermsDays: toNumber(row.payment_terms_days, 0),
    currentOutstandingBalanceLkr: toNumber(row.current_outstanding_balance_lkr, 0),
    isActive: row.is_active !== false,
    notes: row.notes ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

class CustomersRepository {
  constructor(client) {
    this.client = client;
  }

  async list(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('customers')
      .select('*')
      .eq('tenant_id', tid)
      .order('created_at', { ascending: false });

    if (filters.customerType && filters.customerType !== 'all') {
      query = query.eq('customer_type', filters.customerType);
    }
    if (filters.isActive !== undefined) {
      query = query.eq('is_active', filters.isActive);
    }
    if (filters.search) {
      const term = String(filters.search).trim();
      if (term) {
        query = query.or(`name.ilike.%${term}%,customer_code.ilike.%${term}%,primary_phone.ilike.%${term}%,city.ilike.%${term}%`);
      }
    }

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list customers');
    return (data || []).map(mapCustomerFromDb);
  }

  async getById(tenantId, id) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('customers')
      .select('*')
      .eq('tenant_id', tid)
      .eq('id', id)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to fetch customer');
    return mapCustomerFromDb(data);
  }

  async create(tenantId, input) {
    const tid = requireTenantId(tenantId);
    if (!input || !input.name || !input.primaryPhone || !input.serviceAddress) {
      throw new RepositoryError('Customer name, primaryPhone, and serviceAddress are required.', 'VALIDATION_ERROR', 400);
    }

    let customerCode = input.customerCode;
    if (!customerCode) {
      const existing = await this.list(tid);
      customerCode = `CUST-${String(existing.length + 1).padStart(3, '0')}`;
    }

    const payload = {
      tenant_id: tid,
      customer_code: customerCode,
      customer_type: input.customerType || 'commercial',
      name: String(input.name).trim(),
      contact_person: input.contactPerson || null,
      primary_phone: String(input.primaryPhone).trim(),
      secondary_phone: input.secondaryPhone || null,
      email: input.email || null,
      billing_address: input.billingAddress || input.serviceAddress,
      service_address: input.serviceAddress,
      city: input.city || 'Ja-Ela',
      district: input.district || 'Gampaha',
      province: input.province || null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      payment_terms_days: Number.isFinite(Number(input.paymentTermsDays)) ? Number(input.paymentTermsDays) : 0,
      current_outstanding_balance_lkr: 0,
      is_active: true,
      notes: input.notes || null
    };

    const { data, error } = await this.client
      .from('customers')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to create customer');
    return mapCustomerFromDb(data);
  }

  async update(tenantId, id, updates) {
    const tid = requireTenantId(tenantId);
    const dbUpdates = { updated_at: new Date().toISOString() };

    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.customerType !== undefined) dbUpdates.customer_type = updates.customerType;
    if (updates.contactPerson !== undefined) dbUpdates.contact_person = updates.contactPerson;
    if (updates.primaryPhone !== undefined) dbUpdates.primary_phone = updates.primaryPhone;
    if (updates.secondaryPhone !== undefined) dbUpdates.secondary_phone = updates.secondaryPhone;
    if (updates.email !== undefined) dbUpdates.email = updates.email;
    if (updates.billingAddress !== undefined) dbUpdates.billing_address = updates.billingAddress;
    if (updates.serviceAddress !== undefined) dbUpdates.service_address = updates.serviceAddress;
    if (updates.city !== undefined) dbUpdates.city = updates.city;
    if (updates.district !== undefined) dbUpdates.district = updates.district;
    if (updates.paymentTermsDays !== undefined) dbUpdates.payment_terms_days = Number(updates.paymentTermsDays);
    if (updates.currentOutstandingBalanceLkr !== undefined) {
      dbUpdates.current_outstanding_balance_lkr = Math.max(0, Number(updates.currentOutstandingBalanceLkr));
    }
    if (updates.isActive !== undefined) dbUpdates.is_active = Boolean(updates.isActive);
    if (updates.notes !== undefined) dbUpdates.notes = updates.notes;

    const { data, error } = await this.client
      .from('customers')
      .update(dbUpdates)
      .eq('tenant_id', tid)
      .eq('id', id)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to update customer');
    return mapCustomerFromDb(data);
  }
}

module.exports = {
  CustomersRepository,
  mapCustomerFromDb
};
