/**
 * Persistent Repository Bundle Export
 * Gully Bowser & Wastewater Management System
 */

const base = require('./base-repository');
const { CustomersRepository } = require('./customers-repository');
const { BookingsRepository } = require('./bookings-repository');
const { JobsRepository } = require('./jobs-repository');
const { FleetRepository } = require('./fleet-repository');
const { InvoicesRepository } = require('./invoices-repository');
const { PaymentsRepository } = require('./payments-repository');
const { CashHandoversRepository } = require('./handovers-repository');
const { FuelLogsRepository } = require('./fuel-logs-repository');
const { WasteMovementsRepository } = require('./waste-movements-repository');

module.exports = {
  ...base,
  CustomersRepository,
  BookingsRepository,
  JobsRepository,
  FleetRepository,
  InvoicesRepository,
  PaymentsRepository,
  CashHandoversRepository,
  FuelLogsRepository,
  WasteMovementsRepository
};
