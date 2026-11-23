-- Migration 006: Service Zones and Pricing
-- Gully Bowser & Wastewater Management System
-- Tables: service_zones, pricing_rules, transport_charge_rules

-- Table 27: service_zones
CREATE TABLE IF NOT EXISTS public.service_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    zone_code VARCHAR(50) NOT NULL,
    zone_name VARCHAR(150) NOT NULL,
    base_city VARCHAR(100) NOT NULL,
    district VARCHAR(100) NOT NULL,
    base_distance_radius_km NUMERIC(6, 2) NOT NULL DEFAULT 15.00,
    per_km_extra_rate_lkr NUMERIC(10, 2) NOT NULL DEFAULT 150.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_zone_code UNIQUE (tenant_id, zone_code)
);

CREATE INDEX IF NOT EXISTS idx_service_zones_tenant ON public.service_zones (tenant_id, is_active);

-- Table 28: pricing_rules (Dual Residential/Commercial Tariffs)
CREATE TABLE IF NOT EXISTS public.pricing_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    rule_name VARCHAR(150) NOT NULL,
    customer_type VARCHAR(30) NOT NULL -- 'residential', 'commercial', 'industrial', 'municipal'
        CHECK (customer_type IN ('residential', 'commercial', 'industrial', 'municipal', 'all')),
    pricing_model VARCHAR(30) NOT NULL DEFAULT 'per_load'
        CHECK (pricing_model IN ('per_load', 'per_liter', 'fixed_contract', 'hourly')),
    base_price_lkr NUMERIC(12, 2) NOT NULL CHECK (base_price_lkr >= 0),
    standard_capacity_liters INTEGER NOT NULL DEFAULT 5000,
    per_extra_liter_rate_lkr NUMERIC(10, 2) DEFAULT 0.00,
    hose_extension_standard_feet INTEGER NOT NULL DEFAULT 50,
    hose_extension_per_foot_lkr NUMERIC(10, 2) DEFAULT 100.00,
    difficult_access_surcharge_lkr NUMERIC(12, 2) DEFAULT 0.00,
    night_service_surcharge_percentage NUMERIC(5, 2) DEFAULT 20.00,
    holiday_surcharge_percentage NUMERIC(5, 2) DEFAULT 25.00,
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pricing_rules_tenant ON public.pricing_rules (tenant_id, customer_type, is_active);

-- Table 29: transport_charge_rules (Failed Callouts & Distance Fees)
CREATE TABLE IF NOT EXISTS public.transport_charge_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    rule_name VARCHAR(150) NOT NULL,
    charge_type VARCHAR(50) NOT NULL DEFAULT 'failed_callout'
        CHECK (charge_type IN ('failed_callout', 'dry_run', 'cancellation_on_arrival', 'extra_distance')),
    flat_callout_fee_lkr NUMERIC(12, 2) NOT NULL DEFAULT 3500.00 CHECK (flat_callout_fee_lkr >= 0),
    per_km_transport_rate_lkr NUMERIC(10, 2) DEFAULT 150.00,
    minimum_charge_lkr NUMERIC(12, 2) NOT NULL DEFAULT 2500.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transport_charges_tenant ON public.transport_charge_rules (tenant_id, is_active);
