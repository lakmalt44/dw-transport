-- Migration 011: Business Loans, Proprietor Finances and Tax
-- Gully Bowser & Wastewater Management System
-- Tables: business_loans, loan_repayments, proprietor_drawings, proprietor_other_incomes,
--         tax_year_configs, capital_assets, capital_allowance_schedules, tax_adjustments,
--         annual_tax_computations, tax_computation_line_items, accountant_reviews

-- Table 46: business_loans
CREATE TABLE IF NOT EXISTS public.business_loans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    loan_number VARCHAR(50) NOT NULL,
    lender_name VARCHAR(150) NOT NULL,
    loan_type VARCHAR(50) NOT NULL DEFAULT 'vehicle_lease'
        CHECK (loan_type IN ('vehicle_lease', 'working_capital', 'bank_overdraft', 'mortgage', 'private_loan')),
    principal_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (principal_amount_lkr > 0),
    interest_rate_annual NUMERIC(5, 2) NOT NULL CHECK (interest_rate_annual >= 0),
    tenure_months INTEGER NOT NULL CHECK (tenure_months > 0),
    monthly_installment_lkr NUMERIC(12, 2) NOT NULL CHECK (monthly_installment_lkr > 0),
    start_date DATE NOT NULL,
    maturity_date DATE NOT NULL,
    current_balance_lkr NUMERIC(12, 2) NOT NULL CHECK (current_balance_lkr >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_loan_number UNIQUE (tenant_id, loan_number)
);

CREATE INDEX IF NOT EXISTS idx_business_loans_tenant ON public.business_loans (tenant_id, is_active);

-- Table 47: loan_repayments (Principal vs. Tax-Deductible Interest Split)
CREATE TABLE IF NOT EXISTS public.loan_repayments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    loan_id UUID NOT NULL REFERENCES public.business_loans(id) ON DELETE RESTRICT,
    repayment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    total_payment_lkr NUMERIC(12, 2) NOT NULL CHECK (total_payment_lkr > 0),
    principal_portion_lkr NUMERIC(12, 2) NOT NULL CHECK (principal_portion_lkr >= 0),
    interest_portion_lkr NUMERIC(12, 2) NOT NULL CHECK (interest_portion_lkr >= 0),
    payment_method VARCHAR(50) NOT NULL DEFAULT 'bank_transfer',
    bank_reference VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loan_repayments_loan ON public.loan_repayments (loan_id, repayment_date DESC);

-- Table 48: proprietor_drawings (Non-Deductible Equity Withdrawals)
CREATE TABLE IF NOT EXISTS public.proprietor_drawings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    drawing_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    payment_method VARCHAR(50) NOT NULL DEFAULT 'bank_transfer',
    recipient_name VARCHAR(150) NOT NULL,
    purpose TEXT,
    is_tax_deductible BOOLEAN NOT NULL DEFAULT FALSE, -- Invariant: Drawings are non-deductible
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_drawings_tenant ON public.proprietor_drawings (tenant_id, drawing_date DESC);

-- Table 49: proprietor_other_incomes (Global Non-Business Incomes for Tax)
CREATE TABLE IF NOT EXISTS public.proprietor_other_incomes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    tax_year VARCHAR(20) NOT NULL, -- e.g. '2025/2026'
    income_source VARCHAR(100) NOT NULL, -- 'employment', 'rent', 'interest', 'dividends'
    gross_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (gross_amount_lkr >= 0),
    withholding_tax_paid_lkr NUMERIC(12, 2) DEFAULT 0.00,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prop_other_incomes ON public.proprietor_other_incomes (tenant_id, tax_year);

-- Table 50: tax_year_configs (IRA Assessment Years 01 April - 31 March)
CREATE TABLE IF NOT EXISTS public.tax_year_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    tax_year_code VARCHAR(20) NOT NULL, -- e.g. '2025/2026'
    starts_at DATE NOT NULL,
    ends_at DATE NOT NULL,
    personal_relief_allowance_lkr NUMERIC(12, 2) NOT NULL DEFAULT 1200000.00,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_tax_year UNIQUE (tenant_id, tax_year_code)
);

CREATE INDEX IF NOT EXISTS idx_tax_year_configs_tenant ON public.tax_year_configs (tenant_id, tax_year_code);

-- Table 51: capital_assets (Asset Register for Bowsers and Machinery)
CREATE TABLE IF NOT EXISTS public.capital_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    asset_code VARCHAR(50) NOT NULL,
    asset_name VARCHAR(150) NOT NULL,
    asset_category VARCHAR(50) NOT NULL -- 'motor_vehicle', 'plant_machinery', 'office_equipment', 'computer_hardware'
        CHECK (asset_category IN ('motor_vehicle', 'plant_machinery', 'office_equipment', 'computer_hardware', 'building')),
    purchase_date DATE NOT NULL,
    cost_price_lkr NUMERIC(12, 2) NOT NULL CHECK (cost_price_lkr > 0),
    useful_life_years INTEGER NOT NULL DEFAULT 5,
    capital_allowance_rate_annual NUMERIC(5, 2) NOT NULL DEFAULT 20.00,
    current_book_value_lkr NUMERIC(12, 2) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_capital_asset UNIQUE (tenant_id, asset_code)
);

CREATE INDEX IF NOT EXISTS idx_capital_assets_tenant ON public.capital_assets (tenant_id, is_active);

-- Table 52: capital_allowance_schedules (Annual Wear-and-Tear under IRA No. 24)
CREATE TABLE IF NOT EXISTS public.capital_allowance_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    asset_id UUID NOT NULL REFERENCES public.capital_assets(id) ON DELETE RESTRICT,
    tax_year VARCHAR(20) NOT NULL,
    opening_tax_written_down_value_lkr NUMERIC(12, 2) NOT NULL,
    allowance_rate_percentage NUMERIC(5, 2) NOT NULL,
    allowance_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (allowance_amount_lkr >= 0),
    closing_tax_written_down_value_lkr NUMERIC(12, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cap_allowance_asset ON public.capital_allowance_schedules (asset_id, tax_year);

-- Table 53: tax_adjustments (Certified Add-backs and Deductions)
CREATE TABLE IF NOT EXISTS public.tax_adjustments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    tax_year VARCHAR(20) NOT NULL,
    adjustment_type VARCHAR(30) NOT NULL -- 'add_back', 'allowable_deduction'
        CHECK (adjustment_type IN ('add_back', 'allowable_deduction')),
    description VARCHAR(200) NOT NULL,
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    legal_basis_ira_section VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tax_adjustments_tenant ON public.tax_adjustments (tenant_id, tax_year);

-- Table 54: annual_tax_computations
CREATE TABLE IF NOT EXISTS public.annual_tax_computations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    tax_year VARCHAR(20) NOT NULL,
    accounting_net_profit_lkr NUMERIC(12, 2) NOT NULL,
    total_add_backs_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_deductions_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    adjusted_business_profit_lkr NUMERIC(12, 2) NOT NULL,
    assessable_income_lkr NUMERIC(12, 2) NOT NULL,
    taxable_income_lkr NUMERIC(12, 2) NOT NULL,
    gross_tax_liability_lkr NUMERIC(12, 2) NOT NULL,
    tax_credits_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    net_tax_payable_lkr NUMERIC(12, 2) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'under_accountant_review', 'certified', 'submitted_ramis')),
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_annual_tax UNIQUE (tenant_id, tax_year)
);

CREATE INDEX IF NOT EXISTS idx_annual_tax_tenant ON public.annual_tax_computations (tenant_id, tax_year);

-- Table 55: tax_computation_line_items
CREATE TABLE IF NOT EXISTS public.tax_computation_line_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    computation_id UUID NOT NULL REFERENCES public.annual_tax_computations(id) ON DELETE CASCADE,
    line_type VARCHAR(50) NOT NULL,
    description VARCHAR(200) NOT NULL,
    amount_lkr NUMERIC(12, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tax_comp_lines_comp ON public.tax_computation_line_items (computation_id);

-- Table 56: accountant_reviews
CREATE TABLE IF NOT EXISTS public.accountant_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    computation_id UUID NOT NULL REFERENCES public.annual_tax_computations(id) ON DELETE RESTRICT,
    reviewer_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    accountant_member_number VARCHAR(100) NOT NULL,
    accountant_institute VARCHAR(100) NOT NULL DEFAULT 'CA Sri Lanka',
    review_status VARCHAR(30) NOT NULL DEFAULT 'approved'
        CHECK (review_status IN ('approved', 'revisions_requested', 'rejected')),
    opinion_notes TEXT NOT NULL,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accountant_reviews_comp ON public.accountant_reviews (computation_id);
