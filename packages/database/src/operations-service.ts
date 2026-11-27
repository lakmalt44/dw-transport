/**
 * DW Transport Pilot Operations Service (TypeScript Interface & Adapter Wrapper)
 * Gully Bowser & Wastewater Management System
 */

import { SupabaseClient } from '@supabase/supabase-js';
import {
  Customer,
  Booking,
  Vehicle,
  DisposalSite,
  StockTank,
  Job,
  JobStage,
  ServiceStatus,
  Invoice,
  Payment,
  CashHandover,
  FuelLog
} from '@dw/shared-types';
import { PilotDriver } from './seed-data';

export type StorageMode = 'memory' | 'supabase';

export interface RequestExecutionContext {
  client?: SupabaseClient;
  accessToken?: string;
  tenantId?: string;
  userId?: string;
  role?: string;
  employeeId?: string;
}

export interface CreateJobInput {
  customerId: string;
  vehicleId: string;
  driverId: string;
  bookingId?: string | null;
  disposalSiteId?: string;
  jobDate?: string;
  estimatedLoads?: number;
  customerTurnSalaryRateLkr?: number;
}

export interface TransitionStageInput {
  jobId: string;
  newStatus: ServiceStatus;
  stageName?: JobStage['stageName'];
  odometerKm?: number;
  latitude?: number;
  longitude?: number;
  preSuctionPhotoUrl?: string;
  postSuctionPhotoUrl?: string;
  litersPumped?: number;
  loadsCompleted?: number;
}

export interface RecordPaymentInput {
  customerId: string;
  amountLkr: number;
  paymentMethod: 'cash' | 'cheque' | 'bank_transfer' | 'online_card';
  collectedByDriverId?: string;
  currentJobId?: string;
  invoiceId?: string;
}

export interface OperationsMetrics {
  activeJobsCount: number;
  completedJobsToday: number;
  scheduledJobsToday: number;
  totalLitersPumpedToday: number;
  totalRevenueTodayLkr: number;
  outstandingDebtLkr: number;
  activeVehiclesCount: number;
  pendingCashHandoversLkr: number;
}

export interface IOperationsStorageAdapter {
  readonly mode: StorageMode;
  getDrivers(context?: RequestExecutionContext): Promise<PilotDriver[]> | PilotDriver[];
  getDriverById(id: string, context?: RequestExecutionContext): Promise<PilotDriver | undefined | null> | PilotDriver | undefined;
  getVehicles(context?: RequestExecutionContext): Promise<Vehicle[]> | Vehicle[];
  getVehicleById(id: string, context?: RequestExecutionContext): Promise<Vehicle | undefined | null> | Vehicle | undefined;
  getCustomers(filters?: Record<string, unknown>, context?: RequestExecutionContext): Promise<Customer[]> | Customer[];
  getCustomerById(id: string, context?: RequestExecutionContext): Promise<Customer | undefined | null> | Customer | undefined;
  createCustomer(input: any, context?: RequestExecutionContext): Promise<Customer> | Customer;
  getBookings(filters?: Record<string, unknown>, context?: RequestExecutionContext): Promise<Booking[]> | Booking[];
  createBooking(input: any, context?: RequestExecutionContext): Promise<Booking> | Booking;
  getDisposalSites(context?: RequestExecutionContext): Promise<DisposalSite[]> | DisposalSite[];
  getStockTanks(context?: RequestExecutionContext): Promise<StockTank[]> | StockTank[];
  getJobs(filters?: Record<string, unknown>, context?: RequestExecutionContext): Promise<Job[]> | Job[];
  getJobById(id: string, context?: RequestExecutionContext): Promise<Job | undefined | null> | Job | undefined;
  getJobsByDriver(driverId: string, context?: RequestExecutionContext): Promise<Job[]> | Job[];
  createJob(input: CreateJobInput, context?: RequestExecutionContext): Promise<Job> | Job;
  transitionJobStage(input: TransitionStageInput, context?: RequestExecutionContext): Promise<Job> | Job;
  getJobStages(jobId: string, context?: RequestExecutionContext): Promise<JobStage[]> | JobStage[];
  getInvoices(context?: RequestExecutionContext): Promise<Invoice[]> | Invoice[];
  getInvoiceById(id: string, context?: RequestExecutionContext): Promise<Invoice | undefined | null> | Invoice | undefined;
  createInvoiceFromJob(jobId: string, ratePerLoadLkr?: number, context?: RequestExecutionContext): Promise<Invoice> | Invoice;
  getPayments(context?: RequestExecutionContext): Promise<Payment[]> | Payment[];
  recordPayment(input: RecordPaymentInput, context?: RequestExecutionContext): Promise<Payment> | Payment;
  getCashHandovers(context?: RequestExecutionContext): Promise<CashHandover[]> | CashHandover[];
  submitCashHandover(driverId: string, amountLkr: number, shiftDate?: string, context?: RequestExecutionContext): Promise<CashHandover> | CashHandover;
  verifyCashHandover(handoverId: string, context?: RequestExecutionContext): Promise<CashHandover> | CashHandover;
  getFuelLogs(context?: RequestExecutionContext): Promise<FuelLog[]> | FuelLog[];
  recordFuelLog(input: any, context?: RequestExecutionContext): Promise<FuelLog> | FuelLog;
  getDashboardMetrics(context?: RequestExecutionContext): Promise<OperationsMetrics> | OperationsMetrics;
}

// Runtime implementation resides in ./operations-service.js to share unified CommonJS/Node adapter execution.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const runtime = require('./operations-service.js');
export const DWOperationsService = runtime.DWOperationsService;
export const MemoryStorageAdapter = runtime.MemoryStorageAdapter;
export const SupabaseStorageAdapter = runtime.SupabaseStorageAdapter;
