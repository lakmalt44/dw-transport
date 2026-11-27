/**
 * DW Transport Pilot Operations Service (Storage-Adapter Backed)
 * Gully Bowser & Wastewater Management System
 *
 * Supports:
 * - DW_STORAGE_MODE=memory   -> MemoryStorageAdapter (Standalone Demo Mode)
 * - DW_STORAGE_MODE=supabase -> SupabaseStorageAdapter (Persistent PostgreSQL Mode)
 *
 * Strictly preserves public method signatures while refusing silent fallback
 * when supabase mode is configured or fails.
 */

const { getDatabaseConfig } = require('./env');
const { PILOT_TENANT_ID } = require('./seed-data');
const { MemoryStorageAdapter } = require('./adapters/memory-storage-adapter');
const { SupabaseStorageAdapter } = require('./adapters/supabase-storage-adapter');

class DWOperationsService {
  constructor(options = {}) {
    const config = options.config || getDatabaseConfig();
    const mode = (options.storageMode || config.storageMode || 'memory').toLowerCase();

    if (mode === 'supabase') {
      this.adapter = new SupabaseStorageAdapter({
        config,
        client: options.client,
        requireServiceRole: options.requireServiceRole
      });
    } else if (mode === 'memory') {
      this.adapter = new MemoryStorageAdapter();
    } else {
      throw new Error(`Unsupported storage mode: ${mode}`);
    }

    this.storageMode = mode;
  }

  static getInstance(options) {
    if (!DWOperationsService.instance) {
      DWOperationsService.instance = new DWOperationsService(options);
    }
    return DWOperationsService.instance;
  }

  static resetInstance() {
    DWOperationsService.instance = null;
  }

  getStorageMode() {
    return this.storageMode;
  }

  getStorageAdapter() {
    return this.adapter;
  }

  subscribe(listener) {
    if (typeof this.adapter.subscribe === 'function') {
      return this.adapter.subscribe(listener);
    }
    return () => {};
  }

  testConnection(context) {
    return this.adapter.testConnection(context);
  }

  resetToSeed() {
    return this.adapter.resetToSeed();
  }

  getDrivers(context) {
    return this.adapter.getDrivers(context);
  }

  getDriverById(id, context) {
    return this.adapter.getDriverById(id, context);
  }

  getVehicles(context) {
    return this.adapter.getVehicles(context);
  }

  getVehicleById(id, context) {
    return this.adapter.getVehicleById(id, context);
  }

  updateVehicleOdometer(vehicleId, newKm, context) {
    return this.adapter.updateVehicleOdometer(vehicleId, newKm, context);
  }

  getCustomers(filtersOrContext, maybeContext) {
    if (this.storageMode === 'supabase') {
      const hasContextOnly = filtersOrContext && (filtersOrContext.client || filtersOrContext.accessToken || filtersOrContext.tenantId);
      const filters = hasContextOnly ? {} : (filtersOrContext || {});
      const ctx = hasContextOnly ? filtersOrContext : maybeContext;
      return this.adapter.getCustomers(filters, ctx);
    }
    return this.adapter.getCustomers(filtersOrContext);
  }

  getCustomerById(id, context) {
    return this.adapter.getCustomerById(id, context);
  }

  createCustomer(input, context) {
    return this.adapter.createCustomer(input, context);
  }

  updateCustomer(id, updates, context) {
    return this.adapter.updateCustomer(id, updates, context);
  }

  getBookings(filters, context) {
    return this.adapter.getBookings(filters, context);
  }

  createBooking(input, context) {
    return this.adapter.createBooking(input, context);
  }

  getDisposalSites(context) {
    return this.adapter.getDisposalSites(context);
  }

  getStockTanks(context) {
    return this.adapter.getStockTanks(context);
  }

  getJobs(filtersOrContext, maybeContext) {
    if (this.storageMode === 'supabase') {
      const hasContextOnly = filtersOrContext && (filtersOrContext.client || filtersOrContext.accessToken || filtersOrContext.tenantId);
      const filters = hasContextOnly ? {} : (filtersOrContext || {});
      const ctx = hasContextOnly ? filtersOrContext : maybeContext;
      return this.adapter.getJobs(filters, ctx);
    }
    return this.adapter.getJobs(filtersOrContext);
  }

  getJobById(id, context) {
    return this.adapter.getJobById(id, context);
  }

  getJobsByDriver(driverId, context) {
    return this.adapter.getJobsByDriver(driverId, context);
  }

  createJob(input, context) {
    return this.adapter.createJob(input, context);
  }

  assignJob(jobId, assignment, context) {
    return this.adapter.assignJob(jobId, assignment, context);
  }

  transitionJobStage(input, context) {
    return this.adapter.transitionJobStage(input, context);
  }

  getJobStages(jobId, context) {
    return this.adapter.getJobStages(jobId, context);
  }

  getAuditLogs(entityName, context) {
    return this.adapter.getAuditLogs(entityName, context);
  }

  getInvoices(context) {
    return this.adapter.getInvoices(context);
  }

  getInvoiceById(id, context) {
    return this.adapter.getInvoiceById(id, context);
  }

  getInvoiceItems(invoiceId, context) {
    return this.adapter.getInvoiceItems(invoiceId, context);
  }

  createInvoiceFromJob(jobId, ratePerLoadLkr, context) {
    return this.adapter.createInvoiceFromJob(jobId, ratePerLoadLkr, context);
  }

  getPayments(context) {
    return this.adapter.getPayments(context);
  }

  getPaymentAllocations(filters, context) {
    return this.adapter.getPaymentAllocations(filters, context);
  }

  recordPayment(input, context) {
    return this.adapter.recordPayment(input, context);
  }

  getCashHandovers(context) {
    return this.adapter.getCashHandovers(context);
  }

  submitCashHandover(driverId, amountLkr, shiftDate, context) {
    return this.adapter.submitCashHandover(driverId, amountLkr, shiftDate, context);
  }

  verifyCashHandover(handoverId, context) {
    return this.adapter.verifyCashHandover(handoverId, context);
  }

  getFuelLogs(context) {
    return this.adapter.getFuelLogs(context);
  }

  recordFuelLog(input, context) {
    return this.adapter.recordFuelLog(input, context);
  }

  getDashboardMetrics(context) {
    return this.adapter.getDashboardMetrics(context);
  }

  confirmJobFeasibility(jobId, input, context) {
    return this.adapter.confirmJobFeasibility(jobId, input, context);
  }

  acceptJob(jobId, input, context) {
    return this.adapter.acceptJob(jobId, input, context);
  }

  switchActiveVehicle(driverId, vehicleId, context) {
    return this.adapter.switchActiveVehicle(driverId, vehicleId, context);
  }

  setVehiclePlantAllocation(input, context) {
    return this.adapter.setVehiclePlantAllocation(input, context);
  }

  listVehiclePlantAllocations(filters, context) {
    return this.adapter.listVehiclePlantAllocations(filters, context);
  }

  getDriverVehiclePlantBalances(vehicleId, context) {
    return this.adapter.getDriverVehiclePlantBalances(vehicleId, context);
  }

  submitRepairRequest(input, context) {
    return this.adapter.submitRepairRequest(input, context);
  }

  listRepairRequests(filters, context) {
    return this.adapter.listRepairRequests(filters, context);
  }

  updateRepairRequestStatus(requestId, status, context) {
    return this.adapter.updateRepairRequestStatus(requestId, status, context);
  }

  submitServiceRequest(input, context) {
    return this.adapter.submitServiceRequest(input, context);
  }

  listServiceRequests(filters, context) {
    return this.adapter.listServiceRequests(filters, context);
  }

  listServiceRecords(filters, context) {
    return this.adapter.listServiceRecords(filters, context);
  }

  listNotifications(driverId, context) {
    return this.adapter.listNotifications(driverId, context);
  }

  markNotificationRead(notificationId, driverId, context) {
    return this.adapter.markNotificationRead(notificationId, driverId, context);
  }

  submitCannotDoReport(input, context) {
    return this.adapter.submitCannotDoReport(input, context);
  }

  getCannotDoReports(context) {
    return this.adapter.getCannotDoReports(context);
  }

  submitEmergencyMessage(input, context) {
    return this.adapter.submitEmergencyMessage(input, context);
  }

  getEmergencyMessages(context) {
    return this.adapter.getEmergencyMessages(context);
  }

  getDriverSalarySummary(driverId, filtersOrContext, maybeContext) {
    const hasCtx = filtersOrContext && (filtersOrContext.client || filtersOrContext.accessToken || filtersOrContext.tenantId || filtersOrContext.role);
    const filters = hasCtx ? {} : (filtersOrContext || {});
    const ctx = hasCtx ? filtersOrContext : (maybeContext || {});
    return this.adapter.getDriverSalarySummary(driverId, filters, ctx);
  }

  listSalaryTransactions(filters, context) {
    return this.adapter.listSalaryTransactions(filters, context);
  }

  markSalaryTransactionPaid(transactionId, context) {
    return this.adapter.markSalaryTransactionPaid(transactionId, context);
  }

  getDriverCashSummary(driverId, context) {
    return this.adapter.getDriverCashSummary(driverId, context);
  }

  reportPendingPayment(input, context) {
    return this.adapter.reportPendingPayment(input, context);
  }

  getPendingPaymentReports(context) {
    return this.adapter.getPendingPaymentReports(context);
  }

  recordFuelCheck(input, context) {
    return this.adapter.recordFuelCheck(input, context);
  }

  getFuelChecks(context) {
    return this.adapter.getFuelChecks(context);
  }

  recordDisposalUnloading(input, context) {
    return this.adapter.recordDisposalUnloading(input, context);
  }

  listDisposalUnloadings(filters, context) {
    return this.adapter.listDisposalUnloadings(filters, context);
  }

  getGovernmentPlantBalance(siteId, currentUnloadLiters, context) {
    return this.adapter.getGovernmentPlantBalance(siteId, currentUnloadLiters, context);
  }
}

module.exports = {
  DWOperationsService,
  MemoryStorageAdapter,
  SupabaseStorageAdapter,
  PILOT_TENANT_ID
};
