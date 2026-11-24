-- Migration 017: SaaS Subscriptions, Custom Reports, Security Functions and Multi-Tenant RLS
-- Gully Bowser & Wastewater Management System
-- Tables: tenant_subscriptions, subscription_invoices, subscription_payments,
--         subscription_lifecycle_logs, custom_financial_reports, custom_report_items
-- Security: Core auth functions, RLS enablement across all 97 tables, and security policies

-- Table 4: tenant_subscriptions
CREATE TABLE IF NOT EXISTS public.tenant_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
    billing_cycle VARCHAR(20) NOT NULL DEFAULT 'monthly'
        CHECK (billing_cycle IN ('monthly', 'quarterly', 'annual')),
    status VARCHAR(30) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'overdue', 'grace_period', 'read_only', 'cancelled', 'renewed')),
    current_period_start DATE NOT NULL,
    current_period_end DATE NOT NULL,
    next_billing_date DATE NOT NULL,
    grace_period_ends_at TIMESTAMPTZ,
    read_only_activated_at TIMESTAMPTZ,
    monthly_fee_lkr NUMERIC(12, 2) NOT NULL CHECK (monthly_fee_lkr >= 0),
    auto_renew BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_subs_tenant ON public.tenant_subscriptions (tenant_id, status);

-- Table 5: subscription_invoices (SaaS Platform Billing)
CREATE TABLE IF NOT EXISTS public.subscription_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number VARCHAR(50) NOT NULL UNIQUE,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    subscription_id UUID NOT NULL REFERENCES public.tenant_subscriptions(id) ON DELETE RESTRICT,
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE NOT NULL,
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    paid_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid'
        CHECK (payment_status IN ('unpaid', 'paid', 'overdue', 'void')),
    bank_slip_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sub_invoices_tenant ON public.subscription_invoices (tenant_id, issue_date DESC);

-- Table 6: subscription_payments (Platform Revenue Receipts)
CREATE TABLE IF NOT EXISTS public.subscription_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_number VARCHAR(50) NOT NULL UNIQUE,
    invoice_id UUID NOT NULL REFERENCES public.subscription_invoices(id) ON DELETE RESTRICT,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr > 0),
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method VARCHAR(50) NOT NULL DEFAULT 'bank_transfer'
        CHECK (payment_method IN ('bank_transfer', 'cheque', 'credit_card', 'cash')),
    bank_reference VARCHAR(100),
    deposit_slip_url TEXT,
    verification_status VARCHAR(30) NOT NULL DEFAULT 'verified'
        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sub_payments_tenant ON public.subscription_payments (tenant_id, payment_date DESC);

-- Table 7: subscription_lifecycle_logs
CREATE TABLE IF NOT EXISTS public.subscription_lifecycle_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    subscription_id UUID NOT NULL REFERENCES public.tenant_subscriptions(id) ON DELETE CASCADE,
    previous_status VARCHAR(30) NOT NULL,
    new_status VARCHAR(30) NOT NULL,
    reason TEXT NOT NULL,
    performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sub_lifecycle_tenant ON public.subscription_lifecycle_logs (tenant_id, created_at DESC);

-- Table 39: custom_financial_reports (Saved Custom Reports with Zero 'Selected' Terminology)
CREATE TABLE IF NOT EXISTS public.custom_financial_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    report_number VARCHAR(50) NOT NULL,
    report_title VARCHAR(200) NOT NULL,
    date_filter_mode VARCHAR(50) NOT NULL DEFAULT 'custom_range'
        CHECK (date_filter_mode IN ('single_date', 'custom_range', 'multi_date_picker', 'specific_months')),
    start_date DATE,
    end_date DATE,
    included_date_list JSONB, -- Array of non-contiguous dates e.g. ["2026-11-01", "2026-11-15"]
    revenue_cash_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    operational_expenses_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    crew_salaries_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    net_operating_balance_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    frozen_report_data JSONB NOT NULL, -- Immutable JSON snapshot!
    generated_pdf_url TEXT,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_custom_report UNIQUE (tenant_id, report_number)
);

CREATE INDEX IF NOT EXISTS idx_custom_reports_tenant ON public.custom_financial_reports (tenant_id, created_at DESC);

-- Table 40: custom_report_items (Relational Bridge to Original Transactions)
CREATE TABLE IF NOT EXISTS public.custom_report_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    report_id UUID NOT NULL REFERENCES public.custom_financial_reports(id) ON DELETE CASCADE,
    transaction_type VARCHAR(50) NOT NULL
        CHECK (transaction_type IN ('invoice', 'payment', 'expense', 'company_expense', 'salary_turn', 'payroll_item')),
    source_transaction_id UUID NOT NULL,
    transaction_date DATE NOT NULL,
    transaction_amount_lkr NUMERIC(12, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_items_report ON public.custom_report_items (report_id);

-- ==============================================================================
-- CORE POSTGRESQL SECURITY & RLS HELPER FUNCTIONS
-- ==============================================================================

-- Create dedicated secure private schema for application security & RLS helper functions
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated, anon, service_role;

-- 1. Extract Current Tenant ID from JWT claims
CREATE OR REPLACE FUNCTION private.current_tenant_id()
RETURNS UUID AS $$
BEGIN
    RETURN COALESCE(
        NULLIF(current_setting('request.jwt.claims', true)::jsonb->>'tenant_id', '')::UUID,
        NULLIF(current_setting('request.jwt.claim.tenant_id', true), '')::UUID,
        (SELECT tenant_id FROM public.tenant_memberships WHERE user_id = auth.uid() AND is_active = TRUE LIMIT 1)
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 2. Extract Current User Role
CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS VARCHAR AS $$
BEGIN
    RETURN COALESCE(
        NULLIF(current_setting('request.jwt.claims', true)::jsonb->>'user_role', ''),
        (SELECT tr.role_key 
         FROM public.tenant_memberships tm
         JOIN public.tenant_roles tr ON tm.role_id = tr.id
         WHERE tm.user_id = auth.uid() AND tm.is_active = TRUE LIMIT 1)
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 3. Resolve Current Employee ID
CREATE OR REPLACE FUNCTION private.current_employee_id()
RETURNS UUID AS $$
BEGIN
    RETURN (
        SELECT id FROM public.employees 
        WHERE user_id = auth.uid() 
          AND tenant_id = private.current_tenant_id() 
        LIMIT 1
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 4. Check if Current User is Super Admin
CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN COALESCE(
        (SELECT is_super_admin FROM public.profiles WHERE id = auth.uid()),
        FALSE
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 5. Check if User Account is Active (Live Database Check for Immediate Revocation)
CREATE OR REPLACE FUNCTION private.is_account_active()
RETURNS BOOLEAN AS $$
DECLARE
    v_status VARCHAR;
BEGIN
    SELECT account_status INTO v_status FROM public.profiles WHERE id = auth.uid();
    RETURN (v_status IS NOT NULL AND v_status = 'active');
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 6. Check if Tenant is in Read-Only Mode
CREATE OR REPLACE FUNCTION private.is_tenant_read_only(p_tenant_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_status VARCHAR;
    v_read_only BOOLEAN;
BEGIN
    SELECT subscription_status, read_only_mode 
    INTO v_status, v_read_only
    FROM public.tenants 
    WHERE id = p_tenant_id;

    IF v_status = 'read_only' OR v_read_only = TRUE THEN
        RETURN TRUE;
    END IF;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 7. Check Granular Module/Action Permission
CREATE OR REPLACE FUNCTION private.has_permission(p_module VARCHAR, p_action VARCHAR)
RETURNS BOOLEAN AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_tenant_id UUID := private.current_tenant_id();
    v_role VARCHAR := private.current_user_role();
    v_override BOOLEAN;
    v_has_perm BOOLEAN;
BEGIN
    -- Tenant owners and platform super admins have blanket bypass
    IF v_role = 'tenant_owner' OR private.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    -- Check explicit user override
    SELECT upo.is_granted INTO v_override
    FROM public.user_permission_overrides upo
    JOIN public.tenant_memberships tm ON upo.membership_id = tm.id
    JOIN public.permission_definitions pd ON upo.permission_id = pd.id
    WHERE tm.user_id = v_user_id 
      AND tm.tenant_id = v_tenant_id
      AND pd.module = p_module 
      AND pd.action = p_action;

    IF v_override IS NOT NULL THEN
        RETURN v_override;
    END IF;

    -- Check role permissions
    SELECT EXISTS (
        SELECT 1 
        FROM public.tenant_memberships tm
        JOIN public.role_permissions rp ON tm.role_id = rp.role_id
        JOIN public.permission_definitions pd ON rp.permission_id = pd.id
        WHERE tm.user_id = v_user_id
          AND tm.tenant_id = v_tenant_id
          AND pd.module = p_module
          AND pd.action = p_action
    ) INTO v_has_perm;

    RETURN v_has_perm;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ==============================================================================
-- ENABLE ROW-LEVEL SECURITY (RLS) ACROSS ALL TENANT-OWNED TABLES
-- ==============================================================================

ALTER TABLE public.business_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permission_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_salary_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disposal_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disposal_site_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transport_charge_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_tanks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waste_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.other_business_incomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_financial_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_report_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fuel_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_repayments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proprietor_drawings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proprietor_other_incomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_year_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.capital_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.capital_allowance_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.annual_tax_computations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_computation_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accountant_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compensation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.broadcast_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_read_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_deductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_loan_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_loan_repayments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_advance_repayments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.statutory_contribution_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_epf_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_etf_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.epf_contribution_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etf_contribution_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.statutory_payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_tax_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vat_rate_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vat_tax_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_tax_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_tax_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vat_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vat_return_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_letterheads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_approval_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_employment_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_offboarding_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_account_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_lifecycle_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_audit_logs ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- RLS SECURITY POLICIES: TENANT ISOLATION, SUBSCRIPTION READ-ONLY & DRIVER BLINDNESS
-- ==============================================================================

-- 1. Standard Tenant Isolation Policy (SELECT) with Account Active check
CREATE POLICY tenant_isolation_select_customers ON public.customers
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active()
    );

CREATE POLICY tenant_isolation_write_customers ON public.customers
    FOR ALL USING (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND NOT private.is_tenant_read_only(tenant_id)
    );

-- 2. Invoices: Driver Financial Blindness Policy
CREATE POLICY invoices_select_policy ON public.invoices
    FOR SELECT USING (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND private.current_user_role() NOT IN ('driver', 'helper') -- Driver Blindness!
    );

CREATE POLICY invoices_write_policy ON public.invoices
    FOR ALL USING (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND NOT private.is_tenant_read_only(tenant_id)
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant')
    );

-- 3. Payments: Driver Blindness for Company Balances
CREATE POLICY payments_select_policy ON public.payments
    FOR SELECT USING (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND (
            private.current_user_role() NOT IN ('driver', 'helper')
            OR collected_by_driver_id = private.current_employee_id() -- Driver can see their own collections
        )
    );

CREATE POLICY payments_insert_policy ON public.payments
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND NOT private.is_tenant_read_only(tenant_id)
    );

-- 4. Employee Self-Record Isolation for Payroll
CREATE POLICY payroll_items_select_policy ON public.payroll_items
    FOR SELECT USING (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND (
            private.current_user_role() IN ('tenant_owner', 'admin', 'accountant')
            OR employee_id = private.current_employee_id() -- Driver/Helper only sees own payslip!
        )
    );

-- 5. Employee Self-Record Isolation for Loans
CREATE POLICY employee_loans_select_policy ON public.employee_loans
    FOR SELECT USING (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND (
            private.current_user_role() IN ('tenant_owner', 'admin', 'accountant')
            OR employee_id = private.current_employee_id()
        )
    );

-- 6. Jobs Policy: Drivers can see assigned jobs
CREATE POLICY jobs_select_policy ON public.jobs
    FOR SELECT USING (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND (
            private.current_user_role() NOT IN ('driver', 'helper')
            OR driver_id = private.current_employee_id()
            OR helper_id = private.current_employee_id()
        )
    );

CREATE POLICY jobs_update_policy ON public.jobs
    FOR UPDATE USING (
        tenant_id = private.current_tenant_id()
        AND private.is_account_active()
        AND NOT private.is_tenant_read_only(tenant_id)
    );
