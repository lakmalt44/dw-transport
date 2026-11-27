/**
 * Supabase Persistent Storage Adapter (DW_STORAGE_MODE=supabase)
 * Gully Bowser & Wastewater Management System
 *
 * Strictly executes real Supabase queries using authenticated user-scoped clients
 * (for RLS enforcement) or explicit server admin clients (when invoked on trusted backend).
 * Never silently falls back to MemoryStorageAdapter on errors or missing config.
 */

const { getDatabaseConfig, validateSupabaseConfig, ConfigurationError } = require('../env');
const { createAdminClient, createUserClient, testSupabaseConnection } = require('../client');
const {
  normalizeLoadFraction,
  resolveConfiguredTurnRate,
  computeGovernmentPlantBalance,
  computeDriverCompanyCashSummary,
  computeDriverSalarySummary
} = require('../pilot-ledger-helpers');
const {
  RepositoryError,
  isValidUuid,
  handleSupabaseError,
  CustomersRepository,
  BookingsRepository,
  JobsRepository,
  FleetRepository,
  InvoicesRepository,
  PaymentsRepository,
  CashHandoversRepository,
  FuelLogsRepository,
  WasteMovementsRepository
} = require('../repositories');

class SupabaseStorageAdapter {
  constructor(options = {}) {
    this.mode = 'supabase';
    this.config = options.config || getDatabaseConfig();

    // Validate URL & anon key immediately when Supabase mode is initialized
    validateSupabaseConfig(this.config, { requireServiceRole: Boolean(options.requireServiceRole) });

    this.defaultClient = options.client || null;
    this.cachedTenantId = isValidUuid(this.config.tenantId) ? this.config.tenantId : null;
  }

  _getClient(context = {}) {
    if (context.client) return context.client;
    if (context.accessToken) {
      return createUserClient(this.config.supabaseUrl, this.config.supabaseAnonKey, context.accessToken);
    }
    if (this.defaultClient) return this.defaultClient;

    // Server-side fallback ONLY if trusted server has SERVICE_ROLE_KEY and is not in a browser
    if (typeof window === 'undefined' && this.config.supabaseServiceRoleKey) {
      return createAdminClient(this.config.supabaseUrl, this.config.supabaseServiceRoleKey);
    }

    throw new ConfigurationError(
      'Authenticated user session (Bearer token) or trusted server SUPABASE_SERVICE_ROLE_KEY is required in supabase storage mode.',
      ['SUPABASE_SERVICE_ROLE_KEY']
    );
  }

  async _resolveTenantId(context = {}, client) {
    if (context.tenantId) {
      if (!isValidUuid(context.tenantId)) {
        throw new RepositoryError('Invalid tenantId UUID format.', 'INVALID_TENANT_ID', 400);
      }
      return context.tenantId;
    }

    if (this.cachedTenantId) return this.cachedTenantId;

    // Look up active pilot tenant or caller's visible tenant via RLS
    const { data, error } = await client
      .from('tenants')
      .select('id, is_pilot_tenant, is_active')
      .eq('is_active', true)
      .order('is_pilot_tenant', { ascending: false })
      .limit(1);

    if (error) handleSupabaseError(error, 'Failed to resolve tenant in Supabase');
    if (!data || data.length === 0) {
      throw new RepositoryError(
        'No active tenant found in Supabase database. Ensure tenant provisioning or DW_TENANT_ID is configured.',
        'TENANT_NOT_FOUND',
        404
      );
    }

    this.cachedTenantId = data[0].id;
    return this.cachedTenantId;
  }

  _repos(client) {
    return {
      customers: new CustomersRepository(client),
      bookings: new BookingsRepository(client),
      jobs: new JobsRepository(client),
      fleet: new FleetRepository(client),
      invoices: new InvoicesRepository(client),
      payments: new PaymentsRepository(client),
      handovers: new CashHandoversRepository(client),
      fuelLogs: new FuelLogsRepository(client),
      wasteMovements: new WasteMovementsRepository(client)
    };
  }

  async testConnection(context = {}) {
    const client = this._getClient(context);
    return testSupabaseConnection(client);
  }

  resetToSeed() {
    throw new RepositoryError(
      'Reset to demo seed is disabled when DW_STORAGE_MODE=supabase to protect persistent database records.',
      'OPERATION_NOT_PERMITTED_IN_SUPABASE_MODE',
      403
    );
  }

  async checkSeedSafety(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const [customers, vehicles, drivers, disposalSites] = await Promise.all([
      repos.customers.list(tenantId),
      repos.fleet.listVehicles(tenantId),
      repos.fleet.listDrivers(tenantId),
      repos.fleet.listDisposalSites(tenantId)
    ]);

    return {
      tenantId,
      tenantExists: true,
      counts: {
        customers: customers.length,
        vehicles: vehicles.length,
        drivers: drivers.length,
        disposalSites: disposalSites.length
      }
    };
  }

  // --- Drivers ---
  async _hydrateDriversWithAuditOverrides(tenantId, repos, drivers) {
    const logs = await repos.jobs.listAuditLogs(tenantId, 'employees').catch(() => []);
    const latestSwitchByDriver = new Map();
    for (const l of logs) {
      if (l.action === 'DRIVER_VEHICLE_SWITCHED' && l.entityId && !latestSwitchByDriver.has(l.entityId)) {
        latestSwitchByDriver.set(l.entityId, l.changes || {});
      }
    }
    return drivers.map(d => {
      const sw = latestSwitchByDriver.get(d.id);
      if (!sw) return d;
      return {
        ...d,
        assignedVehicleId: sw.newVehicleId || d.assignedVehicleId,
        assignedVehicleReg: sw.newVehicleReg || d.assignedVehicleReg
      };
    });
  }

  async getDrivers(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const drivers = await repos.fleet.listDrivers(tenantId);
    return this._hydrateDriversWithAuditOverrides(tenantId, repos, drivers);
  }

  async getDriverById(id, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const driver = await repos.fleet.getDriverById(tenantId, id);
    if (!driver) return null;
    const hydrated = await this._hydrateDriversWithAuditOverrides(tenantId, repos, [driver]);
    return hydrated[0];
  }

  async switchActiveVehicle(driverId, vehicleId, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const driver = await this.getDriverById(driverId, context);
    if (!driver) throw new RepositoryError(`Driver not found: ${driverId}`, 'NOT_FOUND', 404);
    const vehicle = await repos.fleet.getVehicleById(tenantId, vehicleId);
    if (!vehicle || vehicle.isActive === false) {
      throw new RepositoryError(`Vehicle not found or inactive: ${vehicleId}`, 'NOT_FOUND', 404);
    }
    if (Array.isArray(driver.authorizedVehicleIds) && driver.authorizedVehicleIds.length > 0 && !driver.authorizedVehicleIds.includes(vehicleId)) {
      throw new RepositoryError(`Driver is not authorized for vehicle ${vehicle.registrationNumber}.`, 'FORBIDDEN', 403);
    }
    const previousVehicleId = driver.assignedVehicleId || null;
    const previousVehicleReg = driver.assignedVehicleReg || null;
    const switchedAt = new Date().toISOString();
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'DRIVER_VEHICLE_SWITCHED',
      entityName: 'employees',
      entityId: driver.id,
      changes: {
        driverId: driver.id,
        previousVehicleId,
        previousVehicleReg,
        newVehicleId: vehicle.id,
        newVehicleReg: vehicle.registrationNumber,
        switchedAt
      }
    });
    return {
      driver: { ...driver, assignedVehicleId: vehicle.id, assignedVehicleReg: vehicle.registrationNumber },
      activeVehicle: vehicle,
      previousVehicleId,
      previousVehicleReg,
      switchedAt
    };
  }

  // --- Vehicles ---
  async getVehicles(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).fleet.listVehicles(tenantId);
  }

  async getVehicleById(id, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).fleet.getVehicleById(tenantId, id);
  }

  async updateVehicleOdometer(vehicleId, newKm, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const fleet = this._repos(client).fleet;
    const current = await fleet.getVehicleById(tenantId, vehicleId);
    if (current && newKm > current.currentOdometerKm) {
      return fleet.updateVehicle(tenantId, vehicleId, { currentOdometerKm: newKm });
    }
    return current;
  }

  // --- Customers ---
  async getCustomers(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).customers.list(tenantId, filters);
  }

  async getCustomerById(id, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).customers.getById(tenantId, id);
  }

  async createCustomer(input, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).customers.create(tenantId, input);
  }

  async updateCustomer(id, updates, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).customers.update(tenantId, id, updates);
  }

  // --- Bookings ---
  async getBookings(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).bookings.list(tenantId, filters);
  }

  async createBooking(input, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).bookings.create(tenantId, {
      ...input,
      createdBy: context.userId || null
    });
  }

  // --- Disposal Sites & Tanks ---
  async getDisposalSites(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).fleet.listDisposalSites(tenantId);
  }

  async getStockTanks(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).fleet.listStockTanks(tenantId);
  }

  // --- Jobs & Job Stages ---
  async _hydrateJobsWithAuditMeta(tenantId, repos, jobs) {
    const logs = await repos.jobs.listAuditLogs(tenantId, 'jobs').catch(() => []);
    const priceByJob = new Map();
    const acceptedByJob = new Map();
    const loadByJob = new Map();
    for (const l of logs) {
      const ch = l.changes || {};
      if (!l.entityId) continue;
      if ((l.action === 'JOB_CREATED' || l.action === 'JOB_ASSIGNED') && ch.jobPriceLkr !== undefined && ch.jobPriceLkr !== null && !priceByJob.has(l.entityId)) {
        priceByJob.set(l.entityId, Number(ch.jobPriceLkr));
      }
      if (l.action === 'JOB_ACCEPTED' && !acceptedByJob.has(l.entityId)) {
        acceptedByJob.set(l.entityId, ch.acceptedAt || l.createdAt);
      }
      if (l.action && l.action.startsWith('JOB_STATUS_') && ch.loadFraction !== undefined && !loadByJob.has(l.entityId)) {
        loadByJob.set(l.entityId, { fraction: ch.loadFraction, label: ch.loadFractionLabel });
      }
    }
    return jobs.map(j => ({
      ...j,
      jobPriceLkr: priceByJob.has(j.id) ? priceByJob.get(j.id) : (j.jobPriceLkr ?? null),
      acceptedAt: acceptedByJob.get(j.id) || null,
      loadFraction: loadByJob.has(j.id) ? loadByJob.get(j.id).fraction : 1,
      loadFractionLabel: loadByJob.has(j.id) ? loadByJob.get(j.id).label : 'Full Load'
    }));
  }

  async getJobs(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const jobs = await repos.jobs.list(tenantId, filters);
    return this._hydrateJobsWithAuditMeta(tenantId, repos, jobs);
  }

  async getJobById(id, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const job = await repos.jobs.getById(tenantId, id);
    if (!job) return null;
    const hydrated = await this._hydrateJobsWithAuditMeta(tenantId, repos, [job]);
    return hydrated[0];
  }

  async getJobsByDriver(driverId, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const jobs = await repos.jobs.list(tenantId, { driverId });
    return this._hydrateJobsWithAuditMeta(tenantId, repos, jobs);
  }

  async createJob(input, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      throw new RepositoryError('Only administrators or dispatchers may create jobs or set job pricing.', 'FORBIDDEN', 403);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    let currentOdo = 0;
    const [vehicle, salaryProfile] = await Promise.all([
      repos.fleet.getVehicleById(tenantId, input.vehicleId),
      repos.fleet.getSalaryProfileByEmployeeId(tenantId, input.driverId).catch(() => null)
    ]);
    if (vehicle) currentOdo = vehicle.currentOdometerKm;

    const configuredRate = resolveConfiguredTurnRate({
      salaryProfile,
      job: input.customerTurnSalaryRateLkr !== undefined ? { customerTurnSalaryRateLkr: Number(input.customerTurnSalaryRateLkr) } : null,
      vehicle
    });
    if (configuredRate === null) {
      throw new RepositoryError('Driver or vehicle turn salary rate must be configured before creating a job.', 'CONFIGURATION_ERROR', 400);
    }

    const parsedJobPrice =
      input.jobPriceLkr !== undefined && input.jobPriceLkr !== null && input.jobPriceLkr !== ''
        ? Number(input.jobPriceLkr)
        : null;
    if (parsedJobPrice !== null && (Number.isNaN(parsedJobPrice) || parsedJobPrice < 0)) {
      throw new RepositoryError('Admin-set Job Price must be a valid non-negative LKR amount.', 'VALIDATION_ERROR', 400);
    }

    const norm = normalizeLoadFraction(input.loadFraction, null, null);
    const job = await repos.jobs.create(tenantId, {
      ...input,
      customerTurnSalaryRateLkr: configuredRate
    });

    await repos.jobs.addStage(tenantId, {
      jobId: job.id,
      stageName: 'dispatched',
      odometerKm: currentOdo
    });

    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'JOB_CREATED',
      entityName: 'jobs',
      entityId: job.id,
      changes: {
        jobNumber: job.jobNumber,
        driverId: job.driverId,
        vehicleId: job.vehicleId,
        loadFraction: norm.fraction,
        jobPriceLkr: parsedJobPrice
      }
    }).catch(() => {});

    return {
      ...job,
      jobPriceLkr: parsedJobPrice,
      acceptedAt: null,
      loadFraction: norm.fraction,
      loadFractionLabel: norm.label
    };
  }

  async assignJob(jobId, input = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const isDriverRole = Boolean(context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase()));
    if (isDriverRole) {
      throw new RepositoryError('Only administrators or dispatchers may assign drivers, vehicles, or job prices.', 'SECURITY_VIOLATION', 403);
    }

    const existing = await this.getJobById(jobId, context);
    if (!existing) {
      throw new RepositoryError(`Job not found: ${jobId}`, 'NOT_FOUND', 404);
    }

    const updates = {};
    if (input.driverId) updates.driverId = input.driverId;
    if (input.vehicleId) updates.vehicleId = input.vehicleId;
    if (input.disposalSiteId) updates.disposalSiteId = input.disposalSiteId;
    if (input.notes !== undefined) updates.notes = input.notes;

    const updatedJob = Object.keys(updates).length > 0
      ? await repos.jobs.update(tenantId, jobId, updates, { isDriverRole: false })
      : existing;

    const parsedJobPrice =
      input.jobPriceLkr !== undefined && input.jobPriceLkr !== null && input.jobPriceLkr !== ''
        ? Number(input.jobPriceLkr)
        : existing.jobPriceLkr ?? null;

    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'JOB_ASSIGNED',
      entityName: 'jobs',
      entityId: updatedJob.id,
      changes: {
        driverId: updatedJob.driverId,
        vehicleId: updatedJob.vehicleId,
        jobPriceLkr: parsedJobPrice
      }
    }).catch(() => {});

    return { ...updatedJob, jobPriceLkr: parsedJobPrice, acceptedAt: existing.acceptedAt || null };
  }

  async acceptJob(jobId, input = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const job = await this.getJobById(jobId, context);
    if (!job) throw new RepositoryError(`Job not found: ${jobId}`, 'NOT_FOUND', 404);
    if (!job.acceptedAt) {
      const acceptedAt = new Date().toISOString();
      await repos.jobs.recordAudit(tenantId, {
        actorId: context.userId || null,
        action: 'JOB_ACCEPTED',
        entityName: 'jobs',
        entityId: job.id,
        changes: { driverId: input.driverId || context.employeeId || job.driverId, acceptedAt }
      });
      return { ...job, acceptedAt };
    }
    return job;
  }

  async transitionJobStage(input, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const existing = await this.getJobById(input.jobId, context);
    if (!existing) {
      throw new RepositoryError(`Job not found: ${input.jobId}`, 'NOT_FOUND', 404);
    }

    const vehicle = await repos.fleet.getVehicleById(tenantId, existing.vehicleId).catch(() => null);
    const isDriverRole = Boolean(context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase()));
    const updates = {
      serviceStatus: input.newStatus
    };

    if (input.preSuctionPhotoUrl) updates.preSuctionPhotoUrl = input.preSuctionPhotoUrl;
    if (input.postSuctionPhotoUrl) updates.postSuctionPhotoUrl = input.postSuctionPhotoUrl;
    let loadMeta = null;
    if (input.loadFraction !== undefined && input.loadFraction !== null && input.loadFraction !== '') {
      loadMeta = normalizeLoadFraction(input.loadFraction, null, input.litersPumped);
      if (loadMeta.volumeLiters && loadMeta.volumeLiters > 0) updates.litersPumped = loadMeta.volumeLiters;
    }
    if (input.litersPumped !== undefined && input.litersPumped !== null && Number(input.litersPumped) > 0) {
      updates.litersPumped = Number(input.litersPumped);
    }
    if (input.loadsCompleted !== undefined && Number(input.loadsCompleted) > 0) updates.loadsCompleted = Number(input.loadsCompleted);
    if (input.notes !== undefined && String(input.notes).trim() !== '') updates.notes = String(input.notes).trim();

    if (input.newStatus === 'en_route' && !existing.startTime) {
      updates.startTime = new Date().toISOString();
      if (input.odometerKm) updates.odometerStartKm = input.odometerKm;
    }

    if (input.newStatus === 'completed') {
      updates.completionTime = new Date().toISOString();
      if (input.odometerKm) updates.odometerEndKm = input.odometerKm;

      // Only non-driver admins/server can mutate driverSalaryTurnCredited per SEC-004 trigger
      if (!isDriverRole) {
        updates.driverSalaryTurnCredited = true;
      }

      const loads = (updates.loadsCompleted || existing.loadsCompleted || 1);
      updates.loadsCompleted = loads;
    }

    const updatedJob = await repos.jobs.update(tenantId, input.jobId, updates, { isDriverRole });

    const stageNameMap = {
      scheduled: 'dispatched',
      en_route: 'dispatched',
      on_site: 'arrived_on_site',
      pumping: 'suction_started',
      dumping: 'arrived_at_disposal',
      completed: 'discharge_completed',
      failed_attempt: 'returned_to_depot',
      cancelled: 'returned_to_depot'
    };

    await repos.jobs.addStage(tenantId, {
      jobId: updatedJob.id,
      stageName: input.stageName || stageNameMap[input.newStatus] || 'dispatched',
      odometerKm: input.odometerKm ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      notes: input.notes ? String(input.notes).trim() : null
    });

    if (input.odometerKm) {
      await this.updateVehicleOdometer(updatedJob.vehicleId, input.odometerKm, context).catch(() => {});
    }

    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: `JOB_STATUS_${String(input.newStatus).toUpperCase()}`,
      entityName: 'jobs',
      entityId: updatedJob.id,
      changes: {
        from: existing.serviceStatus,
        to: input.newStatus,
        odometerKm: input.odometerKm,
        loadFraction: loadMeta ? loadMeta.fraction : null,
        loadFractionLabel: loadMeta ? loadMeta.label : null
      }
    }).catch(() => {});

    if (input.newStatus === 'completed') {
      await this._ensureSalaryAuditTransaction(tenantId, repos, updatedJob, vehicle, loadMeta).catch(() => {});
    }

    return {
      ...updatedJob,
      loadFraction: loadMeta ? loadMeta.fraction : 1,
      loadFractionLabel: loadMeta ? loadMeta.label : 'Full Load'
    };
  }

  async getJobStages(jobId, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).jobs.listStages(tenantId, jobId);
  }

  async getAuditLogs(entityName = null, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).jobs.listAuditLogs(tenantId, entityName);
  }

  // --- Invoicing & Invoice Items ---
  async getInvoices(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).invoices.list(tenantId);
  }

  async getInvoiceById(id, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).invoices.getById(tenantId, id);
  }

  async getInvoiceItems(invoiceId, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).invoices.listItems(tenantId, invoiceId);
  }

  async createInvoiceFromJob(jobId, ratePerLoadLkr, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const existing = await repos.invoices.getByJobId(tenantId, jobId);
    if (existing) return existing;

    const job = await this.getJobById(jobId, context);
    if (!job) throw new RepositoryError('Job not found', 'NOT_FOUND', 404);

    const customer = await repos.customers.getById(tenantId, job.customerId);
    const today = new Date().toISOString().split('T')[0];
    const terms = (customer && customer.paymentTermsDays) ? customer.paymentTermsDays : 7;
    const dueDate = new Date(Date.now() + terms * 86400000).toISOString().split('T')[0];

    const loads = Math.max(1, job.loadsCompleted || 1);
    const hasExplicitRate = ratePerLoadLkr !== undefined && ratePerLoadLkr !== null;
    const effectiveRate = hasExplicitRate
      ? Number(ratePerLoadLkr)
      : (job.jobPriceLkr !== undefined && job.jobPriceLkr !== null ? Number(job.jobPriceLkr) : 19000.0);
    const subtotal = (!hasExplicitRate && job.jobPriceLkr !== undefined && job.jobPriceLkr !== null)
      ? Number(job.jobPriceLkr)
      : loads * effectiveRate;

    const invoice = await repos.invoices.create(
      tenantId,
      {
        customerId: job.customerId,
        jobId: job.id,
        issueDate: today,
        dueDate,
        subtotalLkr: subtotal,
        discountLkr: 0,
        taxLkr: 0,
        totalAmountLkr: subtotal,
        paidAmountLkr: 0,
        paymentStatus: 'unpaid',
        createdBy: context.userId || null
      },
      [
        {
          itemDescription: `Gully Bowser Wastewater Extraction & Disposal (${job.jobNumber})`,
          quantity: (!hasExplicitRate && job.jobPriceLkr !== undefined && job.jobPriceLkr !== null) ? 1 : loads,
          unitPriceLkr: subtotal === loads * effectiveRate ? effectiveRate : subtotal,
          lineTotalLkr: subtotal
        }
      ]
    );

    if (customer) {
      await repos.customers.update(tenantId, customer.id, {
        currentOutstandingBalanceLkr: Number(customer.currentOutstandingBalanceLkr || 0) + subtotal
      });
    }

    return invoice;
  }

  // --- Payments & Payment Allocations ---
  async getPayments(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).payments.list(tenantId);
  }

  async getPaymentAllocations(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).payments.listAllocations(tenantId, filters);
  }

  async recordPayment(input, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const isDriverRole = Boolean(context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase()));
    const amount = Number(input.amountLkr || 0);
    const driverId = input.collectedByDriverId || (isDriverRole ? context.employeeId : null);
    const paymentDate = input.paymentDate || new Date().toISOString().split('T')[0];

    if (input.isPreviousPendingCollection) {
      const existingPayments = await repos.payments.list(tenantId, { customerId: input.customerId });
      const duplicate = existingPayments.find(p =>
        p.isPreviousPendingCollection &&
        (p.collectedByDriverId || null) === (driverId || null) &&
        (p.currentJobId || null) === (input.currentJobId || null) &&
        Number(p.amountLkr) === amount &&
        p.paymentDate === paymentDate &&
        String(p.bankReference || '') === String(input.bankReference || '')
      );
      if (duplicate) {
        throw new RepositoryError('Duplicate additional cash receipt detected for this customer/job today.', 'DUPLICATE_RECEIPT', 409);
      }
    }

    const payment = await repos.payments.create(tenantId, {
      ...input,
      paymentDate,
      amountLkr: amount,
      allocatedAmountLkr: 0,
      collectedByDriverId: driverId,
      receivedBy: context.userId || null
    });

    // Drivers cannot read/update invoices or customers due to Driver Financial Blindness RLS.
    // Office/Admin/Accountant callers immediately allocate payment to target/unpaid invoice.
    if (!isDriverRole) {
      let targetInv = null;
      if (input.invoiceId) {
        targetInv = await repos.invoices.getById(tenantId, input.invoiceId);
      } else {
        const allInvs = await repos.invoices.list(tenantId, { customerId: input.customerId });
        targetInv = allInvs.find(inv => inv.outstandingBalanceLkr > 0) || null;
      }

      if (targetInv) {
        const allocAmount = Math.min(amount, targetInv.outstandingBalanceLkr > 0 ? targetInv.outstandingBalanceLkr : amount);
        const newPaid = Number(targetInv.paidAmountLkr || 0) + allocAmount;
        const remaining = Math.max(0, Number(targetInv.totalAmountLkr || 0) - newPaid);
        const newStatus = remaining === 0 ? 'paid' : 'partially_paid';

        await repos.invoices.updatePaymentTotals(tenantId, targetInv.id, newPaid, newStatus);
        await repos.payments.updateAllocatedAmount(tenantId, payment.id, allocAmount);

        if (isValidUuid(context.userId)) {
          await repos.payments.createAllocation(tenantId, {
            paymentId: payment.id,
            invoiceId: targetInv.id,
            allocatedAmountLkr: allocAmount,
            allocatedBy: context.userId
          });
        }

        payment.allocatedAmountLkr = allocAmount;
        payment.unallocatedAmountLkr = Math.max(0, amount - allocAmount);
      }

      const customer = await repos.customers.getById(tenantId, input.customerId);
      if (customer) {
        await repos.customers.update(tenantId, customer.id, {
          currentOutstandingBalanceLkr: Math.max(0, Number(customer.currentOutstandingBalanceLkr || 0) - amount)
        });
      }
    }

    return payment;
  }

  async reportPendingPayment(input, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    if (!input || !input.customerId || !input.reason) {
      throw new RepositoryError('Pending payment report requires customerId and reason.', 'VALIDATION_ERROR', 400);
    }
    const report = {
      id: `ppr-${Date.now()}`,
      jobId: input.jobId || null,
      customerId: input.customerId,
      driverId: input.driverId || context.employeeId || null,
      reason: input.reason,
      note: input.note || null,
      timestamp: input.timestamp || new Date().toISOString()
    };
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'PAYMENT_PENDING_REPORT',
      entityName: 'jobs',
      entityId: input.jobId || null,
      changes: report
    });
    return report;
  }

  async getPendingPaymentReports(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const logs = await this._repos(client).jobs.listAuditLogs(tenantId, 'jobs').catch(() => []);
    return logs.filter(l => l.action === 'PAYMENT_PENDING_REPORT').map(l => ({ id: l.id, ...(l.changes || {}), createdAt: l.createdAt }));
  }

  // --- Cash Handovers ---
  async getCashHandovers(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).handovers.list(tenantId);
  }

  async submitCashHandover(driverId, amountLkr, shiftDate, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const targetShift = shiftDate || new Date().toISOString().split('T')[0];
    const amount = Number(amountLkr || 0);
    if (!driverId || amount <= 0) {
      throw new RepositoryError('Cash handover requires driverId and positive amountLkr.', 'VALIDATION_ERROR', 400);
    }

    const existing = await repos.handovers.list(tenantId, { driverId, verificationStatus: 'pending' });
    const dupPending = existing.find(h =>
      h.shiftDate === targetShift && Number(h.netCashHandedOverLkr) === amount
    );
    if (dupPending) {
      throw new RepositoryError('A pending handover with the same amount and date already awaits admin verification.', 'DUPLICATE_HANDOVER', 409);
    }

    return repos.handovers.create(tenantId, {
      driverId,
      totalCashCollectedLkr: amount,
      netCashHandedOverLkr: amount,
      shiftDate: targetShift,
      notes: context && context.notes ? context.notes : null
    });
  }

  async verifyCashHandover(handoverId, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).handovers.verify(tenantId, handoverId, {
      receivedByUserId: context.userId || null,
      status: 'verified'
    });
  }

  async getDriverCashSummary(driverId, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const [payments, handovers, expRes] = await Promise.all([
      repos.payments.list(tenantId, { collectedByDriverId: driverId }),
      repos.handovers.list(tenantId, { driverId }),
      client.from('expenses').select('*').eq('tenant_id', tenantId).eq('driver_id', driverId).then(r => r.data || []).catch(() => [])
    ]);
    const mappedExpenses = (expRes || []).map(e => ({
      driverId: e.driver_id,
      paymentMethod: e.payment_method,
      approvalStatus: e.approval_status,
      amountLkr: Number(e.amount_lkr || 0)
    }));
    return computeDriverCompanyCashSummary(driverId, payments, handovers, mappedExpenses);
  }

  async _ensureSalaryAuditTransaction(tenantId, repos, job, vehicle = null, loadMeta = null) {
    const existingLogs = await repos.jobs.listAuditLogs(tenantId, 'jobs').catch(() => []);
    if (existingLogs.some(l => l.action === 'SALARY_TRANSACTION_EARNED' && l.entityId === job.id)) {
      return null;
    }
    const salaryProfile = await repos.fleet.getSalaryProfileByEmployeeId(tenantId, job.driverId).catch(() => null);
    const ratePerTurnLkr = resolveConfiguredTurnRate({ salaryProfile, job, vehicle });
    if (ratePerTurnLkr === null) return null;
    const loadsCount = Math.max(1, Number(job.loadsCompleted || 1));
    const txn = {
      driverId: job.driverId,
      jobId: job.id,
      jobNumber: job.jobNumber,
      customerId: job.customerId || null,
      vehicleId: job.vehicleId,
      jobDate: job.jobDate || new Date().toISOString().split('T')[0],
      loadsCount,
      loadFraction: loadMeta ? loadMeta.fraction : 1,
      loadFractionLabel: loadMeta ? loadMeta.label : 'Full Load',
      calculationMethod: 'per_turn',
      ratePerTurnLkr,
      amountLkr: ratePerTurnLkr * loadsCount,
      status: 'pending',
      earnedAt: new Date().toISOString()
    };
    await repos.jobs.recordAudit(tenantId, {
      action: 'SALARY_TRANSACTION_EARNED',
      entityName: 'jobs',
      entityId: job.id,
      changes: txn
    });
    return txn;
  }

  async listSalaryTransactions(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const [auditLogs, jobs, vehicles] = await Promise.all([
      repos.jobs.listAuditLogs(tenantId, 'jobs').catch(() => []),
      repos.jobs.list(tenantId, filters.driverId ? { driverId: filters.driverId, serviceStatus: 'completed' } : { serviceStatus: 'completed' }),
      repos.fleet.listVehicles(tenantId).catch(() => [])
    ]);

    const paidMap = new Set(
      auditLogs.filter(l => l.action === 'SALARY_TRANSACTION_PAID' && l.entityId).map(l => l.entityId)
    );
    const earnedByJob = new Map();
    for (const l of auditLogs) {
      if (l.action === 'SALARY_TRANSACTION_EARNED' && l.entityId && !earnedByJob.has(l.entityId)) {
        const ch = l.changes || {};
        earnedByJob.set(l.entityId, {
          id: l.id,
          driverId: ch.driverId,
          jobId: l.entityId,
          jobNumber: ch.jobNumber,
          customerId: ch.customerId || null,
          vehicleId: ch.vehicleId,
          jobDate: ch.jobDate || String(ch.earnedAt || l.createdAt || '').slice(0, 10),
          loadsCount: ch.loadsCount || 1,
          loadFraction: ch.loadFraction || 1,
          loadFractionLabel: ch.loadFractionLabel || 'Full Load',
          calculationMethod: ch.calculationMethod || 'per_turn',
          ratePerTurnLkr: ch.ratePerTurnLkr,
          amountLkr: Number(ch.amountLkr || 0),
          status: paidMap.has(l.entityId) ? 'paid' : (ch.status || 'pending'),
          earnedAt: ch.earnedAt || l.createdAt
        });
      }
    }

    // Supplement with completed jobs visible via RLS (covers driver role where audit_logs SELECT is restricted)
    for (const job of jobs) {
      if (earnedByJob.has(job.id)) continue;
      const veh = vehicles.find(v => v.id === job.vehicleId) || null;
      const profile = await repos.fleet.getSalaryProfileByEmployeeId(tenantId, job.driverId).catch(() => null);
      const rate = resolveConfiguredTurnRate({ salaryProfile: profile, job, vehicle: veh });
      if (rate === null) continue;
      const loads = Math.max(1, Number(job.loadsCompleted || 1));
      earnedByJob.set(job.id, {
        id: `sal-job-${job.id}`,
        driverId: job.driverId,
        jobId: job.id,
        jobNumber: job.jobNumber,
        customerId: job.customerId || null,
        vehicleId: job.vehicleId,
        jobDate: job.jobDate || String(job.completionTime || job.createdAt || '').slice(0, 10),
        loadsCount: loads,
        loadFraction: 1,
        loadFractionLabel: 'Full Load',
        calculationMethod: 'per_turn',
        ratePerTurnLkr: rate,
        amountLkr: rate * loads,
        status: paidMap.has(job.id) ? 'paid' : 'pending',
        earnedAt: job.completionTime || job.updatedAt || job.createdAt
      });
    }

    let list = Array.from(earnedByJob.values());
    if (filters.driverId) list = list.filter(t => t.driverId === filters.driverId);
    if (filters.status) list = list.filter(t => t.status === filters.status);
    if (filters.fromDate) list = list.filter(t => String(t.jobDate || t.earnedAt || '').slice(0, 10) >= String(filters.fromDate).slice(0, 10));
    if (filters.toDate) list = list.filter(t => String(t.jobDate || t.earnedAt || '').slice(0, 10) <= String(filters.toDate).slice(0, 10));
    return list;
  }

  async getDriverSalarySummary(driverId, filters = {}, context = {}) {
    const txns = await this.listSalaryTransactions({ driverId }, context);
    return computeDriverSalarySummary(driverId, txns, filters);
  }

  async markSalaryTransactionPaid(transactionId, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      throw new RepositoryError('Drivers cannot self-mark salary transactions as paid.', 'FORBIDDEN', 403);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const txns = await this.listSalaryTransactions({}, context);
    const target = txns.find(t => t.id === transactionId || t.jobId === transactionId);
    if (!target) throw new RepositoryError('Salary transaction not found.', 'NOT_FOUND', 404);
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'SALARY_TRANSACTION_PAID',
      entityName: 'jobs',
      entityId: target.jobId,
      changes: { ...target, status: 'paid', paidAt: new Date().toISOString() }
    });
    return { ...target, status: 'paid', paidAt: new Date().toISOString() };
  }

  async confirmJobFeasibility(jobId, input = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const job = await repos.jobs.getById(tenantId, jobId);
    if (!job) throw new RepositoryError(`Job not found: ${jobId}`, 'NOT_FOUND', 404);
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'JOB_FEASIBILITY_CONFIRMED',
      entityName: 'jobs',
      entityId: job.id,
      changes: { driverId: job.driverId, note: input.note || null, confirmedAt: new Date().toISOString() }
    });
    return { ...job, canDoConfirmed: true };
  }

  async submitCannotDoReport(input = {}, context = {}) {
    if (!input.jobId || !input.reason) {
      throw new RepositoryError('Cannot Do Job report requires jobId and reason.', 'VALIDATION_ERROR', 400);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const job = await repos.jobs.getById(tenantId, input.jobId);
    if (!job) throw new RepositoryError(`Job not found: ${input.jobId}`, 'NOT_FOUND', 404);

    // NEVER automatically cancel or delete the job — Admin reviews and decides.
    const report = {
      id: `cdr-${Date.now()}`,
      jobId: job.id,
      jobNumber: job.jobNumber,
      driverId: input.driverId || context.employeeId || job.driverId,
      reason: input.reason,
      note: input.note || null,
      photoDataUrl: input.photoDataUrl || null,
      status: 'pending_admin_review',
      timestamp: input.timestamp || new Date().toISOString()
    };
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'CANNOT_DO_JOB_REPORT',
      entityName: 'jobs',
      entityId: job.id,
      changes: report
    });
    return report;
  }

  async getCannotDoReports(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const logs = await this._repos(client).jobs.listAuditLogs(tenantId, 'jobs').catch(() => []);
    return logs.filter(l => l.action === 'CANNOT_DO_JOB_REPORT').map(l => ({ id: l.id, ...(l.changes || {}), createdAt: l.createdAt }));
  }

  async submitEmergencyMessage(input = {}, context = {}) {
    if (!input.message || !String(input.message).trim()) {
      throw new RepositoryError('Emergency message text is required.', 'VALIDATION_ERROR', 400);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const driverId = input.driverId || context.employeeId || null;
    const driver = driverId ? await repos.fleet.getDriverById(tenantId, driverId).catch(() => null) : null;
    const msg = {
      id: `emg-${Date.now()}`,
      driverId,
      driverName: (driver && (driver.fullName || driver.callingName)) || input.driverName || 'Driver',
      driverPhone: (driver && driver.phone) || input.driverPhone || null,
      vehicleReg: (driver && driver.assignedVehicleReg) || input.vehicleReg || null,
      jobId: input.jobId || null,
      severity: input.severity || 'urgent',
      message: String(input.message).trim(),
      timestamp: input.timestamp || new Date().toISOString()
    };
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'DRIVER_EMERGENCY_MESSAGE',
      entityName: 'employees',
      entityId: driverId,
      changes: msg
    });
    return msg;
  }

  async getEmergencyMessages(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const logs = await this._repos(client).jobs.listAuditLogs(tenantId, 'employees').catch(() => []);
    return logs.filter(l => l.action === 'DRIVER_EMERGENCY_MESSAGE').map(l => ({ id: l.id, ...(l.changes || {}), createdAt: l.createdAt }));
  }

  // --- Fuel Logs ---
  async getFuelLogs(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).fuelLogs.list(tenantId);
  }

  async recordFuelLog(input, context = {}) {
    if (input && input.didRefuel === false) {
      return this.recordFuelCheck(input, context);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const isDriverRole = Boolean(context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase()));

    const log = await repos.fuelLogs.create(tenantId, {
      ...input,
      fuelStationName: input.fuelStationName || 'Field Refuel',
      isVerified: !isDriverRole,
      verifiedBy: !isDriverRole ? (context.userId || null) : null
    });

    if (input.currentOdometerKm) {
      await this.updateVehicleOdometer(input.vehicleId, input.currentOdometerKm, context).catch(() => {});
    }

    return log;
  }

  async recordFuelCheck(input = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const check = {
      id: `fchk-${Date.now()}`,
      vehicleId: input.vehicleId || null,
      driverId: input.driverId || context.employeeId || null,
      didRefuel: false,
      currentOdometerKm: input.currentOdometerKm ? Number(input.currentOdometerKm) : null,
      odometerPhotoUrl: input.odometerPhotoUrl || null,
      notes: input.notes || 'Driver confirmed no refueling needed',
      timestamp: input.refuelDate || new Date().toISOString()
    };
    await this._repos(client).jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'FUEL_CHECK_NO_REFUEL',
      entityName: 'vehicles',
      entityId: input.vehicleId || null,
      changes: check
    });
    return check;
  }

  async getFuelChecks(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const logs = await this._repos(client).jobs.listAuditLogs(tenantId, 'vehicles').catch(() => []);
    return logs.filter(l => l.action === 'FUEL_CHECK_NO_REFUEL').map(l => ({ id: l.id, ...(l.changes || {}), createdAt: l.createdAt }));
  }

  // --- Disposal / Unloading & Load-Based Vehicle-Specific Government Plant Balance ---
  async setVehiclePlantAllocation(input = {}, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      throw new RepositoryError('Only administrators may configure vehicle Government Plant load allocations.', 'FORBIDDEN', 403);
    }
    const { vehicleId, disposalSiteId, allocatedLoads, notes } = input;
    const loads = Number(allocatedLoads);
    if (!vehicleId || !disposalSiteId || Number.isNaN(loads) || loads < 0) {
      throw new RepositoryError('Allocation requires vehicleId, disposalSiteId, and non-negative allocatedLoads.', 'VALIDATION_ERROR', 400);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const [sites, vehicle] = await Promise.all([
      repos.fleet.listDisposalSites(tenantId),
      repos.fleet.getVehicleById(tenantId, vehicleId)
    ]);
    const site = sites.find(s => s.id === disposalSiteId);
    if (!site || site.siteType !== 'municipal_plant') {
      throw new RepositoryError('Vehicle load allocations apply only to Government Disposal Plants.', 'VALIDATION_ERROR', 400);
    }
    if (!vehicle) throw new RepositoryError(`Vehicle not found: ${vehicleId}`, 'NOT_FOUND', 404);
    const record = {
      vehicleId,
      vehicleReg: vehicle.registrationNumber,
      disposalSiteId,
      plantName: site.name,
      allocatedLoads: loads,
      notes: notes || null,
      updatedAt: new Date().toISOString()
    };
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'VEHICLE_PLANT_ALLOCATION_SET',
      entityName: 'disposal_sites',
      entityId: disposalSiteId,
      changes: record
    });
    return record;
  }

  async listVehiclePlantAllocations(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const logs = await this._repos(client).jobs.listAuditLogs(tenantId, 'disposal_sites').catch(() => []);
    const byKey = new Map();
    for (const l of logs) {
      if (l.action !== 'VEHICLE_PLANT_ALLOCATION_SET') continue;
      const ch = l.changes || {};
      const key = `${ch.vehicleId}:${ch.disposalSiteId}`;
      if (!byKey.has(key)) byKey.set(key, { id: l.id, ...ch });
    }
    let list = Array.from(byKey.values());
    if (filters.vehicleId) list = list.filter(a => a.vehicleId === filters.vehicleId);
    if (filters.disposalSiteId) list = list.filter(a => a.disposalSiteId === filters.disposalSiteId);
    return list;
  }

  async getGovernmentPlantBalance(siteId, options = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const opts = typeof options === 'object' && options !== null
      ? { ...options }
      : { currentUnloadLiters: Number(options || 0) };

    const [sites, unloadings, allocations, vehicle] = await Promise.all([
      repos.fleet.listDisposalSites(tenantId),
      this.listDisposalUnloadings({ destinationSiteId: siteId }, context),
      this.listVehiclePlantAllocations({ disposalSiteId: siteId }, context).catch(() => []),
      opts.vehicleId ? repos.fleet.getVehicleById(tenantId, opts.vehicleId).catch(() => null) : Promise.resolve(null)
    ]);
    const site = sites.find(s => s.id === siteId) || null;
    if (vehicle && !opts.vehicleReg) opts.vehicleReg = vehicle.registrationNumber;
    opts.vehicleAllocations = allocations;

    let credits = [];
    let creditAccessDenied = false;
    try {
      credits = await repos.wasteMovements.listSiteCredits(tenantId, siteId);
    } catch {
      creditAccessDenied = true;
    }
    return computeGovernmentPlantBalance(site, unloadings, credits, opts, creditAccessDenied);
  }

  async getDriverVehiclePlantBalances(vehicleId, context = {}) {
    if (!vehicleId) return [];
    const sites = await this.getDisposalSites(context);
    const govSites = sites.filter(s => s.siteType === 'municipal_plant');
    return Promise.all(govSites.map(s => this.getGovernmentPlantBalance(s.id, { vehicleId }, context)));
  }

  async recordDisposalUnloading(input = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const [sites, tanks, vehicle] = await Promise.all([
      repos.fleet.listDisposalSites(tenantId),
      repos.fleet.listStockTanks(tenantId),
      input.vehicleId ? repos.fleet.getVehicleById(tenantId, input.vehicleId).catch(() => null) : Promise.resolve(null)
    ]);

    const norm = normalizeLoadFraction(input.loadFraction, null, input.volumeLiters);
    const category = input.destinationCategory || 'government_plant';
    const site = input.destinationSiteId ? sites.find(s => s.id === input.destinationSiteId) : null;
    const tank = input.destinationTankId ? tanks.find(t => t.id === input.destinationTankId) : null;

    if (category === 'government_plant' && site && site.siteType !== 'municipal_plant') {
      throw new RepositoryError('Selected site is not a Government Municipal Plant.', 'VALIDATION_ERROR', 400);
    }

    const govBalanceBefore = (category === 'government_plant' && site)
      ? await this.getGovernmentPlantBalance(site.id, {
          vehicleId: input.vehicleId,
          vehicleReg: vehicle ? vehicle.registrationNumber : null,
          currentLoadFraction: norm.fraction,
          currentUnloadLiters: norm.volumeLiters || 0
        }, context).catch(() => null)
      : null;

    const movementType = category === 'internal_stock_tank' ? 'bowser_to_yard_tank' : 'bowser_to_site';
    const destinationType = category === 'internal_stock_tank' ? 'stock_tank' : (site && site.siteType === 'agricultural_garden' ? 'garden' : 'disposal_site');
    const destinationName = site ? site.name : (tank ? tank.tankName : (input.destinationName || 'Other Unloading Location'));

    // PostgreSQL waste_movements.volume_liters has CHECK (volume_liters > 0) in Migration 008;
    // when driver records load fraction without liters, store minimal positive nominal SQL value
    // while keeping null in audit/UI DTO so no tank volume is invented.
    const dbVolumeLiters = norm.volumeLiters || Math.max(1, Math.round(norm.fraction * 1000));

    const created = await repos.wasteMovements.create(tenantId, {
      movementType,
      sourceType: 'customer_job',
      sourceJobId: input.sourceJobId || null,
      destinationType,
      destinationSiteId: site ? site.id : null,
      destinationTankId: tank ? tank.id : null,
      vehicleId: input.vehicleId,
      driverId: input.driverId || context.employeeId,
      volumeLiters: dbVolumeLiters,
      movementDate: input.movementDate || new Date().toISOString(),
      disposalFeePaidLkr: Number(input.disposalFeePaidLkr || (site ? site.standardFeeLkr : 0) || 0),
      receiptVoucherNumber: input.receiptVoucherNumber || null,
      notes: [destinationName, norm.label, input.plantPaymentMethod, input.plantPaymentPending ? 'PENDING PLANT PAYMENT' : '', input.notes].filter(Boolean).join(' | ')
    });

    const fullMeta = {
      ...created,
      volumeLiters: norm.volumeLiters,
      destinationCategory: category,
      destinationName,
      vehicleReg: vehicle ? vehicle.registrationNumber : null,
      loadFraction: norm.fraction,
      loadFractionLabel: norm.label,
      plantPaymentMethod: input.plantPaymentMethod || 'cash',
      plantPaymentPending: Boolean(input.plantPaymentPending || input.plantPaymentMethod === 'pending'),
      pendingReason: input.pendingReason || null,
      receiptPhotoUrl: input.receiptPhotoUrl || null,
      governmentPlantBalanceSnapshot: govBalanceBefore
    };

    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'UNLOADING_RECORDED',
      entityName: 'waste_movements',
      entityId: created.id,
      changes: fullMeta
    }).catch(() => {});

    return fullMeta;
  }

  async listDisposalUnloadings(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const [movements, auditLogs, sites, tanks, vehicles] = await Promise.all([
      repos.wasteMovements.list(tenantId, filters),
      repos.jobs.listAuditLogs(tenantId, 'waste_movements').catch(() => []),
      repos.fleet.listDisposalSites(tenantId).catch(() => []),
      repos.fleet.listStockTanks(tenantId).catch(() => []),
      repos.fleet.listVehicles(tenantId).catch(() => [])
    ]);
    const metaById = new Map();
    for (const l of auditLogs) {
      if (l.action === 'UNLOADING_RECORDED' && l.entityId && !metaById.has(l.entityId)) {
        metaById.set(l.entityId, l.changes || {});
      }
    }
    let list = movements.map(m => {
      const extra = metaById.get(m.id) || {};
      const site = sites.find(s => s.id === m.destinationSiteId);
      const tank = tanks.find(t => t.id === m.destinationTankId);
      const veh = vehicles.find(v => v.id === m.vehicleId);
      return {
        ...m,
        volumeLiters: extra.volumeLiters !== undefined ? extra.volumeLiters : m.volumeLiters,
        vehicleReg: extra.vehicleReg || (veh ? veh.registrationNumber : null),
        destinationCategory: extra.destinationCategory || (m.destinationType === 'stock_tank' ? 'internal_stock_tank' : (site && site.siteType === 'municipal_plant' ? 'government_plant' : 'private_plant')),
        destinationName: extra.destinationName || (site ? site.name : (tank ? tank.tankName : 'Unloading Location')),
        loadFraction: extra.loadFraction || 1,
        loadFractionLabel: extra.loadFractionLabel || 'Full Load',
        plantPaymentMethod: extra.plantPaymentMethod || 'cash',
        plantPaymentPending: Boolean(extra.plantPaymentPending),
        pendingReason: extra.pendingReason || null,
        receiptPhotoUrl: extra.receiptPhotoUrl || null,
        governmentPlantBalanceSnapshot: extra.governmentPlantBalanceSnapshot || null
      };
    });
    if (filters.vehicleId) list = list.filter(u => u.vehicleId === filters.vehicleId);
    if (filters.destinationCategory) list = list.filter(u => u.destinationCategory === filters.destinationCategory);
    return list;
  }

  // --- Repairing & Service Workflows (stored via audit_logs until dedicated SQL tables are approved) ---
  async submitRepairRequest(input = {}, context = {}) {
    if (!input.vehicleId || !input.issueCategory || !input.description || !String(input.description).trim()) {
      throw new RepositoryError('Repair request requires vehicleId, issueCategory, and issue description.', 'VALIDATION_ERROR', 400);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const driverId = input.driverId || context.employeeId || null;
    const [vehicle, driver] = await Promise.all([
      repos.fleet.getVehicleById(tenantId, input.vehicleId).catch(() => null),
      driverId ? repos.fleet.getDriverById(tenantId, driverId).catch(() => null) : Promise.resolve(null)
    ]);
    const now = new Date().toISOString();
    const item = {
      id: `rep-${Date.now()}`,
      vehicleId: input.vehicleId,
      vehicleReg: vehicle ? vehicle.registrationNumber : null,
      driverId,
      driverName: driver ? (driver.fullName || driver.callingName) : 'Driver',
      issueCategory: input.issueCategory,
      urgency: input.urgency || 'medium',
      odometerKm: input.odometerKm ? Number(input.odometerKm) : null,
      description: String(input.description).trim(),
      photoDataUrl: input.photoDataUrl || null,
      status: 'pending',
      adminNotes: null,
      createdAt: now,
      updatedAt: now
    };
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'REPAIR_REQUEST_SUBMITTED',
      entityName: 'vehicles',
      entityId: input.vehicleId,
      changes: item
    });
    return item;
  }

  async listRepairRequests(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const logs = await this._repos(client).jobs.listAuditLogs(tenantId, 'vehicles').catch(() => []);
    const statusMap = new Map();
    for (const l of logs) {
      if (l.action === 'REPAIR_REQUEST_STATUS_UPDATED' && l.changes && l.changes.requestId && !statusMap.has(l.changes.requestId)) {
        statusMap.set(l.changes.requestId, l.changes);
      }
    }
    let list = logs
      .filter(l => l.action === 'REPAIR_REQUEST_SUBMITTED')
      .map(l => {
        const ch = l.changes || {};
        const upd = statusMap.get(ch.id);
        return { ...ch, ...(upd ? { status: upd.status, adminNotes: upd.adminNotes, updatedAt: upd.updatedAt } : {}) };
      });
    if (filters.driverId) list = list.filter(r => r.driverId === filters.driverId);
    if (filters.vehicleId) list = list.filter(r => r.vehicleId === filters.vehicleId);
    if (filters.status) list = list.filter(r => r.status === filters.status);
    return list;
  }

  async updateRepairRequestStatus(requestId, input = {}, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      throw new RepositoryError('Only administrators may update repair request status.', 'FORBIDDEN', 403);
    }
    const allowed = ['pending', 'in_progress', 'completed'];
    if (!allowed.includes(input.status)) {
      throw new RepositoryError(`Invalid repair status. Must be one of: ${allowed.join(', ')}`, 'VALIDATION_ERROR', 400);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const list = await this.listRepairRequests({}, context);
    const target = list.find(r => r.id === requestId);
    if (!target) throw new RepositoryError(`Repair request not found: ${requestId}`, 'NOT_FOUND', 404);
    const now = new Date().toISOString();
    const upd = {
      requestId,
      status: input.status,
      adminNotes: input.adminNotes !== undefined ? input.adminNotes : target.adminNotes,
      updatedAt: now
    };
    await this._repos(client).jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'REPAIR_REQUEST_STATUS_UPDATED',
      entityName: 'vehicles',
      entityId: target.vehicleId,
      changes: upd
    });
    return { ...target, ...upd };
  }

  async submitServiceRequest(input = {}, context = {}) {
    if (!input.vehicleId || !input.serviceType || !String(input.notes || input.description || '').trim()) {
      throw new RepositoryError('Service request requires vehicleId, serviceType, and notes.', 'VALIDATION_ERROR', 400);
    }
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const driverId = input.driverId || context.employeeId || null;
    const [vehicle, driver] = await Promise.all([
      repos.fleet.getVehicleById(tenantId, input.vehicleId).catch(() => null),
      driverId ? repos.fleet.getDriverById(tenantId, driverId).catch(() => null) : Promise.resolve(null)
    ]);
    const now = new Date().toISOString();
    const item = {
      id: `srv-${Date.now()}`,
      vehicleId: input.vehicleId,
      vehicleReg: vehicle ? vehicle.registrationNumber : null,
      driverId,
      driverName: driver ? (driver.fullName || driver.callingName) : 'Driver',
      serviceType: input.serviceType,
      odometerKm: input.odometerKm ? Number(input.odometerKm) : null,
      notes: String(input.notes || input.description).trim(),
      status: 'pending',
      createdAt: now,
      updatedAt: now
    };
    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'SERVICE_REQUEST_SUBMITTED',
      entityName: 'vehicles',
      entityId: input.vehicleId,
      changes: item
    });
    return item;
  }

  async listServiceRequests(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const logs = await this._repos(client).jobs.listAuditLogs(tenantId, 'vehicles').catch(() => []);
    let list = logs.filter(l => l.action === 'SERVICE_REQUEST_SUBMITTED').map(l => ({ id: l.id, ...(l.changes || {}) }));
    if (filters.driverId) list = list.filter(r => r.driverId === filters.driverId);
    if (filters.vehicleId) list = list.filter(r => r.vehicleId === filters.vehicleId);
    return list;
  }

  async listServiceRecords() {
    // Migrations 001-022 contain no vehicle_service_schedules/records table; never invent synthetic records.
    return [];
  }

  async listNotifications(driverId = null, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const [jobs, handovers, repairs, readLogs] = await Promise.all([
      driverId ? this.getJobsByDriver(driverId, context) : this.getJobs({}, context),
      repos.handovers.list(tenantId, driverId ? { driverId } : {}),
      this.listRepairRequests(driverId ? { driverId } : {}, context).catch(() => []),
      repos.jobs.listAuditLogs(tenantId, 'notifications').catch(() => [])
    ]);
    const readSet = new Set(readLogs.filter(l => l.action === 'NOTIFICATION_READ').map(l => (l.changes || {}).notificationId));
    const items = [];
    for (const j of jobs) {
      if (j.serviceStatus === 'scheduled' && !j.acceptedAt) {
        const id = `notif-job-${j.id}`;
        items.push({
          id,
          type: 'job_assigned',
          title: `New Job Assigned: ${j.jobNumber}`,
          body: `Scheduled on ${j.jobDate}${j.notes ? ' — ' + j.notes : ''}`,
          relatedJobId: j.id,
          createdAt: j.updatedAt || `${j.jobDate}T08:00:00.000Z`,
          isRead: readSet.has(id)
        });
      }
    }
    for (const h of handovers) {
      if (h.verificationStatus === 'verified') {
        const id = `notif-hnd-${h.id}`;
        items.push({
          id,
          type: 'handover_verified',
          title: `Cash Handover Verified: ${h.handoverNumber}`,
          body: `LKR ${Number(h.netCashHandedOverLkr).toLocaleString()} verified by Admin.`,
          createdAt: h.verifiedAt || h.createdAt,
          isRead: readSet.has(id)
        });
      }
    }
    for (const r of repairs) {
      const id = `notif-rep-${r.id}-${r.status}`;
      items.push({
        id,
        type: 'repair_update',
        title: `Repair ${r.status.replace('_', ' ')}: ${r.vehicleReg || 'Vehicle'}`,
        body: `${r.issueCategory}: ${r.description}`,
        createdAt: r.updatedAt || r.createdAt,
        isRead: readSet.has(id)
      });
    }
    items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return items;
  }

  async markNotificationRead(notificationId, context = {}) {
    if (!notificationId) return { ok: false };
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    await this._repos(client).jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'NOTIFICATION_READ',
      entityName: 'notifications',
      entityId: null,
      changes: { notificationId }
    }).catch(() => {});
    return { ok: true, id: notificationId };
  }

  // --- Dashboard Metrics ---
  async getDashboardMetrics(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const [jobs, payments, customers, vehicles, handovers] = await Promise.all([
      repos.jobs.list(tenantId),
      repos.payments.list(tenantId),
      repos.customers.list(tenantId),
      repos.fleet.listVehicles(tenantId),
      repos.handovers.list(tenantId)
    ]);

    const activeJobs = jobs.filter(j => j.serviceStatus !== 'completed' && j.serviceStatus !== 'cancelled');
    const completedJobs = jobs.filter(j => j.serviceStatus === 'completed');
    const scheduledJobs = jobs.filter(j => j.serviceStatus === 'scheduled');

    return {
      activeJobsCount: activeJobs.length,
      completedJobsToday: completedJobs.length,
      scheduledJobsToday: scheduledJobs.length,
      totalLitersPumpedToday: completedJobs.reduce((sum, j) => sum + (j.litersPumped || 0), 0),
      totalRevenueTodayLkr: payments.reduce((sum, p) => sum + (p.amountLkr || 0), 0),
      outstandingDebtLkr: customers.reduce((sum, c) => sum + (c.currentOutstandingBalanceLkr || 0), 0),
      activeVehiclesCount: vehicles.filter(v => v.isOperational && v.isActive).length,
      pendingCashHandoversLkr: handovers
        .filter(h => h.verificationStatus === 'pending')
        .reduce((sum, h) => sum + (h.netCashHandedOverLkr || 0), 0)
    };
  }
}

module.exports = {
  SupabaseStorageAdapter
};
