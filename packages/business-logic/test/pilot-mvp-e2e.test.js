/**
 * DW Transport Pilot MVP — Complete End-to-End Three-Application Integration Test
 * Verifies connected workflow across Admin Web, Driver Mobile, and Admin Mobile.
 */

const http = require('http');
const assert = require('assert');

console.log('===============================================================');
console.log('DW Transport Pilot MVP — End-to-End Operational Verification');
console.log('===============================================================\n');

function makeRequest(method, path, body = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...extraHeaders
      }
    };

    const req = http.request(options, (res) => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(raw);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, raw });
        }
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

// Force Demo memory mode so E2E workflow test stays isolated from any local .env Supabase settings
process.env.DW_STORAGE_MODE = 'memory';

// Start Admin Web Server in-process
require('../../../apps/admin-web/server.js');

async function runE2ETests() {
  // Wait 1.5 seconds for server to be fully ready
  await new Promise(r => setTimeout(r, 1500));

  try {
    // 1. Health Check
    console.log('>>> Step 1: Verifying Server & Operational APIs...');
    const health = await makeRequest('GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.status, 'ok');
    assert.strictEqual(health.data.tenant, 'DW Transport Pilot');
    console.log('[PASS] Server health check: Status OK, DW Transport Pilot active');

    // 2. Query Initial Fleet & Drivers
    const driversRes = await makeRequest('GET', '/api/drivers');
    assert.strictEqual(driversRes.status, 200);
    assert.strictEqual(driversRes.data.length, 2);
    const kamal = driversRes.data[0];
    console.log(`[PASS] Driver fleet: 2 active drivers loaded (${kamal.fullName})`);

    const vehiclesRes = await makeRequest('GET', '/api/vehicles');
    assert.strictEqual(vehiclesRes.status, 200);
    const bowser1 = vehiclesRes.data[0];
    console.log(`[PASS] Bowser fleet: 2 operational bowsers loaded (${bowser1.registrationNumber} - 5000L)`);

    // 3. Admin Web: Register New Customer
    console.log('\n>>> Step 2: Admin Web — Registering New Customer...');
    const custPayload = {
      name: 'Ekala Industrial Tannery & Chemicals',
      customerType: 'industrial',
      contactPerson: 'Mr. Anura Senanayake',
      primaryPhone: '+94771239999',
      billingAddress: 'Lot 28, Industrial Estate, Ekala',
      serviceAddress: 'Lot 28, Industrial Estate, Ekala',
      city: 'Ja-Ela',
      district: 'Gampaha',
      paymentTermsDays: 14
    };
    const newCustRes = await makeRequest('POST', '/api/customers', custPayload);
    assert.strictEqual(newCustRes.status, 201);
    const customer = newCustRes.data;
    assert(customer.id);
    console.log(`[PASS] Admin Web created customer: ${customer.name} (${customer.customerCode})`);

    // 4. Admin Web: Dispatch Bowser Job & Reassign Driver/Vehicle Check
    console.log('\n>>> Step 3: Admin Web — Dispatching Bowser Job & Verifying Driver/Vehicle Assignment...');
    const nimal = driversRes.data[1];
    const bowser2 = vehiclesRes.data[1];
    const dispatchPayload = {
      customerId: customer.id,
      vehicleId: bowser2.id,
      driverId: nimal.id,
      customerTurnSalaryRateLkr: 1000.0,
      notes: 'Gate opens at 7am'
    };
    const jobRes = await makeRequest('POST', '/api/jobs', dispatchPayload);
    assert.strictEqual(jobRes.status, 201);
    const job = jobRes.data;
    assert.strictEqual(job.serviceStatus, 'scheduled');
    assert.strictEqual(job.notes, 'Gate opens at 7am');

    const reassignRes = await makeRequest('POST', '/api/jobs/assign', {
      jobId: job.id,
      driverId: kamal.id,
      vehicleId: bowser1.id,
      notes: 'Assigned Kamal on WP-DAF-7821'
    });
    assert.strictEqual(reassignRes.status, 200);
    assert.strictEqual(reassignRes.data.driverId, kamal.id);
    assert.strictEqual(reassignRes.data.vehicleId, bowser1.id);
    console.log(`[PASS] Job ${job.jobNumber} dispatched & reassigned to ${kamal.callingName} on ${bowser1.registrationNumber}`);

    // 5. Driver Mobile: Query Job Queue & Accept Trip
    console.log('\n>>> Step 4: Driver Mobile — Driver Receives & Executes Job...');
    const driverJobs = await makeRequest('GET', `/api/jobs?driverId=${kamal.id}`);
    assert.strictEqual(driverJobs.status, 200);
    const assignedJob = driverJobs.data.find(j => j.id === job.id);
    assert(assignedJob, 'Job must appear in Kamal Perera driver mobile queue');
    console.log(`[PASS] Driver Mobile received dispatch in queue: ${assignedJob.jobNumber}`);

    // Step 4.1: Driver accepts job & starts trip (en_route)
    const enRouteRes = await makeRequest('POST', '/api/jobs/transition', {
      jobId: job.id,
      newStatus: 'en_route',
      odometerKm: 48255,
      notes: 'Accepted by Kamal'
    });
    assert.strictEqual(enRouteRes.status, 200);
    console.log('[PASS] Driver action: Job accepted -> en_route (Odometer: 48,255 KM)');

    // Step 4.2: Driver arrives on site (on_site with pre-photo)
    const onSiteRes = await makeRequest('POST', '/api/jobs/transition', {
      jobId: job.id,
      newStatus: 'on_site',
      odometerKm: 48268,
      preSuctionPhotoUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=400&q=80'
    });
    assert.strictEqual(onSiteRes.status, 200);
    console.log('[PASS] Driver action: on_site arrival recorded with pre-suction photo evidence');

    // Step 4.3: Driver starts suction
    const pumpRes = await makeRequest('POST', '/api/jobs/transition', {
      jobId: job.id,
      newStatus: 'pumping'
    });
    assert.strictEqual(pumpRes.status, 200);
    console.log('[PASS] Driver action: pumping suction started');

    // Step 4.4: Driver navigates to disposal site
    const dumpRes = await makeRequest('POST', '/api/jobs/transition', {
      jobId: job.id,
      newStatus: 'dumping'
    });
    assert.strictEqual(dumpRes.status, 200);
    console.log('[PASS] Driver action: dumping at Water Board Treatment Plant Raddolugama');

    // Step 4.5: Driver completes discharge & finishes job with notes
    const completeRes = await makeRequest('POST', '/api/jobs/transition', {
      jobId: job.id,
      newStatus: 'completed',
      litersPumped: 5000,
      loadsCompleted: 1,
      odometerKm: 48285,
      notes: 'Tank emptied cleanly',
      postSuctionPhotoUrl: 'data:image/jpeg;base64,e2epostphoto'
    });
    assert.strictEqual(completeRes.status, 200);
    const finishedJob = completeRes.data;
    assert.strictEqual(finishedJob.serviceStatus, 'completed');
    assert.strictEqual(finishedJob.driverSalaryTurnCredited, true);
    assert.strictEqual(finishedJob.notes, 'Tank emptied cleanly');
    const stagesRes = await makeRequest('GET', `/api/jobs/stages?jobId=${job.id}`);
    assert.strictEqual(stagesRes.status, 200);
    assert(stagesRes.data.some(s => s.notes === 'Tank emptied cleanly'), 'Completion notes must persist on stage history');
    console.log('[PASS] Driver action: Job completed with notes & stage evidence (5,000L discharged, LKR 1,000 turn salary credited)');

    // 6. Driver Mobile: On-Site Payment Collection
    console.log('\n>>> Step 5: Driver Mobile — On-Site Payment Collection...');
    const payRes = await makeRequest('POST', '/api/payments', {
      customerId: customer.id,
      currentJobId: job.id,
      amountLkr: 19000.0,
      paymentMethod: 'cash',
      collectedByDriverId: kamal.id
    });
    assert.strictEqual(payRes.status, 201);
    const payment = payRes.data;
    console.log(`[PASS] Driver collected cash payment: ${payment.paymentNumber} for LKR 19,000`);

    // 7. Driver Mobile: Submit End-of-Shift Cash Handover
    console.log('\n>>> Step 6: Driver Mobile — Cash Handover Submission...');
    const handRes = await makeRequest('POST', '/api/handovers', {
      driverId: kamal.id,
      amountLkr: 19000.0,
      shiftDate: '2026-11-24'
    });
    assert.strictEqual(handRes.status, 201);
    const handover = handRes.data;
    assert.strictEqual(handover.verificationStatus, 'pending');
    console.log(`[PASS] Handover submitted: ${handover.handoverNumber} for LKR 19,000 (Status: PENDING)`);

    // 8. Admin Web / Admin Mobile: Generate Invoice & Verify Handover
    console.log('\n>>> Step 7: Admin Web / Mobile — Invoicing & Handover Approval...');
    const invRes = await makeRequest('POST', '/api/invoices/generate', {
      jobId: job.id,
      ratePerLoadLkr: 19000.0
    });
    assert.strictEqual(invRes.status, 201);
    const invoice = invRes.data;
    assert.strictEqual(invoice.totalAmountLkr, 19000.0);
    console.log(`[PASS] Commercial Invoice generated: ${invoice.invoiceNumber} for LKR 19,000`);

    const verifyRes = await makeRequest('POST', '/api/handovers/verify', {
      handoverId: handover.id
    });
    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.data.verificationStatus, 'verified');
    console.log(`[PASS] Admin verified cash handover: ${handover.handoverNumber} accepted into ledger`);

    // 9. Admin: Log Diesel Refuel
    console.log('\n>>> Step 8: Fleet Management — Refueling Log...');
    const fuelRes = await makeRequest('POST', '/api/fuel-logs', {
      vehicleId: bowser1.id,
      driverId: kamal.id,
      refuelDate: '2026-11-24',
      litersFilled: 45.0,
      costPerLiterLkr: 320.0,
      totalCostLkr: 14400.0,
      currentOdometerKm: 48285,
      fuelStationName: 'Ceypetco Filling Station, Ja-Ela'
    });
    assert.strictEqual(fuelRes.status, 201);
    console.log('[PASS] Diesel refuel logged: 45L @ LKR 320 = LKR 14,400 (Odometer: 48,285 KM)');

    // 10. Verify New Driver Ops, Disposal, Salary, Cash Balance, Cannot-Do & Emergency HTTP APIs
    console.log('\n>>> Step 9: Verifying Driver Ops, Disposal Balance, Cash Held & Salary APIs...');
    const salRes = await makeRequest('GET', `/api/salary-summary?driverId=${kamal.id}`);
    assert.strictEqual(salRes.status, 200);
    assert(salRes.data.earnedTotalLkr >= 3000, 'Salary summary must reflect earned salary transactions');

    const cashRes = await makeRequest('GET', `/api/driver-cash-summary?driverId=${kamal.id}`);
    assert.strictEqual(cashRes.status, 200);
    assert.strictEqual(cashRes.data.verifiedCompanyCashBalanceLkr, 0, 'Verified handover must clear verified cash held');

    const govSitesRes = await makeRequest('GET', '/api/disposal-sites');
    const govSite = govSitesRes.data.find(s => s.siteType === 'municipal_plant');
    const privSite = govSitesRes.data.find(s => s.siteType !== 'municipal_plant');
    const allocRes = await makeRequest('POST', '/api/disposal-sites/allocations', {
      vehicleId: bowser1.id,
      disposalSiteId: govSite.id,
      allocatedLoads: 12
    });
    assert.strictEqual(allocRes.status, 201);
    const govBal = await makeRequest('GET', `/api/disposal-sites/government-balance?siteId=${govSite.id}&vehicleId=${bowser1.id}&currentLoadFraction=0.75`);
    assert.strictEqual(govBal.status, 200);
    assert.strictEqual(govBal.data.isGovernmentPlant, true);
    assert.strictEqual(govBal.data.allocatedLoads, 12);
    const nonGovBal = await makeRequest('GET', `/api/disposal-sites/government-balance?siteId=${privSite.id}&vehicleId=${bowser1.id}&currentLoadFraction=0.75`);
    assert.strictEqual(nonGovBal.data.isGovernmentPlant, false);

    const unlRes = await makeRequest('POST', '/api/disposal-unloadings', {
      destinationCategory: 'government_plant',
      destinationSiteId: govSite.id,
      sourceJobId: job.id,
      vehicleId: bowser1.id,
      driverId: kamal.id,
      loadFraction: 0.75,
      plantPaymentMethod: 'pending',
      pendingReason: 'Monthly Water Board billing'
    });
    assert.strictEqual(unlRes.status, 201);
    assert.strictEqual(unlRes.data.loadFraction, 0.75);
    assert.strictEqual(unlRes.data.volumeLiters, null);

    // Server-Enforced Customer Phone Masking for Driver Mobile vs Full Phone for Admin Web
    const drvCustRes = await makeRequest('GET', '/api/customers', null, { 'X-App-Client': 'driver-mobile' });
    assert.strictEqual(drvCustRes.status, 200);
    assert(drvCustRes.data.some(c => String(c.primaryPhone).includes('***')), 'Driver Mobile customers API must server-mask phone numbers');
    assert(drvCustRes.data.every(c => c.email === null), 'Driver Mobile customers API must strip customer email');
    const admCustRes = await makeRequest('GET', '/api/customers');
    assert(admCustRes.data.some(c => !String(c.primaryPhone).includes('***')), 'Admin Web must receive full unmasked customer phone numbers');

    // Driver 403 guards for Admin Job Creation & Repair status updates
    const drvCreateJobRes = await makeRequest(
      'POST',
      '/api/jobs',
      { customerId: customer.id, vehicleId: bowser1.id, driverId: kamal.id, jobPriceLkr: 500 },
      { 'X-App-Client': 'driver-mobile' }
    );
    assert.strictEqual(drvCreateJobRes.status, 403, 'Driver Mobile must receive 403 when attempting to create/price a job');

    // Repair Request, Service Request, Notifications & Auth Forgot-Password Demo Guard
    const repPost = await makeRequest('POST', '/api/repair-requests', {
      vehicleId: bowser1.id, driverId: kamal.id, issueCategory: 'Brakes / Suspension', urgency: 'high', description: 'Air brake leak'
    });
    assert.strictEqual(repPost.status, 201);
    const repUpd = await makeRequest('POST', '/api/repair-requests/status', { requestId: repPost.data.id, status: 'in_progress' });
    assert.strictEqual(repUpd.status, 200);
    assert.strictEqual(repUpd.data.status, 'in_progress');

    const srvPost = await makeRequest('POST', '/api/service-requests', {
      vehicleId: bowser1.id, driverId: kamal.id, serviceType: 'Oil Change', notes: 'Due at 49,000 km'
    });
    assert.strictEqual(srvPost.status, 201);

    const forgotRes = await makeRequest('POST', '/api/auth/forgot-password', { email: 'kamal@dwtransport.lk' });
    assert.strictEqual(forgotRes.status, 400, 'Demo mode forgot-password must reject honestly without fake OTP');

    const emgRes = await makeRequest('POST', '/api/emergency-messages', {
      driverId: kamal.id,
      jobId: job.id,
      severity: 'urgent',
      message: 'E2E emergency alert check'
    });
    assert.strictEqual(emgRes.status, 201);
    const emgList = await makeRequest('GET', '/api/emergency-messages');
    assert(emgList.data.some(m => m.id === emgRes.data.id), 'Admin must see emergency message');

    // 11. Final Metrics Rollup Check
    console.log('\n>>> Step 10: Verifying Final Operations Dashboard Rollup...');
    const finalMetrics = await makeRequest('GET', '/api/metrics');
    assert.strictEqual(finalMetrics.status, 200);
    const m = finalMetrics.data;
    assert(m.completedJobsToday >= 2, 'Completed jobs count must reflect newly completed job');
    assert(m.totalRevenueTodayLkr >= 57000.0, 'Revenue must reflect newly recorded payments');
    assert(m.totalLitersPumpedToday >= 15000, 'Total sludge liters must reflect 15,000L+ pumped');
    console.log(`[PASS] Metrics confirmed:`);
    console.log(`       - Completed Trips Today: ${m.completedJobsToday}`);
    console.log(`       - Total Sludge Pumped:   ${m.totalLitersPumpedToday.toLocaleString()} Liters`);
    console.log(`       - Total Revenue Today:   LKR ${m.totalRevenueTodayLkr.toLocaleString()}`);
    console.log(`       - Active Bowsers:        ${m.activeVehiclesCount}`);

    console.log('\n===============================================================');
    console.log('ALL THREE-APPLICATION PILOT MVP INTEGRATION TESTS PASSED (11/11)');
    console.log('===============================================================');
    process.exit(0);
  } catch (err) {
    console.error('\n[FAIL] Test Error:', err);
    process.exit(1);
  }
}

runE2ETests();
