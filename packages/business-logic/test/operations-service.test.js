/**
 * DW Transport Pilot MVP Operations Service Test
 * Verifies End-to-End Operational Lifecycle for Pilot MVP
 */

const assert = require('assert');
const { DWOperationsService } = require('../../database/src/operations-service');

console.log('--- Starting DW Transport Operations Service Integration Test ---');

const service = new DWOperationsService();
service.resetToSeed();

// 1. Verify Seed Initialization
const drivers = service.getDrivers();
assert.strictEqual(drivers.length, 2, 'Must have 2 pilot drivers');
assert.strictEqual(drivers[0].callingName, 'Kamal Perera');
console.log('[PASS] Seed initialization: 2 drivers loaded (Kamal Perera, Nimal Silva)');

const vehicles = service.getVehicles();
assert.strictEqual(vehicles.length, 2, 'Must have 2 pilot bowsers');
console.log('[PASS] Seed initialization: 2 vehicles loaded (WP-DAF-7821, WP-LY-4490)');

const customers = service.getCustomers();
assert(customers.length >= 4, 'Must have at least 4 pilot customers');
console.log('[PASS] Seed initialization: customers loaded (Ja-Ela Food, Blue Ocean, etc.)');

// 2. Customer Creation
const newCust = service.createCustomer({
  name: 'Kandana St. Sebastian College',
  customerType: 'commercial',
  contactPerson: 'Fr. Rector',
  primaryPhone: '+94112233888',
  billingAddress: 'College Road, Kandana',
  serviceAddress: 'College Road, Kandana',
  city: 'Kandana',
  district: 'Gampaha',
  paymentTermsDays: 14
});
assert(newCust.id, 'New customer must have an ID');
assert.strictEqual(newCust.customerCode, 'CUST-005', 'Customer code must auto-increment');
console.log('[PASS] Customer creation: CUST-005 created successfully');

// 3. Job Dispatch & Lifecycle
const job = service.createJob({
  customerId: newCust.id,
  vehicleId: vehicles[0].id, // WP-DAF-7821
  driverId: drivers[0].id,  // Kamal Perera
  disposalSiteId: service.getDisposalSites()[0].id
});
assert.strictEqual(job.serviceStatus, 'scheduled', 'Initial job status must be scheduled');
console.log(`[PASS] Job creation: ${job.jobNumber} created in scheduled status`);

// 4. Driver transitions workflow: scheduled -> en_route -> on_site -> pumping -> completed
service.transitionJobStage({
  jobId: job.id,
  newStatus: 'en_route',
  odometerKm: 48255
});
assert.strictEqual(service.getJobById(job.id).serviceStatus, 'en_route');
console.log('[PASS] Stage transition 1: en_route recorded with odometer 48255 km');

service.transitionJobStage({
  jobId: job.id,
  newStatus: 'on_site',
  odometerKm: 48265,
  preSuctionPhotoUrl: 'https://example.com/pre-suction.jpg'
});
assert.strictEqual(service.getJobById(job.id).serviceStatus, 'on_site');
console.log('[PASS] Stage transition 2: on_site recorded with pre-suction photo');

service.transitionJobStage({
  jobId: job.id,
  newStatus: 'pumping'
});
assert.strictEqual(service.getJobById(job.id).serviceStatus, 'pumping');
console.log('[PASS] Stage transition 3: pumping active');

service.transitionJobStage({
  jobId: job.id,
  newStatus: 'completed',
  odometerKm: 48280,
  postSuctionPhotoUrl: 'https://example.com/post-suction.jpg',
  litersPumped: 5000,
  loadsCompleted: 1
});
const completedJob = service.getJobById(job.id);
assert.strictEqual(completedJob.serviceStatus, 'completed');
assert.strictEqual(completedJob.litersPumped, 5000);
assert.strictEqual(completedJob.driverSalaryTurnCredited, true);
console.log('[PASS] Stage transition 4: completed with 5000L and turn salary credited');

// 5. Invoicing from completed job
const invoice = service.createInvoiceFromJob(job.id, 19000.0);
assert.strictEqual(invoice.totalAmountLkr, 19000.0);
assert.strictEqual(invoice.paymentStatus, 'unpaid');
const updatedCust = service.getCustomerById(newCust.id);
assert.strictEqual(updatedCust.currentOutstandingBalanceLkr, 19000.0);
console.log(`[PASS] Invoicing: ${invoice.invoiceNumber} created for LKR 19,000; customer balance updated`);

// 6. Payment Collection on site (Cash)
const payment = service.recordPayment({
  customerId: newCust.id,
  amountLkr: 19000.0,
  paymentMethod: 'cash',
  collectedByDriverId: drivers[0].id,
  currentJobId: job.id,
  invoiceId: invoice.id
});
assert.strictEqual(payment.amountLkr, 19000.0);
assert.strictEqual(service.getInvoiceById(invoice.id).paymentStatus, 'paid');
assert.strictEqual(service.getCustomerById(newCust.id).currentOutstandingBalanceLkr, 0);
console.log(`[PASS] Payment: ${payment.paymentNumber} recorded for LKR 19,000; invoice marked PAID, balance 0`);

// 7. Cash Handover Submission & Verification
const handover = service.submitCashHandover(drivers[0].id, 19000.0);
assert.strictEqual(handover.verificationStatus, 'pending');
const verifiedHandover = service.verifyCashHandover(handover.id);
assert.strictEqual(verifiedHandover.verificationStatus, 'verified');
console.log(`[PASS] Cash Handover: ${handover.handoverNumber} submitted and verified by Admin`);

// 8. Fuel Log
const fuelLog = service.recordFuelLog({
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id,
  refuelDate: '2026-11-24',
  litersFilled: 40.0,
  costPerLiterLkr: 320.0,
  totalCostLkr: 12800.0,
  currentOdometerKm: 48280,
  fuelStationName: 'Ceypetco Kandana'
});
assert.strictEqual(fuelLog.totalCostLkr, 12800.0);
console.log('[PASS] Fuel Log: 40L diesel recorded at LKR 12,800');

// 9. Dashboard Metrics
const metrics = service.getDashboardMetrics();
assert(metrics.completedJobsToday >= 2, 'Completed jobs count must reflect newly completed job');
assert(metrics.totalRevenueTodayLkr >= 57000.0, 'Revenue today must reflect recorded payments');
console.log('[PASS] Dashboard Metrics: Calculated correctly across fleet and finance');

// 10. Load-Based Vehicle-Specific Government Plant Balance Rule vs Other Unloading Locations
const sites = service.getDisposalSites();
const govSite = sites.find(s => s.siteType === 'municipal_plant');
const privSite = sites.find(s => s.siteType !== 'municipal_plant');
assert(govSite && privSite, 'Must have both Government Plant and non-Government disposal sites');

// Unconfigured vehicle+plant allocation reports missing config honestly without inventing loads
const unconfGov = service.getGovernmentPlantBalance(govSite.id, { vehicleId: vehicles[0].id, currentLoadFraction: 0.75 });
assert.strictEqual(unconfGov.isGovernmentPlant, true);
assert.strictEqual(unconfGov.balanceModel, 'load_based');
assert.strictEqual(unconfGov.allocationConfigured, false);
assert.strictEqual(unconfGov.previousRemainingLoads, null);
assert.strictEqual(unconfGov.updatedRemainingLoads, null);

// Non-Government site NEVER exposes Government Plant balance
const nonGovCheck = service.getGovernmentPlantBalance(privSite.id, { vehicleId: vehicles[0].id, currentLoadFraction: 1 });
assert.strictEqual(nonGovCheck.isGovernmentPlant, false);

// Record actual unloading at Gov Plant (3/4 Load) without inventing liters
const unl1 = service.recordDisposalUnloading({
  destinationCategory: 'government_plant',
  destinationSiteId: govSite.id,
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id,
  loadFraction: 0.75,
  plantPaymentMethod: 'cash',
  notes: '3/4 load municipal unload'
});
assert.strictEqual(unl1.loadFraction, 0.75);
assert.strictEqual(unl1.loadFractionLabel, '3/4 Load');
assert.strictEqual(unl1.volumeLiters, null, 'Must never invent liters from tank capacity * loadFraction');
assert.strictEqual(service.getGovernmentPlantBalance(govSite.id, { vehicleId: vehicles[0].id, currentLoadFraction: 0.5 }).previouslyUnloadedLoads, 0.75);

// Configure Admin Vehicle x Plant Load Allocation & verify strict per-vehicle isolation
service.setVehiclePlantAllocation({ vehicleId: vehicles[0].id, disposalSiteId: govSite.id, allocatedLoads: 10 }, { role: 'admin' });
if (vehicles[1]) {
  service.setVehiclePlantAllocation({ vehicleId: vehicles[1].id, disposalSiteId: govSite.id, allocatedLoads: 5 }, { role: 'admin' });
}
const confGovV1 = service.getGovernmentPlantBalance(govSite.id, { vehicleId: vehicles[0].id, currentLoadFraction: 0.5 });
assert.strictEqual(confGovV1.allocationConfigured, true);
assert.strictEqual(confGovV1.allocatedLoads, 10);
assert.strictEqual(confGovV1.previousRemainingLoads, 9.25);
assert.strictEqual(confGovV1.updatedRemainingLoads, 8.75);
if (vehicles[1]) {
  const confGovV2 = service.getGovernmentPlantBalance(govSite.id, { vehicleId: vehicles[1].id, currentLoadFraction: 1 });
  assert.strictEqual(confGovV2.previousRemainingLoads, 5, 'Vehicle 2 balance must remain isolated from Vehicle 1 unloadings');
}

// Internal Stock Tank unloading must NOT expose Gov balance and updates tank volume when liters provided
const tank = service.getStockTanks()[0];
const prevTankVol = tank.currentVolumeLiters;
const unlTank = service.recordDisposalUnloading({
  destinationCategory: 'internal_stock_tank',
  destinationTankId: tank.id,
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id,
  loadFraction: 0.5,
  volumeLiters: 2500,
  plantPaymentMethod: 'free'
});
assert.strictEqual(unlTank.governmentPlantBalanceSnapshot, null);
assert.strictEqual(unlTank.volumeLiters, 2500);
assert.strictEqual(service.getStockTanks()[0].currentVolumeLiters, prevTankVol + 2500);
console.log('[PASS] Load-Based Vehicle-Specific Government Plant Balance Rule & Unloading verified');

// 11. Driver Salary Transaction Deduplication & Separate Company Cash Balance
const salBefore = service.getDriverSalarySummary(drivers[0].id);
// Re-transitioning the same completed job MUST NOT create a duplicate salary transaction
service.transitionJobStage({ jobId: job.id, newStatus: 'completed', litersPumped: 5000 });
const salAfterDup = service.getDriverSalarySummary(drivers[0].id);
assert.strictEqual(salAfterDup.transactionCount, salBefore.transactionCount, 'Must never generate duplicate salary for same job');
assert.strictEqual(salAfterDup.earnedTotalLkr, 3000.0);
assert.strictEqual(salAfterDup.paidSalaryLkr, 2000.0);
assert.strictEqual(salAfterDup.pendingSalaryLkr, 1000.0);

const driverCashBeforePending = service.getDriverCashSummary(drivers[0].id);
assert.strictEqual(driverCashBeforePending.verifiedCompanyCashBalanceLkr, 0);

// Additional Cash Receipt + Pending Handover isolation check
const addReceipt = service.recordPayment({
  customerId: newCust.id,
  currentJobId: job.id,
  amountLkr: 5000.0,
  paymentMethod: 'cash',
  bankReference: 'RCP-ADD-001',
  isPreviousPendingCollection: true,
  collectedByDriverId: drivers[0].id
});
assert.strictEqual(addReceipt.isPreviousPendingCollection, true);
assert.throws(() => {
  service.recordPayment({
    customerId: newCust.id,
    currentJobId: job.id,
    amountLkr: 5000.0,
    paymentMethod: 'cash',
    bankReference: 'RCP-ADD-001',
    isPreviousPendingCollection: true,
    collectedByDriverId: drivers[0].id
  });
}, /Duplicate/i);

const pendingHnd = service.submitCashHandover(drivers[0].id, 5000.0, '2026-11-27');
assert.strictEqual(service.getDriverCashSummary(drivers[0].id).verifiedCompanyCashBalanceLkr, 5000.0, 'Pending handover MUST NOT reduce verified cash balance');
assert.strictEqual(service.getDriverCashSummary(drivers[0].id).pendingHandoversLkr, 5000.0);
assert.throws(() => service.submitCashHandover(drivers[0].id, 5000.0, '2026-11-27'), /pending handover/i);

service.verifyCashHandover(pendingHnd.id);
assert.strictEqual(service.getDriverCashSummary(drivers[0].id).verifiedCompanyCashBalanceLkr, 0, 'Verified handover clears company cash held');
console.log('[PASS] Salary deduplication, Company Cash Balance isolation, & Duplicate guards verified');

// 12. Cannot Do Job, Can Do Job, Emergency Message, Pending Payment Report, Fuel Yes/No
const job2 = service.createJob({
  customerId: newCust.id,
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id
});
service.confirmJobFeasibility(job2.id, { note: 'Access road checked' });
assert.strictEqual(service.getJobById(job2.id).canDoConfirmed, true);

const cdr = service.submitCannotDoReport({
  jobId: job2.id,
  driverId: drivers[0].id,
  reason: 'Road blocked / Bowser cannot access',
  note: 'Fallen tree blocking entrance'
});
assert.strictEqual(cdr.status, 'pending_admin_review');
assert.strictEqual(service.getJobById(job2.id).serviceStatus, 'scheduled', 'Cannot Do Job MUST NOT auto-cancel the job');

const emg = service.submitEmergencyMessage({
  driverId: drivers[0].id,
  jobId: job2.id,
  severity: 'critical',
  message: 'Hydraulic hose burst near Ekala junction'
});
assert(emg.id && service.getEmergencyMessages().some(m => m.id === emg.id));

const ppr = service.reportPendingPayment({
  jobId: job2.id,
  customerId: newCust.id,
  driverId: drivers[0].id,
  reason: 'Credit terms approved',
  note: 'Accounts to pay via bank transfer Friday'
});
assert(ppr.id && service.getPendingPaymentReports().some(r => r.id === ppr.id));

// Fuel Yes (no fuel station / no manual costPerLiter required) + Fuel No
const fYes = service.recordFuelLog({
  didRefuel: true,
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id,
  litersFilled: 30,
  totalCostLkr: 9600,
  currentOdometerKm: 48310,
  odometerPhotoUrl: 'data:image/jpeg;base64,testodo',
  meterPhotoAfterUrl: 'data:image/jpeg;base64,testpump'
});
assert.strictEqual(fYes.costPerLiterLkr, 320);
const fNo = service.recordFuelLog({
  didRefuel: false,
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id,
  currentOdometerKm: 48315
});
assert.strictEqual(fNo.didRefuel, false);
console.log('[PASS] Emergency message, Can Do / Cannot Do Job, Pending payment, and Fuel Yes/No verified');

// 13. Vehicle Switching, Accept Job, Admin-Set Job Price, Repair & Service Requests, Notifications, Daily Salary Breakdown
const originalJobVehicleId = service.getJobById(job.id).vehicleId;
if (vehicles[1]) {
  const sw = service.switchActiveVehicle(drivers[0].id, vehicles[1].id);
  assert.strictEqual(sw.activeVehicle.id, vehicles[1].id);
  assert.strictEqual(service.getJobById(job.id).vehicleId, originalJobVehicleId, 'Vehicle switching must NEVER alter existing completed job vehicle');
}

const pricedJob = service.createJob({
  customerId: newCust.id,
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id,
  jobPriceLkr: 24500.0
}, { role: 'admin' });
assert.strictEqual(pricedJob.jobPriceLkr, 24500.0);
assert.throws(() => service.createJob({ customerId: newCust.id, vehicleId: vehicles[0].id, driverId: drivers[0].id, jobPriceLkr: 100 }, { role: 'driver' }), /Only administrators/i);
service.acceptJob(pricedJob.id, { driverId: drivers[0].id });
assert(service.getJobById(pricedJob.id).acceptedAt, 'acceptJob must record acceptedAt timestamp while keeping scheduled status until en_route');
assert.strictEqual(service.getJobById(pricedJob.id).serviceStatus, 'scheduled');
const pricedInv = service.createInvoiceFromJob(pricedJob.id);
assert.strictEqual(pricedInv.totalAmountLkr, 24500.0, 'Invoice generation must honor Admin-set jobPriceLkr');

const rep = service.submitRepairRequest({
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id,
  issueCategory: 'Vacuum Pump / Suction',
  urgency: 'high',
  description: 'Seal leak on suction manifold'
});
assert.strictEqual(rep.status, 'pending');
assert.throws(() => service.updateRepairRequestStatus(rep.id, { status: 'completed' }, { role: 'driver' }), /Only administrators/i);
const repUpd = service.updateRepairRequestStatus(rep.id, { status: 'in_progress', adminNotes: 'Workshop bay 2' }, { role: 'admin' });
assert.strictEqual(repUpd.status, 'in_progress');

const srv = service.submitServiceRequest({
  vehicleId: vehicles[0].id,
  driverId: drivers[0].id,
  serviceType: 'Full Service & Oil Change',
  odometerKm: 48400,
  notes: '10,000 km service interval reached'
});
assert.strictEqual(srv.status, 'pending');

const notifs = service.listNotifications(drivers[0].id);
assert(Array.isArray(notifs) && notifs.length > 0);
service.markNotificationRead(notifs[0].id);
assert.strictEqual(service.listNotifications(drivers[0].id).find(n => n.id === notifs[0].id).isRead, true);

const salDetails = service.getDriverSalarySummary(drivers[0].id, {});
assert(Array.isArray(salDetails.dailyBreakdown) && salDetails.dailyBreakdown.length > 0, 'Daily salary breakdown must populate');
console.log('[PASS] Vehicle Switch, Accept Job, Admin Price, Repair/Service, Notifications & Daily Salary verified');

console.log('================================================================');
console.log('ALL OPERATIONS SERVICE LIFECYCLE TESTS PASSED (13/13)');
console.log('================================================================');
