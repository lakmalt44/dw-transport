-- Migration 014: Statutory EPF, ETF, VAT and Tax Configuration
-- Gully Bowser & Wastewater Management System
-- Tables: statutory_contribution_rules, employee_epf_profiles, employee_etf_profiles,
--         epf_contribution_records, etf_contribution_records, statutory_payment_records,
--         tenant_tax_registrations, vat_rate_rules, vat_tax_categories,
--         invoice_tax_lines, purchase_tax_lines, vat_periods, vat_return_summaries

-- Table 74: statutory_contribution_rules (EPF 8%/12% & ETF 3% Statutory Invariants)
CREATE TABLE IF NOT EXISTS public.statutory_contribution_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    rule_name VARCHAR(150) NOT NULL,
    epf_employee_rate_percentage NUMERIC(5, 2) NOT NULL DEFAULT 8.00 CHECK (epf_employee_rate_percentage = 8.00),
    epf_employer_rate_percentage NUMERIC(5, 2) NOT NULL DEFAULT 12.00 CHECK (epf_employer_rate_percentage = 12.00),
    etf_employer_rate_percentage NUMERIC(5, 2) NOT NULL DEFAULT 3.00 CHECK (etf_employer_rate_percentage = 3.00),
    etf_employee_rate_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (etf_employee_rate_percentage = 0.00), -- Invariant: 0% employee ETF
    include_basic_salary BOOLEAN NOT NULL DEFAULT TRUE,
    include_turn_allowances BOOLEAN NOT NULL DEFAULT TRUE,
    include_food_allowances BOOLEAN NOT NULL DEFAULT FALSE,
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_statutory_rules_tenant ON public.statutory_contribution_rules (tenant_id, is_active);

-- Table 75: employee_epf_profiles
CREATE TABLE IF NOT EXISTS public.employee_epf_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
    epf_membership_number VARCHAR(50) NOT NULL,
    registration_date DATE NOT NULL,
    is_exempt BOOLEAN NOT NULL DEFAULT FALSE,
    exemption_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_epf_member UNIQUE (tenant_id, epf_membership_number)
);

CREATE INDEX IF NOT EXISTS idx_epf_profiles_tenant ON public.employee_epf_profiles (tenant_id);

-- Table 76: employee_etf_profiles
CREATE TABLE IF NOT EXISTS public.employee_etf_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
    etf_membership_number VARCHAR(50) NOT NULL,
    registration_date DATE NOT NULL,
    is_exempt BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_etf_member UNIQUE (tenant_id, etf_membership_number)
);

CREATE INDEX IF NOT EXISTS idx_etf_profiles_tenant ON public.employee_etf_profiles (tenant_id);

-- Table 77: epf_contribution_records
CREATE TABLE IF NOT EXISTS public.epf_contribution_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    salary_period_id UUID NOT NULL REFERENCES public.salary_periods(id) ON DELETE RESTRICT,
    payroll_item_id UUID REFERENCES public.payroll_items(id) ON DELETE SET NULL,
    qualifying_earnings_lkr NUMERIC(12, 2) NOT NULL CHECK (qualifying_earnings_lkr >= 0),
    employee_contribution_8_lkr NUMERIC(12, 2) NOT NULL CHECK (employee_contribution_8_lkr >= 0),
    employer_contribution_12_lkr NUMERIC(12, 2) NOT NULL CHECK (employer_contribution_12_lkr >= 0),
    total_contribution_20_lkr NUMERIC(12, 2) GENERATED ALWAYS AS (employee_contribution_8_lkr + employer_contribution_12_lkr) STORED,
    remittance_status VARCHAR(30) NOT NULL DEFAULT 'accrued'
        CHECK (remittance_status IN ('accrued', 'paid_to_cbsl', 'late_surcharge_applicable')),
    statutory_payment_id UUID, -- Resolved below
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_epf_emp_period UNIQUE (employee_id, salary_period_id)
);

CREATE INDEX IF NOT EXISTS idx_epf_records_emp ON public.epf_contribution_records (employee_id, salary_period_id);
CREATE INDEX IF NOT EXISTS idx_epf_records_tenant ON public.epf_contribution_records (tenant_id, remittance_status);

-- Table 78: etf_contribution_records (3% Employer-Only)
CREATE TABLE IF NOT EXISTS public.etf_contribution_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    salary_period_id UUID NOT NULL REFERENCES public.salary_periods(id) ON DELETE RESTRICT,
    payroll_item_id UUID REFERENCES public.payroll_items(id) ON DELETE SET NULL,
    qualifying_earnings_lkr NUMERIC(12, 2) NOT NULL CHECK (qualifying_earnings_lkr >= 0),
    employer_contribution_3_lkr NUMERIC(12, 2) NOT NULL CHECK (employer_contribution_3_lkr >= 0),
    employee_deduction_0_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (employee_deduction_0_lkr = 0.00),
    remittance_status VARCHAR(30) NOT NULL DEFAULT 'accrued'
        CHECK (remittance_status IN ('accrued', 'paid_to_etf_board', 'late_surcharge_applicable')),
    statutory_payment_id UUID, -- Resolved below
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_etf_emp_period UNIQUE (employee_id, salary_period_id)
);

CREATE INDEX IF NOT EXISTS idx_etf_records_emp ON public.etf_contribution_records (employee_id, salary_period_id);
CREATE INDEX IF NOT EXISTS idx_etf_records_tenant ON public.etf_contribution_records (tenant_id, remittance_status);

-- Table 79: statutory_payment_records (Central Bank EPF / ETF Board Bank Remittance)
CREATE TABLE IF NOT EXISTS public.statutory_payment_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    payment_reference VARCHAR(50) NOT NULL,
    contribution_type VARCHAR(30) NOT NULL -- 'EPF', 'ETF', 'COMBINED'
        CHECK (contribution_type IN ('EPF', 'ETF', 'COMBINED')),
    period_code VARCHAR(20) NOT NULL, -- e.g. '2026-M11'
    total_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (total_amount_lkr > 0),
    surcharges_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    paid_date DATE NOT NULL DEFAULT CURRENT_DATE,
    bank_name VARCHAR(100) NOT NULL,
    bank_branch VARCHAR(100),
    bank_receipt_url TEXT,
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_stat_payment UNIQUE (tenant_id, payment_reference)
);

CREATE INDEX IF NOT EXISTS idx_stat_payments_tenant ON public.statutory_payment_records (tenant_id, period_code);

-- Foreign keys linking EPF & ETF records to statutory payment record
ALTER TABLE public.epf_contribution_records
ADD CONSTRAINT fk_epf_stat_payment
FOREIGN KEY (statutory_payment_id) REFERENCES public.statutory_payment_records(id) ON DELETE SET NULL;

ALTER TABLE public.etf_contribution_records
ADD CONSTRAINT fk_etf_stat_payment
FOREIGN KEY (statutory_payment_id) REFERENCES public.statutory_payment_records(id) ON DELETE SET NULL;

-- Table 80: tenant_tax_registrations (Configurable VAT Status)
CREATE TABLE IF NOT EXISTS public.tenant_tax_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE RESTRICT,
    vat_registration_status VARCHAR(30) NOT NULL DEFAULT 'not_registered'
        CHECK (vat_registration_status IN ('not_registered', 'pending_registration', 'registered', 'suspended', 'cancelled', 'deregistered')),
    tax_identification_number VARCHAR(50),
    vat_registration_number VARCHAR(50),
    effective_registration_date DATE,
    cancellation_date DATE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_tax_reg ON public.tenant_tax_registrations (tenant_id, vat_registration_status);

-- Table 81: vat_rate_rules (18% Standard, Zero-Rated, Exempt)
CREATE TABLE IF NOT EXISTS public.vat_rate_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    rate_name VARCHAR(100) NOT NULL,
    rate_percentage NUMERIC(5, 2) NOT NULL CHECK (rate_percentage >= 0),
    is_standard_rate BOOLEAN NOT NULL DEFAULT FALSE,
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vat_rate_rules_tenant ON public.vat_rate_rules (tenant_id, effective_from);

-- Table 82: vat_tax_categories
CREATE TABLE IF NOT EXISTS public.vat_tax_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    category_name VARCHAR(100) NOT NULL,
    tax_treatment VARCHAR(50) NOT NULL DEFAULT 'standard_rated'
        CHECK (tax_treatment IN ('standard_rated', 'zero_rated', 'exempt', 'excluded')),
    rate_rule_id UUID REFERENCES public.vat_rate_rules(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vat_tax_cats_tenant ON public.vat_tax_categories (tenant_id);

-- Table 83: invoice_tax_lines (Output VAT per Invoice Item)
CREATE TABLE IF NOT EXISTS public.invoice_tax_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    invoice_item_id UUID NOT NULL REFERENCES public.invoice_items(id) ON DELETE CASCADE,
    tax_category_id UUID REFERENCES public.vat_tax_categories(id) ON DELETE RESTRICT,
    taxable_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (taxable_amount_lkr >= 0),
    tax_rate_percentage NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
    tax_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (tax_amount_lkr >= 0),
    is_inclusive BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inv_tax_lines_inv ON public.invoice_tax_lines (invoice_id);

-- Table 84: purchase_tax_lines (Input VAT Recovery on Expenses)
CREATE TABLE IF NOT EXISTS public.purchase_tax_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    expense_id UUID REFERENCES public.expenses(id) ON DELETE CASCADE,
    company_expense_id UUID REFERENCES public.company_expenses(id) ON DELETE CASCADE,
    tax_category_id UUID REFERENCES public.vat_tax_categories(id) ON DELETE RESTRICT,
    taxable_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (taxable_amount_lkr >= 0),
    tax_rate_percentage NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
    input_tax_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (input_tax_amount_lkr >= 0),
    recovery_status VARCHAR(50) NOT NULL DEFAULT 'fully_claimable'
        CHECK (recovery_status IN ('fully_claimable', 'partially_claimable', 'blocked_input_tax', 'unregistered_supplier')),
    claimable_tax_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (claimable_tax_amount_lkr >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_tax_exp ON public.purchase_tax_lines (expense_id);
CREATE INDEX IF NOT EXISTS idx_purchase_tax_compexp ON public.purchase_tax_lines (company_expense_id);

-- Table 85: vat_periods (Quarterly/Monthly Periods with Rolling 15M/60M Monitoring)
CREATE TABLE IF NOT EXISTS public.vat_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    period_code VARCHAR(30) NOT NULL, -- e.g. '2026-Q4', '2026-M11'
    period_type VARCHAR(20) NOT NULL DEFAULT 'quarterly'
        CHECK (period_type IN ('monthly', 'quarterly')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    due_date DATE NOT NULL,
    taxable_turnover_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    rolling_12_month_turnover_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    is_60m_threshold_exceeded BOOLEAN NOT NULL DEFAULT FALSE,
    is_15m_quarterly_threshold_exceeded BOOLEAN NOT NULL DEFAULT FALSE,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_vat_period UNIQUE (tenant_id, period_code)
);

CREATE INDEX IF NOT EXISTS idx_vat_periods_tenant ON public.vat_periods (tenant_id, start_date DESC);

-- Table 86: vat_return_summaries (Provisional VAT Worksheet)
CREATE TABLE IF NOT EXISTS public.vat_return_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    vat_period_id UUID NOT NULL REFERENCES public.vat_periods(id) ON DELETE RESTRICT,
    total_output_vat_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_eligible_input_vat_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    net_vat_payable_lkr NUMERIC(12, 2) NOT NULL,
    unabsorbed_input_credit_carried_forward_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'reviewed', 'filed_ramis', 'paid')),
    filed_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vat_return_summaries ON public.vat_return_summaries (vat_period_id);
