/**
 * Memory Storage Adapter (Demo Mode: DW_STORAGE_MODE=memory)
 * Gully Bowser & Wastewater Management System
 *
 * Preserves full standalone Demo behavior synchronously in Node.js and browsers.
 */

const {
  PILOT_TENANT_ID,
  PILOT_DRIVERS,
  PILOT_VEHICLES,
  PILOT_CUSTOMERS,
  PILOT_DISPOSAL_SITES,
  PILOT_STOCK_TANKS,
  PILOT_JOBS,
  PILOT_JOB_STAGES,
  PILOT_INVOICES,
  PILOT_PAYMENTS,
  PILOT_CASH_HANDOVERS,
  PILOT_FUEL_LOGS,
  PILOT_SALARY_PROFILES,
  PILOT_SALARY_TRANSACTIONS
} = require('../seed-data');
const {
  normalizeLoadFraction,
  resolveConfiguredTurnRate,
  computeGovernmentPlantBalance,
  computeDriverCompanyCashSummary,
  computeDriverSalarySummary
} = require('../pilot-ledger-helpers');

class MemoryStorageAdapter {
  constructor() {
    this.mode = 'memory';
    this.drivers = [];
    this.vehicles = [];
    this.customers = [];
    this.disposalSites = [];
    this.stockTanks = [];
    this.bookings = [];
    this.jobs = [];
    this.jobStages = [];
    this.invoices = [];
    this.invoiceItems = [];
    this.payments = [];
    this.paymentAllocations = [];
    this.cashHandovers = [];
    this.fuelLogs = [];
    this.fuelChecks = [];
    this.salaryProfiles = [];
    this.salaryTransactions = [];
    this.wasteMovements = [];
    this.siteCredits = [];
    this.vehiclePlantAllocations = [];
    this.repairRequests = [];
    this.serviceRequests = [];
    this.serviceRecords = [];
    this.readNotificationIds = [];
    this.emergencyMessages = [];
    this.cannotDoReports = [];
    this.pendingPaymentReports = [];
    this.expenses = [];
    this.auditLogs = [];
    this.listeners = [];

    this.resetToSeed(false);
    this.loadFromStorage();
  }

  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  notify() {
    this.saveToStorage();
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('Operations subscriber error:', err);
      }
    }
  }

  saveToStorage() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const payload = {
          customers: this.customers,
          bookings: this.bookings,
          jobs: this.jobs,
          jobStages: this.jobStages,
          invoices: this.invoices,
          invoiceItems: this.invoiceItems,
          payments: this.payments,
          paymentAllocations: this.paymentAllocations,
          vehicles: this.vehicles,
          cashHandovers: this.cashHandovers,
          fuelLogs: this.fuelLogs,
          fuelChecks: this.fuelChecks,
          salaryProfiles: this.salaryProfiles,
          salaryTransactions: this.salaryTransactions,
          wasteMovements: this.wasteMovements,
          siteCredits: this.siteCredits,
          vehiclePlantAllocations: this.vehiclePlantAllocations,
          repairRequests: this.repairRequests,
          serviceRequests: this.serviceRequests,
          serviceRecords: this.serviceRecords,
          readNotificationIds: this.readNotificationIds,
          emergencyMessages: this.emergencyMessages,
          cannotDoReports: this.cannotDoReports,
          pendingPaymentReports: this.pendingPaymentReports,
          expenses: this.expenses,
          auditLogs: this.auditLogs
        };
        window.localStorage.setItem('dw_pilot_mvp_store', JSON.stringify(payload));
      } catch (e) {}
    }
  }

  loadFromStorage() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem('dw_pilot_mvp_store');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.customers) this.customers = parsed.customers;
          if (parsed.bookings) this.bookings = parsed.bookings;
          if (parsed.jobs) this.jobs = parsed.jobs;
          if (parsed.jobStages) this.jobStages = parsed.jobStages;
          if (parsed.invoices) this.invoices = parsed.invoices;
          if (parsed.invoiceItems) this.invoiceItems = parsed.invoiceItems;
          if (parsed.payments) this.payments = parsed.payments;
          if (parsed.paymentAllocations) this.paymentAllocations = parsed.paymentAllocations;
          if (parsed.vehicles) this.vehicles = parsed.vehicles;
          if (parsed.cashHandovers) this.cashHandovers = parsed.cashHandovers;
          if (parsed.fuelLogs) this.fuelLogs = parsed.fuelLogs;
          if (parsed.fuelChecks) this.fuelChecks = parsed.fuelChecks;
          if (parsed.salaryProfiles) this.salaryProfiles = parsed.salaryProfiles;
          if (parsed.salaryTransactions) this.salaryTransactions = parsed.salaryTransactions;
          if (parsed.wasteMovements) this.wasteMovements = parsed.wasteMovements;
          if (parsed.siteCredits) this.siteCredits = parsed.siteCredits;
          if (parsed.vehiclePlantAllocations) this.vehiclePlantAllocations = parsed.vehiclePlantAllocations;
          if (parsed.repairRequests) this.repairRequests = parsed.repairRequests;
          if (parsed.serviceRequests) this.serviceRequests = parsed.serviceRequests;
          if (parsed.serviceRecords) this.serviceRecords = parsed.serviceRecords;
          if (parsed.readNotificationIds) this.readNotificationIds = parsed.readNotificationIds;
          if (parsed.emergencyMessages) this.emergencyMessages = parsed.emergencyMessages;
          if (parsed.cannotDoReports) this.cannotDoReports = parsed.cannotDoReports;
          if (parsed.pendingPaymentReports) this.pendingPaymentReports = parsed.pendingPaymentReports;
          if (parsed.expenses) this.expenses = parsed.expenses;
          if (parsed.auditLogs) this.auditLogs = parsed.auditLogs;
        }
      } catch (e) {}
    }
  }

  resetToSeed(shouldNotify = true) {
    this.drivers = JSON.parse(JSON.stringify(PILOT_DRIVERS));
    this.vehicles = JSON.parse(JSON.stringify(PILOT_VEHICLES));
    this.customers = JSON.parse(JSON.stringify(PILOT_CUSTOMERS));
    this.disposalSites = JSON.parse(JSON.stringify(PILOT_DISPOSAL_SITES));
    this.stockTanks = JSON.parse(JSON.stringify(PILOT_STOCK_TANKS));
    this.bookings = [];
    this.jobs = JSON.parse(JSON.stringify(PILOT_JOBS));
    this.jobStages = JSON.parse(JSON.stringify(PILOT_JOB_STAGES));
    this.invoices = JSON.parse(JSON.stringify(PILOT_INVOICES));
    this.invoiceItems = [
      {
        id: 'item-001',
        tenantId: PILOT_TENANT_ID,
        invoiceId: 'inv-001',
        itemDescription: 'Gully Bowser Wastewater Suction & Disposal (2 Loads)',
        quantity: 2,
        unitPriceLkr: 19000.0,
        discountPercentage: 0,
        discountAmountLkr: 0,
        lineTotalLkr: 38000.0
      }
    ];
    this.payments = JSON.parse(JSON.stringify(PILOT_PAYMENTS));
    this.paymentAllocations = [
      {
        id: 'alloc-001',
        tenantId: PILOT_TENANT_ID,
        paymentId: 'pay-001',
        invoiceId: 'inv-001',
        allocatedAmountLkr: 38000.0,
        allocatedBy: 'e0000000-0000-0000-0000-000000000003',
        allocatedAt: '2026-11-24T11:00:00Z'
      }
    ];
    this.cashHandovers = JSON.parse(JSON.stringify(PILOT_CASH_HANDOVERS));
    this.fuelLogs = JSON.parse(JSON.stringify(PILOT_FUEL_LOGS));
    this.fuelChecks = [];
    this.salaryProfiles = JSON.parse(JSON.stringify(PILOT_SALARY_PROFILES));
    this.salaryTransactions = JSON.parse(JSON.stringify(PILOT_SALARY_TRANSACTIONS));
    this.wasteMovements = [];
    this.siteCredits = [];
    this.vehiclePlantAllocations = [];
    this.repairRequests = [];
    this.serviceRequests = [];
    this.serviceRecords = [];
    this.readNotificationIds = [];
    this.emergencyMessages = [];
    this.cannotDoReports = [];
    this.pendingPaymentReports = [];
    this.expenses = [];
    this.auditLogs = [];
    if (shouldNotify) this.notify();
  }

  testConnection() {
    return Promise.resolve({
      ok: true,
      mode: 'memory',
      message: 'Running in Standalone Demo Mode (in-memory store).'
    });
  }

  getDrivers() {
    return [...this.drivers];
  }

  getDriverById(id) {
    return this.drivers.find(d => d.id === id);
  }

  getVehicles() {
    return [...this.vehicles];
  }

  getVehicleById(id) {
    return this.vehicles.find(v => v.id === id);
  }

  updateVehicleOdometer(vehicleId, newKm) {
    const v = this.vehicles.find(item => item.id === vehicleId);
    if (v && newKm > v.currentOdometerKm) {
      v.currentOdometerKm = newKm;
      this.notify();
    }
  }

  getCustomers(filters = {}) {
    let list = [...this.customers];
    if (filters.customerType && filters.customerType !== 'all') {
      list = list.filter(c => c.customerType === filters.customerType);
    }
    if (filters.search) {
      const term = String(filters.search).toLowerCase();
      list = list.filter(c =>
        c.name.toLowerCase().includes(term) ||
        c.customerCode.toLowerCase().includes(term) ||
        c.primaryPhone.includes(term) ||
        c.city.toLowerCase().includes(term)
      );
    }
    return list;
  }

  getCustomerById(id) {
    return this.customers.find(c => c.id === id);
  }

  createCustomer(input) {
    const nextNum = this.customers.length + 1;
    const customerCode = input.customerCode || `CUST-${String(nextNum).padStart(3, '0')}`;
    const newCustomer = {
      ...input,
      billingAddress: input.billingAddress || input.serviceAddress,
      id: `c0000000-0000-0000-0000-${String(nextNum).padStart(12, '0')}`,
      tenantId: PILOT_TENANT_ID,
      customerCode,
      currentOutstandingBalanceLkr: 0,
      isActive: true
    };
    this.customers.unshift(newCustomer);
    this.notify();
    return newCustomer;
  }

  updateCustomer(id, updates) {
    const idx = this.customers.findIndex(c => c.id === id);
    if (idx !== -1) {
      this.customers[idx] = { ...this.customers[idx], ...updates };
      this.notify();
      return this.customers[idx];
    }
    return undefined;
  }

  getBookings() {
    return [...this.bookings];
  }

  createBooking(input) {
    const nextSeq = this.bookings.length + 1;
    const newBooking = {
      id: `b0000000-0000-0000-0000-${String(nextSeq).padStart(12, '0')}`,
      tenantId: PILOT_TENANT_ID,
      bookingNumber: `BK-2026-${String(nextSeq).padStart(3, '0')}`,
      customerId: input.customerId,
      serviceDate: input.serviceDate || new Date().toISOString().split('T')[0],
      estimatedLoads: input.estimatedLoads || 1,
      serviceAddress: input.serviceAddress,
      city: input.city || 'Ja-Ela',
      district: input.district || 'Gampaha',
      assignedVehicleId: input.assignedVehicleId || null,
      assignedDriverId: input.assignedDriverId || null,
      bookingStatus: input.bookingStatus || 'pending'
    };
    this.bookings.unshift(newBooking);
    this.notify();
    return newBooking;
  }

  getDisposalSites() {
    return [...this.disposalSites];
  }

  getStockTanks() {
    return [...this.stockTanks];
  }

  getJobs(filters = {}) {
    let list = [...this.jobs];
    if (filters.driverId) list = list.filter(j => j.driverId === filters.driverId);
    if (filters.serviceStatus) list = list.filter(j => j.serviceStatus === filters.serviceStatus);
    return list;
  }

  getJobById(id) {
    return this.jobs.find(j => j.id === id);
  }

  getJobsByDriver(driverId) {
    return this.jobs.filter(j => j.driverId === driverId);
  }

  createJob(input, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      const err = new Error('Only administrators or dispatchers may create jobs or set job pricing.');
      err.statusCode = 403;
      throw err;
    }
    const today = new Date().toISOString().split('T')[0];
    const nextSeq = this.jobs.length + 1;
    const jobNumber = `DW-JOB-2026-${String(nextSeq).padStart(3, '0')}`;
    const vehicle = this.getVehicleById(input.vehicleId);
    const salaryProfile = this.salaryProfiles.find(p => p.employeeId === input.driverId) || null;
    const configuredRate = resolveConfiguredTurnRate({
      salaryProfile,
      job: input.customerTurnSalaryRateLkr !== undefined ? { customerTurnSalaryRateLkr: Number(input.customerTurnSalaryRateLkr) } : null,
      vehicle
    });
    if (configuredRate === null) {
      const err = new Error('Driver or vehicle turn salary rate must be configured before creating a job.');
      err.statusCode = 400;
      throw err;
    }

    const parsedJobPrice =
      input.jobPriceLkr !== undefined && input.jobPriceLkr !== null && input.jobPriceLkr !== ''
        ? Number(input.jobPriceLkr)
        : null;
    if (parsedJobPrice !== null && (Number.isNaN(parsedJobPrice) || parsedJobPrice < 0)) {
      const err = new Error('Admin-set Job Price must be a valid non-negative LKR amount.');
      err.statusCode = 400;
      throw err;
    }

    const norm = normalizeLoadFraction(input.loadFraction, null, null);
    const newJob = {
      id: `j0000000-0000-0000-0000-${String(nextSeq).padStart(12, '0')}`,
      tenantId: PILOT_TENANT_ID,
      jobNumber,
      bookingId: input.bookingId || null,
      customerId: input.customerId,
      vehicleId: input.vehicleId,
      driverId: input.driverId,
      disposalSiteId: input.disposalSiteId || 's0000000-0000-0000-0000-000000000001',
      jobDate: input.jobDate || today,
      jobPriceLkr: parsedJobPrice,
      loadsCompleted: 0,
      litersPumped: 0,
      loadFraction: norm.fraction,
      loadFractionLabel: input.loadFractionLabel || norm.label,
      serviceStatus: 'scheduled',
      customerTurnSalaryRateLkr: configuredRate,
      driverSalaryTurnCredited: false,
      canDoConfirmed: false,
      acceptedAt: null,
      notes: input.notes || null
    };

    this.jobs.unshift(newJob);

    const newStage = {
      id: `stg-${Date.now()}-init`,
      tenantId: PILOT_TENANT_ID,
      jobId: newJob.id,
      stageName: 'dispatched',
      stageTimestamp: new Date().toISOString(),
      odometerKm: vehicle ? vehicle.currentOdometerKm : 0
    };
    this.jobStages.push(newStage);
    this.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'JOB_CREATED',
      entityName: 'jobs',
      entityId: newJob.id,
      changes: {
        jobNumber: newJob.jobNumber,
        driverId: newJob.driverId,
        vehicleId: newJob.vehicleId,
        jobPriceLkr: newJob.jobPriceLkr
      },
      createdAt: new Date().toISOString()
    });

    this.notify();
    return newJob;
  }

  assignJob(jobId, input = {}, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      const err = new Error('Only administrators or dispatchers may assign drivers, vehicles, or job prices.');
      err.statusCode = 403;
      throw err;
    }
    const job = this.jobs.find(j => j.id === jobId);
    if (!job) {
      const err = new Error(`Job not found: ${jobId}`);
      err.statusCode = 404;
      throw err;
    }
    if (input.driverId) job.driverId = input.driverId;
    if (input.vehicleId) job.vehicleId = input.vehicleId;
    if (input.disposalSiteId) job.disposalSiteId = input.disposalSiteId;
    if (input.jobPriceLkr !== undefined && input.jobPriceLkr !== null && input.jobPriceLkr !== '') {
      const parsed = Number(input.jobPriceLkr);
      if (Number.isNaN(parsed) || parsed < 0) {
        const err = new Error('Job price must be a non-negative number.');
        err.statusCode = 400;
        throw err;
      }
      job.jobPriceLkr = parsed;
    }
    if (input.notes !== undefined) job.notes = input.notes;
    job.updatedAt = new Date().toISOString();

    this.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'JOB_ASSIGNED',
      entityName: 'jobs',
      entityId: job.id,
      changes: { driverId: job.driverId, vehicleId: job.vehicleId, jobPriceLkr: job.jobPriceLkr },
      createdAt: new Date().toISOString()
    });
    this.notify();
    return job;
  }

  acceptJob(jobId, input = {}, context = {}) {
    const job = this.jobs.find(j => j.id === jobId);
    if (!job) {
      const err = new Error(`Job not found: ${jobId}`);
      err.statusCode = 404;
      throw err;
    }
    if (!job.acceptedAt) {
      job.acceptedAt = new Date().toISOString();
      job.acceptedByDriverId = input.driverId || context.employeeId || job.driverId;
      this.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        tenantId: PILOT_TENANT_ID,
        action: 'JOB_ACCEPTED',
        entityName: 'jobs',
        entityId: job.id,
        changes: { driverId: job.acceptedByDriverId, acceptedAt: job.acceptedAt },
        createdAt: job.acceptedAt
      });
      this.notify();
    }
    return job;
  }

  switchActiveVehicle(driverId, vehicleId, context = {}) {
    const driver = this.drivers.find(d => d.id === driverId);
    if (!driver) {
      const err = new Error(`Driver not found: ${driverId}`);
      err.statusCode = 404;
      throw err;
    }
    const vehicle = this.vehicles.find(v => v.id === vehicleId && v.isActive !== false);
    if (!vehicle) {
      const err = new Error(`Vehicle not found or inactive: ${vehicleId}`);
      err.statusCode = 404;
      throw err;
    }
    if (Array.isArray(driver.authorizedVehicleIds) && driver.authorizedVehicleIds.length > 0 && !driver.authorizedVehicleIds.includes(vehicleId)) {
      const err = new Error(`Driver is not authorized for vehicle ${vehicle.registrationNumber}.`);
      err.statusCode = 403;
      throw err;
    }
    const previousVehicleId = driver.assignedVehicleId || null;
    const previousVehicleReg = driver.assignedVehicleReg || null;
    driver.assignedVehicleId = vehicle.id;
    driver.assignedVehicleReg = vehicle.registrationNumber;

    const evt = {
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'DRIVER_VEHICLE_SWITCHED',
      entityName: 'employees',
      entityId: driver.id,
      changes: {
        driverId: driver.id,
        previousVehicleId,
        previousVehicleReg,
        newVehicleId: vehicle.id,
        newVehicleReg: vehicle.registrationNumber,
        switchedAt: new Date().toISOString(),
        actorId: context.userId || null
      },
      createdAt: new Date().toISOString()
    };
    this.auditLogs.unshift(evt);
    this.notify();
    return {
      driver,
      activeVehicle: vehicle,
      previousVehicleId,
      previousVehicleReg,
      switchedAt: evt.createdAt
    };
  }

  _createSalaryTransactionForJob(job) {
    if (!job || job.serviceStatus !== 'completed') return null;
    const existing = this.salaryTransactions.find(t => t.jobId === job.id);
    if (existing) return existing;

    const vehicle = this.getVehicleById(job.vehicleId);
    const salaryProfile = this.salaryProfiles.find(p => p.employeeId === job.driverId) || null;
    const ratePerTurnLkr = resolveConfiguredTurnRate({ salaryProfile, job, vehicle });
    if (ratePerTurnLkr === null) {
      const err = new Error('Cannot calculate driver salary: no turn salary rate configured on driver profile, job, or vehicle.');
      err.statusCode = 400;
      throw err;
    }

    const loadsCount = Math.max(1, Number(job.loadsCompleted || 1));
    const txn = {
      id: `sal-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      driverId: job.driverId,
      jobId: job.id,
      jobNumber: job.jobNumber,
      customerId: job.customerId || null,
      vehicleId: job.vehicleId,
      jobDate: job.jobDate || new Date().toISOString().split('T')[0],
      loadsCount,
      loadFraction: job.loadFraction || 1,
      loadFractionLabel: job.loadFractionLabel || 'Full Load',
      calculationMethod: 'per_turn',
      ratePerTurnLkr,
      amountLkr: ratePerTurnLkr * loadsCount,
      status: 'pending',
      earnedAt: new Date().toISOString(),
      paidAt: null,
      paymentReference: null
    };
    this.salaryTransactions.unshift(txn);
    return txn;
  }

  transitionJobStage(input) {
    const job = this.jobs.find(j => j.id === input.jobId);
    if (!job) {
      throw new Error(`Job not found: ${input.jobId}`);
    }

    job.serviceStatus = input.newStatus;

    if (input.preSuctionPhotoUrl) {
      job.preSuctionPhotoUrl = input.preSuctionPhotoUrl;
    }
    if (input.postSuctionPhotoUrl) {
      job.postSuctionPhotoUrl = input.postSuctionPhotoUrl;
    }
    if (input.loadFraction !== undefined && input.loadFraction !== null && input.loadFraction !== '') {
      const norm = normalizeLoadFraction(input.loadFraction, null, input.litersPumped);
      job.loadFraction = norm.fraction;
      job.loadFractionLabel = norm.label;
      if (norm.volumeLiters && norm.volumeLiters > 0) job.litersPumped = norm.volumeLiters;
    }
    if (input.litersPumped !== undefined && input.litersPumped !== null && Number(input.litersPumped) > 0) {
      job.litersPumped = Number(input.litersPumped);
    }
    if (input.loadsCompleted !== undefined && Number(input.loadsCompleted) > 0) {
      job.loadsCompleted = Number(input.loadsCompleted);
    }
    if (input.notes !== undefined && String(input.notes).trim() !== '') {
      job.notes = String(input.notes).trim();
    }

    if (input.newStatus === 'en_route' && !job.startTime) {
      job.startTime = new Date().toISOString();
      if (!job.acceptedAt) job.acceptedAt = job.startTime;
      if (input.odometerKm) job.odometerStartKm = input.odometerKm;
    }

    if (input.newStatus === 'completed') {
      job.completionTime = new Date().toISOString();
      if (input.odometerKm) job.odometerEndKm = input.odometerKm;
      job.driverSalaryTurnCredited = true;
      if (!job.loadsCompleted || job.loadsCompleted === 0) {
        job.loadsCompleted = 1;
      }
      this._createSalaryTransactionForJob(job);
    }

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

    const stage = {
      id: `stg-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      jobId: job.id,
      stageName: input.stageName || stageNameMap[input.newStatus] || 'dispatched',
      stageTimestamp: new Date().toISOString(),
      odometerKm: input.odometerKm,
      latitude: input.latitude,
      longitude: input.longitude,
      notes: input.notes ? String(input.notes).trim() : null
    };
    this.jobStages.push(stage);

    if (input.odometerKm) {
      this.updateVehicleOdometer(job.vehicleId, input.odometerKm);
    }

    this.notify();
    return job;
  }

  getJobStages(jobId) {
    return this.jobStages.filter(s => s.jobId === jobId);
  }

  getAuditLogs() {
    return [...this.auditLogs];
  }

  getInvoices() {
    return [...this.invoices];
  }

  getInvoiceById(id) {
    return this.invoices.find(inv => inv.id === id);
  }

  getInvoiceItems(invoiceId) {
    return this.invoiceItems.filter(it => it.invoiceId === invoiceId);
  }

  createInvoiceFromJob(jobId, ratePerLoadLkr) {
    const job = this.getJobById(jobId);
    if (!job) throw new Error('Job not found');

    const customer = this.getCustomerById(job.customerId);
    const existing = this.invoices.find(inv => inv.jobId === jobId);
    if (existing) return existing;

    const today = new Date().toISOString().split('T')[0];
    const dueDate = new Date(Date.now() + (customer && customer.paymentTermsDays ? customer.paymentTermsDays : 7) * 86400000).toISOString().split('T')[0];
    const loads = Math.max(1, job.loadsCompleted || 1);
    const hasExplicitRate = ratePerLoadLkr !== undefined && ratePerLoadLkr !== null;
    const effectiveUnitRate = hasExplicitRate
      ? Number(ratePerLoadLkr)
      : (job.jobPriceLkr !== undefined && job.jobPriceLkr !== null ? Number(job.jobPriceLkr) : 19000.0);
    const subtotal = (!hasExplicitRate && job.jobPriceLkr !== undefined && job.jobPriceLkr !== null)
      ? Number(job.jobPriceLkr)
      : loads * effectiveUnitRate;

    const nextSeq = this.invoices.length + 1;
    const invoiceNumber = `INV-2026-${String(nextSeq).padStart(3, '0')}`;

    const newInvoice = {
      id: `inv-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      invoiceNumber,
      customerId: job.customerId,
      jobId: job.id,
      issueDate: today,
      dueDate,
      subtotalLkr: subtotal,
      discountLkr: 0,
      taxLkr: 0,
      totalAmountLkr: subtotal,
      paidAmountLkr: 0,
      outstandingBalanceLkr: subtotal,
      paymentStatus: 'unpaid'
    };

    this.invoices.unshift(newInvoice);
    this.invoiceItems.push({
      id: `item-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      invoiceId: newInvoice.id,
      itemDescription: `Gully Bowser Wastewater Suction & Disposal (${job.jobNumber})`,
      quantity: (!hasExplicitRate && job.jobPriceLkr !== undefined && job.jobPriceLkr !== null) ? 1 : loads,
      unitPriceLkr: subtotal === loads * effectiveUnitRate ? effectiveUnitRate : subtotal,
      discountPercentage: 0,
      discountAmountLkr: 0,
      lineTotalLkr: subtotal
    });

    if (customer) {
      customer.currentOutstandingBalanceLkr += subtotal;
    }

    this.notify();
    return newInvoice;
  }

  getPayments() {
    return [...this.payments];
  }

  getPaymentAllocations(filters = {}) {
    let list = [...this.paymentAllocations];
    if (filters.paymentId) list = list.filter(a => a.paymentId === filters.paymentId);
    if (filters.invoiceId) list = list.filter(a => a.invoiceId === filters.invoiceId);
    return list;
  }

  recordPayment(input) {
    const today = input.paymentDate || new Date().toISOString().split('T')[0];
    const amount = Number(input.amountLkr || 0);
    if (!input || !input.customerId || amount <= 0) {
      const err = new Error('Payment requires customerId and positive amountLkr.');
      err.statusCode = 400;
      throw err;
    }

    if (input.clientRequestId && this.payments.some(p => p.clientRequestId === input.clientRequestId)) {
      const err = new Error('Duplicate payment receipt blocked (already recorded).');
      err.statusCode = 409;
      throw err;
    }

    if (input.isPreviousPendingCollection) {
      const duplicate = this.payments.find(p =>
        p.isPreviousPendingCollection &&
        p.customerId === input.customerId &&
        (p.collectedByDriverId || null) === (input.collectedByDriverId || null) &&
        (p.currentJobId || null) === (input.currentJobId || null) &&
        Number(p.amountLkr) === amount &&
        p.paymentDate === today &&
        String(p.bankReference || '') === String(input.bankReference || '')
      );
      if (duplicate) {
        const err = new Error('Duplicate additional cash receipt detected for this customer/job today.');
        err.statusCode = 409;
        throw err;
      }
    }

    const nextSeq = this.payments.length + 1;
    const paymentNumber = `PAY-2026-${String(nextSeq).padStart(3, '0')}`;

    const newPayment = {
      id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      paymentNumber,
      customerId: input.customerId,
      paymentDate: today,
      amountLkr: amount,
      allocatedAmountLkr: amount,
      unallocatedAmountLkr: 0,
      paymentMethod: input.paymentMethod || 'cash',
      bankReference: input.bankReference || null,
      chequeNumber: input.chequeNumber || null,
      chequeBank: input.chequeBank || null,
      chequeRealizedDate: input.chequeRealizedDate || null,
      collectedByDriverId: input.collectedByDriverId || null,
      isPreviousPendingCollection: Boolean(input.isPreviousPendingCollection),
      currentJobId: input.currentJobId || null,
      notes: input.notes || null,
      clientRequestId: input.clientRequestId || null,
      createdAt: input.timestamp || new Date().toISOString()
    };

    this.payments.unshift(newPayment);

    let targetInv = null;
    if (input.invoiceId) {
      targetInv = this.invoices.find(i => i.id === input.invoiceId);
    } else {
      targetInv = this.invoices.find(i => i.customerId === input.customerId && i.outstandingBalanceLkr > 0);
    }

    if (targetInv) {
      targetInv.paidAmountLkr += amount;
      targetInv.outstandingBalanceLkr = Math.max(0, targetInv.totalAmountLkr - targetInv.paidAmountLkr);
      targetInv.paymentStatus = targetInv.outstandingBalanceLkr === 0 ? 'paid' : 'partially_paid';
      this.paymentAllocations.push({
        id: `alloc-${Date.now()}`,
        tenantId: PILOT_TENANT_ID,
        paymentId: newPayment.id,
        invoiceId: targetInv.id,
        allocatedAmountLkr: amount,
        allocatedBy: input.collectedByDriverId || 'e0000000-0000-0000-0000-000000000003',
        allocatedAt: new Date().toISOString()
      });
    }

    const customer = this.getCustomerById(input.customerId);
    if (customer) {
      customer.currentOutstandingBalanceLkr = Math.max(0, customer.currentOutstandingBalanceLkr - amount);
    }

    this.notify();
    return newPayment;
  }

  reportPendingPayment(input) {
    if (!input || !input.customerId || !input.reason) {
      const err = new Error('Pending payment report requires customerId and reason.');
      err.statusCode = 400;
      throw err;
    }
    const report = {
      id: `ppr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      jobId: input.jobId || null,
      customerId: input.customerId,
      driverId: input.driverId || null,
      reason: input.reason,
      note: input.note || null,
      timestamp: input.timestamp || new Date().toISOString()
    };
    this.pendingPaymentReports.unshift(report);
    if (input.jobId) {
      const job = this.getJobById(input.jobId);
      if (job) {
        job.paymentPendingReport = report;
      }
    }
    this.notify();
    return report;
  }

  getPendingPaymentReports() {
    return [...this.pendingPaymentReports];
  }

  getCashHandovers() {
    return [...this.cashHandovers];
  }

  submitCashHandover(driverId, amountLkr, shiftDate, context = {}) {
    const today = shiftDate || new Date().toISOString().split('T')[0];
    const amount = Number(amountLkr || 0);
    if (!driverId || amount <= 0) {
      const err = new Error('Cash handover requires driverId and positive amountLkr.');
      err.statusCode = 400;
      throw err;
    }

    const clientRequestId = context && context.clientRequestId ? String(context.clientRequestId) : null;
    if (clientRequestId && this.cashHandovers.some(h => h.clientRequestId === clientRequestId)) {
      const err = new Error('Duplicate handover submission prevented.');
      err.statusCode = 409;
      throw err;
    }
    const dupPending = this.cashHandovers.find(h =>
      h.driverId === driverId &&
      h.shiftDate === today &&
      Number(h.netCashHandedOverLkr) === amount &&
      h.verificationStatus === 'pending'
    );
    if (dupPending) {
      const err = new Error('A pending handover with the same amount and date already awaits admin verification.');
      err.statusCode = 409;
      throw err;
    }

    const nextSeq = this.cashHandovers.length + 1;
    const handoverNumber = `HND-2026-${String(nextSeq).padStart(3, '0')}`;

    const newHandover = {
      id: `hnd-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      handoverNumber,
      driverId,
      shiftDate: today,
      totalCashCollectedLkr: amount,
      deductionsApprovedOnRoadLkr: 0,
      netCashHandedOverLkr: amount,
      verificationStatus: 'pending',
      notes: context && context.notes ? context.notes : null,
      clientRequestId,
      createdAt: new Date().toISOString()
    };

    this.cashHandovers.unshift(newHandover);
    this.notify();
    return newHandover;
  }

  verifyCashHandover(handoverId) {
    const handover = this.cashHandovers.find(h => h.id === handoverId);
    if (!handover) throw new Error('Cash handover not found');

    handover.verificationStatus = 'verified';
    handover.verifiedAt = new Date().toISOString();
    this.notify();
    return handover;
  }

  getDriverCashSummary(driverId) {
    return computeDriverCompanyCashSummary(driverId, this.payments, this.cashHandovers, this.expenses);
  }

  getDriverSalarySummary(driverId, filters = {}) {
    return computeDriverSalarySummary(driverId, this.salaryTransactions, filters);
  }

  listSalaryTransactions(filters = {}) {
    let list = [...this.salaryTransactions];
    if (filters.driverId) list = list.filter(t => t.driverId === filters.driverId);
    if (filters.status) list = list.filter(t => t.status === filters.status);
    if (filters.fromDate) list = list.filter(t => String(t.jobDate || t.earnedAt || '').slice(0, 10) >= String(filters.fromDate).slice(0, 10));
    if (filters.toDate) list = list.filter(t => String(t.jobDate || t.earnedAt || '').slice(0, 10) <= String(filters.toDate).slice(0, 10));
    return list;
  }

  markSalaryTransactionPaid(transactionId, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      const err = new Error('Drivers cannot self-mark salary transactions as paid.');
      err.statusCode = 403;
      throw err;
    }
    const txn = this.salaryTransactions.find(t => t.id === transactionId);
    if (!txn) {
      const err = new Error('Salary transaction not found.');
      err.statusCode = 404;
      throw err;
    }
    txn.status = 'paid';
    txn.paidAt = new Date().toISOString();
    if (context.paymentReference) txn.paymentReference = context.paymentReference;
    this.notify();
    return txn;
  }

  confirmJobFeasibility(jobId, input = {}) {
    const job = this.jobs.find(j => j.id === jobId);
    if (!job) {
      const err = new Error(`Job not found: ${jobId}`);
      err.statusCode = 404;
      throw err;
    }
    job.canDoConfirmed = true;
    job.canDoConfirmedAt = new Date().toISOString();
    if (input.note) job.canDoNotes = input.note;
    this.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'JOB_FEASIBILITY_CONFIRMED',
      entityName: 'jobs',
      entityId: job.id,
      changes: { driverId: job.driverId, note: input.note || null },
      createdAt: new Date().toISOString()
    });
    this.notify();
    return job;
  }

  submitCannotDoReport(input = {}) {
    if (!input.jobId || !input.reason) {
      const err = new Error('Cannot Do Job report requires jobId and reason.');
      err.statusCode = 400;
      throw err;
    }
    const job = this.jobs.find(j => j.id === input.jobId);
    if (!job) {
      const err = new Error(`Job not found: ${input.jobId}`);
      err.statusCode = 404;
      throw err;
    }
    // NEVER cancel or delete the job automatically — Admin reviews first!
    const report = {
      id: `cdr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      jobId: job.id,
      jobNumber: job.jobNumber,
      driverId: input.driverId || job.driverId,
      reason: input.reason,
      note: input.note || null,
      photoDataUrl: input.photoDataUrl || null,
      status: 'pending_admin_review',
      timestamp: input.timestamp || new Date().toISOString()
    };
    this.cannotDoReports.unshift(report);
    job.hasCannotDoReport = true;
    this.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'CANNOT_DO_JOB_REPORT',
      entityName: 'jobs',
      entityId: job.id,
      changes: report,
      createdAt: report.timestamp
    });
    this.notify();
    return report;
  }

  getCannotDoReports() {
    return [...this.cannotDoReports];
  }

  submitEmergencyMessage(input = {}) {
    if (!input.message || !String(input.message).trim()) {
      const err = new Error('Emergency message text is required.');
      err.statusCode = 400;
      throw err;
    }
    const driver = input.driverId ? this.getDriverById(input.driverId) : null;
    const msg = {
      id: `emg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      driverId: input.driverId || null,
      driverName: (driver && (driver.fullName || driver.callingName)) || input.driverName || 'Driver',
      driverPhone: (driver && driver.phone) || input.driverPhone || null,
      vehicleReg: (driver && driver.assignedVehicleReg) || input.vehicleReg || null,
      jobId: input.jobId || null,
      severity: input.severity || 'urgent',
      message: String(input.message).trim(),
      timestamp: input.timestamp || new Date().toISOString()
    };
    this.emergencyMessages.unshift(msg);
    this.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'DRIVER_EMERGENCY_MESSAGE',
      entityName: 'employees',
      entityId: msg.driverId,
      changes: msg,
      createdAt: msg.timestamp
    });
    this.notify();
    return msg;
  }

  getEmergencyMessages() {
    return [...this.emergencyMessages];
  }

  getFuelLogs() {
    return [...this.fuelLogs];
  }

  recordFuelLog(input) {
    if (input && input.didRefuel === false) {
      return this.recordFuelCheck(input);
    }
    const liters = Number(input.litersFilled || 0);
    const total = Number(input.totalCostLkr || (liters * Number(input.costPerLiterLkr || 0)));
    const rate = Number(input.costPerLiterLkr || (liters > 0 ? Number((total / liters).toFixed(2)) : 0));
    if (!input.vehicleId || !input.driverId || liters <= 0 || total <= 0) {
      const err = new Error('Fuel log requires vehicleId, driverId, positive litersFilled, and positive totalCostLkr.');
      err.statusCode = 400;
      throw err;
    }

    const newLog = {
      ...input,
      id: `fuel-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      litersFilled: liters,
      costPerLiterLkr: rate,
      totalCostLkr: total,
      currentOdometerKm: Number(input.currentOdometerKm || 0),
      fuelStationName: input.fuelStationName || 'Field Refuel',
      odometerPhotoUrl: input.odometerPhotoUrl || null,
      meterPhotoAfterUrl: input.meterPhotoAfterUrl || null,
      refuelDate: input.refuelDate || new Date().toISOString(),
      isVerified: true
    };
    this.fuelLogs.unshift(newLog);
    if (newLog.currentOdometerKm > 0) {
      this.updateVehicleOdometer(input.vehicleId, newLog.currentOdometerKm);
    }
    this.notify();
    return newLog;
  }

  recordFuelCheck(input = {}) {
    const check = {
      id: `fchk-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      vehicleId: input.vehicleId || null,
      driverId: input.driverId || null,
      didRefuel: false,
      currentOdometerKm: input.currentOdometerKm ? Number(input.currentOdometerKm) : null,
      odometerPhotoUrl: input.odometerPhotoUrl || null,
      notes: input.notes || 'Driver confirmed no refueling needed',
      timestamp: input.refuelDate || new Date().toISOString()
    };
    this.fuelChecks.unshift(check);
    if (check.vehicleId && check.currentOdometerKm) {
      this.updateVehicleOdometer(check.vehicleId, check.currentOdometerKm);
    }
    this.notify();
    return check;
  }

  getFuelChecks() {
    return [...this.fuelChecks];
  }

  setVehiclePlantAllocation(input = {}, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      const err = new Error('Only administrators may configure vehicle Government Plant load allocations.');
      err.statusCode = 403;
      throw err;
    }
    const { vehicleId, disposalSiteId, allocatedLoads, notes } = input;
    const loads = Number(allocatedLoads);
    if (!vehicleId || !disposalSiteId || Number.isNaN(loads) || loads < 0) {
      const err = new Error('Allocation requires vehicleId, disposalSiteId, and non-negative allocatedLoads.');
      err.statusCode = 400;
      throw err;
    }
    const site = this.disposalSites.find(s => s.id === disposalSiteId);
    if (!site || site.siteType !== 'municipal_plant') {
      const err = new Error('Vehicle load allocations apply only to Government Disposal Plants.');
      err.statusCode = 400;
      throw err;
    }
    const vehicle = this.getVehicleById(vehicleId);
    if (!vehicle) {
      const err = new Error(`Vehicle not found: ${vehicleId}`);
      err.statusCode = 404;
      throw err;
    }

    const existing = this.vehiclePlantAllocations.find(
      a => a.vehicleId === vehicleId && a.disposalSiteId === disposalSiteId
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.allocatedLoads = loads;
      existing.notes = notes || existing.notes || null;
      existing.updatedAt = now;
      this.notify();
      return existing;
    }
    const created = {
      id: `vpa-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      vehicleId,
      vehicleReg: vehicle.registrationNumber,
      disposalSiteId,
      plantName: site.name,
      allocatedLoads: loads,
      notes: notes || null,
      updatedAt: now
    };
    this.vehiclePlantAllocations.unshift(created);
    this.notify();
    return created;
  }

  listVehiclePlantAllocations(filters = {}) {
    let list = [...this.vehiclePlantAllocations];
    if (filters.vehicleId) list = list.filter(a => a.vehicleId === filters.vehicleId);
    if (filters.disposalSiteId) list = list.filter(a => a.disposalSiteId === filters.disposalSiteId);
    return list;
  }

  getGovernmentPlantBalance(siteId, options = {}) {
    const site = this.disposalSites.find(s => s.id === siteId);
    const opts = typeof options === 'object' && options !== null
      ? { ...options }
      : { currentUnloadLiters: Number(options || 0) };
    const vehicle = opts.vehicleId ? this.getVehicleById(opts.vehicleId) : null;
    if (vehicle && !opts.vehicleReg) opts.vehicleReg = vehicle.registrationNumber;
    opts.vehicleAllocations = this.vehiclePlantAllocations;
    return computeGovernmentPlantBalance(site, this.wasteMovements, this.siteCredits, opts, false);
  }

  getDriverVehiclePlantBalances(vehicleId) {
    if (!vehicleId) return [];
    const govSites = this.disposalSites.filter(s => s.siteType === 'municipal_plant');
    return govSites.map(site => this.getGovernmentPlantBalance(site.id, { vehicleId }));
  }

  recordDisposalUnloading(input = {}) {
    const vehicle = input.vehicleId ? this.getVehicleById(input.vehicleId) : null;
    const norm = normalizeLoadFraction(input.loadFraction, null, input.volumeLiters);
    if (!input.vehicleId || !input.driverId || norm.fraction <= 0) {
      const err = new Error('Unloading record requires vehicleId, driverId, and a valid load fraction.');
      err.statusCode = 400;
      throw err;
    }

    const category = input.destinationCategory || 'government_plant';
    const site = input.destinationSiteId ? this.disposalSites.find(s => s.id === input.destinationSiteId) : null;
    const tank = input.destinationTankId ? this.stockTanks.find(t => t.id === input.destinationTankId) : null;

    if (category === 'government_plant' && site && site.siteType !== 'municipal_plant') {
      const err = new Error('Selected site is not a Government Municipal Plant.');
      err.statusCode = 400;
      throw err;
    }

    // Snapshot previous load-based vehicle-specific balance BEFORE pushing this unloading record (Government Plant only)
    const govBalanceBefore = (category === 'government_plant' && site)
      ? this.getGovernmentPlantBalance(site.id, {
          vehicleId: input.vehicleId,
          vehicleReg: vehicle ? vehicle.registrationNumber : null,
          currentLoadFraction: norm.fraction,
          currentUnloadLiters: norm.volumeLiters || 0
        })
      : null;

    const record = {
      id: `unl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      destinationCategory: category,
      destinationType: category === 'internal_stock_tank' ? 'stock_tank' : (site && site.siteType === 'agricultural_garden' ? 'garden' : 'disposal_site'),
      destinationSiteId: site ? site.id : (input.destinationSiteId || null),
      destinationTankId: tank ? tank.id : (input.destinationTankId || null),
      destinationName: site ? site.name : (tank ? tank.tankName : (input.destinationName || 'Other Unloading Location')),
      sourceJobId: input.sourceJobId || null,
      vehicleId: input.vehicleId,
      vehicleReg: vehicle ? vehicle.registrationNumber : null,
      driverId: input.driverId,
      loadFraction: norm.fraction,
      loadFractionLabel: norm.label,
      volumeLiters: norm.volumeLiters,
      movementDate: input.movementDate || new Date().toISOString(),
      disposalFeePaidLkr: Number(input.disposalFeePaidLkr || (site ? site.standardFeeLkr : 0) || 0),
      plantPaymentMethod: input.plantPaymentMethod || 'cash',
      plantPaymentPending: Boolean(input.plantPaymentPending || input.plantPaymentMethod === 'pending'),
      pendingReason: input.pendingReason || null,
      receiptVoucherNumber: input.receiptVoucherNumber || null,
      receiptPhotoUrl: input.receiptPhotoUrl || null,
      notes: input.notes || null,
      governmentPlantBalanceSnapshot: govBalanceBefore
    };

    this.wasteMovements.unshift(record);

    if (category === 'internal_stock_tank' && tank && norm.volumeLiters && norm.volumeLiters > 0) {
      tank.currentVolumeLiters = Math.min(tank.maxCapacityLiters, Number(tank.currentVolumeLiters || 0) + norm.volumeLiters);
      tank.lastMeasuredAt = record.movementDate;
    }

    this.notify();
    return record;
  }

  listDisposalUnloadings(filters = {}) {
    let list = [...this.wasteMovements];
    if (filters.driverId) list = list.filter(u => u.driverId === filters.driverId);
    if (filters.vehicleId) list = list.filter(u => u.vehicleId === filters.vehicleId);
    if (filters.destinationSiteId) list = list.filter(u => u.destinationSiteId === filters.destinationSiteId);
    if (filters.destinationCategory) list = list.filter(u => u.destinationCategory === filters.destinationCategory);
    return list;
  }

  // --- Repairing & Service Workflows ---
  submitRepairRequest(input = {}) {
    if (!input.vehicleId || !input.issueCategory || !input.description || !String(input.description).trim()) {
      const err = new Error('Repair request requires vehicleId, issueCategory, and issue description.');
      err.statusCode = 400;
      throw err;
    }
    const vehicle = this.getVehicleById(input.vehicleId);
    const driver = input.driverId ? this.getDriverById(input.driverId) : null;
    const reqItem = {
      id: `rep-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      vehicleId: input.vehicleId,
      vehicleReg: vehicle ? vehicle.registrationNumber : null,
      driverId: input.driverId || null,
      driverName: driver ? (driver.fullName || driver.callingName) : 'Driver',
      issueCategory: input.issueCategory,
      urgency: input.urgency || 'medium',
      odometerKm: input.odometerKm ? Number(input.odometerKm) : null,
      description: String(input.description).trim(),
      photoDataUrl: input.photoDataUrl || null,
      status: 'pending',
      adminNotes: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.repairRequests.unshift(reqItem);
    this.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'REPAIR_REQUEST_SUBMITTED',
      entityName: 'vehicles',
      entityId: reqItem.vehicleId,
      changes: reqItem,
      createdAt: reqItem.createdAt
    });
    this.notify();
    return reqItem;
  }

  listRepairRequests(filters = {}) {
    let list = [...this.repairRequests];
    if (filters.driverId) list = list.filter(r => r.driverId === filters.driverId);
    if (filters.vehicleId) list = list.filter(r => r.vehicleId === filters.vehicleId);
    if (filters.status) list = list.filter(r => r.status === filters.status);
    return list;
  }

  updateRepairRequestStatus(requestId, input = {}, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      const err = new Error('Only administrators may update repair request status.');
      err.statusCode = 403;
      throw err;
    }
    const allowed = ['pending', 'in_progress', 'completed'];
    if (!allowed.includes(input.status)) {
      const err = new Error(`Invalid repair status. Must be one of: ${allowed.join(', ')}`);
      err.statusCode = 400;
      throw err;
    }
    const item = this.repairRequests.find(r => r.id === requestId);
    if (!item) {
      const err = new Error(`Repair request not found: ${requestId}`);
      err.statusCode = 404;
      throw err;
    }
    item.status = input.status;
    if (input.adminNotes !== undefined) item.adminNotes = input.adminNotes;
    item.updatedAt = new Date().toISOString();
    this.notify();
    return item;
  }

  submitServiceRequest(input = {}) {
    if (!input.vehicleId || !input.serviceType || !String(input.notes || input.description || '').trim()) {
      const err = new Error('Service request requires vehicleId, serviceType, and notes.');
      err.statusCode = 400;
      throw err;
    }
    const vehicle = this.getVehicleById(input.vehicleId);
    const driver = input.driverId ? this.getDriverById(input.driverId) : null;
    const item = {
      id: `srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId: PILOT_TENANT_ID,
      vehicleId: input.vehicleId,
      vehicleReg: vehicle ? vehicle.registrationNumber : null,
      driverId: input.driverId || null,
      driverName: driver ? (driver.fullName || driver.callingName) : 'Driver',
      serviceType: input.serviceType,
      odometerKm: input.odometerKm ? Number(input.odometerKm) : null,
      notes: String(input.notes || input.description).trim(),
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.serviceRequests.unshift(item);
    this.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'SERVICE_REQUEST_SUBMITTED',
      entityName: 'vehicles',
      entityId: item.vehicleId,
      changes: item,
      createdAt: item.createdAt
    });
    this.notify();
    return item;
  }

  listServiceRequests(filters = {}) {
    let list = [...this.serviceRequests];
    if (filters.driverId) list = list.filter(r => r.driverId === filters.driverId);
    if (filters.vehicleId) list = list.filter(r => r.vehicleId === filters.vehicleId);
    return list;
  }

  listServiceRecords(filters = {}) {
    let list = [...this.serviceRecords];
    if (filters.vehicleId) list = list.filter(r => r.vehicleId === filters.vehicleId);
    return list;
  }

  // --- Notifications ---
  listNotifications(driverId = null) {
    const readSet = new Set(this.readNotificationIds);
    const items = [];
    for (const j of this.jobs) {
      if (driverId && j.driverId !== driverId) continue;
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
    for (const s of this.salaryTransactions) {
      if (driverId && s.driverId !== driverId) continue;
      if (s.status === 'paid' && s.paidAt) {
        const id = `notif-sal-${s.id}`;
        items.push({
          id,
          type: 'salary_paid',
          title: `Salary Paid: LKR ${Number(s.amountLkr).toLocaleString()}`,
          body: `Job ${s.jobNumber} (${s.loadsCount} turn) marked Paid.`,
          relatedJobId: s.jobId,
          createdAt: s.paidAt,
          isRead: readSet.has(id)
        });
      }
    }
    for (const h of this.cashHandovers) {
      if (driverId && h.driverId !== driverId) continue;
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
    for (const r of this.repairRequests) {
      if (driverId && r.driverId !== driverId) continue;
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

  markNotificationRead(notificationId) {
    if (!notificationId) return { ok: false };
    if (!this.readNotificationIds.includes(notificationId)) {
      this.readNotificationIds.push(notificationId);
      this.notify();
    }
    return { ok: true, id: notificationId };
  }

  getDashboardMetrics() {
    const activeJobs = this.jobs.filter(j => j.serviceStatus !== 'completed' && j.serviceStatus !== 'cancelled');
    const completedJobs = this.jobs.filter(j => j.serviceStatus === 'completed');
    const scheduledJobs = this.jobs.filter(j => j.serviceStatus === 'scheduled');

    const totalLitersPumpedToday = completedJobs.reduce((sum, j) => sum + (j.litersPumped || 0), 0);
    const totalRevenueTodayLkr = this.payments.reduce((sum, p) => sum + p.amountLkr, 0);
    const outstandingDebtLkr = this.customers.reduce((sum, c) => sum + c.currentOutstandingBalanceLkr, 0);
    const activeVehicles = this.vehicles.filter(v => v.isOperational && v.isActive).length;
    const pendingCashHandoversLkr = this.cashHandovers
      .filter(h => h.verificationStatus === 'pending')
      .reduce((sum, h) => sum + h.netCashHandedOverLkr, 0);

    return {
      activeJobsCount: activeJobs.length,
      completedJobsToday: completedJobs.length,
      scheduledJobsToday: scheduledJobs.length,
      totalLitersPumpedToday,
      totalRevenueTodayLkr,
      outstandingDebtLkr,
      activeVehiclesCount: activeVehicles,
      pendingCashHandoversLkr
    };
  }
}

module.exports = {
  MemoryStorageAdapter
};
