-- Migration 005: Vehicles and Disposal Sites
-- Gully Bowser & Wastewater Management System
-- Tables: vehicles, disposal_sites, disposal_site_credits

-- Table 21: vehicles (Fleet Assets)
CREATE TABLE IF NOT EXISTS public.vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    registration_number VARCHAR(50) NOT NULL, -- e.g. 'WP-DAF-1234'
    vehicle_type VARCHAR(50) NOT NULL DEFAULT 'gully_bowser',
    make VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    manufacture_year INTEGER,
    tank_capacity_liters INTEGER NOT NULL CHECK (tank_capacity_liters > 0),
    max_payload_kg NUMERIC(10, 2),
    fuel_type VARCHAR(30) NOT NULL DEFAULT 'diesel',
    fuel_tank_capacity_liters NUMERIC(6, 2) DEFAULT 100.00,
    current_odometer_km NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    assigned_driver_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    assigned_helper_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    default_depot_location VARCHAR(150),
    revenue_license_expiry DATE,
    insurance_expiry DATE,
    fitness_certificate_expiry DATE,
    emission_test_expiry DATE,
    customer_turn_salary_rate_lkr NUMERIC(12, 2) DEFAULT 1000.00 CHECK (customer_turn_salary_rate_lkr >= 0),
    stock_tank_turn_salary_rate_lkr NUMERIC(12, 2) DEFAULT 500.00 CHECK (stock_tank_turn_salary_rate_lkr >= 0),
    is_operational BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_vehicle_reg UNIQUE (tenant_id, registration_number)
);

CREATE INDEX IF NOT EXISTS idx_vehicles_tenant ON public.vehicles (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_vehicles_driver ON public.vehicles (assigned_driver_id);

-- Link vehicles back to employees foreign key for assigned vehicle
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'fk_employees_assigned_vehicle'
    ) THEN
        ALTER TABLE public.employees
        ADD CONSTRAINT fk_employees_assigned_vehicle
        FOREIGN KEY (assigned_vehicle_id) REFERENCES public.vehicles(id) ON DELETE SET NULL;
    END IF;
END $$;

-- Table 22: disposal_sites (Municipal Plants, Treatment Yards, Discharge Gardens)
CREATE TABLE IF NOT EXISTS public.disposal_sites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    site_code VARCHAR(50) NOT NULL,
    name VARCHAR(200) NOT NULL, -- e.g. 'Water Board Raddolugama', 'Water Board Ekala', 'Ja-Ela Garden'
    site_type VARCHAR(50) NOT NULL DEFAULT 'municipal_plant'
        CHECK (site_type IN ('municipal_plant', 'private_treatment_yard', 'agricultural_garden', 'company_holding_tank')),
    location_address TEXT NOT NULL,
    city VARCHAR(100),
    district VARCHAR(100),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    opening_time TIME,
    closing_time TIME,
    charge_basis VARCHAR(50) NOT NULL DEFAULT 'per_trip'
        CHECK (charge_basis IN ('per_trip', 'per_liter', 'monthly_contract', 'free')),
    standard_fee_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (standard_fee_lkr >= 0),
    contact_person VARCHAR(150),
    contact_phone VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_disposal_site UNIQUE (tenant_id, site_code)
);

CREATE INDEX IF NOT EXISTS idx_disposal_sites_tenant ON public.disposal_sites (tenant_id, is_active);

-- Table 26: disposal_site_credits (Prepaid Credit Ledger for Municipal Facilities)
CREATE TABLE IF NOT EXISTS public.disposal_site_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    disposal_site_id UUID NOT NULL REFERENCES public.disposal_sites(id) ON DELETE RESTRICT,
    transaction_type VARCHAR(30) NOT NULL -- 'topup', 'deduction_trip', 'adjustment', 'refund'
        CHECK (transaction_type IN ('topup', 'deduction_trip', 'adjustment', 'refund')),
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    trips_credited INTEGER DEFAULT 0,
    trips_remaining INTEGER DEFAULT 0,
    running_balance_lkr NUMERIC(12, 2) NOT NULL,
    reference_number VARCHAR(100),
    bank_receipt_url TEXT,
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    transaction_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disposal_credits_site ON public.disposal_site_credits (disposal_site_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_disposal_credits_tenant ON public.disposal_site_credits (tenant_id, transaction_date DESC);
