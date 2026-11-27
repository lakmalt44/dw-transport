/**
 * Shared Pure Financial, Load Fraction & Disposal Balance Helpers
 * Reused across MemoryStorageAdapter and SupabaseStorageAdapter to guarantee zero calculation drift.
 */

const LOAD_FRACTION_OPTIONS = [
  { value: 1, label: 'Full Load' },
  { value: 0.75, label: '3/4 Load' },
  { value: 0.5, label: '1/2 Load' },
  { value: 0.25, label: '1/4 Load' }
];

function normalizeLoadFraction(rawFraction, vehicleTankCapacityLiters = null, explicitLiters = null) {
  const num = Number(rawFraction);
  const valid = LOAD_FRACTION_OPTIONS.find(o => Math.abs(o.value - num) < 0.001);
  const fraction = valid ? valid.value : (explicitLiters && vehicleTankCapacityLiters ? Number((explicitLiters / vehicleTankCapacityLiters).toFixed(2)) : 1);
  const label = valid ? valid.label : (fraction >= 0.99 ? 'Full Load' : `${Math.round(fraction * 100)}% Load`);
  const computedLiters = (explicitLiters !== null && explicitLiters !== undefined && Number(explicitLiters) > 0)
    ? Math.round(Number(explicitLiters))
    : (vehicleTankCapacityLiters ? Math.round(Number(vehicleTankCapacityLiters) * fraction) : 0);
  return { fraction, label, volumeLiters: computedLiters };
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

function computeGovernmentPlantBalance(site, unloadingRecords = [], siteCredits = [], currentUnloadingLiters = 0, creditAccessDenied = false) {
  if (!site || site.siteType !== 'municipal_plant') {
    return {
      applicable: false,
      isGovernmentPlant: false
    };
  }

  const relevantUnloads = unloadingRecords.filter(u =>
    u.destinationSiteId === site.id || u.destination_site_id === site.id
  );
  const previouslyUnloadedLiters = relevantUnloads.reduce(
    (sum, u) => sum + Number(u.volumeLiters ?? u.volume_liters ?? 0),
    0
  );
  const unloadQty = Math.max(0, Number(currentUnloadingLiters || 0));

  const configuredCapacityLiters =
    site.configuredCapacityLiters !== undefined && site.configuredCapacityLiters !== null
      ? Number(site.configuredCapacityLiters)
      : null;

  const hasCapacity = configuredCapacityLiters !== null && !Number.isNaN(configuredCapacityLiters);
  const previousAvailableCapacityLiters = hasCapacity
    ? Math.max(0, configuredCapacityLiters - previouslyUnloadedLiters)
    : null;
  const updatedRemainingCapacityLiters = hasCapacity
    ? Math.max(0, previousAvailableCapacityLiters - unloadQty)
    : null;

  const relevantCredits = Array.isArray(siteCredits)
    ? siteCredits.filter(c => c.disposalSiteId === site.id)
    : [];
  const latestCredit = relevantCredits[0] || null;
  const plantFeeLkr = Number(site.standardFeeLkr || 0);

  let previousCreditBalanceLkr = latestCredit ? Number(latestCredit.runningBalanceLkr) : null;
  let updatedCreditBalanceLkr = null;
  if (previousCreditBalanceLkr !== null && site.chargeBasis === 'per_trip') {
    updatedCreditBalanceLkr = Math.max(0, previousCreditBalanceLkr - plantFeeLkr);
  }

  const missingDataFields = [];
  if (!hasCapacity) {
    missingDataFields.push('disposal_sites has no configured volumetric capacity column (max_capacity_liters) in schema');
  }
  if (creditAccessDenied) {
    missingDataFields.push('disposal_site_credits requires Admin/Dispatcher RLS role (drivers cannot query credit ledger directly)');
  } else if (!latestCredit) {
    missingDataFields.push('no disposal_site_credits balance transaction recorded for this plant');
  }

  return {
    applicable: true,
    isGovernmentPlant: true,
    plantId: site.id,
    plantName: site.name,
    siteCode: site.siteCode,
    chargeBasis: site.chargeBasis,
    standardFeeLkr: plantFeeLkr,
    capacityConfigured: hasCapacity,
    configuredCapacityLiters,
    previouslyUnloadedLiters,
    unloadingTransactionCount: relevantUnloads.length,
    currentUnloadingLiters: unloadQty,
    previousAvailableCapacityLiters,
    updatedRemainingCapacityLiters,
    creditConfigured: latestCredit !== null,
    previousCreditBalanceLkr,
    updatedCreditBalanceLkr,
    tripsRemaining: latestCredit ? Number(latestCredit.tripsRemaining || 0) : null,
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

  // Only verified handovers & approved road-cash expenses reduce verified company cash held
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
    handoverHistory: driverHandovers
  };
}

function computeDriverSalarySummary(driverId, salaryTransactions = []) {
  const driverTxns = salaryTransactions.filter(t => t.driverId === driverId && t.status !== 'cancelled');
  const earnedTotalLkr = driverTxns.reduce((sum, t) => sum + Number(t.amountLkr || 0), 0);
  const paidSalaryLkr = driverTxns
    .filter(t => t.status === 'paid')
    .reduce((sum, t) => sum + Number(t.amountLkr || 0), 0);
  const pendingSalaryLkr = Math.max(0, earnedTotalLkr - paidSalaryLkr);

  return {
    driverId,
    earnedTotalLkr,
    pendingSalaryLkr,
    paidSalaryLkr,
    transactionCount: driverTxns.length,
    transactions: driverTxns
  };
}

module.exports = {
  LOAD_FRACTION_OPTIONS,
  normalizeLoadFraction,
  resolveConfiguredTurnRate,
  computeGovernmentPlantBalance,
  computeDriverCompanyCashSummary,
  computeDriverSalarySummary
};
