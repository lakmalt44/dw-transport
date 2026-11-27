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

  createJob(input) {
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
      loadsCompleted: 0,
      litersPumped: 0,
      loadFraction: input.loadFraction !== undefined ? Number(input.loadFraction) : 1,
      loadFractionLabel: input.loadFractionLabel || 'Full Load',
      serviceStatus: 'scheduled',
      customerTurnSalaryRateLkr: configuredRate,
      driverSalaryTurnCredited: false,
      canDoConfirmed: false,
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
      changes: { jobNumber: newJob.jobNumber, driverId: newJob.driverId, vehicleId: newJob.vehicleId },
      createdAt: new Date().toISOString()
    });

    this.notify();
    return newJob;
  }

  assignJob(jobId, input = {}, context = {}) {
    if (context && context.role && ['driver', 'helper'].includes(String(context.role).toLowerCase())) {
      const err = new Error('Only administrators or dispatchers may assign drivers or vehicles.');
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
    if (input.notes !== undefined) job.notes = input.notes;
    job.updatedAt = new Date().toISOString();

    this.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      tenantId: PILOT_TENANT_ID,
      action: 'JOB_ASSIGNED',
      entityName: 'jobs',
      entityId: job.id,
      changes: { driverId: job.driverId, vehicleId: job.vehicleId },
      createdAt: new Date().toISOString()
    });
    this.notify();
    return job;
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
      vehicleId: job.vehicleId,
      loadsCount,
      loadFraction: job.loadFraction || 1,
      loadFractionLabel: job.loadFractionLabel || 'Full Load',
      ratePerTurnLkr,
      amountLkr: ratePerTurnLkr * loadsCount,
      status: 'pending',
      earnedAt: new Date().toISOString(),
      paidAt: null
    };
    this.salaryTransactions.unshift(txn);
    return txn;
  }

  transitionJobStage(input) {
    const job = this.jobs.find(j => j.id === input.jobId);
    if (!job) {
      throw new Error(`Job not found: ${input.jobId}`);
    }

    const vehicle = this.getVehicleById(job.vehicleId);
    job.serviceStatus = input.newStatus;

    if (input.preSuctionPhotoUrl) {
      job.preSuctionPhotoUrl = input.preSuctionPhotoUrl;
    }
    if (input.postSuctionPhotoUrl) {
      job.postSuctionPhotoUrl = input.postSuctionPhotoUrl;
    }
    if (input.loadFraction !== undefined && input.loadFraction !== null && input.loadFraction !== '') {
      const norm = normalizeLoadFraction(input.loadFraction, vehicle ? vehicle.tankCapacityLiters : 5000, input.litersPumped);
      job.loadFraction = norm.fraction;
      job.loadFractionLabel = norm.label;
      if (norm.volumeLiters > 0) job.litersPumped = norm.volumeLiters;
    }
    if (input.litersPumped !== undefined && Number(input.litersPumped) > 0) {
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
      if (input.odometerKm) job.odometerStartKm = input.odometerKm;
    }

    if (input.newStatus === 'completed') {
      job.completionTime = new Date().toISOString();
      if (input.odometerKm) job.odometerEndKm = input.odometerKm;
      job.driverSalaryTurnCredited = true;
      if (!job.loadsCompleted || job.loadsCompleted === 0) {
        job.loadsCompleted = 1;
      }
      if (!job.litersPumped || job.litersPumped === 0) {
        const fraction = job.loadFraction || 1;
        job.litersPumped = Math.round((vehicle ? vehicle.tankCapacityLiters : 5000) * fraction * job.loadsCompleted);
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

  createInvoiceFromJob(jobId, ratePerLoadLkr = 19000.0) {
    const job = this.getJobById(jobId);
    if (!job) throw new Error('Job not found');

    const customer = this.getCustomerById(job.customerId);
    const existing = this.invoices.find(inv => inv.jobId === jobId);
    if (existing) return existing;

    const today = new Date().toISOString().split('T')[0];
    const dueDate = new Date(Date.now() + (customer && customer.paymentTermsDays ? customer.paymentTermsDays : 7) * 86400000).toISOString().split('T')[0];
    const loads = Math.max(1, job.loadsCompleted || 1);
    const subtotal = loads * ratePerLoadLkr;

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
      quantity: loads,
      unitPriceLkr: ratePerLoadLkr,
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

  getDriverSalarySummary(driverId) {
    return computeDriverSalarySummary(driverId, this.salaryTransactions);
  }

  listSalaryTransactions(filters = {}) {
    let list = [...this.salaryTransactions];
    if (filters.driverId) list = list.filter(t => t.driverId === filters.driverId);
    if (filters.status) list = list.filter(t => t.status === filters.status);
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

  getGovernmentPlantBalance(siteId, currentUnloadLiters = 0) {
    const site = this.disposalSites.find(s => s.id === siteId);
    return computeGovernmentPlantBalance(site, this.wasteMovements, this.siteCredits, currentUnloadLiters, false);
  }

  recordDisposalUnloading(input = {}) {
    const vehicle = input.vehicleId ? this.getVehicleById(input.vehicleId) : null;
    const norm = normalizeLoadFraction(
      input.loadFraction,
      vehicle ? vehicle.tankCapacityLiters : 5000,
      input.volumeLiters
    );
    if (!input.vehicleId || !input.driverId || norm.volumeLiters <= 0) {
      const err = new Error('Unloading record requires vehicleId, driverId, and positive load/volume.');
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

    // Snapshot previous balance BEFORE pushing this unloading record (for Government Plant only)
    const govBalanceBefore = (category === 'government_plant' && site)
      ? computeGovernmentPlantBalance(site, this.wasteMovements, this.siteCredits, norm.volumeLiters, false)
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

    if (category === 'internal_stock_tank' && tank) {
      tank.currentVolumeLiters = Math.min(tank.maxCapacityLiters, Number(tank.currentVolumeLiters || 0) + norm.volumeLiters);
      tank.lastMeasuredAt = record.movementDate;
    }

    this.notify();
    return record;
  }

  listDisposalUnloadings(filters = {}) {
    let list = [...this.wasteMovements];
    if (filters.driverId) list = list.filter(u => u.driverId === filters.driverId);
    if (filters.destinationSiteId) list = list.filter(u => u.destinationSiteId === filters.destinationSiteId);
    if (filters.destinationCategory) list = list.filter(u => u.destinationCategory === filters.destinationCategory);
    return list;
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
