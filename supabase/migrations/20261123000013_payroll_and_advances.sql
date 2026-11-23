-- Migration 013: Enterprise Payroll, Employee Loans and Advances
-- Gully Bowser & Wastewater Management System
-- Tables: salary_periods, payroll_runs, payroll_items, payroll_deductions,
--         employee_loans, employee_loan_schedules, employee_loan_repayments,
--         salary_advances, salary_advance_repayments

-- Table 65: salary_periods
CREATE TABLE IF NOT EXISTS public.salary_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    period_code VARCHAR(50) NOT NULL, -- e.g. '2026-M11', '2026-W47'
    frequency VARCHAR(30) NOT NULL DEFAULT 'monthly'
        CHECK (frequency IN ('daily', 'weekly', 'monthly')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    cut_off_date DATE NOT NULL,
    payout_date DATE NOT NULL,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_salary_period UNIQUE (tenant_id, period_code),
    CONSTRAINT chk_period_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_salary_periods_tenant ON public.salary_periods (tenant_id, frequency, is_closed);

-- Table 66: payroll_runs (Batch Payroll Execution Header)
CREATE TABLE IF NOT EXISTS public.payroll_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    run_number VARCHAR(50) NOT NULL,
    salary_period_id UUID NOT NULL REFERENCES public.salary_periods(id) ON DELETE RESTRICT,
    run_date DATE NOT NULL DEFAULT CURRENT_DATE,
    total_employees INTEGER NOT NULL DEFAULT 0,
    gross_earnings_total_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    epf_employee_total_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    epf_employer_total_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    etf_employer_total_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    loan_deductions_total_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    advance_recoveries_total_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    other_deductions_total_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    net_payout_total_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'under_review', 'approved', 'disbursed', 'cancelled')),
    prepared_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_payroll_run UNIQUE (tenant_id, run_number)
);

CREATE INDEX IF NOT EXISTS idx_payroll_runs_tenant ON public.payroll_runs (tenant_id, run_date DESC);

-- Table 67: payroll_items (Individual Employee Payslip Voucher)
CREATE TABLE IF NOT EXISTS public.payroll_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    payroll_run_id UUID NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    basic_salary_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    customer_turns_count INTEGER NOT NULL DEFAULT 0,
    customer_turns_earned_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    stock_tank_turns_count INTEGER NOT NULL DEFAULT 0,
    stock_tank_turns_earned_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    food_allowances_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    attendance_incentive_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    gross_earnings_lkr NUMERIC(12, 2) NOT NULL CHECK (gross_earnings_lkr >= 0),
    epf_qualifying_earnings_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    epf_employee_8_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    epf_employer_12_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    etf_employer_3_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    loan_deductions_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    advance_recoveries_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_deductions_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    net_salary_payable_lkr NUMERIC(12, 2) NOT NULL,
    payslip_pdf_url TEXT,
    is_disbursed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_run_employee UNIQUE (payroll_run_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_payroll_items_emp ON public.payroll_items (employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payroll_items_run ON public.payroll_items (payroll_run_id);

-- Table 68: payroll_deductions (Itemized Payslip Deductions)
CREATE TABLE IF NOT EXISTS public.payroll_deductions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    payroll_item_id UUID NOT NULL REFERENCES public.payroll_items(id) ON DELETE CASCADE,
    deduction_type VARCHAR(50) NOT NULL -- 'loan_repayment', 'salary_advance', 'uniform', 'disciplinary_fine', 'other'
        CHECK (deduction_type IN ('loan_repayment', 'salary_advance', 'uniform', 'disciplinary_fine', 'welfare', 'other')),
    reference_id UUID, -- Links to employee_loans.id or salary_advances.id
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    description VARCHAR(200) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payroll_deductions_item ON public.payroll_deductions (payroll_item_id);

-- Table 69: employee_loans (Staff Loans - Account B)
CREATE TABLE IF NOT EXISTS public.employee_loans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    loan_number VARCHAR(50) NOT NULL,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    principal_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (principal_amount_lkr > 0),
    interest_rate_annual NUMERIC(5, 2) DEFAULT 0.00,
    total_repayable_lkr NUMERIC(12, 2) NOT NULL CHECK (total_repayable_lkr >= principal_amount_lkr),
    installment_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (installment_amount_lkr > 0),
    repayment_frequency VARCHAR(30) NOT NULL DEFAULT 'monthly'
        CHECK (repayment_frequency IN ('monthly', 'weekly', 'per_pay_period')),
    total_installments INTEGER NOT NULL CHECK (total_installments > 0),
    installments_paid INTEGER NOT NULL DEFAULT 0,
    total_repaid_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (total_repaid_lkr >= 0),
    outstanding_balance_lkr NUMERIC(12, 2) GENERATED ALWAYS AS (total_repayable_lkr - total_repaid_lkr) STORED,
    disbursed_date DATE NOT NULL DEFAULT CURRENT_DATE,
    repayment_start_date DATE NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'active'
        CHECK (status IN ('pending_approval', 'active', 'repaid', 'written_off', 'suspended')),
    approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    purpose TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_emp_loan UNIQUE (tenant_id, loan_number)
);

CREATE INDEX IF NOT EXISTS idx_employee_loans_emp ON public.employee_loans (employee_id, status);
CREATE INDEX IF NOT EXISTS idx_employee_loans_tenant ON public.employee_loans (tenant_id, status);

-- Table 70: employee_loan_schedules (Installment Amortization Schedule)
CREATE TABLE IF NOT EXISTS public.employee_loan_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    loan_id UUID NOT NULL REFERENCES public.employee_loans(id) ON DELETE CASCADE,
    installment_number INTEGER NOT NULL CHECK (installment_number > 0),
    due_date DATE NOT NULL,
    amount_due_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_due_lkr > 0),
    amount_paid_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'unpaid'
        CHECK (status IN ('unpaid', 'partially_paid', 'paid', 'waived', 'deferred')),
    paid_at TIMESTAMPTZ,
    payroll_item_id UUID REFERENCES public.payroll_items(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_loan_installment UNIQUE (loan_id, installment_number)
);

CREATE INDEX IF NOT EXISTS idx_loan_schedules_loan ON public.employee_loan_schedules (loan_id, due_date ASC);

-- Table 71: employee_loan_repayments
CREATE TABLE IF NOT EXISTS public.employee_loan_repayments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    loan_id UUID NOT NULL REFERENCES public.employee_loans(id) ON DELETE RESTRICT,
    repayment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    payment_channel VARCHAR(50) NOT NULL DEFAULT 'payroll_deduction'
        CHECK (payment_channel IN ('payroll_deduction', 'cash_direct', 'bank_transfer')),
    payroll_run_id UUID REFERENCES public.payroll_runs(id) ON DELETE SET NULL,
    receipt_number VARCHAR(100),
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loan_repayments_loan_id ON public.employee_loan_repayments (loan_id, repayment_date DESC);

-- Table 72: salary_advances (Short-Term Wage Advances - Account C)
CREATE TABLE IF NOT EXISTS public.salary_advances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    advance_number VARCHAR(50) NOT NULL,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    advance_amount_lkr NUMERIC(12, 2) NOT NULL CHECK (advance_amount_lkr > 0),
    request_date DATE NOT NULL DEFAULT CURRENT_DATE,
    disbursed_date DATE,
    recovered_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (recovered_amount_lkr >= 0),
    outstanding_balance_lkr NUMERIC(12, 2) GENERATED ALWAYS AS (advance_amount_lkr - recovered_amount_lkr) STORED,
    recovery_target_period_id UUID REFERENCES public.salary_periods(id) ON DELETE SET NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'disbursed', 'fully_recovered', 'cancelled')),
    authorized_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_advance_number UNIQUE (tenant_id, advance_number)
);

CREATE INDEX IF NOT EXISTS idx_salary_advances_emp ON public.salary_advances (employee_id, status);
CREATE INDEX IF NOT EXISTS idx_salary_advances_tenant ON public.salary_advances (tenant_id, status);

-- Table 73: salary_advance_repayments
CREATE TABLE IF NOT EXISTS public.salary_advance_repayments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    advance_id UUID NOT NULL REFERENCES public.salary_advances(id) ON DELETE RESTRICT,
    recovery_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_recovered_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_recovered_lkr > 0),
    recovery_mode VARCHAR(50) NOT NULL DEFAULT 'payroll_deduction'
        CHECK (recovery_mode IN ('payroll_deduction', 'cash_refund', 'turn_settlement_deduction')),
    payroll_run_id UUID REFERENCES public.payroll_runs(id) ON DELETE SET NULL,
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advance_repayments_adv ON public.salary_advance_repayments (advance_id);
