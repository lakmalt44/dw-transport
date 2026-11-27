/**
 * Payments & Payment Allocations Persistent Repository
 * Tables: `public.payments`, `public.payment_allocations`
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, isValidUuid, RepositoryError } = require('./base-repository');

function mapPaymentFromDb(row) {
  if (!row) return null;
  const amount = toNumber(row.amount_lkr, 0);
  const allocated = toNumber(row.allocated_amount_lkr, 0);
  return {
    id: row.id,
    tenantId: row.tenant_id,
    paymentNumber: row.payment_number,
    customerId: row.customer_id,
    paymentDate: row.payment_date,
    amountLkr: amount,
    allocatedAmountLkr: allocated,
    unallocatedAmountLkr: row.unallocated_amount_lkr !== undefined && row.unallocated_amount_lkr !== null
      ? toNumber(row.unallocated_amount_lkr, Math.max(0, amount - allocated))
      : Math.max(0, amount - allocated),
    paymentMethod: row.payment_method,
    chequeNumber: row.cheque_number ?? null,
    chequeBank: row.cheque_bank ?? null,
    bankReference: row.bank_reference ?? null,
    collectedByDriverId: row.collected_by_driver_id ?? null,
    isPreviousPendingCollection: Boolean(row.is_previous_pending_collection),
    currentJobId: row.current_job_id ?? null,
    receivedBy: row.received_by ?? null,
    notes: row.notes ?? null,
    createdAt: row.created_at
  };
}

function mapPaymentAllocationFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    paymentId: row.payment_id,
    invoiceId: row.invoice_id,
    allocatedAmountLkr: toNumber(row.allocated_amount_lkr, 0),
    allocatedBy: row.allocated_by,
    allocatedAt: row.allocated_at
  };
}

class PaymentsRepository {
  constructor(client) {
    this.client = client;
  }

  async list(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('payments')
      .select('*')
      .eq('tenant_id', tid)
      .order('created_at', { ascending: false });

    if (filters.customerId) query = query.eq('customer_id', filters.customerId);
    if (filters.collectedByDriverId) query = query.eq('collected_by_driver_id', filters.collectedByDriverId);
    if (filters.currentJobId) query = query.eq('current_job_id', filters.currentJobId);

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list payments');
    return (data || []).map(mapPaymentFromDb);
  }

  async getById(tenantId, id) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('payments')
      .select('*')
      .eq('tenant_id', tid)
      .eq('id', id)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to fetch payment');
    return mapPaymentFromDb(data);
  }

  async create(tenantId, input) {
    const tid = requireTenantId(tenantId);
    const amount = toNumber(input.amountLkr, 0);
    if (!input || !input.customerId || amount <= 0) {
      throw new RepositoryError('Payment requires customerId and positive amountLkr.', 'VALIDATION_ERROR', 400);
    }

    let paymentNumber = input.paymentNumber;
    if (!paymentNumber) {
      const existing = await this.list(tid);
      paymentNumber = `PAY-2026-${String(existing.length + 1).padStart(3, '0')}`;
    }

    // Never send generated column `unallocated_amount_lkr`
    const payload = {
      tenant_id: tid,
      payment_number: paymentNumber,
      customer_id: input.customerId,
      payment_date: input.paymentDate || new Date().toISOString().split('T')[0],
      amount_lkr: amount,
      allocated_amount_lkr: toNumber(input.allocatedAmountLkr, 0),
      payment_method: input.paymentMethod || 'cash',
      cheque_number: input.chequeNumber || null,
      cheque_bank: input.chequeBank || null,
      bank_reference: input.bankReference || null,
      collected_by_driver_id: input.collectedByDriverId || null,
      is_previous_pending_collection: Boolean(input.isPreviousPendingCollection),
      current_job_id: input.currentJobId || null,
      received_by: input.receivedBy || null,
      notes: input.notes || null
    };

    const { data, error } = await this.client
      .from('payments')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to record payment');
    return mapPaymentFromDb(data);
  }

  async updateAllocatedAmount(tenantId, paymentId, allocatedAmountLkr) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('payments')
      .update({ allocated_amount_lkr: toNumber(allocatedAmountLkr, 0) })
      .eq('tenant_id', tid)
      .eq('id', paymentId)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to update allocated amount on payment');
    return mapPaymentFromDb(data);
  }

  async listAllocations(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('payment_allocations')
      .select('*')
      .eq('tenant_id', tid)
      .order('allocated_at', { ascending: false });

    if (filters.paymentId) query = query.eq('payment_id', filters.paymentId);
    if (filters.invoiceId) query = query.eq('invoice_id', filters.invoiceId);

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list payment allocations');
    return (data || []).map(mapPaymentAllocationFromDb);
  }

  async createAllocation(tenantId, { paymentId, invoiceId, allocatedAmountLkr, allocatedBy }) {
    const tid = requireTenantId(tenantId);
    if (!isValidUuid(allocatedBy)) {
      throw new RepositoryError(
        'Payment allocation requires a valid authenticated profile UUID (allocated_by NOT NULL constraint).',
        'PROFILE_REQUIRED_FOR_ALLOCATION',
        400
      );
    }

    const payload = {
      tenant_id: tid,
      payment_id: paymentId,
      invoice_id: invoiceId,
      allocated_amount_lkr: toNumber(allocatedAmountLkr, 0),
      allocated_by: allocatedBy
    };

    const { data, error } = await this.client
      .from('payment_allocations')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to record payment allocation');
    return mapPaymentAllocationFromDb(data);
  }
}

module.exports = {
  PaymentsRepository,
  mapPaymentFromDb,
  mapPaymentAllocationFromDb
};
