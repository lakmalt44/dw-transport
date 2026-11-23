-- Migration 009: Invoices, Quotations and Payments
-- Gully Bowser & Wastewater Management System
-- Tables: invoices, invoice_items, other_business_incomes,
--         payments, payment_allocations, cash_handovers

-- Table 33: invoices
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    invoice_number VARCHAR(50) NOT NULL,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL,
    source_quotation_id UUID, -- Resolved in Migration 015 (documents)
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE NOT NULL,
    subtotal_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (subtotal_lkr >= 0),
    discount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (discount_lkr >= 0),
    tax_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (tax_lkr >= 0),
    total_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (total_amount_lkr >= 0),
    paid_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (paid_amount_lkr >= 0),
    outstanding_balance_lkr NUMERIC(12, 2) GENERATED ALWAYS AS (total_amount_lkr - paid_amount_lkr) STORED,
    payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid'
        CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid', 'overdue', 'cancelled', 'refunded')),
    invoice_type VARCHAR(50) NOT NULL DEFAULT 'standard_job'
        CHECK (invoice_type IN ('standard_job', 'failed_callout', 'monthly_retainer', 'emergency_surcharge', 'ad_hoc')),
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_invoice_number UNIQUE (tenant_id, invoice_number)
);

CREATE INDEX IF NOT EXISTS idx_invoices_tenant ON public.invoices (tenant_id, issue_date DESC, payment_status);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON public.invoices (customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_job ON public.invoices (job_id);

-- Table 34: invoice_items
CREATE TABLE IF NOT EXISTS public.invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    item_description VARCHAR(255) NOT NULL,
    quantity NUMERIC(8, 2) NOT NULL DEFAULT 1.00 CHECK (quantity > 0),
    unit_price_lkr NUMERIC(12, 2) NOT NULL CHECK (unit_price_lkr >= 0),
    discount_percentage NUMERIC(5, 2) DEFAULT 0.00,
    discount_amount_lkr NUMERIC(12, 2) DEFAULT 0.00,
    line_total_lkr NUMERIC(12, 2) NOT NULL CHECK (line_total_lkr >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON public.invoice_items (invoice_id);

-- Table 35: other_business_incomes (Non-Bowser Revenue)
CREATE TABLE IF NOT EXISTS public.other_business_incomes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    income_category VARCHAR(100) NOT NULL
        CHECK (income_category IN ('equipment_rental', 'compost_fertilizer_sales', 'waste_consultation', 'scrap_sales', 'subcontractor_commission', 'other')),
    title VARCHAR(200) NOT NULL,
    payer_name VARCHAR(150),
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    received_date DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method VARCHAR(50) NOT NULL DEFAULT 'bank_transfer'
        CHECK (payment_method IN ('cash', 'cheque', 'bank_transfer', 'online')),
    reference_number VARCHAR(100),
    deposit_bank_name VARCHAR(100),
    received_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_other_incomes_tenant ON public.other_business_incomes (tenant_id, received_date DESC);

-- Table 36: payments
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    payment_number VARCHAR(50) NOT NULL,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    allocated_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (allocated_amount_lkr >= 0),
    unallocated_amount_lkr NUMERIC(12, 2) GENERATED ALWAYS AS (amount_lkr - allocated_amount_lkr) STORED,
    payment_method VARCHAR(50) NOT NULL DEFAULT 'cash'
        CHECK (payment_method IN ('cash', 'cheque', 'bank_transfer', 'online_card')),
    cheque_number VARCHAR(50),
    cheque_bank VARCHAR(100),
    cheque_realized_date DATE,
    bank_reference VARCHAR(100),
    collected_by_driver_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    is_previous_pending_collection BOOLEAN NOT NULL DEFAULT FALSE,
    current_job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL, -- Current job where driver collected cash
    received_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_payment_number UNIQUE (tenant_id, payment_number)
);

CREATE INDEX IF NOT EXISTS idx_payments_tenant ON public.payments (tenant_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON public.payments (customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_driver ON public.payments (collected_by_driver_id);

-- Table 37: payment_allocations (Multi-Job / Multi-Invoice Allocation Bridge)
CREATE TABLE IF NOT EXISTS public.payment_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
    allocated_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (allocated_amount_lkr > 0),
    allocated_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    allocated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_pay ON public.payment_allocations (payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_inv ON public.payment_allocations (invoice_id);

-- Table 38: cash_handovers (Field Driver to Depot Handover - Account A)
CREATE TABLE IF NOT EXISTS public.cash_handovers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    handover_number VARCHAR(50) NOT NULL,
    driver_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    shift_date DATE NOT NULL DEFAULT CURRENT_DATE,
    total_cash_collected_lkr NUMERIC(12, 2) NOT NULL CHECK (total_cash_collected_lkr >= 0),
    deductions_approved_on_road_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (deductions_approved_on_road_lkr >= 0),
    net_cash_handed_over_lkr NUMERIC(12, 2) NOT NULL CHECK (net_cash_handed_over_lkr >= 0),
    received_by_user_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    verification_status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN ('pending', 'verified', 'discrepancy_reported', 'rejected')),
    discrepancy_amount_lkr NUMERIC(12, 2) DEFAULT 0.00,
    discrepancy_notes TEXT,
    verified_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_handover_number UNIQUE (tenant_id, handover_number)
);

CREATE INDEX IF NOT EXISTS idx_cash_handovers_tenant ON public.cash_handovers (tenant_id, shift_date DESC);
CREATE INDEX IF NOT EXISTS idx_cash_handovers_driver ON public.cash_handovers (driver_id, shift_date DESC);
