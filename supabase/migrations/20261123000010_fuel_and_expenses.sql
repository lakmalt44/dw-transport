-- Migration 010: Fleet Fuel, Expenses and Maintenance
-- Gully Bowser & Wastewater Management System
-- Tables: fuel_logs, expense_categories, expenses, company_expenses, expense_documents

-- Table 41: fuel_logs (Diesel Refuel Verification with 4 Photos)
CREATE TABLE IF NOT EXISTS public.fuel_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
    driver_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    refuel_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    liters_filled NUMERIC(6, 2) NOT NULL CHECK (liters_filled > 0),
    cost_per_liter_lkr NUMERIC(8, 2) NOT NULL CHECK (cost_per_liter_lkr > 0),
    total_cost_lkr NUMERIC(12, 2) NOT NULL CHECK (total_cost_lkr > 0),
    current_odometer_km NUMERIC(10, 2) NOT NULL CHECK (current_odometer_km >= 0),
    previous_odometer_km NUMERIC(10, 2),
    fuel_station_name VARCHAR(150) NOT NULL,
    fuel_station_city VARCHAR(100),
    payment_method VARCHAR(50) NOT NULL DEFAULT 'company_cash'
        CHECK (payment_method IN ('company_cash', 'driver_on_road_cash', 'fuel_card', 'credit_bill')),
    fuel_card_number VARCHAR(50),
    fuel_receipt_number VARCHAR(100),
    meter_photo_before_url TEXT,
    meter_photo_after_url TEXT,
    odometer_photo_url TEXT,
    refuel_bay_photo_url TEXT,
    notes TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fuel_logs_tenant ON public.fuel_logs (tenant_id, refuel_date DESC);
CREATE INDEX IF NOT EXISTS idx_fuel_logs_vehicle ON public.fuel_logs (vehicle_id, refuel_date DESC);
CREATE INDEX IF NOT EXISTS idx_fuel_logs_driver ON public.fuel_logs (driver_id, refuel_date DESC);

-- Table 42: expense_categories (Chart of Accounts)
CREATE TABLE IF NOT EXISTS public.expense_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    category_code VARCHAR(50) NOT NULL,
    category_name VARCHAR(150) NOT NULL,
    expense_type VARCHAR(50) NOT NULL DEFAULT 'fleet'
        CHECK (expense_type IN ('fleet', 'depot_operational', 'administrative', 'statutory', 'financial')),
    is_tax_deductible BOOLEAN NOT NULL DEFAULT TRUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_expense_category UNIQUE (tenant_id, category_code)
);

CREATE INDEX IF NOT EXISTS idx_expense_categories_tenant ON public.expense_categories (tenant_id, is_active);

-- Table 43: expenses (Bowser Fleet & Vehicle Maintenance)
CREATE TABLE IF NOT EXISTS public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    expense_number VARCHAR(50) NOT NULL,
    category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
    vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
    driver_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    vendor_name VARCHAR(150),
    invoice_bill_number VARCHAR(100),
    payment_method VARCHAR(50) NOT NULL DEFAULT 'company_cash'
        CHECK (payment_method IN ('company_cash', 'driver_on_road_cash', 'bank_transfer', 'cheque', 'credit_card')),
    is_on_road_driver_expense BOOLEAN NOT NULL DEFAULT FALSE,
    driver_reimbursed BOOLEAN NOT NULL DEFAULT FALSE,
    approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    approval_status VARCHAR(30) NOT NULL DEFAULT 'approved'
        CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_expense_number UNIQUE (tenant_id, expense_number)
);

CREATE INDEX IF NOT EXISTS idx_expenses_tenant ON public.expenses (tenant_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_vehicle ON public.expenses (vehicle_id);

-- Table 44: company_expenses (Depot Administrative & Corporate Costs)
CREATE TABLE IF NOT EXISTS public.company_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    expense_number VARCHAR(50) NOT NULL,
    category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
    title VARCHAR(200) NOT NULL,
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    vendor_name VARCHAR(150),
    payment_method VARCHAR(50) NOT NULL DEFAULT 'bank_transfer',
    reference_number VARCHAR(100),
    is_tax_deductible BOOLEAN NOT NULL DEFAULT TRUE,
    authorized_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_comp_expense_num UNIQUE (tenant_id, expense_number)
);

CREATE INDEX IF NOT EXISTS idx_comp_expenses_tenant ON public.company_expenses (tenant_id, expense_date DESC);

-- Table 45: expense_documents (Scanned Receipts & Proof Attachments)
CREATE TABLE IF NOT EXISTS public.expense_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    expense_id UUID REFERENCES public.expenses(id) ON DELETE CASCADE,
    company_expense_id UUID REFERENCES public.company_expenses(id) ON DELETE CASCADE,
    document_name VARCHAR(200) NOT NULL,
    file_url TEXT NOT NULL,
    file_type VARCHAR(50),
    file_size_bytes INTEGER,
    uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expense_docs_expense ON public.expense_documents (expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_docs_compexp ON public.expense_documents (company_expense_id);
