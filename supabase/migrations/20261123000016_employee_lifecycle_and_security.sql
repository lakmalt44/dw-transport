-- Migration 016: Employee Lifecycle and Account Security
-- Gully Bowser & Wastewater Management System
-- Tables: employee_employment_periods, employee_offboarding_checklists, employee_account_security_events

-- Table 95: employee_employment_periods (Multi-Period Career History for Re-Hire)
CREATE TABLE IF NOT EXISTS public.employee_employment_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    period_number INTEGER NOT NULL CHECK (period_number > 0),
    start_date DATE NOT NULL,
    end_date DATE,
    designation VARCHAR(100) NOT NULL,
    employment_type VARCHAR(50) NOT NULL DEFAULT 'permanent'
        CHECK (employment_type IN ('permanent', 'contract', 'casual', 'seasonal', 'probation')),
    final_status VARCHAR(50)
        CHECK (final_status IN ('resigned', 'absent_without_notice', 'terminated', 'completed_contract', 'retired')),
    reason_for_leaving TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_emp_period_number UNIQUE (employee_id, period_number)
);

CREATE INDEX IF NOT EXISTS idx_emp_periods_emp ON public.employee_employment_periods (employee_id, period_number ASC);

-- Table 96: employee_offboarding_checklists (Formal Offboarding Audit & 3-Account Separation)
CREATE TABLE IF NOT EXISTS public.employee_offboarding_checklists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    checklist_number VARCHAR(50) NOT NULL,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    departure_type VARCHAR(50) NOT NULL -- 'resigned', 'absent_without_notice', 'terminated', 'retired'
        CHECK (departure_type IN ('resigned', 'absent_without_notice', 'terminated', 'retired')),
    effective_exit_date DATE NOT NULL,
    -- Strict Three-Account Balance Verification (Account A, B, C)
    -- Account A: Company Cash Handover
    company_cash_held_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (company_cash_held_lkr >= 0),
    cash_handover_verified BOOLEAN NOT NULL DEFAULT FALSE,
    cash_handover_notes TEXT,
    -- Account B: Employee Loans
    loan_balance_remaining_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (loan_balance_remaining_lkr >= 0),
    loan_settlement_status VARCHAR(50) NOT NULL DEFAULT 'pending'
        CHECK (loan_settlement_status IN ('settled', 'waived', 'pending', 'legal_action', 'not_applicable')),
    loan_settlement_notes TEXT,
    -- Account C: Salary Advances
    salary_advance_remaining_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (salary_advance_remaining_lkr >= 0),
    salary_advance_settlement_status VARCHAR(50) NOT NULL DEFAULT 'pending'
        CHECK (salary_advance_settlement_status IN ('recovered', 'waived', 'pending', 'not_applicable')),
    salary_advance_recovery_notes TEXT,
    -- Final Salary Settlement
    final_salary_payable_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    final_settlement_paid BOOLEAN NOT NULL DEFAULT FALSE,
    -- Asset Return Checklist
    sim_returned BOOLEAN NOT NULL DEFAULT FALSE,
    uniform_returned BOOLEAN NOT NULL DEFAULT FALSE,
    id_card_returned BOOLEAN NOT NULL DEFAULT FALSE,
    safety_gear_returned BOOLEAN NOT NULL DEFAULT FALSE,
    vehicle_keys_returned BOOLEAN NOT NULL DEFAULT FALSE,
    company_phone_returned BOOLEAN NOT NULL DEFAULT FALSE,
    fuel_card_returned BOOLEAN NOT NULL DEFAULT FALSE,
    -- Operational Clearance
    pending_jobs_reassigned BOOLEAN NOT NULL DEFAULT FALSE,
    active_vehicle_unassigned BOOLEAN NOT NULL DEFAULT FALSE,
    -- Formal Review & Sign-Off
    offboarding_status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (offboarding_status IN ('draft', 'in_review', 'cleared', 'settled', 'completed', 'cancelled')),
    admin_sign_off_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    admin_sign_off_at TIMESTAMPTZ,
    employee_signature_url TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_offboarding_checklist UNIQUE (tenant_id, checklist_number)
);

CREATE INDEX IF NOT EXISTS idx_offboarding_emp ON public.employee_offboarding_checklists (employee_id);
CREATE INDEX IF NOT EXISTS idx_offboarding_tenant ON public.employee_offboarding_checklists (tenant_id, offboarding_status);

-- Table 97: employee_account_security_events (Security Audit Ledger for Remote Blocks)
CREATE TABLE IF NOT EXISTS public.employee_account_security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    auth_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    event_type VARCHAR(50) NOT NULL
        CHECK (event_type IN ('account_blocked', 'account_unblocked', 'account_suspended', 'account_reactivated', 'session_revoked', 'login_account_deleted', 'login_attempt_blocked', 'offline_sync_rejected', 'cache_wipe_directed')),
    performed_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    ip_address VARCHAR(50),
    device_info JSONB,
    session_id VARCHAR(100),
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_events_emp ON public.employee_account_security_events (employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_tenant ON public.employee_account_security_events (tenant_id, created_at DESC);
