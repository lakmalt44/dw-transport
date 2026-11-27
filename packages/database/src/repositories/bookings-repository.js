/**
 * Bookings Persistent Repository (`public.bookings`)
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, RepositoryError } = require('./base-repository');

function mapBookingFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    bookingNumber: row.booking_number,
    customerId: row.customer_id,
    serviceDate: row.service_date,
    preferredTimeSlot: row.preferred_time_slot ?? null,
    estimatedLoads: toNumber(row.estimated_loads, 1),
    serviceAddress: row.service_address,
    city: row.city,
    district: row.district,
    latitude: row.latitude !== null && row.latitude !== undefined ? toNumber(row.latitude, null) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? toNumber(row.longitude, null) : null,
    assignedVehicleId: row.assigned_vehicle_id ?? null,
    assignedDriverId: row.assigned_driver_id ?? null,
    assignedHelperId: row.assigned_helper_id ?? null,
    bookingStatus: row.booking_status,
    cancellationReason: row.cancellation_reason ?? null,
    customerNotes: row.customer_notes ?? null,
    internalNotes: row.internal_notes ?? null,
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

class BookingsRepository {
  constructor(client) {
    this.client = client;
  }

  async list(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('bookings')
      .select('*')
      .eq('tenant_id', tid)
      .order('service_date', { ascending: false });

    if (filters.bookingStatus) {
      query = query.eq('booking_status', filters.bookingStatus);
    }
    if (filters.customerId) {
      query = query.eq('customer_id', filters.customerId);
    }
    if (filters.driverId) {
      query = query.eq('assigned_driver_id', filters.driverId);
    }

    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list bookings');
    return (data || []).map(mapBookingFromDb);
  }

  async getById(tenantId, id) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('bookings')
      .select('*')
      .eq('tenant_id', tid)
      .eq('id', id)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to fetch booking');
    return mapBookingFromDb(data);
  }

  async create(tenantId, input) {
    const tid = requireTenantId(tenantId);
    if (!input || !input.customerId || !input.serviceAddress) {
      throw new RepositoryError('Booking customerId and serviceAddress are required.', 'VALIDATION_ERROR', 400);
    }

    let bookingNumber = input.bookingNumber;
    if (!bookingNumber) {
      const existing = await this.list(tid);
      bookingNumber = `BK-2026-${String(existing.length + 1).padStart(3, '0')}`;
    }

    const payload = {
      tenant_id: tid,
      booking_number: bookingNumber,
      customer_id: input.customerId,
      service_date: input.serviceDate || new Date().toISOString().split('T')[0],
      preferred_time_slot: input.preferredTimeSlot || null,
      estimated_loads: Math.max(1, toNumber(input.estimatedLoads, 1)),
      service_address: input.serviceAddress,
      city: input.city || 'Ja-Ela',
      district: input.district || 'Gampaha',
      assigned_vehicle_id: input.assignedVehicleId || null,
      assigned_driver_id: input.assignedDriverId || null,
      assigned_helper_id: input.assignedHelperId || null,
      booking_status: input.bookingStatus || 'pending',
      customer_notes: input.customerNotes || null,
      internal_notes: input.internalNotes || null,
      created_by: input.createdBy || null
    };

    const { data, error } = await this.client
      .from('bookings')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to create booking');
    return mapBookingFromDb(data);
  }

  async update(tenantId, id, updates) {
    const tid = requireTenantId(tenantId);
    const dbUpdates = { updated_at: new Date().toISOString() };

    if (updates.bookingStatus !== undefined) dbUpdates.booking_status = updates.bookingStatus;
    if (updates.assignedVehicleId !== undefined) dbUpdates.assigned_vehicle_id = updates.assignedVehicleId;
    if (updates.assignedDriverId !== undefined) dbUpdates.assigned_driver_id = updates.assignedDriverId;
    if (updates.assignedHelperId !== undefined) dbUpdates.assigned_helper_id = updates.assignedHelperId;
    if (updates.cancellationReason !== undefined) dbUpdates.cancellation_reason = updates.cancellationReason;
    if (updates.internalNotes !== undefined) dbUpdates.internal_notes = updates.internalNotes;

    const { data, error } = await this.client
      .from('bookings')
      .update(dbUpdates)
      .eq('tenant_id', tid)
      .eq('id', id)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to update booking');
    return mapBookingFromDb(data);
  }
}

module.exports = {
  BookingsRepository,
  mapBookingFromDb
};
