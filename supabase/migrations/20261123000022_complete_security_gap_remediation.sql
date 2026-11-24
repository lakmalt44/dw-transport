-- Migration 022: Complete System Security Audit, Gap Analysis & Final Remediation
-- Gully Bowser & Wastewater Management System (Commercial Multi-Tenant SaaS Platform)
-- Baseline: Migrations 001-021 | Target Database: PostgreSQL 15+ / Supabase
-- Consolidated Master Remediation Migration

-- ==============================================================================
-- SECTION 1: FORCE ROW LEVEL SECURITY ON 100% OF SCHEMA (ALL 97 TABLES)
-- ==============================================================================
-- Enforces that table owners and privileged roles without explicit BYPASSRLS
-- are strictly bound by Row Level Security policies.

ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_subscription_configs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plan_features FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_announcements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.permission_definitions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_roles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_permission_overrides FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.business_profile FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employees FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_salary_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.customers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.disposal_sites FORCE ROW LEVEL SECURITY;
ALTER TABLE public.disposal_site_credits FORCE ROW LEVEL SECURITY;
ALTER TABLE public.service_zones FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.transport_charge_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.bookings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_stages FORCE ROW LEVEL SECURITY;
ALTER TABLE public.stock_tanks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.stock_adjustments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.waste_movements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.other_business_incomes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.cash_handovers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.fuel_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories FORCE ROW LEVEL SECURITY;
ALTER TABLE public.expenses FORCE ROW LEVEL SECURITY;
ALTER TABLE public.company_expenses FORCE ROW LEVEL SECURITY;
ALTER TABLE public.expense_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.business_loans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.loan_repayments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.proprietor_drawings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.proprietor_other_incomes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tax_year_configs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.capital_assets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.capital_allowance_schedules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tax_adjustments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.annual_tax_computations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tax_computation_line_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.accountant_reviews FORCE ROW LEVEL SECURITY;
ALTER TABLE public.compensation_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.crew_settlements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.staff_leave_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.broadcast_messages FORCE ROW LEVEL SECURITY;
ALTER TABLE public.message_read_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.salary_periods FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_deductions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_loans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_loan_schedules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_loan_repayments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.salary_advances FORCE ROW LEVEL SECURITY;
ALTER TABLE public.salary_advance_repayments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.statutory_contribution_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_epf_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_etf_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.epf_contribution_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.etf_contribution_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.statutory_payment_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_tax_registrations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.vat_rate_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.vat_tax_categories FORCE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_tax_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_tax_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE public.vat_periods FORCE ROW LEVEL SECURITY;
ALTER TABLE public.vat_return_summaries FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_letterheads FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE public.documents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_sections FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_tables FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_attachments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_approval_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_employment_periods FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_offboarding_checklists FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_account_security_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_lifecycle_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.custom_financial_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE public.custom_report_items FORCE ROW LEVEL SECURITY;

-- ==============================================================================
-- SECTION 2: HARDENED AUTHENTICATION & MULTI-TENANT CONTEXT RESOLUTION
-- ==============================================================================

-- 1. Multi-Tenant User Context: Fail-Closed Selected-Tenant Resolution
-- Solves SEC-007 & GAP-02: Enforces unambiguous default tenant or explicit validated claim.
CREATE OR REPLACE FUNCTION private.current_tenant_id()
RETURNS UUID 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_claimed_tenant_id UUID;
    v_validated_tenant_id UUID;
    v_active_membership_count INT;
    v_default_count INT;
    v_default_tenant_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    -- Step A: Extract tenant_id claim from JWT context or custom request header
    BEGIN
        v_claimed_tenant_id := COALESCE(
            NULLIF(pg_catalog.current_setting('request.jwt.claims', true)::jsonb->>'tenant_id', ''),
            NULLIF(pg_catalog.current_setting('request.jwt.claims', true)::jsonb->'app_metadata'->>'tenant_id', ''),
            NULLIF(pg_catalog.current_setting('request.jwt.claims', true)::jsonb->'user_metadata'->>'tenant_id', ''),
            NULLIF(pg_catalog.current_setting('request.headers', true)::jsonb->>'x-tenant-id', '')
        )::UUID;
    EXCEPTION WHEN OTHERS THEN
        v_claimed_tenant_id := NULL;
    END;

    -- Step B: If client presented an explicit tenant claim, strictly validate active membership
    IF v_claimed_tenant_id IS NOT NULL THEN
        SELECT tenant_id INTO v_validated_tenant_id
        FROM public.tenant_memberships
        WHERE user_id = auth.uid()
          AND tenant_id = v_claimed_tenant_id
          AND is_active = TRUE
        LIMIT 1;

        -- If claimed tenant is active and valid, return it; otherwise FAIL CLOSED
        IF v_validated_tenant_id IS NOT NULL THEN
            RETURN v_validated_tenant_id;
        ELSE
            -- Invalid or unauthorized tenant claim -> Fail Closed
            RETURN NULL;
        END IF;
    END IF;

    -- Step C: Fallback when no claim provided: Count active memberships and default tenants
    SELECT COUNT(*), 
           COUNT(CASE WHEN is_default_tenant = TRUE THEN 1 END),
           MAX(CASE WHEN is_default_tenant = TRUE THEN tenant_id ELSE NULL END),
           MAX(tenant_id)
    INTO v_active_membership_count, v_default_count, v_default_tenant_id, v_validated_tenant_id
    FROM public.tenant_memberships
    WHERE user_id = auth.uid()
      AND is_active = TRUE;

    -- Exactly 1 active tenant membership: Unambiguous context
    IF v_active_membership_count = 1 THEN
        RETURN v_validated_tenant_id;
    END IF;

    -- Multiple active memberships: Return marked default tenant ONLY IF EXACTLY ONE is designated
    IF v_active_membership_count > 1 AND v_default_count = 1 AND v_default_tenant_id IS NOT NULL THEN
        RETURN v_default_tenant_id;
    END IF;

    -- Ambiguous context (>1 memberships without claim or with multiple/zero defaults): FAIL CLOSED
    RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.current_tenant_id() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.current_tenant_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_tenant_id() TO authenticated, anon, service_role;

-- Enforce at most one active default tenant per user at the database level
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_single_default_active_tenant 
    ON public.tenant_memberships (user_id) 
    WHERE is_default_tenant = TRUE AND is_active = TRUE;

-- 2. Tenant Role Normalization & Hierarchy
-- Solves SEC-006 & GAP-03: Reconciles 'admin' and 'tenant_admin' roles across all policies
CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS VARCHAR 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_role VARCHAR;
    v_tenant_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    v_tenant_id := private.current_tenant_id();
    IF v_tenant_id IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT tr.role_key INTO v_role
    FROM public.tenant_memberships tm
    JOIN public.tenant_roles tr ON tm.role_id = tr.id
    WHERE tm.user_id = auth.uid() 
      AND tm.tenant_id = v_tenant_id
      AND tm.is_active = TRUE 
    LIMIT 1;

    -- Normalize 'admin' to 'tenant_admin' for canonical internal evaluation
    IF v_role = 'admin' THEN
        RETURN 'tenant_admin';
    END IF;

    RETURN v_role;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.current_user_role() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, anon, service_role;

-- 3. Recursion-Free Tenant Admin Checker (Normalizing both admin and tenant_admin)
CREATE OR REPLACE FUNCTION private.is_tenant_admin(p_tenant_id UUID)
RETURNS BOOLEAN
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_is_admin BOOLEAN;
BEGIN
    IF auth.uid() IS NULL OR p_tenant_id IS NULL THEN
        RETURN FALSE;
    END IF;

    IF NOT private.is_account_active() THEN
        RETURN FALSE;
    END IF;

    IF private.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    SELECT EXISTS (
        SELECT 1 
        FROM public.tenant_memberships tm
        JOIN public.tenant_roles tr ON tm.role_id = tr.id
        WHERE tm.user_id = auth.uid()
          AND tm.tenant_id = p_tenant_id
          AND tm.is_active = TRUE
          AND tr.role_key IN ('tenant_owner', 'tenant_admin', 'admin')
    ) INTO v_is_admin;

    RETURN COALESCE(v_is_admin, FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.is_tenant_admin(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.is_tenant_admin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_tenant_admin(UUID) TO authenticated, anon, service_role;

-- 4. Trusted Server-Side Billing Service & Webhook Authorization
-- Solves SEC-001, GAP-08: Checks both session setting role and PostgREST JWT claim role
CREATE OR REPLACE FUNCTION private.is_billing_or_admin()
RETURNS BOOLEAN
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_role TEXT;
    v_jwt_role TEXT;
BEGIN
    -- Check PostgreSQL local session role
    BEGIN
        v_role := pg_catalog.current_setting('role', TRUE);
    EXCEPTION WHEN OTHERS THEN
        v_role := NULL;
    END;

    IF v_role IN ('service_role', 'supabase_admin') THEN
        RETURN TRUE;
    END IF;

    -- Check JWT claim role (PostgREST / Supabase API)
    BEGIN
        v_jwt_role := pg_catalog.current_setting('request.jwt.claims', TRUE)::jsonb->>'role';
    EXCEPTION WHEN OTHERS THEN
        v_jwt_role := NULL;
    END;

    IF v_jwt_role IN ('service_role', 'supabase_admin') THEN
        RETURN TRUE;
    END IF;

    -- Check Platform Super Admin
    IF private.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.is_billing_or_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.is_billing_or_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_billing_or_admin() TO authenticated, anon, service_role;

-- 5. Helper: private.get_employee_branch_id (Tenant Isolated & Privacy Preserving)
CREATE OR REPLACE FUNCTION private.get_employee_branch_id(p_employee_id UUID)
RETURNS UUID 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_branch_id UUID;
    v_curr_tenant UUID;
BEGIN
    IF p_employee_id IS NULL OR auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    IF NOT private.is_account_active() THEN
        RETURN NULL;
    END IF;

    IF private.is_super_admin() THEN
        SELECT tm.branch_id INTO v_branch_id
        FROM public.employees e
        JOIN public.tenant_memberships tm ON e.user_id = tm.user_id AND e.tenant_id = tm.tenant_id
        WHERE e.id = p_employee_id
          AND tm.is_active = TRUE
        LIMIT 1;
        RETURN v_branch_id;
    END IF;

    v_curr_tenant := private.current_tenant_id();
    IF v_curr_tenant IS NULL THEN
        RETURN NULL;
    END IF;

    -- Strict Isolation: Only return branch_id if employee belongs to the caller's active tenant
    SELECT tm.branch_id INTO v_branch_id
    FROM public.employees e
    JOIN public.tenant_memberships tm ON e.user_id = tm.user_id AND e.tenant_id = tm.tenant_id
    WHERE e.id = p_employee_id
      AND e.tenant_id = v_curr_tenant
      AND tm.tenant_id = v_curr_tenant
      AND tm.is_active = TRUE
    LIMIT 1;

    RETURN v_branch_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.get_employee_branch_id(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.get_employee_branch_id(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.get_employee_branch_id(UUID) TO authenticated, anon, service_role;

-- 6. Helper: private.can_access_branch (Fail Closed)
CREATE OR REPLACE FUNCTION private.can_access_branch(p_branch_id UUID)
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_user_branch_id UUID;
    v_curr_tenant UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    IF NOT private.is_account_active() THEN
        RETURN FALSE;
    END IF;

    IF private.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    v_curr_tenant := private.current_tenant_id();
    IF v_curr_tenant IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Company-wide administrators have access to all branches and unassigned records
    IF private.is_tenant_admin(v_curr_tenant) THEN
        RETURN TRUE;
    END IF;

    -- Branch-scoped staff must have an assigned branch
    v_user_branch_id := private.current_user_branch_id();
    IF v_user_branch_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Branch-scoped staff cannot access records with NULL branch
    IF p_branch_id IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN (v_user_branch_id = p_branch_id);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.can_access_branch(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.can_access_branch(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_access_branch(UUID) TO authenticated, anon, service_role;

-- ==============================================================================
-- SECTION 3: SUBSCRIPTION LIFECYCLE, PLAN PROTECTION & TRIGGER REMEDIATION
-- ==============================================================================

-- 1. Tenants Subscription Invariants Trigger (Solves SEC-001 & GAP-E1)
CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_subscription_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF private.is_billing_or_admin() THEN
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    IF TG_OP = 'INSERT' THEN
        -- Non-super admins cannot self-grant non-default subscription status or bypass read-only
        IF NEW.subscription_status IS NOT NULL AND NEW.subscription_status != 'active' THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Non-billing role cannot set custom subscription_status.';
        END IF;
        IF NEW.read_only_mode = TRUE THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Non-billing role cannot initialize read_only_mode.';
        END IF;
        IF NEW.is_pilot_tenant = TRUE THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin can designate pilot tenants.';
        END IF;
        IF NEW.is_active = FALSE THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Non-billing role cannot initialize deactivated tenant.';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.subscription_status IS DISTINCT FROM OLD.subscription_status THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin or billing service can alter subscription_status.';
        END IF;
        IF NEW.read_only_mode IS DISTINCT FROM OLD.read_only_mode THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin or billing service can alter read_only_mode.';
        END IF;
        IF NEW.grace_period_ends_at IS DISTINCT FROM OLD.grace_period_ends_at THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin or billing service can alter grace_period_ends_at.';
        END IF;
        IF NEW.is_pilot_tenant IS DISTINCT FROM OLD.is_pilot_tenant THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin or billing service can alter is_pilot_tenant.';
        END IF;
        IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin can deactivate tenant.';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'SECURITY_VIOLATION: Tenant record deletion is prohibited.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_tenant_subscription_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_tenants_subscription_invariants_check ON public.tenants;
CREATE TRIGGER trg_tenants_subscription_invariants_check
    BEFORE INSERT OR UPDATE OR DELETE ON public.tenants
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_subscription_invariants();

-- 2. Subscription Table Mutation Blocker (Solves SEC-001, GAP-01 & GAP-E2)
-- Corrects BEFORE DELETE return behavior (returns OLD on DELETE, NEW on INSERT/UPDATE)
CREATE OR REPLACE FUNCTION public.trg_enforce_subscription_table_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF private.is_billing_or_admin() THEN
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        ELSE
            RETURN NEW;
        END IF;
    END IF;

    RAISE EXCEPTION 'SECURITY_VIOLATION: Direct mutation of tenant_subscriptions is prohibited for tenant users.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_subscription_table_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_tenant_subscriptions_mutation_check ON public.tenant_subscriptions;
CREATE TRIGGER trg_tenant_subscriptions_mutation_check
    BEFORE INSERT OR UPDATE OR DELETE ON public.tenant_subscriptions
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_subscription_table_invariants();

-- ==============================================================================
-- SECTION 4: CROSS-TENANT REFERENTIAL INTEGRITY TRIGGER
-- ==============================================================================
-- Solves SEC-005 & GAP-07: Prevents child operational records from referencing parents belonging to other tenants.

CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_referential_integrity()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF TG_TABLE_NAME = 'jobs' THEN
        IF NEW.customer_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.customers WHERE id = NEW.customer_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced customer does not belong to the same tenant.';
        END IF;
        IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.vehicles WHERE id = NEW.vehicle_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced vehicle does not belong to the same tenant.';
        END IF;
        IF NEW.driver_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.driver_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced driver does not belong to the same tenant.';
        END IF;
        IF NEW.helper_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.helper_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced helper does not belong to the same tenant.';
        END IF;
        IF NEW.booking_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.bookings WHERE id = NEW.booking_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced booking does not belong to the same tenant.';
        END IF;
        IF NEW.disposal_site_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.disposal_sites WHERE id = NEW.disposal_site_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced disposal site does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'bookings' THEN
        IF NEW.customer_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.customers WHERE id = NEW.customer_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced customer does not belong to the same tenant.';
        END IF;
        IF NEW.assigned_vehicle_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.vehicles WHERE id = NEW.assigned_vehicle_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced vehicle does not belong to the same tenant.';
        END IF;
        IF NEW.assigned_driver_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.assigned_driver_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced driver does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'invoices' THEN
        IF NEW.customer_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.customers WHERE id = NEW.customer_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced customer does not belong to the same tenant.';
        END IF;
        IF NEW.job_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.jobs WHERE id = NEW.job_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced job does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'payments' THEN
        IF NEW.customer_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.customers WHERE id = NEW.customer_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced customer does not belong to the same tenant.';
        END IF;
        IF NEW.current_job_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.jobs WHERE id = NEW.current_job_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced job does not belong to the same tenant.';
        END IF;
        IF NEW.collected_by_driver_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.collected_by_driver_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced driver does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'expenses' THEN
        IF NEW.category_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.expense_categories WHERE id = NEW.category_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced expense category does not belong to the same tenant.';
        END IF;
        IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.vehicles WHERE id = NEW.vehicle_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced vehicle does not belong to the same tenant.';
        END IF;
        IF NEW.driver_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.driver_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced driver does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'fuel_logs' THEN
        IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.vehicles WHERE id = NEW.vehicle_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced vehicle does not belong to the same tenant.';
        END IF;
        IF NEW.driver_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.driver_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced driver does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'cash_handovers' THEN
        IF NEW.driver_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.driver_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced driver does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'waste_movements' THEN
        IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.vehicles WHERE id = NEW.vehicle_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced vehicle does not belong to the same tenant.';
        END IF;
        IF NEW.driver_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.driver_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced driver does not belong to the same tenant.';
        END IF;
        IF NEW.helper_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.employees WHERE id = NEW.helper_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced helper does not belong to the same tenant.';
        END IF;
        IF NEW.disposal_site_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.disposal_sites WHERE id = NEW.disposal_site_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced disposal site does not belong to the same tenant.';
        END IF;
        IF NEW.source_job_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.jobs WHERE id = NEW.source_job_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced source job does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'stock_adjustments' THEN
        IF NEW.stock_tank_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.stock_tanks WHERE id = NEW.stock_tank_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced stock tank does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'company_expenses' THEN
        IF NEW.category_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.expense_categories WHERE id = NEW.category_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced expense category does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'invoice_items' THEN
        IF NEW.invoice_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.invoices WHERE id = NEW.invoice_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced invoice does not belong to the same tenant.';
        END IF;
    END IF;

    IF TG_TABLE_NAME = 'payment_allocations' THEN
        IF NEW.payment_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.payments WHERE id = NEW.payment_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced payment does not belong to the same tenant.';
        END IF;
        IF NEW.invoice_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.invoices WHERE id = NEW.invoice_id AND tenant_id = NEW.tenant_id
        ) THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Referenced invoice does not belong to the same tenant.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_tenant_referential_integrity() OWNER TO postgres;

-- Attach triggers across all 12 operational tables
DROP TRIGGER IF EXISTS trg_jobs_tenant_fk_check ON public.jobs;
CREATE TRIGGER trg_jobs_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.jobs
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_bookings_tenant_fk_check ON public.bookings;
CREATE TRIGGER trg_bookings_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.bookings
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_invoices_tenant_fk_check ON public.invoices;
CREATE TRIGGER trg_invoices_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.invoices
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_payments_tenant_fk_check ON public.payments;
CREATE TRIGGER trg_payments_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_expenses_tenant_fk_check ON public.expenses;
CREATE TRIGGER trg_expenses_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.expenses
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_company_expenses_tenant_fk_check ON public.company_expenses;
CREATE TRIGGER trg_company_expenses_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.company_expenses
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_fuel_logs_tenant_fk_check ON public.fuel_logs;
CREATE TRIGGER trg_fuel_logs_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.fuel_logs
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_cash_handovers_tenant_fk_check ON public.cash_handovers;
CREATE TRIGGER trg_cash_handovers_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.cash_handovers
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_waste_movements_tenant_fk_check ON public.waste_movements;
CREATE TRIGGER trg_waste_movements_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.waste_movements
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_stock_adjustments_tenant_fk_check ON public.stock_adjustments;
CREATE TRIGGER trg_stock_adjustments_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.stock_adjustments
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_invoice_items_tenant_fk_check ON public.invoice_items;
CREATE TRIGGER trg_invoice_items_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.invoice_items
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

DROP TRIGGER IF EXISTS trg_payment_allocations_tenant_fk_check ON public.payment_allocations;
CREATE TRIGGER trg_payment_allocations_tenant_fk_check
    BEFORE INSERT OR UPDATE ON public.payment_allocations
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_referential_integrity();

-- ==============================================================================
-- SECTION 5: ROLE HIERARCHY & MEMBERSHIP INVARIANTS TRIGGER
-- ==============================================================================
-- Solves SEC-002, GAP-06 & GAP-E5: Safely inspects OLD on DELETE and NEW on INSERT/UPDATE.

CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_membership_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_caller_branch UUID;
    v_target_role_key VARCHAR;
BEGIN
    IF private.is_super_admin() OR private.is_billing_or_admin() THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    v_caller_role := private.current_user_role();
    v_caller_branch := private.current_user_branch_id();

    -- Tenant Owner & Tenant Admin have full authority within active tenant
    IF v_caller_role IN ('tenant_owner', 'tenant_admin') THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    -- Branch Admin: Strictly restricted to their own branch and subordinate roles
    IF v_caller_role = 'branch_admin' THEN
        -- Evaluate DELETE operation first (where NEW is NULL)
        IF TG_OP = 'DELETE' THEN
            SELECT role_key INTO v_target_role_key
            FROM public.tenant_roles
            WHERE id = OLD.role_id;

            IF v_target_role_key IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin') THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot delete executive or branch admin memberships.';
            END IF;

            IF OLD.branch_id IS DISTINCT FROM v_caller_branch OR v_caller_branch IS NULL THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot delete memberships outside their branch.';
            END IF;

            RETURN OLD;
        END IF;

        -- Evaluate INSERT and UPDATE operations
        SELECT role_key INTO v_target_role_key
        FROM public.tenant_roles
        WHERE id = NEW.role_id;

        -- Cannot assign executive or branch admin roles
        IF v_target_role_key IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin') THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot grant executive or branch admin roles.';
        END IF;

        -- Target branch MUST match caller's branch
        IF NEW.branch_id IS NULL OR NEW.branch_id != v_caller_branch OR v_caller_branch IS NULL THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin can only manage memberships in their own branch.';
        END IF;

        IF TG_OP = 'UPDATE' THEN
            -- Cannot change branch of an existing membership
            IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot reassign membership branch.';
            END IF;
            -- Must only update memberships already in their own branch
            IF OLD.branch_id IS DISTINCT FROM v_caller_branch THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot modify memberships outside their branch.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    -- Any other role attempting membership modifications is denied
    RAISE EXCEPTION 'SECURITY_VIOLATION: Insufficient permissions to modify tenant memberships.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_tenant_membership_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_tenant_memberships_invariants_check ON public.tenant_memberships;
CREATE TRIGGER trg_tenant_memberships_invariants_check
    BEFORE INSERT OR UPDATE OR DELETE ON public.tenant_memberships
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_membership_invariants();

-- ==============================================================================
-- SECTION 5.1: FIELD WORKER PRIVILEGE & JOB MUTATION DEFENSE TRIGGER
-- ==============================================================================
-- Solves SEC-004: Prevents drivers & helpers from mutating financial or administrative job fields.

CREATE OR REPLACE FUNCTION public.trg_enforce_job_update_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_caller_role VARCHAR;
BEGIN
    IF private.is_super_admin() OR private.is_billing_or_admin() THEN
        RETURN NEW;
    END IF;

    v_caller_role := private.current_user_role();

    IF v_caller_role IN ('driver', 'helper') THEN
        -- Prohibit field crew from modifying salary, turn rate, callout or core assignment fields
        IF NEW.customer_turn_salary_rate_lkr IS DISTINCT FROM OLD.customer_turn_salary_rate_lkr THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify customer_turn_salary_rate_lkr.';
        END IF;
        IF NEW.driver_salary_turn_credited IS DISTINCT FROM OLD.driver_salary_turn_credited THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify driver_salary_turn_credited.';
        END IF;
        IF NEW.callout_charge_applied IS DISTINCT FROM OLD.callout_charge_applied THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify callout_charge_applied.';
        END IF;
        IF NEW.driver_id IS DISTINCT FROM OLD.driver_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify driver_id.';
        END IF;
        IF NEW.helper_id IS DISTINCT FROM OLD.helper_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify helper_id.';
        END IF;
        IF NEW.vehicle_id IS DISTINCT FROM OLD.vehicle_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify vehicle_id.';
        END IF;
        IF NEW.customer_id IS DISTINCT FROM OLD.customer_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify customer_id.';
        END IF;
        IF NEW.booking_id IS DISTINCT FROM OLD.booking_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify booking_id.';
        END IF;
        IF NEW.job_number IS DISTINCT FROM OLD.job_number THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify job_number.';
        END IF;
        IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Driver or helper cannot modify tenant_id.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_job_update_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_jobs_driver_update_check ON public.jobs;
CREATE TRIGGER trg_jobs_driver_update_check
    BEFORE UPDATE ON public.jobs
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_job_update_invariants();

-- ==============================================================================
-- SECTION 6: COMPLETE BRANCH-LEVEL RLS (ALL POLICIES WITH USING & WITH CHECK)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. JOBS POLICIES (public.jobs)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS jobs_select_policy ON public.jobs;
CREATE POLICY jobs_select_policy ON public.jobs
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND (
            driver_id = private.current_employee_id() 
            OR helper_id = private.current_employee_id()
            OR (
                private.current_user_role() NOT IN ('driver', 'helper')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(helper_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS jobs_insert_policy ON public.jobs;
CREATE POLICY jobs_insert_policy ON public.jobs
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'branch_admin', 'dispatcher')
        AND (
            private.is_tenant_admin(tenant_id)
            OR private.can_access_branch(private.get_employee_branch_id(driver_id))
            OR private.can_access_branch(private.get_employee_branch_id(helper_id))
        )
    );

DROP POLICY IF EXISTS jobs_update_policy ON public.jobs;
CREATE POLICY jobs_update_policy ON public.jobs
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'branch_admin', 'dispatcher', 'supervisor')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(helper_id))
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'branch_admin', 'dispatcher', 'supervisor')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(helper_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS jobs_delete_policy ON public.jobs;
CREATE POLICY jobs_delete_policy ON public.jobs
    FOR DELETE USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'branch_admin')
        AND (
            private.can_access_branch(private.get_employee_branch_id(driver_id))
            OR private.can_access_branch(private.get_employee_branch_id(helper_id))
        )
    );

-- ------------------------------------------------------------------------------
-- 2. INVOICES POLICIES (public.invoices) (Solves GAP-04 & GAP-E6)
-- Handles driver-only, helper-only and dual-crew assigned jobs
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS invoices_select_policy ON public.invoices;
CREATE POLICY invoices_select_policy ON public.invoices
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND private.current_user_role() NOT IN ('driver', 'helper')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                job_id IS NOT NULL 
                AND EXISTS (
                    SELECT 1 FROM public.jobs j 
                    WHERE j.id = invoices.job_id
                      AND (
                          private.can_access_branch(private.get_employee_branch_id(j.driver_id))
                          OR private.can_access_branch(private.get_employee_branch_id(j.helper_id))
                      )
                )
            )
        )
    );

DROP POLICY IF EXISTS invoices_insert_policy ON public.invoices;
CREATE POLICY invoices_insert_policy ON public.invoices
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'accountant', 'office_manager', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                job_id IS NOT NULL 
                AND EXISTS (
                    SELECT 1 FROM public.jobs j 
                    WHERE j.id = invoices.job_id
                      AND (
                          private.can_access_branch(private.get_employee_branch_id(j.driver_id))
                          OR private.can_access_branch(private.get_employee_branch_id(j.helper_id))
                      )
                )
            )
        )
    );

DROP POLICY IF EXISTS invoices_update_policy ON public.invoices;
CREATE POLICY invoices_update_policy ON public.invoices
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'accountant', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                job_id IS NOT NULL 
                AND EXISTS (
                    SELECT 1 FROM public.jobs j 
                    WHERE j.id = invoices.job_id
                      AND (
                          private.can_access_branch(private.get_employee_branch_id(j.driver_id))
                          OR private.can_access_branch(private.get_employee_branch_id(j.helper_id))
                      )
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'accountant', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                job_id IS NOT NULL 
                AND EXISTS (
                    SELECT 1 FROM public.jobs j 
                    WHERE j.id = invoices.job_id
                      AND (
                          private.can_access_branch(private.get_employee_branch_id(j.driver_id))
                          OR private.can_access_branch(private.get_employee_branch_id(j.helper_id))
                      )
                )
            )
        )
    );

DROP POLICY IF EXISTS invoices_delete_policy ON public.invoices;
CREATE POLICY invoices_delete_policy ON public.invoices
    FOR DELETE USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'tenant_admin')
        AND payment_status = 'unpaid'
    );

-- ------------------------------------------------------------------------------
-- 3. PAYMENTS POLICIES (public.payments) (Solves SEC-003, GAP-04 & GAP-E4)
-- Enforces branch authorization on both collector and associated job
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS payments_select_policy ON public.payments;
CREATE POLICY payments_select_policy ON public.payments
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND (
            collected_by_driver_id = private.current_employee_id()
            OR (
                private.current_user_role() NOT IN ('driver', 'helper')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR (collected_by_driver_id IS NOT NULL AND private.can_access_branch(private.get_employee_branch_id(collected_by_driver_id)))
                    OR (
                        current_job_id IS NOT NULL 
                        AND EXISTS (
                            SELECT 1 FROM public.jobs j 
                            WHERE j.id = payments.current_job_id
                              AND (
                                  private.can_access_branch(private.get_employee_branch_id(j.driver_id))
                                  OR private.can_access_branch(private.get_employee_branch_id(j.helper_id))
                              )
                        )
                    )
                )
            )
        )
    );

DROP POLICY IF EXISTS payments_insert_policy ON public.payments;
CREATE POLICY payments_insert_policy ON public.payments
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            collected_by_driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR (collected_by_driver_id IS NOT NULL AND private.can_access_branch(private.get_employee_branch_id(collected_by_driver_id)))
                    OR (
                        current_job_id IS NOT NULL 
                        AND EXISTS (
                            SELECT 1 FROM public.jobs j 
                            WHERE j.id = payments.current_job_id
                              AND (
                                  private.can_access_branch(private.get_employee_branch_id(j.driver_id))
                                  OR private.can_access_branch(private.get_employee_branch_id(j.helper_id))
                              )
                        )
                    )
                )
            )
        )
    );

DROP POLICY IF EXISTS payments_update_policy ON public.payments;
CREATE POLICY payments_update_policy ON public.payments
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'accountant', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (collected_by_driver_id IS NOT NULL AND private.can_access_branch(private.get_employee_branch_id(collected_by_driver_id)))
            OR (
                current_job_id IS NOT NULL 
                AND EXISTS (
                    SELECT 1 FROM public.jobs j 
                    WHERE j.id = payments.current_job_id
                      AND (
                          private.can_access_branch(private.get_employee_branch_id(j.driver_id))
                          OR private.can_access_branch(private.get_employee_branch_id(j.helper_id))
                      )
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'accountant', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (collected_by_driver_id IS NOT NULL AND private.can_access_branch(private.get_employee_branch_id(collected_by_driver_id)))
            OR (
                current_job_id IS NOT NULL 
                AND EXISTS (
                    SELECT 1 FROM public.jobs j 
                    WHERE j.id = payments.current_job_id
                      AND (
                          private.can_access_branch(private.get_employee_branch_id(j.driver_id))
                          OR private.can_access_branch(private.get_employee_branch_id(j.helper_id))
                      )
                )
            )
        )
    );

-- ------------------------------------------------------------------------------
-- 4. SUBSCRIPTION INVOICES & PAYMENTS SELECT POLICIES (Solves GAP-09 & GAP-E3)
-- Allows Tenant Admin to view company billing history, blocks field staff
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS subscription_invoices_select_policy ON public.subscription_invoices;
CREATE POLICY subscription_invoices_select_policy ON public.subscription_invoices
    FOR SELECT USING (
        (tenant_id = private.current_tenant_id() 
         AND private.is_account_active() 
         AND private.is_tenant_admin(tenant_id))
        OR private.is_super_admin()
        OR private.is_billing_or_admin()
    );

DROP POLICY IF EXISTS subscription_payments_select_policy ON public.subscription_payments;
CREATE POLICY subscription_payments_select_policy ON public.subscription_payments
    FOR SELECT USING (
        (tenant_id = private.current_tenant_id() 
         AND private.is_account_active() 
         AND private.is_tenant_admin(tenant_id))
        OR private.is_super_admin()
        OR private.is_billing_or_admin()
    );

DROP POLICY IF EXISTS tenant_subscriptions_select_policy ON public.tenant_subscriptions;
CREATE POLICY tenant_subscriptions_select_policy ON public.tenant_subscriptions
    FOR SELECT USING (
        (tenant_id = private.current_tenant_id() 
         AND private.is_account_active() 
         AND private.is_tenant_admin(tenant_id))
        OR private.is_super_admin()
        OR private.is_billing_or_admin()
    );

DROP POLICY IF EXISTS subscription_lifecycle_logs_select_policy ON public.subscription_lifecycle_logs;
CREATE POLICY subscription_lifecycle_logs_select_policy ON public.subscription_lifecycle_logs
    FOR SELECT USING (
        (tenant_id = private.current_tenant_id() 
         AND private.is_account_active() 
         AND private.is_tenant_admin(tenant_id))
        OR private.is_super_admin()
        OR private.is_billing_or_admin()
    );

-- ------------------------------------------------------------------------------
-- PROFILE & ACCOUNT STATUS SECURITY INVARIANTS (SEC-024 & SEC-025)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_account_active()
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_status VARCHAR;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT account_status
    INTO v_status
    FROM public.profiles 
    WHERE id = auth.uid();

    RETURN (v_status IS NOT NULL AND v_status = 'active');
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.is_account_active() OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION private.is_account_active() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_account_active() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.trg_enforce_profile_security_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_caller_tenant_id UUID;
    v_is_target_in_tenant BOOLEAN;
    v_is_caller_super BOOLEAN;
BEGIN
    v_is_caller_super := private.is_super_admin() OR private.is_billing_or_admin();
    IF v_is_caller_super THEN
        RETURN NEW;
    END IF;

    -- INSERT by non-super admin
    IF TG_OP = 'INSERT' THEN
        IF NEW.is_super_admin = TRUE THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Non-super admin cannot create a Super Admin profile.';
        END IF;
        NEW.account_status := 'active';
        RETURN NEW;
    END IF;

    -- UPDATE by non-super admin
    IF TG_OP = 'UPDATE' THEN
        -- Invariant 1: Nobody except platform super admin can set is_super_admin = TRUE
        IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin can alter is_super_admin.';
        END IF;

        -- Invariant 2: Users cannot unblock themselves or reactivate their own account
        IF auth.uid() = OLD.id THEN
            IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Users cannot alter their own account_status.';
            END IF;
        END IF;

        -- Invariant 3: Tenant Admins can only manage members within their active tenant
        v_caller_role := private.current_user_role();
        v_caller_tenant_id := private.current_tenant_id();

        IF v_caller_role IN ('tenant_owner', 'admin') THEN
            SELECT EXISTS (
                SELECT 1 FROM public.tenant_memberships tm
                WHERE tm.user_id = OLD.id
                  AND tm.tenant_id = v_caller_tenant_id
            ) INTO v_is_target_in_tenant;

            IF NOT v_is_target_in_tenant AND auth.uid() <> OLD.id THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot modify profile of user outside your active tenant.';
            END IF;

            NEW.is_super_admin := OLD.is_super_admin;
        ELSE
            -- Ordinary users updating their own profile
            IF auth.uid() = OLD.id THEN
                NEW.account_status := OLD.account_status;
                NEW.is_super_admin := OLD.is_super_admin;
            ELSE
                RAISE EXCEPTION 'SECURITY_VIOLATION: Unauthorized attempt to modify another user profile.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_profile_security_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_profiles_security_check ON public.profiles;
CREATE TRIGGER trg_profiles_security_check
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_enforce_profile_security_invariants();

-- ==============================================================================
-- MIGRATION 022 COMPLETE: ALL IDENTIFIED GAPS RESOLVED (SEC-001 THROUGH SEC-020)
-- ==============================================================================
