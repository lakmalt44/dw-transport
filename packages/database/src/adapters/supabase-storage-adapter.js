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
  async getDrivers(context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).fleet.listDrivers(tenantId);
  }

  async getDriverById(id, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).fleet.getDriverById(tenantId, id);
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
  async getJobs(filters = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).jobs.list(tenantId, filters);
  }

  async getJobById(id, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).jobs.getById(tenantId, id);
  }

  async getJobsByDriver(driverId, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    return this._repos(client).jobs.list(tenantId, { driverId });
  }

  async createJob(input, context = {}) {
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
        loadFraction: input.loadFraction || 1
      }
    }).catch(() => {});

    return job;
  }

  async assignJob(jobId, input = {}, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const isDriverRole = Boolean(context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase()));
    if (isDriverRole) {
      throw new RepositoryError('Only administrators or dispatchers may assign drivers or vehicles.', 'SECURITY_VIOLATION', 403);
    }

    const existing = await repos.jobs.getById(tenantId, jobId);
    if (!existing) {
      throw new RepositoryError(`Job not found: ${jobId}`, 'NOT_FOUND', 404);
    }

    const updates = {};
    if (input.driverId) updates.driverId = input.driverId;
    if (input.vehicleId) updates.vehicleId = input.vehicleId;
    if (input.disposalSiteId) updates.disposalSiteId = input.disposalSiteId;
    if (input.notes !== undefined) updates.notes = input.notes;

    const updatedJob = await repos.jobs.update(tenantId, jobId, updates, { isDriverRole: false });

    await repos.jobs.recordAudit(tenantId, {
      actorId: context.userId || null,
      action: 'JOB_ASSIGNED',
      entityName: 'jobs',
      entityId: updatedJob.id,
      changes: {
        driverId: updatedJob.driverId,
        vehicleId: updatedJob.vehicleId
      }
    }).catch(() => {});

    return updatedJob;
  }

  async transitionJobStage(input, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const existing = await repos.jobs.getById(tenantId, input.jobId);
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
      loadMeta = normalizeLoadFraction(input.loadFraction, vehicle ? vehicle.tankCapacityLiters : 5000, input.litersPumped);
      if (loadMeta.volumeLiters > 0) updates.litersPumped = loadMeta.volumeLiters;
    }
    if (input.litersPumped !== undefined && Number(input.litersPumped) > 0) updates.litersPumped = Number(input.litersPumped);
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
      if (!updates.litersPumped && (!existing.litersPumped || existing.litersPumped === 0)) {
        const frac = loadMeta ? loadMeta.fraction : 1;
        updates.litersPumped = Math.round((vehicle ? vehicle.tankCapacityLiters : 5000) * frac * loads);
      }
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

  async createInvoiceFromJob(jobId, ratePerLoadLkr = 19000.0, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);

    const existing = await repos.invoices.getByJobId(tenantId, jobId);
    if (existing) return existing;

    const job = await repos.jobs.getById(tenantId, jobId);
    if (!job) throw new RepositoryError('Job not found', 'NOT_FOUND', 404);

    const customer = await repos.customers.getById(tenantId, job.customerId);
    const today = new Date().toISOString().split('T')[0];
    const terms = (customer && customer.paymentTermsDays) ? customer.paymentTermsDays : 7;
    const dueDate = new Date(Date.now() + terms * 86400000).toISOString().split('T')[0];

    const loads = Math.max(1, job.loadsCompleted || 1);
    const subtotal = loads * Number(ratePerLoadLkr || 19000.0);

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
          quantity: loads,
          unitPriceLkr: Number(ratePerLoadLkr || 19000.0),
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
      vehicleId: job.vehicleId,
      loadsCount,
      loadFraction: loadMeta ? loadMeta.fraction : 1,
      loadFractionLabel: loadMeta ? loadMeta.label : 'Full Load',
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
          vehicleId: ch.vehicleId,
          loadsCount: ch.loadsCount || 1,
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
        vehicleId: job.vehicleId,
        loadsCount: loads,
        ratePerTurnLkr: rate,
        amountLkr: rate * loads,
        status: paidMap.has(job.id) ? 'paid' : 'pending',
        earnedAt: job.completionTime || job.updatedAt || job.createdAt
      });
    }

    let list = Array.from(earnedByJob.values());
    if (filters.driverId) list = list.filter(t => t.driverId === filters.driverId);
    if (filters.status) list = list.filter(t => t.status === filters.status);
    return list;
  }

  async getDriverSalarySummary(driverId, context = {}) {
    const txns = await this.listSalaryTransactions({ driverId }, context);
    return computeDriverSalarySummary(driverId, txns);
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

  // --- Disposal / Unloading & Government Plant Balance ---
  async getGovernmentPlantBalance(siteId, currentUnloadLiters = 0, context = {}) {
    const client = this._getClient(context);
    const tenantId = await this._resolveTenantId(context, client);
    const repos = this._repos(client);
    const [sites, movements] = await Promise.all([
      repos.fleet.listDisposalSites(tenantId),
      repos.wasteMovements.list(tenantId, { destinationSiteId: siteId })
    ]);
    const site = sites.find(s => s.id === siteId) || null;
    let credits = [];
    let creditAccessDenied = false;
    try {
      credits = await repos.wasteMovements.listSiteCredits(tenantId, siteId);
    } catch {
      creditAccessDenied = true;
    }
    return computeGovernmentPlantBalance(site, movements, credits, currentUnloadLiters, creditAccessDenied);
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

    const norm = normalizeLoadFraction(input.loadFraction, vehicle ? vehicle.tankCapacityLiters : 5000, input.volumeLiters);
    const category = input.destinationCategory || 'government_plant';
    const site = input.destinationSiteId ? sites.find(s => s.id === input.destinationSiteId) : null;
    const tank = input.destinationTankId ? tanks.find(t => t.id === input.destinationTankId) : null;

    if (category === 'government_plant' && site && site.siteType !== 'municipal_plant') {
      throw new RepositoryError('Selected site is not a Government Municipal Plant.', 'VALIDATION_ERROR', 400);
    }

    const govBalanceBefore = (category === 'government_plant' && site)
      ? await this.getGovernmentPlantBalance(site.id, norm.volumeLiters, context).catch(() => null)
      : null;

    const movementType = category === 'internal_stock_tank' ? 'bowser_to_yard_tank' : 'bowser_to_site';
    const destinationType = category === 'internal_stock_tank' ? 'stock_tank' : (site && site.siteType === 'agricultural_garden' ? 'garden' : 'disposal_site');
    const destinationName = site ? site.name : (tank ? tank.tankName : (input.destinationName || 'Other Unloading Location'));

    const created = await repos.wasteMovements.create(tenantId, {
      movementType,
      sourceType: 'customer_job',
      sourceJobId: input.sourceJobId || null,
      destinationType,
      destinationSiteId: site ? site.id : null,
      destinationTankId: tank ? tank.id : null,
      vehicleId: input.vehicleId,
      driverId: input.driverId || context.employeeId,
      volumeLiters: norm.volumeLiters,
      movementDate: input.movementDate || new Date().toISOString(),
      disposalFeePaidLkr: Number(input.disposalFeePaidLkr || (site ? site.standardFeeLkr : 0) || 0),
      receiptVoucherNumber: input.receiptVoucherNumber || null,
      notes: [destinationName, norm.label, input.plantPaymentMethod, input.plantPaymentPending ? 'PENDING PLANT PAYMENT' : '', input.notes].filter(Boolean).join(' | ')
    });

    const fullMeta = {
      ...created,
      destinationCategory: category,
      destinationName,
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
    const [movements, auditLogs, sites, tanks] = await Promise.all([
      repos.wasteMovements.list(tenantId, filters),
      repos.jobs.listAuditLogs(tenantId, 'waste_movements').catch(() => []),
      repos.fleet.listDisposalSites(tenantId).catch(() => []),
      repos.fleet.listStockTanks(tenantId).catch(() => [])
    ]);
    const metaById = new Map();
    for (const l of auditLogs) {
      if (l.action === 'UNLOADING_RECORDED' && l.entityId && !metaById.has(l.entityId)) {
        metaById.set(l.entityId, l.changes || {});
      }
    }
    return movements.map(m => {
      const extra = metaById.get(m.id) || {};
      const site = sites.find(s => s.id === m.destinationSiteId);
      const tank = tanks.find(t => t.id === m.destinationTankId);
      return {
        ...m,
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
