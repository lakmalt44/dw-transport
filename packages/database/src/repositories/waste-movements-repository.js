/**
 * Waste Movements & Disposal Credits Persistent Repository
 * Tables: `public.waste_movements`, `public.disposal_site_credits`
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, RepositoryError } = require('./base-repository');

function mapWasteMovementFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    movementType: row.movement_type,
    sourceType: row.source_type,
    sourceJobId: row.source_job_id ?? null,
    sourceTankId: row.source_tank_id ?? null,
    destinationType: row.destination_type,
    destinationSiteId: row.destination_site_id ?? null,
    destinationTankId: row.destination_tank_id ?? null,
    vehicleId: row.vehicle_id,
    driverId: row.driver_id,
    helperId: row.helper_id ?? null,
    volumeLiters: toNumber(row.volume_liters, 0),
    movementDate: row.movement_date,
    disposalFeePaidLkr: toNumber(row.disposal_fee_paid_lkr, 0),
    receiptVoucherNumber: row.receipt_voucher_number ?? null,
    driverTurnSalaryRateLkr: toNumber(row.driver_turn_salary_rate_lkr, 0),
    isTurnSalaryCredited: Boolean(row.is_turn_salary_credited),
    notes: row.notes ?? null,
    createdAt: row.created_at
  };
}

function mapDisposalCreditFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    disposalSiteId: row.disposal_site_id,
    transactionType: row.transaction_type,
    amountLkr: toNumber(row.amount_lkr, 0),
    tripsCredited: toNumber(row.trips_credited, 0),
    tripsRemaining: toNumber(row.trips_remaining, 0),
    runningBalanceLkr: toNumber(row.running_balance_lkr, 0),
    referenceNumber: row.reference_number ?? null,
    bankReceiptUrl: row.bank_receipt_url ?? null,
    transactionDate: row.transaction_date,
    notes: row.notes ?? null,
    createdAt: row.created_at
  };
}

class WasteMovementsRepository {
  constructor(client) {
    this.client = client;
  }

  async list(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('waste_movements')
      .select('*')
      .eq('tenant_id', tid)
      .order('movement_date', { ascending: false });

    if (filters.driverId) query = query.eq('driver_id', filters.driverId);
    if (filters.destinationSiteId) query = query.eq('destination_site_id', filters.destinationSiteId);
    if (filters.destinationTankId) query = query.eq('destination_tank_id', filters.destinationTankId);
    if (filters.sourceJobId) query = query.eq('source_job_id', filters.sourceJobId);

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list waste movements');
    return (data || []).map(mapWasteMovementFromDb);
  }

  async create(tenantId, input) {
    const tid = requireTenantId(tenantId);
    const volumeLiters = toNumber(input.volumeLiters, 0);
    if (!input || !input.vehicleId || !input.driverId || volumeLiters <= 0) {
      throw new RepositoryError('Unloading record requires vehicleId, driverId, and positive volumeLiters.', 'VALIDATION_ERROR', 400);
    }

    const payload = {
      tenant_id: tid,
      movement_type: input.movementType || 'bowser_to_site',
      source_type: input.sourceType || 'customer_job',
      source_job_id: input.sourceJobId || null,
      source_tank_id: input.sourceTankId || null,
      destination_type: input.destinationType || 'disposal_site',
      destination_site_id: input.destinationSiteId || null,
      destination_tank_id: input.destinationTankId || null,
      vehicle_id: input.vehicleId,
      driver_id: input.driverId,
      helper_id: input.helperId || null,
      volume_liters: Math.round(volumeLiters),
      movement_date: input.movementDate || new Date().toISOString(),
      disposal_fee_paid_lkr: toNumber(input.disposalFeePaidLkr, 0),
      receipt_voucher_number: input.receiptVoucherNumber || null,
      driver_turn_salary_rate_lkr: toNumber(input.driverTurnSalaryRateLkr, 0),
      is_turn_salary_credited: Boolean(input.isTurnSalaryCredited),
      notes: input.notes || null
    };

    const { data, error } = await this.client
      .from('waste_movements')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to create unloading transaction');
    return mapWasteMovementFromDb(data);
  }

  async listSiteCredits(tenantId, disposalSiteId = null) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('disposal_site_credits')
      .select('*')
      .eq('tenant_id', tid)
      .order('transaction_date', { ascending: false });

    if (disposalSiteId) query = query.eq('disposal_site_id', disposalSiteId);
    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to query disposal site credits');
    return (data || []).map(mapDisposalCreditFromDb);
  }
}

module.exports = {
  WasteMovementsRepository,
  mapWasteMovementFromDb,
  mapDisposalCreditFromDb
};
