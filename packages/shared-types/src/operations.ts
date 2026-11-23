/**
 * Bookings, Jobs & Dispatch Types
 * Gully Bowser & Wastewater Management System
 */

export type ServiceStatus = 'scheduled' | 'en_route' | 'on_site' | 'pumping' | 'dumping' | 'completed' | 'failed_attempt' | 'cancelled';

export interface Booking {
  id: string;
  tenantId: string;
  bookingNumber: string;
  customerId: string;
  serviceDate: string;
  estimatedLoads: number;
  serviceAddress: string;
  city: string;
  district: string;
  bookingStatus: 'pending' | 'confirmed' | 'dispatched' | 'in_progress' | 'completed' | 'cancelled';
}

export interface Job {
  id: string;
  tenantId: string;
  jobNumber: string;
  bookingId?: string | null;
  customerId: string;
  vehicleId: string;
  driverId: string;
  helperId?: string | null;
  disposalSiteId?: string | null;
  jobDate: string;
  loadsCompleted: number;
  litersPumped: number;
  serviceStatus: ServiceStatus;
  customerTurnSalaryRateLkr: number;
  driverSalaryTurnCredited: boolean;
  preSuctionPhotoUrl?: string | null;
  postSuctionPhotoUrl?: string | null;
}

export interface JobStage {
  id: string;
  tenantId: string;
  jobId: string;
  stageName: 'dispatched' | 'arrived_on_site' | 'suction_started' | 'suction_completed' | 'arrived_at_disposal' | 'discharge_completed' | 'returned_to_depot';
  stageTimestamp: string;
  latitude?: number | null;
  longitude?: number | null;
  odometerKm?: number | null;
}
