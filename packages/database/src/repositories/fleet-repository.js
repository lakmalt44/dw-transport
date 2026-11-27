/**
 * Fleet, Drivers/Employees, Disposal Sites & Stock Tanks Persistent Repository
 * Tables: `public.vehicles`, `public.employees`, `public.disposal_sites`, `public.stock_tanks`
 * Gully Bowser & Wastewater Management System
 */

const { requireTenantId, handleSupabaseError, toNumber, RepositoryError } = require('./base-repository');

function mapVehicleFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    registrationNumber: row.registration_number,
    vehicleType: row.vehicle_type,
    make: row.make,
    model: row.model,
    manufactureYear: row.manufacture_year ?? null,
    tankCapacityLiters: toNumber(row.tank_capacity_liters, 5000),
    fuelType: row.fuel_type || 'diesel',
    currentOdometerKm: toNumber(row.current_odometer_km, 0),
    assignedDriverId: row.assigned_driver_id ?? null,
    assignedHelperId: row.assigned_helper_id ?? null,
    customerTurnSalaryRateLkr: toNumber(row.customer_turn_salary_rate_lkr, 1000.0),
    stockTankTurnSalaryRateLkr: toNumber(row.stock_tank_turn_salary_rate_lkr, 500.0),
    isOperational: row.is_operational !== false,
    isActive: row.is_active !== false
  };
}

function mapDriverFromDb(row, vehicles = []) {
  if (!row) return null;
  const authorizedVehicles = vehicles.filter(
    v => v.id === row.assigned_vehicle_id || v.assignedDriverId === row.id
  );
  const assignedVehicle = authorizedVehicles[0] || vehicles.find(v => v.id === row.assigned_vehicle_id);
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id ?? null,
    fullName: row.full_name,
    callingName: row.calling_name,
    employeeNumber: row.employee_number,
    designation: row.designation,
    phone: row.phone_primary,
    nicNumber: row.nic_number,
    drivingLicenseNumber: row.driving_license_number ?? null,
    drivingLicenseExpiry: row.driving_license_expiry ?? null,
    branchName: row.department || 'Operations',
    assignedVehicleId: row.assigned_vehicle_id ?? (assignedVehicle ? assignedVehicle.id : null),
    assignedVehicleReg: assignedVehicle ? assignedVehicle.registrationNumber : null,
    authorizedVehicleIds: authorizedVehicles.map(v => v.id),
    status: row.employment_status
  };
}

function mapDisposalSiteFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    siteCode: row.site_code,
    name: row.name,
    siteType: row.site_type,
    locationAddress: row.location_address,
    chargeBasis: row.charge_basis,
    standardFeeLkr: toNumber(row.standard_fee_lkr, 0),
    isActive: row.is_active !== false
  };
}

function mapStockTankFromDb(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenant_id,
    tankCode: row.tank_code,
    tankName: row.tank_name,
    location: row.location,
    maxCapacityLiters: toNumber(row.max_capacity_liters, 0),
    currentVolumeLiters: toNumber(row.current_volume_liters, 0),
    warningThresholdLiters: row.warning_threshold_liters ?? null,
    criticalThresholdLiters: row.critical_threshold_liters ?? null,
    lastMeasuredAt: row.last_measured_at,
    isActive: row.is_active !== false
  };
}

class FleetRepository {
  constructor(client) {
    this.client = client;
  }

  async listVehicles(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('vehicles')
      .select('*')
      .eq('tenant_id', tid)
      .order('registration_number', { ascending: true });

    if (filters.isActive !== undefined) query = query.eq('is_active', filters.isActive);
    const { data, error } = await query;
    if (error) handleSupabaseError(error, 'Failed to list vehicles');
    return (data || []).map(mapVehicleFromDb);
  }

  async getVehicleById(tenantId, id) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('vehicles')
      .select('*')
      .eq('tenant_id', tid)
      .eq('id', id)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to fetch vehicle');
    return mapVehicleFromDb(data);
  }

  async createVehicle(tenantId, input) {
    const tid = requireTenantId(tenantId);
    if (!input || !input.registrationNumber || !input.make || !input.model) {
      throw new RepositoryError('Vehicle registrationNumber, make, and model are required.', 'VALIDATION_ERROR', 400);
    }
    const payload = {
      tenant_id: tid,
      registration_number: input.registrationNumber,
      vehicle_type: input.vehicleType || 'gully_bowser',
      make: input.make,
      model: input.model,
      manufacture_year: input.manufactureYear || null,
      tank_capacity_liters: toNumber(input.tankCapacityLiters, 5000),
      fuel_type: input.fuelType || 'diesel',
      current_odometer_km: toNumber(input.currentOdometerKm, 0),
      assigned_driver_id: input.assignedDriverId || null,
      assigned_helper_id: input.assignedHelperId || null,
      customer_turn_salary_rate_lkr: toNumber(input.customerTurnSalaryRateLkr, 1000.0),
      stock_tank_turn_salary_rate_lkr: toNumber(input.stockTankTurnSalaryRateLkr, 500.0),
      is_operational: input.isOperational !== false,
      is_active: true
    };
    const { data, error } = await this.client
      .from('vehicles')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to create vehicle');
    return mapVehicleFromDb(data);
  }

  async updateVehicle(tenantId, id, updates) {
    const tid = requireTenantId(tenantId);
    const dbUpdates = { updated_at: new Date().toISOString() };
    if (updates.currentOdometerKm !== undefined) dbUpdates.current_odometer_km = toNumber(updates.currentOdometerKm, 0);
    if (updates.assignedDriverId !== undefined) dbUpdates.assigned_driver_id = updates.assignedDriverId;
    if (updates.isOperational !== undefined) dbUpdates.is_operational = Boolean(updates.isOperational);
    if (updates.isActive !== undefined) dbUpdates.is_active = Boolean(updates.isActive);

    const { data, error } = await this.client
      .from('vehicles')
      .update(dbUpdates)
      .eq('tenant_id', tid)
      .eq('id', id)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to update vehicle');
    return mapVehicleFromDb(data);
  }

  async listDrivers(tenantId, filters = {}) {
    const tid = requireTenantId(tenantId);
    let query = this.client
      .from('employees')
      .select('*')
      .eq('tenant_id', tid)
      .order('employee_number', { ascending: true });

    if (filters.employmentStatus) {
      query = query.eq('employment_status', filters.employmentStatus);
    }

    const [{ data: empRows, error: empErr }, vehicles] = await Promise.all([
      query,
      this.listVehicles(tid).catch(() => [])
    ]);

    if (empErr) handleSupabaseError(empErr, 'Failed to list employees/drivers');
    return (empRows || [])
      .filter(e => !filters.onlyDrivers || String(e.designation || '').toLowerCase().includes('driver'))
      .map(row => mapDriverFromDb(row, vehicles));
  }

  async getDriverById(tenantId, id) {
    const tid = requireTenantId(tenantId);
    const [{ data, error }, vehicles] = await Promise.all([
      this.client
        .from('employees')
        .select('*')
        .eq('tenant_id', tid)
        .eq('id', id)
        .maybeSingle(),
      this.listVehicles(tid).catch(() => [])
    ]);
    if (error) handleSupabaseError(error, 'Failed to fetch employee/driver');
    return mapDriverFromDb(data, vehicles);
  }

  async getDriverByUserId(tenantId, userId) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('employees')
      .select('*')
      .eq('tenant_id', tid)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to resolve employee for user');
    if (!data) return null;
    const vehicles = await this.listVehicles(tid).catch(() => []);
    return mapDriverFromDb(data, vehicles);
  }

  async createEmployee(tenantId, input) {
    const tid = requireTenantId(tenantId);
    if (!input || !input.fullName || !input.nicNumber || !input.phone) {
      throw new RepositoryError('Employee fullName, nicNumber, and phone are required.', 'VALIDATION_ERROR', 400);
    }
    const payload = {
      tenant_id: tid,
      user_id: input.userId || null,
      employee_number: input.employeeNumber || `EMP-${Date.now().toString().slice(-4)}`,
      full_name: input.fullName,
      calling_name: input.callingName || input.fullName.split(' ')[0],
      nic_number: input.nicNumber,
      designation: input.designation || 'Bowser Driver',
      department: input.department || 'Operations',
      employment_type: input.employmentType || 'permanent',
      employment_status: input.status || 'active',
      account_status: 'active',
      phone_primary: input.phone,
      driving_license_number: input.drivingLicenseNumber || null,
      joined_date: input.joinedDate || new Date().toISOString().split('T')[0],
      assigned_vehicle_id: input.assignedVehicleId || null
    };

    const { data, error } = await this.client
      .from('employees')
      .insert(payload)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to create employee');
    return mapDriverFromDb(data, []);
  }

  async updateEmployee(tenantId, id, updates) {
    const tid = requireTenantId(tenantId);
    const dbUpdates = { updated_at: new Date().toISOString() };
    if (updates.fullName !== undefined) dbUpdates.full_name = updates.fullName;
    if (updates.callingName !== undefined) dbUpdates.calling_name = updates.callingName;
    if (updates.phone !== undefined) dbUpdates.phone_primary = updates.phone;
    if (updates.status !== undefined) dbUpdates.employment_status = updates.status;
    if (updates.assignedVehicleId !== undefined) dbUpdates.assigned_vehicle_id = updates.assignedVehicleId;

    const { data, error } = await this.client
      .from('employees')
      .update(dbUpdates)
      .eq('tenant_id', tid)
      .eq('id', id)
      .select()
      .single();

    if (error) handleSupabaseError(error, 'Failed to update employee');
    return mapDriverFromDb(data, []);
  }

  async listDisposalSites(tenantId) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('disposal_sites')
      .select('*')
      .eq('tenant_id', tid)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) handleSupabaseError(error, 'Failed to list disposal sites');
    return (data || []).map(mapDisposalSiteFromDb);
  }

  async listStockTanks(tenantId) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('stock_tanks')
      .select('*')
      .eq('tenant_id', tid)
      .eq('is_active', true)
      .order('tank_code', { ascending: true });

    if (error) handleSupabaseError(error, 'Failed to list stock tanks');
    return (data || []).map(mapStockTankFromDb);
  }

  async getSalaryProfileByEmployeeId(tenantId, employeeId) {
    const tid = requireTenantId(tenantId);
    const { data, error } = await this.client
      .from('employee_salary_profiles')
      .select('*')
      .eq('tenant_id', tid)
      .eq('employee_id', employeeId)
      .maybeSingle();

    if (error) handleSupabaseError(error, 'Failed to fetch employee salary profile');
    if (!data) return null;
    return {
      id: data.id,
      employeeId: data.employee_id,
      salaryFrequency: data.salary_frequency,
      basicSalaryLkr: toNumber(data.basic_salary_lkr, 0),
      dailyRateLkr: toNumber(data.daily_rate_lkr, 0),
      turnRateCustomerTurnLkr: data.turn_rate_customer_turn_lkr !== null && data.turn_rate_customer_turn_lkr !== undefined
        ? toNumber(data.turn_rate_customer_turn_lkr, null)
        : null,
      turnRateStockTankTurnLkr: data.turn_rate_stock_tank_turn_lkr !== null && data.turn_rate_stock_tank_turn_lkr !== undefined
        ? toNumber(data.turn_rate_stock_tank_turn_lkr, null)
        : null,
      fixedAllowanceLkr: toNumber(data.fixed_allowance_lkr, 0),
      isActive: data.is_active !== false
    };
  }
}

module.exports = {
  FleetRepository,
  mapVehicleFromDb,
  mapDriverFromDb,
  mapDisposalSiteFromDb,
  mapStockTankFromDb
};
