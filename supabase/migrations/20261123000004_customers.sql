-- Migration 004: Customers and Service Locations
-- Gully Bowser & Wastewater Management System
-- Tables: customers

-- Table 20: customers
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    customer_code VARCHAR(50) NOT NULL,
    customer_type VARCHAR(30) NOT NULL DEFAULT 'residential'
        CHECK (customer_type IN ('residential', 'commercial', 'industrial', 'municipal', 'hospital', 'hotel')),
    name VARCHAR(200) NOT NULL,
    contact_person VARCHAR(150),
    primary_phone VARCHAR(50) NOT NULL,
    secondary_phone VARCHAR(50),
    email VARCHAR(255),
    vat_number VARCHAR(50),
    tax_identification_number VARCHAR(50),
    billing_address TEXT NOT NULL,
    service_address TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    district VARCHAR(100) NOT NULL,
    province VARCHAR(100),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    access_road_width_feet NUMERIC(5, 2),
    estimated_distance_from_depot_km NUMERIC(6, 2),
    pit_type VARCHAR(50) DEFAULT 'standard_septic_tank'
        CHECK (pit_type IN ('standard_septic_tank', 'soakage_pit', 'treatment_plant_tank', 'industrial_sump', 'cesspool')),
    estimated_pit_depth_feet NUMERIC(5, 2),
    standard_hose_length_meters INTEGER DEFAULT 15,
    payment_terms_days INTEGER NOT NULL DEFAULT 0, -- 0 = immediate cash on service
    credit_limit_lkr NUMERIC(12, 2) DEFAULT 0.00,
    current_outstanding_balance_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_lifetime_jobs_completed INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_customer_code UNIQUE (tenant_id, customer_code)
);

CREATE INDEX IF NOT EXISTS idx_customers_tenant ON public.customers (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers (primary_phone);
CREATE INDEX IF NOT EXISTS idx_customers_type ON public.customers (tenant_id, customer_type);
CREATE INDEX IF NOT EXISTS idx_customers_balance ON public.customers (tenant_id, current_outstanding_balance_lkr);
