/**
 * Cash Handovers Persistent Repository (`public.cash_handovers`)
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, RepositoryError } = require('./base-repository');

function mapCashHandoverFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    handoverNumber: row.handover_number,
    driverId: row.driver_id,
    shiftDate: row.shift_date,
    totalCashCollectedLkr: toNumber(row.total_cash_collected_lkr, 0),
    deductionsApprovedOnRoadLkr: toNumber(row.deductions_approved_on_road_lkr, 0),
    netCashHandedOverLkr: toNumber(row.net_cash_handed_over_lkr, 0),
    receivedByUserId: row.received_by_user_id ?? null,
    verificationStatus: row.verification_status,
    discrepancyAmountLkr: toNumber(row.discrepancy_amount_lkr, 0),
    discrepancyNotes: row.discrepancy_notes ?? null,
    verifiedAt: row.verified_at ?? null,
    notes: row.notes ?? null,
    createdAt: row.created_at
  };
}

class CashHandoversRepository {
  constructor(client) {
    this.client = client;
  }

  async list(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('cash_handovers')
      .select('*')
      .eq('tenant_id', tid)
      .order('created_at', { ascending: false });

    if (filters.driverId) query = query.eq('driver_id', filters.driverId);
    if (filters.verificationStatus) query = query.eq('verification_status', filters.verificationStatus);

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list cash handovers');
    return (data || []).map(mapCashHandoverFromDb);
  }

  async getById(tenantId, id) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('cash_handovers')
      .select('*')
      .eq('tenant_id', tid)
      .eq('id', id)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to fetch cash handover');
    return mapCashHandoverFromDb(data);
  }

  async create(tenantId, input) {
    const tid = requireTenantId(tenantId);
    if (!input || !input.driverId) {
      throw new RepositoryError('Cash handover requires driverId.', 'VALIDATION_ERROR', 400);
    }

    let handoverNumber = input.handoverNumber;
    if (!handoverNumber) {
      const existing = await this.list(tid);
      handoverNumber = `HND-2026-${String(existing.length + 1).padStart(3, '0')}`;
    }

    const total = Math.max(0, toNumber(input.totalCashCollectedLkr ?? input.amountLkr, 0));
    const deductions = Math.max(0, toNumber(input.deductionsApprovedOnRoadLkr, 0));
    const net = Math.max(0, toNumber(input.netCashHandedOverLkr ?? (total - deductions), 0));

    const payload = {
      tenant_id: tid,
      handover_number: handoverNumber,
      driver_id: input.driverId,
      shift_date: input.shiftDate || new Date().toISOString().split('T')[0],
      total_cash_collected_lkr: total,
      deductions_approved_on_road_lkr: deductions,
      net_cash_handed_over_lkr: net,
      verification_status: 'pending',
      notes: input.notes || null
    };

    const { data, error } = await this.client
      .from('cash_handovers')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to submit cash handover');
    return mapCashHandoverFromDb(data);
  }

  async verify(tenantId, handoverId, options = {}) {
    const tid = requireTenantId(tenantId);
    const dbUpdates = {
      verification_status: options.status || 'verified',
      verified_at: new Date().toISOString()
    };

    if (options.receivedByUserId) dbUpdates.received_by_user_id = options.receivedByUserId;
    if (options.discrepancyAmountLkr !== undefined) dbUpdates.discrepancy_amount_lkr = toNumber(options.discrepancyAmountLkr, 0);
    if (options.discrepancyNotes !== undefined) dbUpdates.discrepancy_notes = options.discrepancyNotes;

    const { data, error } = await this.client
      .from('cash_handovers')
      .update(dbUpdates)
      .eq('tenant_id', tid)
      .eq('id', handoverId)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to verify cash handover');
    return mapCashHandoverFromDb(data);
  }
}

module.exports = {
  CashHandoversRepository,
  mapCashHandoverFromDb
};
