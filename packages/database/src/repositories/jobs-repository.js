/**
 * Jobs, Job Stages & Audit Logs Persistent Repository
 * Tables: `public.jobs`, `public.job_stages`, `public.audit_logs`
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, RepositoryError } = require('./base-repository');

function mapJobFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    jobNumber: row.job_number,
    bookingId: row.booking_id ?? null,
    customerId: row.customer_id,
    vehicleId: row.vehicle_id,
    driverId: row.driver_id,
    helperId: row.helper_id ?? null,
    disposalSiteId: row.disposal_site_id ?? null,
    jobDate: row.job_date,
    startTime: row.start_time ?? null,
    completionTime: row.completion_time ?? null,
    loadsCompleted: toNumber(row.loads_completed, 0),
    litersPumped: toNumber(row.liters_pumped, 0),
    odometerStartKm: row.odometer_start_km !== null && row.odometer_start_km !== undefined ? toNumber(row.odometer_start_km, null) : null,
    odometerEndKm: row.odometer_end_km !== null && row.odometer_end_km !== undefined ? toNumber(row.odometer_end_km, null) : null,
    totalKmRun: row.total_km_run !== null && row.total_km_run !== undefined ? toNumber(row.total_km_run, null) : null,
    serviceStatus: row.service_status,
    customerTurnSalaryRateLkr: toNumber(row.customer_turn_salary_rate_lkr, 1000.0),
    driverSalaryTurnCredited: Boolean(row.driver_salary_turn_credited),
    preSuctionPhotoUrl: row.pre_suction_photo_url ?? null,
    postSuctionPhotoUrl: row.post_suction_photo_url ?? null,
    customerSignatureUrl: row.customer_signature_url ?? null,
    notes: row.notes ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapJobStageFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    jobId: row.job_id,
    stageName: row.stage_name,
    stageTimestamp: row.stage_timestamp,
    latitude: row.latitude !== null && row.latitude !== undefined ? toNumber(row.latitude, null) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? toNumber(row.longitude, null) : null,
    odometerKm: row.odometer_km !== null && row.odometer_km !== undefined ? toNumber(row.odometer_km, null) : null,
    notes: row.notes ?? null
  };
}

function mapAuditLogFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    actorId: row.actor_id ?? null,
    action: row.action,
    entityName: row.entity_name,
    entityId: row.entity_id ?? null,
    changes: row.changes ?? null,
    ipAddress: row.ip_address ?? null,
    createdAt: row.created_at
  };
}

class JobsRepository {
  constructor(client) {
    this.client = client;
  }

  async list(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('jobs')
      .select('*')
      .eq('tenant_id', tid)
      .order('created_at', { ascending: false });

    if (filters.driverId) query = query.eq('driver_id', filters.driverId);
    if (filters.vehicleId) query = query.eq('vehicle_id', filters.vehicleId);
    if (filters.customerId) query = query.eq('customer_id', filters.customerId);
    if (filters.serviceStatus) query = query.eq('service_status', filters.serviceStatus);
    if (filters.jobDate) query = query.eq('job_date', filters.jobDate);

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list jobs');
    return (data || []).map(mapJobFromDb);
  }

  async getById(tenantId, id) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('jobs')
      .select('*')
      .eq('tenant_id', tid)
      .eq('id', id)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to fetch job');
    return mapJobFromDb(data);
  }

  async create(tenantId, input) {
    const tid = requireTenantId(tenantId);
    if (!input || !input.customerId || !input.vehicleId || !input.driverId) {
      throw new RepositoryError('Job requires customerId, vehicleId, and driverId.', 'VALIDATION_ERROR', 400);
    }

    let jobNumber = input.jobNumber;
    if (!jobNumber) {
      const existing = await this.list(tid);
      jobNumber = `DW-JOB-2026-${String(existing.length + 1).padStart(3, '0')}`;
    }

    const payload = {
      tenant_id: tid,
      job_number: jobNumber,
      booking_id: input.bookingId || null,
      customer_id: input.customerId,
      vehicle_id: input.vehicleId,
      driver_id: input.driverId,
      helper_id: input.helperId || null,
      disposal_site_id: input.disposalSiteId || null,
      job_date: input.jobDate || new Date().toISOString().split('T')[0],
      loads_completed: toNumber(input.loadsCompleted, 0),
      liters_pumped: toNumber(input.litersPumped, 0),
      service_status: 'scheduled',
      customer_turn_salary_rate_lkr: toNumber(input.customerTurnSalaryRateLkr, 1000.0),
      driver_salary_turn_credited: false,
      notes: input.notes || null
    };

    const { data, error } = await this.client
      .from('jobs')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to create job');
    return mapJobFromDb(data);
  }

  /**
   * Updates a job cleanly.
   * Respects Migration 022 SEC-004 trigger (`trg_enforce_job_update_invariants`):
   * when options.isDriverRole is true, never modifies driver_salary_turn_credited or salary rate.
   */
  async update(tenantId, id, updates, options = {}) {
    const tid = requireTenantId(tenantId);
    const { isDriverRole = false } = options;
    const dbUpdates = { updated_at: new Date().toISOString() };

    if (updates.serviceStatus !== undefined) dbUpdates.service_status = updates.serviceStatus;
    if (updates.preSuctionPhotoUrl !== undefined) dbUpdates.pre_suction_photo_url = updates.preSuctionPhotoUrl;
    if (updates.postSuctionPhotoUrl !== undefined) dbUpdates.post_suction_photo_url = updates.postSuctionPhotoUrl;
    if (updates.customerSignatureUrl !== undefined) dbUpdates.customer_signature_url = updates.customerSignatureUrl;
    if (updates.litersPumped !== undefined) dbUpdates.liters_pumped = toNumber(updates.litersPumped, 0);
    if (updates.loadsCompleted !== undefined) dbUpdates.loads_completed = toNumber(updates.loadsCompleted, 0);
    if (updates.odometerStartKm !== undefined) dbUpdates.odometer_start_km = toNumber(updates.odometerStartKm, null);
    if (updates.odometerEndKm !== undefined) dbUpdates.odometer_end_km = toNumber(updates.odometerEndKm, null);
    if (updates.startTime !== undefined) dbUpdates.start_time = updates.startTime;
    if (updates.completionTime !== undefined) dbUpdates.completion_time = updates.completionTime;
    if (updates.disposalSiteId !== undefined) dbUpdates.disposal_site_id = updates.disposalSiteId;
    if (updates.notes !== undefined) dbUpdates.notes = updates.notes;

    if (!isDriverRole) {
      if (updates.driverSalaryTurnCredited !== undefined) {
        dbUpdates.driver_salary_turn_credited = Boolean(updates.driverSalaryTurnCredited);
      }
      if (updates.customerTurnSalaryRateLkr !== undefined) {
        dbUpdates.customer_turn_salary_rate_lkr = toNumber(updates.customerTurnSalaryRateLkr, 1000.0);
      }
      if (updates.driverId !== undefined) dbUpdates.driver_id = updates.driverId;
      if (updates.vehicleId !== undefined) dbUpdates.vehicle_id = updates.vehicleId;
    }

    const { data, error } = await this.client
      .from('jobs')
      .update(dbUpdates)
      .eq('tenant_id', tid)
      .eq('id', id)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to update job');
    return mapJobFromDb(data);
  }

  async listStages(tenantId, jobId) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('job_stages')
      .select('*')
      .eq('tenant_id', tid)
      .eq('job_id', jobId)
      .order('stage_timestamp', { ascending: true });

    if (error) handleSupabaseError(error, 'Failed to fetch job stages');
    return (data || []).map(mapJobStageFromDb);
  }

  async addStage(tenantId, stageInput) {
    const tid = requireTenantId(tenantId);
    const payload = {
      tenant_id: tid,
      job_id: stageInput.jobId,
      stage_name: stageInput.stageName,
      stage_timestamp: stageInput.stageTimestamp || new Date().toISOString(),
      latitude: stageInput.latitude ?? null,
      longitude: stageInput.longitude ?? null,
      odometer_km: stageInput.odometerKm ?? null,
      notes: stageInput.notes || null
    };

    const { data, error } = await this.client
      .from('job_stages')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to insert job stage');
    return mapJobStageFromDb(data);
  }

  async recordAudit(tenantId, auditInput) {
    const tid = requireTenantId(tenantId);
    const payload = {
      tenant_id: tid,
      actor_id: auditInput.actorId || null,
      action: auditInput.action,
      entity_name: auditInput.entityName,
      entity_id: auditInput.entityId || null,
      changes: auditInput.changes || null,
      ip_address: auditInput.ipAddress || null,
      user_agent: auditInput.userAgent || null
    };

    const { data, error } = await this.client
      .from('audit_logs')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to record audit log');
    return mapAuditLogFromDb(data);
  }

  async listAuditLogs(tenantId, entityName = null) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('audit_logs')
      .select('*')
      .eq('tenant_id', tid)
      .order('created_at', { ascending: false })
      .limit(100);

    if (entityName) query = query.eq('entity_name', entityName);
    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to fetch audit logs');
    return (data || []).map(mapAuditLogFromDb);
  }
}

module.exports = {
  JobsRepository,
  mapJobFromDb,
  mapJobStageFromDb,
  mapAuditLogFromDb
};
