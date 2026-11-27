/**
 * Shared Pure Financial, Privacy, Load Fraction, Salary & Gov Disposal Balance Helpers
 * Reused across MemoryStorageAdapter, SupabaseStorageAdapter, and Server API handlers.
 */

const LOAD_FRACTION_OPTIONS = [
  { value: 1, label: 'Full Load' },
  { value: 0.75, label: '3/4 Load' },
  { value: 0.5, label: '1/2 Load' },
  { value: 0.25, label: '1/4 Load' }
];

function maskPhoneNumber(phone) {
  if (!phone || typeof phone !== 'string') return '';
  const trimmed = phone.trim();
  if (trimmed.length <= 4) return '****';
  const last2 = trimmed.slice(-2);
  const firstVisible = trimmed.startsWith('+') ? trimmed.slice(0, 5) : trimmed.slice(0, 3);
  return `${firstVisible} *** **${last2}`;
}

function redactCustomerForDriver(customer) {
  if (!customer) return customer;
  return {
    ...customer,
    primaryPhone: maskPhoneNumber(customer.primaryPhone),
    secondaryPhone: customer.secondaryPhone ? maskPhoneNumber(customer.secondaryPhone) : null,
    email: null
  };
}

function normalizeLoadFraction(rawFraction, vehicleTankCapacityLiters = null, explicitLiters = null) {
  const num = Number(rawFraction);
  const valid = LOAD_FRACTION_OPTIONS.find(o => Math.abs(o.value - num) < 0.001);
  const fraction = valid ? valid.value : 1;
  const label = valid ? valid.label : 'Full Load';
  const volumeLiters = (explicitLiters !== null && explicitLiters !== undefined && Number(explicitLiters) > 0)
    ? Math.round(Number(explicitLiters))
    : null;
  return { fraction, label, volumeLiters };
}

function resolveConfiguredTurnRate({ salaryProfile = null, job = null, vehicle = null, isStockTankTurn = false }) {
  if (isStockTankTurn) {
    const rate = salaryProfile?.turnRateStockTankTurnLkr ?? vehicle?.stockTankTurnSalaryRateLkr ?? null;
    return rate !== null && rate !== undefined && Number(rate) >= 0 ? Number(rate) : null;
  }
  const rate =
    salaryProfile?.turnRateCustomerTurnLkr ??
    job?.customerTurnSalaryRateLkr ??
    vehicle?.customerTurnSalaryRateLkr ??
    null;
  return rate !== null && rate !== undefined && Number(rate) >= 0 ? Number(rate) : null;
}

/**
 * Load-Based Vehicle x Government Disposal Plant Balance Calculator (Part 13).
 * Strict rules:
 * - Only applicable when site.siteType === 'municipal_plant' (Government Disposal Plant).
 * - Filters strictly by vehicleId + siteId (never mixes balances across vehicles).
 * - Uses ONLY actual stored allocations & actual stored unloading transactions.
 * - Never invents allocated loads or balances; reports missing schema/allocation honestly.
 */
function computeGovernmentPlantBalance(
  site,
  unloadingRecords = [],
  siteCredits = [],
  optionsOrLiters = 0,
  creditAccessDenied = false
) {
  if (!site || site.siteType !== 'municipal_plant') {
    return {
      applicable: false,
      isGovernmentPlant: false
    };
  }

  const opts = typeof optionsOrLiters === 'object' && optionsOrLiters !== null
    ? optionsOrLiters
    : { currentUnloadLiters: Number(optionsOrLiters || 0) };

  const vehicleId = opts.vehicleId || null;
  const vehicleReg = opts.vehicleReg || null;
  const currentUnloadLoad = opts.currentLoadFraction !== undefined && opts.currentLoadFraction !== null
    ? Number(opts.currentLoadFraction)
    : 0;
  const unloadLiters = Math.max(0, Number(opts.currentUnloadLiters || 0));
  const vehicleAllocations = Array.isArray(opts.vehicleAllocations) ? opts.vehicleAllocations : [];

  const relevantUnloads = unloadingRecords.filter(u => {
    const matchesSite = (u.destinationSiteId === site.id || u.destination_site_id === site.id);
    if (!matchesSite) return false;
    if (vehicleId) return (u.vehicleId === vehicleId || u.vehicle_id === vehicleId);
    return true;
  });

  const previouslyUnloadedLoads = Number(
    relevantUnloads.reduce((sum, u) => sum + Number(u.loadFraction ?? 1), 0).toFixed(2)
  );
  const previouslyUnloadedLiters = relevantUnloads.reduce(
    (sum, u) => sum + Number(u.volumeLiters ?? u.volume_liters ?? 0),
    0
  );

  // Check vehicle-specific configured load allocation first
  const matchingAlloc = vehicleId
    ? vehicleAllocations.find(a => a.vehicleId === vehicleId && a.disposalSiteId === site.id)
    : null;

  const allocatedLoads = matchingAlloc && matchingAlloc.allocatedLoads !== null && matchingAlloc.allocatedLoads !== undefined
    ? Number(matchingAlloc.allocatedLoads)
    : null;

  const allocationConfigured = allocatedLoads !== null && !Number.isNaN(allocatedLoads);
  const previousRemainingLoads = allocationConfigured
    ? Number(Math.max(0, allocatedLoads - previouslyUnloadedLoads).toFixed(2))
    : null;
  const updatedRemainingLoads = allocationConfigured
    ? Number(Math.max(0, previousRemainingLoads - currentUnloadLoad).toFixed(2))
    : null;

  // Legacy site-wide credit ledger check (no vehicle_id in Migrations 001-022)
  const relevantCredits = Array.isArray(siteCredits)
    ? siteCredits.filter(c => c.disposalSiteId === site.id)
    : [];
  const latestCredit = relevantCredits[0] || null;
  const plantFeeLkr = Number(site.standardFeeLkr || 0);

  const missingDataFields = [];
  if (!allocationConfigured) {
    missingDataFields.push(
      'public.disposal_site_credits has no vehicle_id load allocation column in Migrations 001-022 and no Admin load allocation is configured for this vehicle + plant'
    );
  }
  if (creditAccessDenied) {
    missingDataFields.push('disposal_site_credits RLS restricts SELECT to Admin/Dispatcher/Accountant');
  }

  const lastUnloadRecord = relevantUnloads[0] || null;

  return {
    applicable: true,
    isGovernmentPlant: true,
    balanceModel: 'load_based',
    vehicleId,
    vehicleReg,
    plantId: site.id,
    plantName: site.name,
    siteCode: site.siteCode,
    chargeBasis: site.chargeBasis,
    standardFeeLkr: plantFeeLkr,
    allocationConfigured,
    allocatedLoads,
    previouslyUnloadedLoads,
    previousRemainingLoads,
    currentUnloadingLoad: currentUnloadLoad,
    updatedRemainingLoads,
    previouslyUnloadedLiters,
    currentUnloadingLiters: unloadLiters,
    unloadingTransactionCount: relevantUnloads.length,
    lastUnloadRecord,
    unloadingHistory: relevantUnloads,
    creditConfigured: latestCredit !== null,
    tripsRemainingSiteWide: latestCredit ? Number(latestCredit.tripsRemaining || 0) : null,
    missingDataFields
  };
}

function computeDriverCompanyCashSummary(driverId, payments = [], handovers = [], expenses = []) {
  const driverCashPayments = payments.filter(
    p => p.collectedByDriverId === driverId && p.paymentMethod === 'cash'
  );
  const cashCollectedFromJobsLkr = driverCashPayments
    .filter(p => !p.isPreviousPendingCollection)
    .reduce((sum, p) => sum + Number(p.amountLkr || 0), 0);
  const additionalCashReceiptsLkr = driverCashPayments
    .filter(p => Boolean(p.isPreviousPendingCollection))
    .reduce((sum, p) => sum + Number(p.amountLkr || 0), 0);
  const totalCashCollectedLkr = cashCollectedFromJobsLkr + additionalCashReceiptsLkr;

  const driverHandovers = handovers.filter(h => h.driverId === driverId);
  const verifiedHandoversLkr = driverHandovers
    .filter(h => h.verificationStatus === 'verified')
    .reduce((sum, h) => sum + Number(h.netCashHandedOverLkr || 0), 0);
  const pendingHandoversLkr = driverHandovers
    .filter(h => h.verificationStatus === 'pending')
    .reduce((sum, h) => sum + Number(h.netCashHandedOverLkr || 0), 0);

  const approvedExpensesLkr = (expenses || [])
    .filter(e => e.driverId === driverId && e.paymentMethod === 'driver_on_road_cash' && e.approvalStatus === 'approved')
    .reduce((sum, e) => sum + Number(e.amountLkr || 0), 0);

  const verifiedCompanyCashBalanceLkr = Math.max(
    0,
    totalCashCollectedLkr - verifiedHandoversLkr - approvedExpensesLkr
  );

  return {
    driverId,
    cashCollectedFromJobsLkr,
    additionalCashReceiptsLkr,
    totalCashCollectedLkr,
    verifiedHandoversLkr,
    pendingHandoversLkr,
    approvedExpensesLkr,
    verifiedCompanyCashBalanceLkr,
    cashPayableToCompanyLkr: verifiedCompanyCashBalanceLkr,
    handoverHistory: driverHandovers
  };
}

function computeDriverSalarySummary(driverId, salaryTransactions = [], filters = {}) {
  const fromDate = filters.fromDate ? String(filters.fromDate).slice(0, 10) : null;
  const toDate = filters.toDate ? String(filters.toDate).slice(0, 10) : null;

  let driverTxns = salaryTransactions.filter(t => t.driverId === driverId && t.status !== 'cancelled');
  if (fromDate || toDate) {
    driverTxns = driverTxns.filter(t => {
      const d = String(t.jobDate || t.earnedAt || '').slice(0, 10);
      if (!d) return true;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    });
  }

  const earnedTotalLkr = driverTxns.reduce((sum, t) => sum + Number(t.amountLkr || 0), 0);
  const paidSalaryLkr = driverTxns
    .filter(t => t.status === 'paid')
    .reduce((sum, t) => sum + Number(t.amountLkr || 0), 0);
  const pendingSalaryLkr = Math.max(0, earnedTotalLkr - paidSalaryLkr);

  // Build Daily Salary Breakdown
  const byDate = new Map();
  for (const t of driverTxns) {
    const day = String(t.jobDate || t.earnedAt || '').slice(0, 10) || 'Unknown';
    if (!byDate.has(day)) {
      byDate.set(day, {
        date: day,
        jobsCompletedCount: 0,
        totalLoads: 0,
        calculationMethod: t.calculationMethod || 'per_turn',
        rateAppliedLkr: Number(t.ratePerTurnLkr || 0),
        dailyTotalLkr: 0,
        paidTotalLkr: 0,
        pendingTotalLkr: 0,
        paymentStatus: 'paid',
        paidAt: null,
        items: []
      });
    }
    const grp = byDate.get(day);
    grp.jobsCompletedCount += 1;
    grp.totalLoads += Number(t.loadsCount || 1);
    const amt = Number(t.amountLkr || 0);
    grp.dailyTotalLkr += amt;
    if (t.status === 'paid') {
      grp.paidTotalLkr += amt;
      if (t.paidAt) grp.paidAt = t.paidAt;
    } else {
      grp.pendingTotalLkr += amt;
      grp.paymentStatus = grp.paidTotalLkr > 0 ? 'partially_paid' : 'pending';
    }
    grp.items.push(t);
  }

  const dailyBreakdown = Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    driverId,
    earnedTotalLkr,
    pendingSalaryLkr,
    paidSalaryLkr,
    transactionCount: driverTxns.length,
    dailyBreakdown,
    transactions: driverTxns
  };
}

module.exports = {
  LOAD_FRACTION_OPTIONS,
  maskPhoneNumber,
  redactCustomerForDriver,
  normalizeLoadFraction,
  resolveConfiguredTurnRate,
  computeGovernmentPlantBalance,
  computeDriverCompanyCashSummary,
  computeDriverSalarySummary
};
