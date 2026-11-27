/**
 * Fuel Logs Persistent Repository (`public.fuel_logs`)
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, RepositoryError } = require('./base-repository');

function mapFuelLogFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    vehicleId: row.vehicle_id,
    driverId: row.driver_id,
    refuelDate: row.refuel_date ? String(row.refuel_date).split('T')[0] : new Date().toISOString().split('T')[0],
    litersFilled: toNumber(row.liters_filled, 0),
    costPerLiterLkr: toNumber(row.cost_per_liter_lkr, 0),
    totalCostLkr: toNumber(row.total_cost_lkr, 0),
    currentOdometerKm: toNumber(row.current_odometer_km, 0),
    previousOdometerKm: row.previous_odometer_km !== null && row.previous_odometer_km !== undefined ? toNumber(row.previous_odometer_km, null) : null,
    fuelStationName: row.fuel_station_name,
    paymentMethod: row.payment_method || 'company_cash',
    odometerPhotoUrl: row.odometer_photo_url ?? null,
    meterPhotoAfterUrl: row.meter_photo_after_url ?? null,
    isVerified: Boolean(row.is_verified),
    verifiedBy: row.verified_by ?? null,
    notes: row.notes ?? null,
    createdAt: row.created_at
  };
}

class FuelLogsRepository {
  constructor(client) {
    this.client = client;
  }

  async list(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('fuel_logs')
      .select('*')
      .eq('tenant_id', tid)
      .order('refuel_date', { ascending: false });

    if (filters.vehicleId) query = query.eq('vehicle_id', filters.vehicleId);
    if (filters.driverId) query = query.eq('driver_id', filters.driverId);

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list fuel logs');
    return (data || []).map(mapFuelLogFromDb);
  }

  async create(tenantId, input) {
    const tid = requireTenantId(tenantId);
    const liters = toNumber(input && input.litersFilled, 0);
    const rawTotal = toNumber(input && input.totalCostLkr, 0);
    const rawRate = toNumber(input && input.costPerLiterLkr, 0);
    const total = rawTotal > 0 ? rawTotal : toNumber(liters * rawRate, 0);
    const rate = rawRate > 0 ? rawRate : (liters > 0 && total > 0 ? Number((total / liters).toFixed(2)) : 0);

    if (!input || !input.vehicleId || !input.driverId || liters <= 0 || total <= 0) {
      throw new RepositoryError('Fuel log requires vehicleId, driverId, positive litersFilled, and positive totalCostLkr.', 'VALIDATION_ERROR', 400);
    }

    const payload = {
      tenant_id: tid,
      vehicle_id: input.vehicleId,
      driver_id: input.driverId,
      refuel_date: input.refuelDate || new Date().toISOString(),
      liters_filled: liters,
      cost_per_liter_lkr: rate,
      total_cost_lkr: total,
      current_odometer_km: toNumber(input.currentOdometerKm, 0),
      previous_odometer_km: input.previousOdometerKm ?? null,
      fuel_station_name: input.fuelStationName || 'Field Refuel',
      payment_method: input.paymentMethod || 'company_cash',
      odometer_photo_url: input.odometerPhotoUrl || null,
      meter_photo_after_url: input.meterPhotoAfterUrl || null,
      is_verified: input.isVerified !== undefined ? Boolean(input.isVerified) : true,
      verified_by: input.verifiedBy || null,
      notes: input.notes || null
    };

    const { data, error } = await this.client
      .from('fuel_logs')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to record fuel log');
    return mapFuelLogFromDb(data);
  }
}

module.exports = {
  FuelLogsRepository,
  mapFuelLogFromDb
};
