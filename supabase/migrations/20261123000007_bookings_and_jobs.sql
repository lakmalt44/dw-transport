-- Migration 007: Bookings and Jobs
-- Gully Bowser & Wastewater Management System
-- Tables: bookings, jobs, job_stages

-- Table 30: bookings
CREATE TABLE IF NOT EXISTS public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    booking_number VARCHAR(50) NOT NULL,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    service_date DATE NOT NULL,
    preferred_time_slot VARCHAR(50), -- 'morning', 'afternoon', 'evening', 'night'
    estimated_loads INTEGER NOT NULL DEFAULT 1 CHECK (estimated_loads > 0),
    service_address TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    district VARCHAR(100) NOT NULL,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    assigned_vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
    assigned_driver_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    assigned_helper_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    booking_status VARCHAR(50) NOT NULL DEFAULT 'pending'
        CHECK (booking_status IN ('pending', 'confirmed', 'dispatched', 'in_progress', 'completed', 'cancelled')),
    cancellation_reason TEXT,
    customer_notes TEXT,
    internal_notes TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_booking_number UNIQUE (tenant_id, booking_number)
);

CREATE INDEX IF NOT EXISTS idx_bookings_tenant ON public.bookings (tenant_id, service_date, booking_status);
CREATE INDEX IF NOT EXISTS idx_bookings_customer ON public.bookings (customer_id);

-- Table 31: jobs (Bowser Service Execution)
CREATE TABLE IF NOT EXISTS public.jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    job_number VARCHAR(50) NOT NULL,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
    driver_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    helper_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    disposal_site_id UUID REFERENCES public.disposal_sites(id) ON DELETE SET NULL,
    job_date DATE NOT NULL DEFAULT CURRENT_DATE,
    start_time TIMESTAMPTZ,
    completion_time TIMESTAMPTZ,
    loads_completed INTEGER NOT NULL DEFAULT 1 CHECK (loads_completed >= 0),
    liters_pumped INTEGER NOT NULL DEFAULT 0 CHECK (liters_pumped >= 0),
    odometer_start_km NUMERIC(10, 2),
    odometer_end_km NUMERIC(10, 2),
    total_km_run NUMERIC(10, 2) GENERATED ALWAYS AS (odometer_end_km - odometer_start_km) STORED,
    service_status VARCHAR(50) NOT NULL DEFAULT 'scheduled'
        CHECK (service_status IN ('scheduled', 'en_route', 'on_site', 'pumping', 'dumping', 'completed', 'failed_attempt', 'cancelled')),
    failure_reason TEXT,
    callout_charge_applied BOOLEAN DEFAULT FALSE,
    customer_turn_salary_rate_lkr NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
    driver_salary_turn_credited BOOLEAN DEFAULT FALSE,
    pre_suction_photo_url TEXT,
    post_suction_photo_url TEXT,
    customer_signature_url TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_job_number UNIQUE (tenant_id, job_number)
);

CREATE INDEX IF NOT EXISTS idx_jobs_tenant ON public.jobs (tenant_id, job_date DESC, service_status);
CREATE INDEX IF NOT EXISTS idx_jobs_customer ON public.jobs (customer_id);
CREATE INDEX IF NOT EXISTS idx_jobs_driver ON public.jobs (driver_id, job_date DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_vehicle ON public.jobs (vehicle_id, job_date DESC);

-- Table 32: job_stages (GPS Telemetry and Milestone Tracking)
CREATE TABLE IF NOT EXISTS public.job_stages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
    stage_name VARCHAR(50) NOT NULL
        CHECK (stage_name IN ('dispatched', 'arrived_on_site', 'suction_started', 'suction_completed', 'arrived_at_disposal', 'discharge_completed', 'returned_to_depot')),
    stage_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    odometer_km NUMERIC(10, 2),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_stages_job ON public.job_stages (job_id, stage_timestamp ASC);
