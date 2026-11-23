-- Migration 008: Waste Movements and Stock Tanks
-- Gully Bowser & Wastewater Management System
-- Tables: stock_tanks, stock_adjustments, waste_movements

-- Table 23: stock_tanks (Yard Holding Tanks with Non-Hardcoded Capacities)
CREATE TABLE IF NOT EXISTS public.stock_tanks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    tank_code VARCHAR(50) NOT NULL,
    tank_name VARCHAR(150) NOT NULL,
    location VARCHAR(150) NOT NULL DEFAULT 'Depot Yard',
    max_capacity_liters INTEGER NOT NULL CHECK (max_capacity_liters > 0),
    current_volume_liters INTEGER NOT NULL DEFAULT 0 CHECK (current_volume_liters >= 0),
    warning_threshold_liters INTEGER,
    critical_threshold_liters INTEGER,
    last_measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_stock_tank UNIQUE (tenant_id, tank_code),
    CONSTRAINT chk_tank_volume_capacity CHECK (current_volume_liters <= max_capacity_liters)
);

CREATE INDEX IF NOT EXISTS idx_stock_tanks_tenant ON public.stock_tanks (tenant_id, is_active);

-- Table 24: stock_adjustments (Manual Dip-Tape Level Adjustments)
CREATE TABLE IF NOT EXISTS public.stock_adjustments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    stock_tank_id UUID NOT NULL REFERENCES public.stock_tanks(id) ON DELETE RESTRICT,
    previous_volume_liters INTEGER NOT NULL,
    new_volume_liters INTEGER NOT NULL CHECK (new_volume_liters >= 0),
    adjustment_liters INTEGER GENERATED ALWAYS AS (new_volume_liters - previous_volume_liters) STORED,
    dip_tape_reading_cm NUMERIC(6, 2),
    adjustment_reason VARCHAR(100) NOT NULL
        CHECK (adjustment_reason IN ('routine_dip_reading', 'sludge_settlement', 'rainwater_dilution', 'leakage', 'meter_calibration', 'depot_wash')),
    adjusted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    adjustment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_adjustments_tank ON public.stock_adjustments (stock_tank_id, adjustment_date DESC);
CREATE INDEX IF NOT EXISTS idx_stock_adjustments_tenant ON public.stock_adjustments (tenant_id, adjustment_date DESC);

-- Table 25: waste_movements (Sludge Transfer & Disposal Audit)
CREATE TABLE IF NOT EXISTS public.waste_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    movement_type VARCHAR(50) NOT NULL
        CHECK (movement_type IN ('bowser_to_site', 'bowser_to_yard_tank', 'yard_tank_to_garden', 'yard_tank_to_plant', 'direct_disposal')),
    source_type VARCHAR(50) NOT NULL -- 'customer_job', 'stock_tank'
        CHECK (source_type IN ('customer_job', 'stock_tank')),
    source_job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL,
    source_tank_id UUID REFERENCES public.stock_tanks(id) ON DELETE RESTRICT,
    destination_type VARCHAR(50) NOT NULL -- 'disposal_site', 'stock_tank', 'garden'
        CHECK (destination_type IN ('disposal_site', 'stock_tank', 'garden')),
    destination_site_id UUID REFERENCES public.disposal_sites(id) ON DELETE RESTRICT,
    destination_tank_id UUID REFERENCES public.stock_tanks(id) ON DELETE RESTRICT,
    vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
    driver_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    helper_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    volume_liters INTEGER NOT NULL CHECK (volume_liters > 0),
    movement_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    disposal_fee_paid_lkr NUMERIC(12, 2) DEFAULT 0.00,
    receipt_voucher_number VARCHAR(100),
    driver_turn_salary_rate_lkr NUMERIC(12, 2) DEFAULT 500.00 CHECK (driver_turn_salary_rate_lkr >= 0),
    is_turn_salary_credited BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_waste_movements_tenant ON public.waste_movements (tenant_id, movement_date DESC);
CREATE INDEX IF NOT EXISTS idx_waste_movements_vehicle ON public.waste_movements (vehicle_id, movement_date DESC);
CREATE INDEX IF NOT EXISTS idx_waste_movements_driver ON public.waste_movements (driver_id, movement_date DESC);
