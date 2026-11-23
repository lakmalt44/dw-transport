// Generator for Migration 018: Complete RLS Policies & Hardened Security Functions
// Gully Bowser & Wastewater Management System

const fs = require('fs');
const path = require('path');

const targetMigrationPath = path.join(process.cwd(), 'supabase', 'migrations', '20261123000018_complete_rls_and_harden_security.sql');

const sqlParts = [];

// Header
sqlParts.push(`-- ==============================================================================
-- Migration 018: Complete Row-Level Security Policies & Hardened Security Functions
-- Gully Bowser & Wastewater Management System
-- Multi-Tenant Cloud Commercial SaaS Platform
--
-- TARGETS:
--   1. Harden all 7 SECURITY DEFINER functions in schema 'auth' (SET search_path = public, pg_temp)
--   2. Add branch-aware helper auth.current_user_branch_id()
--   3. Apply strict privilege governance: REVOKE EXECUTE FROM PUBLIC, GRANT to authenticated, service_role
--   4. Enable RLS and define granular policies on 6 Global Platform Tables
--   5. Safely drop 10 prior representative policies from Migration 017
--   6. Author comprehensive, explicit SELECT, INSERT, UPDATE, DELETE policies on all 91 Tenant-Associated Tables
-- ==============================================================================
`);

// 1. HARDEN SECURITY DEFINER FUNCTIONS
sqlParts.push(`-- ==============================================================================
-- SECTION 1: HARDENED SECURITY DEFINER HELPER FUNCTIONS
-- Explicit search_path, input validation, role lookup, and tenant validation
-- ==============================================================================

-- 1. Resolve Current Tenant ID with Active Membership Validation
CREATE OR REPLACE FUNCTION auth.current_tenant_id()
RETURNS UUID 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_claimed_tenant_id UUID;
    v_validated_tenant_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    -- Extract tenant_id claim from JWT if provided by client context
    BEGIN
        v_claimed_tenant_id := NULLIF(current_setting('request.jwt.claims', true)::jsonb->>'tenant_id', '')::UUID;
    EXCEPTION WHEN OTHERS THEN
        v_claimed_tenant_id := NULL;
    END;

    -- Validate that auth.uid() actually possesses an active membership in the claimed tenant
    IF v_claimed_tenant_id IS NOT NULL THEN
        SELECT tenant_id INTO v_validated_tenant_id
        FROM public.tenant_memberships
        WHERE user_id = auth.uid()
          AND tenant_id = v_claimed_tenant_id
          AND is_active = TRUE
        LIMIT 1;

        IF v_validated_tenant_id IS NOT NULL THEN
            RETURN v_validated_tenant_id;
        END IF;
    END IF;

    -- Fallback: resolve primary active tenant membership from database
    SELECT tenant_id INTO v_validated_tenant_id
    FROM public.tenant_memberships
    WHERE user_id = auth.uid()
      AND is_active = TRUE
    ORDER BY created_at ASC
    LIMIT 1;

    RETURN v_validated_tenant_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 2. Resolve Current User Role in Resolved Active Tenant
CREATE OR REPLACE FUNCTION auth.current_user_role()
RETURNS VARCHAR 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_role VARCHAR;
    v_tenant_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    v_tenant_id := auth.current_tenant_id();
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

    RETURN v_role;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 3. Resolve Current Employee ID in Resolved Active Tenant
CREATE OR REPLACE FUNCTION auth.current_employee_id()
RETURNS UUID 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_emp_id UUID;
    v_tenant_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    v_tenant_id := auth.current_tenant_id();
    IF v_tenant_id IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT id INTO v_emp_id
    FROM public.employees 
    WHERE user_id = auth.uid() 
      AND tenant_id = v_tenant_id
    LIMIT 1;

    RETURN v_emp_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 4. Check if Current User is Platform Super Admin
CREATE OR REPLACE FUNCTION auth.is_super_admin()
RETURNS BOOLEAN 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_is_super BOOLEAN;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT COALESCE(is_super_admin, FALSE) INTO v_is_super
    FROM public.profiles 
    WHERE id = auth.uid();

    RETURN COALESCE(v_is_super, FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 5. Live Account Status Verification (Defeats Stale Unexpired JWTs)
CREATE OR REPLACE FUNCTION auth.is_account_active()
RETURNS BOOLEAN 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_status VARCHAR;
    v_blocked BOOLEAN;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT account_status, COALESCE(is_blocked, FALSE)
    INTO v_status, v_blocked
    FROM public.profiles 
    WHERE id = auth.uid();

    RETURN (v_status IS NOT NULL AND v_status = 'active' AND v_blocked = FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 6. Check if Tenant Subscription is in Read-Only Mode
CREATE OR REPLACE FUNCTION auth.is_tenant_read_only(p_tenant_id UUID)
RETURNS BOOLEAN 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_status VARCHAR;
    v_read_only BOOLEAN;
BEGIN
    IF p_tenant_id IS NULL THEN
        RETURN TRUE; -- Fail closed
    END IF;

    SELECT subscription_status, read_only_mode 
    INTO v_status, v_read_only
    FROM public.tenants 
    WHERE id = p_tenant_id;

    IF v_status IS NULL THEN
        RETURN TRUE; -- Non-existent tenant locked by default
    END IF;

    IF v_status IN ('read_only', 'suspended', 'cancelled') OR v_read_only = TRUE THEN
        RETURN TRUE;
    END IF;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 7. Granular Role & User Permission Check
CREATE OR REPLACE FUNCTION auth.has_permission(p_module VARCHAR, p_action VARCHAR)
RETURNS BOOLEAN 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_tenant_id UUID := auth.current_tenant_id();
    v_role VARCHAR := auth.current_user_role();
    v_override BOOLEAN;
    v_has_perm BOOLEAN;
BEGIN
    IF v_user_id IS NULL OR v_tenant_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Tenant owners have blanket bypass within their active tenant
    IF v_role = 'tenant_owner' THEN
        RETURN TRUE;
    END IF;

    -- Check explicit user override
    SELECT upo.is_granted INTO v_override
    FROM public.user_permission_overrides upo
    JOIN public.tenant_memberships tm ON upo.membership_id = tm.id
    JOIN public.permission_definitions pd ON upo.permission_id = pd.id
    WHERE tm.user_id = v_user_id 
      AND tm.tenant_id = v_tenant_id
      AND tm.is_active = TRUE
      AND pd.module = p_module 
      AND pd.action = p_action
    LIMIT 1;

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
          AND tm.is_active = TRUE
          AND pd.module = p_module
          AND pd.action = p_action
    ) INTO v_has_perm;

    RETURN COALESCE(v_has_perm, FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 8. Helper: Resolve Current User Branch ID
CREATE OR REPLACE FUNCTION auth.current_user_branch_id()
RETURNS UUID 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_branch_id UUID;
    v_tenant_id UUID := auth.current_tenant_id();
BEGIN
    IF auth.uid() IS NULL OR v_tenant_id IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT branch_id INTO v_branch_id
    FROM public.tenant_memberships
    WHERE user_id = auth.uid()
      AND tenant_id = v_tenant_id
      AND is_active = TRUE
    LIMIT 1;

    RETURN v_branch_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Privilege Governance on Security Functions
REVOKE EXECUTE ON FUNCTION auth.current_tenant_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.current_user_role() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.current_employee_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_super_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_account_active() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_tenant_read_only(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.has_permission(VARCHAR, VARCHAR) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.current_user_branch_id() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION auth.current_tenant_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.current_employee_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_super_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_account_active() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_tenant_read_only(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.has_permission(VARCHAR, VARCHAR) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.current_user_branch_id() TO authenticated, service_role;
`);

// 2. GLOBAL PLATFORM TABLE SECURITY
sqlParts.push(`-- ==============================================================================
-- SECTION 2: GLOBAL PLATFORM TABLE ROW-LEVEL SECURITY (6 TABLES)
-- ==============================================================================

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_subscription_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plan_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permission_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 1. tenants
CREATE POLICY tenants_select_policy ON public.tenants
    FOR SELECT USING (
        auth.is_super_admin() 
        OR id = auth.current_tenant_id()
    );

CREATE POLICY tenants_insert_policy ON public.tenants
    FOR INSERT WITH CHECK (
        auth.is_super_admin()
    );

CREATE POLICY tenants_update_policy ON public.tenants
    FOR UPDATE USING (
        auth.is_super_admin() 
        OR (id = auth.current_tenant_id() AND auth.current_user_role() IN ('tenant_owner', 'admin') AND NOT auth.is_tenant_read_only(id))
    );

CREATE POLICY tenants_delete_policy ON public.tenants
    FOR DELETE USING (
        auth.is_super_admin()
    );

-- 2. platform_subscription_configs
CREATE POLICY platform_subscription_configs_select_policy ON public.platform_subscription_configs
    FOR SELECT USING (
        auth.is_account_active() OR auth.is_super_admin()
    );

CREATE POLICY platform_subscription_configs_write_policy ON public.platform_subscription_configs
    FOR ALL USING (
        auth.is_super_admin()
    );

-- 3. subscription_plans (Public catalog for registration & upgrades)
CREATE POLICY subscription_plans_select_policy ON public.subscription_plans
    FOR SELECT USING (TRUE);

CREATE POLICY subscription_plans_write_policy ON public.subscription_plans
    FOR ALL USING (
        auth.is_super_admin()
    );

-- 4. subscription_plan_features (Public catalog for feature comparison)
CREATE POLICY subscription_plan_features_select_policy ON public.subscription_plan_features
    FOR SELECT USING (TRUE);

CREATE POLICY subscription_plan_features_write_policy ON public.subscription_plan_features
    FOR ALL USING (
        auth.is_super_admin()
    );

-- 5. permission_definitions (Action catalog for permission UI)
CREATE POLICY permission_definitions_select_policy ON public.permission_definitions
    FOR SELECT USING (
        auth.is_account_active() OR auth.is_super_admin()
    );

CREATE POLICY permission_definitions_write_policy ON public.permission_definitions
    FOR ALL USING (
        auth.is_super_admin()
    );

-- 6. profiles (User identity & live security attributes)
CREATE POLICY profiles_select_policy ON public.profiles
    FOR SELECT USING (
        id = auth.uid() 
        OR auth.is_super_admin()
        OR id IN (
            SELECT tm.user_id FROM public.tenant_memberships tm
            WHERE tm.tenant_id = auth.current_tenant_id() AND tm.is_active = TRUE
        )
    );

CREATE POLICY profiles_insert_policy ON public.profiles
    FOR INSERT WITH CHECK (
        id = auth.uid() OR auth.is_super_admin()
    );

CREATE POLICY profiles_update_policy ON public.profiles
    FOR UPDATE USING (
        (id = auth.uid() AND auth.is_account_active())
        OR auth.is_super_admin()
        OR (
            auth.current_user_role() IN ('tenant_owner', 'admin') 
            AND id IN (
                SELECT tm.user_id FROM public.tenant_memberships tm
                WHERE tm.tenant_id = auth.current_tenant_id()
            )
        )
    );

CREATE POLICY profiles_delete_policy ON public.profiles
    FOR DELETE USING (
        auth.is_super_admin()
    );
`);

// 3. DROP PRIOR 10 REPRESENTATIVE POLICIES
sqlParts.push(`-- ==============================================================================
-- SECTION 3: DROP PRIOR 10 REPRESENTATIVE POLICIES FROM MIGRATION 017
-- Eliminates conflicting permissive OR-combinations
-- ==============================================================================

DROP POLICY IF EXISTS tenant_isolation_select_customers ON public.customers;
DROP POLICY IF EXISTS tenant_isolation_write_customers ON public.customers;
DROP POLICY IF EXISTS invoices_select_policy ON public.invoices;
DROP POLICY IF EXISTS invoices_write_policy ON public.invoices;
DROP POLICY IF EXISTS payments_select_policy ON public.payments;
DROP POLICY IF EXISTS payments_insert_policy ON public.payments;
DROP POLICY IF EXISTS payroll_items_select_policy ON public.payroll_items;
DROP POLICY IF EXISTS employee_loans_select_policy ON public.employee_loans;
DROP POLICY IF EXISTS jobs_select_policy ON public.jobs;
DROP POLICY IF EXISTS jobs_update_policy ON public.jobs;
`);

// 4. POLICIES FOR ALL 91 TENANT TABLES
sqlParts.push(`-- ==============================================================================
-- SECTION 4: TABLE-SPECIFIC POLICIES FOR ALL 91 TENANT-ASSOCIATED TABLES
-- Strict tenant isolation, live account verification, read-only guards & role checks
-- ==============================================================================
`);

// Let's create an authoring registry of all 91 tenant tables with custom policies
const tenantPolicies = [];

function addPolicy(tableName, selectPred, insertPred, updatePred, deletePred) {
    tenantPolicies.push({
        tableName,
        selectPred,
        insertPred,
        updatePred,
        deletePred
    });
}

// Module 1: Multi-Tenant Platform Core
addPolicy(
    'platform_announcements',
    `auth.is_account_active() AND (target_tenant_id = auth.current_tenant_id() OR target_tenant_id IS NULL OR auth.is_super_admin())`,
    `auth.is_super_admin()`,
    `auth.is_super_admin()`,
    `auth.is_super_admin()`
);
addPolicy(
    'platform_audit_logs',
    `(tenant_id = auth.current_tenant_id() AND auth.current_user_role() IN ('tenant_owner', 'admin') AND auth.is_account_active()) OR auth.is_super_admin()`,
    `(tenant_id = auth.current_tenant_id() OR auth.is_super_admin()) AND auth.is_account_active()`,
    null,
    null
);
addPolicy(
    'support_access_grants',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin') OR granted_to_user_id = auth.uid())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    null
);

// Module 2: Security & Dynamic Permissions
addPolicy(
    'tenant_roles',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);
addPolicy(
    'tenant_memberships',
    `auth.is_account_active() AND (user_id = auth.uid() OR (tenant_id = auth.current_tenant_id() AND auth.current_user_role() IN ('tenant_owner', 'admin')))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);
addPolicy(
    'role_permissions',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'user_permission_overrides',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin') OR membership_id IN (SELECT id FROM public.tenant_memberships WHERE user_id = auth.uid()))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'user_activity_logs',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND user_id = auth.uid()`,
    null,
    null
);

// Module 3: Organization Profile & Employees
addPolicy(
    'business_profile',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    null
);
addPolicy(
    'employees',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);
addPolicy(
    'employee_salary_profiles',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 4: Customer Management
addPolicy(
    'customers',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 5: Fleet & Vehicles
addPolicy(
    'vehicles',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'supervisor') OR assigned_driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'disposal_sites',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'disposal_site_credits',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 6: Pricing & Zones
addPolicy(
    'service_zones',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'pricing_rules',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() NOT IN ('driver', 'helper')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'transport_charge_rules',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() NOT IN ('driver', 'helper')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 7: Bookings & Jobs
addPolicy(
    'bookings',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() NOT IN ('driver', 'helper') OR assigned_driver_id = auth.current_employee_id() OR assigned_helper_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'jobs',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() NOT IN ('driver', 'helper') OR driver_id = auth.current_employee_id() OR helper_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'supervisor') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'job_stages',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() NOT IN ('driver', 'helper') OR job_id IN (SELECT id FROM public.jobs WHERE driver_id = auth.current_employee_id() OR helper_id = auth.current_employee_id()))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR job_id IN (SELECT id FROM public.jobs WHERE driver_id = auth.current_employee_id()))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR job_id IN (SELECT id FROM public.jobs WHERE driver_id = auth.current_employee_id()))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 8: Waste Movements & Tanks
addPolicy(
    'stock_tanks',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'stock_adjustments',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    null,
    null
);
addPolicy(
    'waste_movements',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() NOT IN ('driver', 'helper') OR driver_id = auth.current_employee_id() OR helper_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 9: Invoicing & Billing (Driver Blindness!)
addPolicy(
    'invoices',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() NOT IN ('driver', 'helper')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin') AND payment_status = 'unpaid'`
);
addPolicy(
    'invoice_items',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() NOT IN ('driver', 'helper')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 10: Payments & Financial Reconciliation (Driver Blindness!)
addPolicy(
    'other_business_incomes',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'payments',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() NOT IN ('driver', 'helper') OR collected_by_driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR collected_by_driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    null
);
addPolicy(
    'payment_allocations',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    null
);
addPolicy(
    'cash_handovers',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    null
);
addPolicy(
    'custom_financial_reports',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'custom_report_items',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 11: Fuel & Expense Management
addPolicy(
    'fuel_logs',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() NOT IN ('driver', 'helper') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'accountant') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'expense_categories',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'expenses',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() NOT IN ('driver', 'helper') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR driver_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR (driver_id = auth.current_employee_id() AND approval_status = 'pending'))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'company_expenses',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'expense_documents',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR uploaded_by = auth.uid())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id)`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR uploaded_by = auth.uid())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR uploaded_by = auth.uid())`
);

// Module 12: Business Loans & Proprietor Drawings (Executive Access)
addPolicy(
    'business_loans',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);
addPolicy(
    'loan_repayments',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);
addPolicy(
    'proprietor_drawings',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);
addPolicy(
    'proprietor_other_incomes',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);

// Module 13: Corporate Tax & Depreciation
const taxTables = [
    'tax_year_configs',
    'capital_assets',
    'capital_allowance_schedules',
    'tax_adjustments',
    'annual_tax_computations',
    'tax_computation_line_items',
    'accountant_reviews'
];
taxTables.forEach(t => {
    addPolicy(
        t,
        `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
        `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
        `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
        `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
    );
});

// Module 14: Crew Compensation & Operational Audit
addPolicy(
    'compensation_rules',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'crew_settlements',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'staff_leave_requests',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager') OR (employee_id = auth.current_employee_id() AND status = 'pending'))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin') OR (employee_id = auth.current_employee_id() AND status = 'pending'))`
);
addPolicy(
    'broadcast_messages',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'message_read_receipts',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND employee_id = auth.current_employee_id()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND employee_id = auth.current_employee_id()`,
    null
);
addPolicy(
    'audit_logs',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    null,
    null
);

// Module 15: Payroll, Advances & Employee Loans (Self-Service)
addPolicy(
    'salary_periods',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'payroll_runs',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'payroll_items',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'payroll_deductions',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR payroll_item_id IN (SELECT id FROM public.payroll_items WHERE employee_id = auth.current_employee_id()))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'employee_loans',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'employee_loan_schedules',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR loan_id IN (SELECT id FROM public.employee_loans WHERE employee_id = auth.current_employee_id()))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'employee_loan_repayments',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR loan_id IN (SELECT id FROM public.employee_loans WHERE employee_id = auth.current_employee_id()))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'salary_advances',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'salary_advance_repayments',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR advance_id IN (SELECT id FROM public.salary_advances WHERE employee_id = auth.current_employee_id()))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 16: Statutory Compliance EPF/ETF
addPolicy(
    'statutory_contribution_rules',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'employee_epf_profiles',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'employee_etf_profiles',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'epf_contribution_records',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'etf_contribution_records',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'statutory_payment_records',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 17: VAT Compliance & Reporting
const vatTables = [
    'tenant_tax_registrations',
    'vat_rate_rules',
    'vat_tax_categories',
    'vat_periods',
    'vat_return_summaries'
];
vatTables.forEach(t => {
    addPolicy(
        t,
        `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
        `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
        `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
        `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
    );
});
addPolicy(
    'invoice_tax_lines',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'purchase_tax_lines',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'accountant')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);

// Module 18: Business Documents & Letters
addPolicy(
    'tenant_letterheads',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'document_templates',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`
);
addPolicy(
    'documents',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (author_user_id = auth.uid() OR auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager'))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (author_user_id = auth.uid() OR auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager'))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND status = 'draft' AND (author_user_id = auth.uid() OR auth.current_user_role() IN ('tenant_owner', 'admin'))`
);
addPolicy(
    'document_versions',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id)`,
    null,
    null
);
addPolicy(
    'document_sections',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft')`
);
addPolicy(
    'document_tables',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft')`
);
addPolicy(
    'document_attachments',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id)`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (uploaded_by = auth.uid() OR auth.current_user_role() IN ('tenant_owner', 'admin'))`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND (uploaded_by = auth.uid() OR auth.current_user_role() IN ('tenant_owner', 'admin'))`
);
addPolicy(
    'document_approval_history',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND actor_user_id = auth.uid()`,
    null,
    null
);

// Module 19: Employee Lifecycle & Account Security
addPolicy(
    'employee_employment_periods',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);
addPolicy(
    'employee_offboarding_checklists',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (auth.current_user_role() IN ('tenant_owner', 'admin') OR employee_id = auth.current_employee_id())`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id) AND auth.current_user_role() = 'tenant_owner'`
);
addPolicy(
    'employee_account_security_events',
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')`,
    `tenant_id = auth.current_tenant_id() AND auth.is_account_active()`,
    null,
    null
);

// Module 20: Subscription Lifecycle
addPolicy(
    'tenant_subscriptions',
    `(tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')) OR auth.is_super_admin()`,
    `auth.is_super_admin()`,
    `auth.is_super_admin()`,
    `auth.is_super_admin()`
);
addPolicy(
    'subscription_invoices',
    `(tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')) OR auth.is_super_admin()`,
    `auth.is_super_admin()`,
    `auth.is_super_admin()`,
    `auth.is_super_admin()`
);
addPolicy(
    'subscription_payments',
    `(tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')) OR auth.is_super_admin()`,
    `auth.is_super_admin()`,
    `auth.is_super_admin()`,
    `auth.is_super_admin()`
);
addPolicy(
    'subscription_lifecycle_logs',
    `(tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() IN ('tenant_owner', 'admin')) OR auth.is_super_admin()`,
    `auth.is_super_admin()`,
    null,
    null
);

console.log('Total tenant policy table configurations:', tenantPolicies.length);

// Generate SQL for each tenant table
tenantPolicies.forEach(tp => {
    sqlParts.push(`-- Policies for: ${tp.tableName}`);
    if (tp.selectPred) {
        sqlParts.push(`CREATE POLICY ${tp.tableName}_select_policy ON public.${tp.tableName} FOR SELECT USING (${tp.selectPred});`);
    }
    if (tp.insertPred) {
        sqlParts.push(`CREATE POLICY ${tp.tableName}_insert_policy ON public.${tp.tableName} FOR INSERT WITH CHECK (${tp.insertPred});`);
    }
    if (tp.updatePred) {
        sqlParts.push(`CREATE POLICY ${tp.tableName}_update_policy ON public.${tp.tableName} FOR UPDATE USING (${tp.updatePred});`);
    }
    if (tp.deletePred) {
        sqlParts.push(`CREATE POLICY ${tp.tableName}_delete_policy ON public.${tp.tableName} FOR DELETE USING (${tp.deletePred});`);
    }
    sqlParts.push('');
});

const finalSQL = sqlParts.join('\n');
fs.writeFileSync(targetMigrationPath, finalSQL, 'utf8');
console.log('Successfully written migration 018 to:', targetMigrationPath);
console.log('File size in bytes:', Buffer.byteLength(finalSQL, 'utf8'));
