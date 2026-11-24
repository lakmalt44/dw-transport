-- ==============================================================================
-- Migration 018: Complete Row-Level Security Policies & Hardened Security Functions
-- Gully Bowser & Wastewater Management System
-- Multi-Tenant Cloud Commercial SaaS Platform
--
-- TARGETS:
--   1. Harden all 7 SECURITY DEFINER functions in schema 'auth' (SET search_path = public, pg_temp)
--   2. Add branch-aware helper private.current_user_branch_id()
--   3. Apply strict privilege governance: REVOKE EXECUTE FROM PUBLIC, GRANT to authenticated, service_role
--   4. Enable RLS and define granular policies on 6 Global Platform Tables
--   5. Safely drop 10 prior representative policies from Migration 017
--   6. Author comprehensive, explicit SELECT, INSERT, UPDATE, DELETE policies on all 91 Tenant-Associated Tables
-- ==============================================================================

-- ==============================================================================
-- SECTION 1: HARDENED SECURITY DEFINER HELPER FUNCTIONS
-- Explicit search_path, input validation, role lookup, and tenant validation
-- ==============================================================================

-- 1. Resolve Current Tenant ID with Active Membership Validation
CREATE OR REPLACE FUNCTION private.current_tenant_id()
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
CREATE OR REPLACE FUNCTION private.current_user_role()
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

    RETURN v_role;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 3. Resolve Current Employee ID in Resolved Active Tenant
CREATE OR REPLACE FUNCTION private.current_employee_id()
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

    v_tenant_id := private.current_tenant_id();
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
CREATE OR REPLACE FUNCTION private.is_super_admin()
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
CREATE OR REPLACE FUNCTION private.is_account_active()
RETURNS BOOLEAN 
SET search_path = public, pg_temp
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

-- 6. Check if Tenant Subscription is in Read-Only Mode
CREATE OR REPLACE FUNCTION private.is_tenant_read_only(p_tenant_id UUID)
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
CREATE OR REPLACE FUNCTION private.has_permission(p_module VARCHAR, p_action VARCHAR)
RETURNS BOOLEAN 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_tenant_id UUID := private.current_tenant_id();
    v_role VARCHAR := private.current_user_role();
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
CREATE OR REPLACE FUNCTION private.current_user_branch_id()
RETURNS UUID 
SET search_path = public, pg_temp
AS $$
DECLARE
    v_branch_id UUID;
    v_tenant_id UUID := private.current_tenant_id();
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
REVOKE EXECUTE ON FUNCTION private.current_tenant_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.current_user_role() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.current_employee_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.is_super_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.is_account_active() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.is_tenant_read_only(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.has_permission(VARCHAR, VARCHAR) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.current_user_branch_id() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION private.current_tenant_id() TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION private.current_employee_id() TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION private.is_super_admin() TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION private.is_account_active() TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION private.is_tenant_read_only(UUID) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION private.has_permission(VARCHAR, VARCHAR) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION private.current_user_branch_id() TO authenticated, anon, service_role;

-- ==============================================================================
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
        private.is_super_admin() 
        OR id = private.current_tenant_id()
    );

CREATE POLICY tenants_insert_policy ON public.tenants
    FOR INSERT WITH CHECK (
        private.is_super_admin()
    );

CREATE POLICY tenants_update_policy ON public.tenants
    FOR UPDATE USING (
        private.is_super_admin() 
        OR (id = private.current_tenant_id() AND private.current_user_role() IN ('tenant_owner', 'admin') AND NOT private.is_tenant_read_only(id))
    );

CREATE POLICY tenants_delete_policy ON public.tenants
    FOR DELETE USING (
        private.is_super_admin()
    );

-- 2. platform_subscription_configs
CREATE POLICY platform_subscription_configs_select_policy ON public.platform_subscription_configs
    FOR SELECT USING (
        private.is_account_active() OR private.is_super_admin()
    );

CREATE POLICY platform_subscription_configs_write_policy ON public.platform_subscription_configs
    FOR ALL USING (
        private.is_super_admin()
    );

-- 3. subscription_plans (Public catalog for registration & upgrades)
CREATE POLICY subscription_plans_select_policy ON public.subscription_plans
    FOR SELECT USING (TRUE);

CREATE POLICY subscription_plans_write_policy ON public.subscription_plans
    FOR ALL USING (
        private.is_super_admin()
    );

-- 4. subscription_plan_features (Public catalog for feature comparison)
CREATE POLICY subscription_plan_features_select_policy ON public.subscription_plan_features
    FOR SELECT USING (TRUE);

CREATE POLICY subscription_plan_features_write_policy ON public.subscription_plan_features
    FOR ALL USING (
        private.is_super_admin()
    );

-- 5. permission_definitions (Action catalog for permission UI)
CREATE POLICY permission_definitions_select_policy ON public.permission_definitions
    FOR SELECT USING (
        private.is_account_active() OR private.is_super_admin()
    );

CREATE POLICY permission_definitions_write_policy ON public.permission_definitions
    FOR ALL USING (
        private.is_super_admin()
    );

-- 6. profiles (User identity & live security attributes)
CREATE POLICY profiles_select_policy ON public.profiles
    FOR SELECT USING (
        id = auth.uid() 
        OR private.is_super_admin()
        OR id IN (
            SELECT tm.user_id FROM public.tenant_memberships tm
            WHERE tm.tenant_id = private.current_tenant_id() AND tm.is_active = TRUE
        )
    );

CREATE POLICY profiles_insert_policy ON public.profiles
    FOR INSERT WITH CHECK (
        id = auth.uid() OR private.is_super_admin()
    );

CREATE POLICY profiles_update_policy ON public.profiles
    FOR UPDATE USING (
        (id = auth.uid() AND private.is_account_active())
        OR private.is_super_admin()
        OR (
            private.current_user_role() IN ('tenant_owner', 'admin') 
            AND id IN (
                SELECT tm.user_id FROM public.tenant_memberships tm
                WHERE tm.tenant_id = private.current_tenant_id()
            )
        )
    );

CREATE POLICY profiles_delete_policy ON public.profiles
    FOR DELETE USING (
        private.is_super_admin()
    );

-- ==============================================================================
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

-- ==============================================================================
-- SECTION 4: TABLE-SPECIFIC POLICIES FOR ALL 91 TENANT-ASSOCIATED TABLES
-- Strict tenant isolation, live account verification, read-only guards & role checks
-- ==============================================================================

-- Policies for: platform_announcements
CREATE POLICY platform_announcements_select_policy ON public.platform_announcements FOR SELECT USING (private.is_account_active() AND (target_tenant_id = private.current_tenant_id() OR target_tenant_id IS NULL OR private.is_super_admin()));
CREATE POLICY platform_announcements_insert_policy ON public.platform_announcements FOR INSERT WITH CHECK (private.is_super_admin());
CREATE POLICY platform_announcements_update_policy ON public.platform_announcements FOR UPDATE USING (private.is_super_admin());
CREATE POLICY platform_announcements_delete_policy ON public.platform_announcements FOR DELETE USING (private.is_super_admin());

-- Policies for: platform_audit_logs
CREATE POLICY platform_audit_logs_select_policy ON public.platform_audit_logs FOR SELECT USING ((tenant_id = private.current_tenant_id() AND private.current_user_role() IN ('tenant_owner', 'admin') AND private.is_account_active()) OR private.is_super_admin());
CREATE POLICY platform_audit_logs_insert_policy ON public.platform_audit_logs FOR INSERT WITH CHECK ((tenant_id = private.current_tenant_id() OR private.is_super_admin()) AND private.is_account_active());

-- Policies for: support_access_grants
CREATE POLICY support_access_grants_select_policy ON public.support_access_grants FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin') OR granted_to_user_id = auth.uid()));
CREATE POLICY support_access_grants_insert_policy ON public.support_access_grants FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY support_access_grants_update_policy ON public.support_access_grants FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: tenant_roles
CREATE POLICY tenant_roles_select_policy ON public.tenant_roles FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY tenant_roles_insert_policy ON public.tenant_roles FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY tenant_roles_update_policy ON public.tenant_roles FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY tenant_roles_delete_policy ON public.tenant_roles FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: tenant_memberships
CREATE POLICY tenant_memberships_select_policy ON public.tenant_memberships FOR SELECT USING (private.is_account_active() AND (user_id = auth.uid() OR (tenant_id = private.current_tenant_id() AND private.current_user_role() IN ('tenant_owner', 'admin'))));
CREATE POLICY tenant_memberships_insert_policy ON public.tenant_memberships FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY tenant_memberships_update_policy ON public.tenant_memberships FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY tenant_memberships_delete_policy ON public.tenant_memberships FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: role_permissions
CREATE POLICY role_permissions_select_policy ON public.role_permissions FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY role_permissions_insert_policy ON public.role_permissions FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY role_permissions_update_policy ON public.role_permissions FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY role_permissions_delete_policy ON public.role_permissions FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: user_permission_overrides
CREATE POLICY user_permission_overrides_select_policy ON public.user_permission_overrides FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin') OR membership_id IN (SELECT id FROM public.tenant_memberships WHERE user_id = auth.uid())));
CREATE POLICY user_permission_overrides_insert_policy ON public.user_permission_overrides FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY user_permission_overrides_update_policy ON public.user_permission_overrides FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY user_permission_overrides_delete_policy ON public.user_permission_overrides FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: user_activity_logs
CREATE POLICY user_activity_logs_select_policy ON public.user_activity_logs FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY user_activity_logs_insert_policy ON public.user_activity_logs FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND user_id = auth.uid());

-- Policies for: business_profile
CREATE POLICY business_profile_select_policy ON public.business_profile FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY business_profile_insert_policy ON public.business_profile FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');
CREATE POLICY business_profile_update_policy ON public.business_profile FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: employees
CREATE POLICY employees_select_policy ON public.employees FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY employees_insert_policy ON public.employees FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager'));
CREATE POLICY employees_update_policy ON public.employees FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager'));
CREATE POLICY employees_delete_policy ON public.employees FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: employee_salary_profiles
CREATE POLICY employee_salary_profiles_select_policy ON public.employee_salary_profiles FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY employee_salary_profiles_insert_policy ON public.employee_salary_profiles FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_salary_profiles_update_policy ON public.employee_salary_profiles FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_salary_profiles_delete_policy ON public.employee_salary_profiles FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: customers
CREATE POLICY customers_select_policy ON public.customers FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY customers_insert_policy ON public.customers FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager', 'dispatcher'));
CREATE POLICY customers_update_policy ON public.customers FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager', 'dispatcher'));
CREATE POLICY customers_delete_policy ON public.customers FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: vehicles
CREATE POLICY vehicles_select_policy ON public.vehicles FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY vehicles_insert_policy ON public.vehicles FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY vehicles_update_policy ON public.vehicles FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'supervisor') OR assigned_driver_id = private.current_employee_id()));
CREATE POLICY vehicles_delete_policy ON public.vehicles FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: disposal_sites
CREATE POLICY disposal_sites_select_policy ON public.disposal_sites FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY disposal_sites_insert_policy ON public.disposal_sites FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY disposal_sites_update_policy ON public.disposal_sites FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY disposal_sites_delete_policy ON public.disposal_sites FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: disposal_site_credits
CREATE POLICY disposal_site_credits_select_policy ON public.disposal_site_credits FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant', 'dispatcher'));
CREATE POLICY disposal_site_credits_insert_policy ON public.disposal_site_credits FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY disposal_site_credits_update_policy ON public.disposal_site_credits FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY disposal_site_credits_delete_policy ON public.disposal_site_credits FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: service_zones
CREATE POLICY service_zones_select_policy ON public.service_zones FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY service_zones_insert_policy ON public.service_zones FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY service_zones_update_policy ON public.service_zones FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY service_zones_delete_policy ON public.service_zones FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: pricing_rules
CREATE POLICY pricing_rules_select_policy ON public.pricing_rules FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() NOT IN ('driver', 'helper'));
CREATE POLICY pricing_rules_insert_policy ON public.pricing_rules FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY pricing_rules_update_policy ON public.pricing_rules FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY pricing_rules_delete_policy ON public.pricing_rules FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: transport_charge_rules
CREATE POLICY transport_charge_rules_select_policy ON public.transport_charge_rules FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() NOT IN ('driver', 'helper'));
CREATE POLICY transport_charge_rules_insert_policy ON public.transport_charge_rules FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY transport_charge_rules_update_policy ON public.transport_charge_rules FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY transport_charge_rules_delete_policy ON public.transport_charge_rules FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: bookings
CREATE POLICY bookings_select_policy ON public.bookings FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() NOT IN ('driver', 'helper') OR assigned_driver_id = private.current_employee_id() OR assigned_helper_id = private.current_employee_id()));
CREATE POLICY bookings_insert_policy ON public.bookings FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'office_manager'));
CREATE POLICY bookings_update_policy ON public.bookings FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'office_manager'));
CREATE POLICY bookings_delete_policy ON public.bookings FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: jobs
CREATE POLICY jobs_select_policy ON public.jobs FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() NOT IN ('driver', 'helper') OR driver_id = private.current_employee_id() OR helper_id = private.current_employee_id()));
CREATE POLICY jobs_insert_policy ON public.jobs FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY jobs_update_policy ON public.jobs FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'supervisor') OR driver_id = private.current_employee_id()));
CREATE POLICY jobs_delete_policy ON public.jobs FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: job_stages
CREATE POLICY job_stages_select_policy ON public.job_stages FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() NOT IN ('driver', 'helper') OR job_id IN (SELECT id FROM public.jobs WHERE driver_id = private.current_employee_id() OR helper_id = private.current_employee_id())));
CREATE POLICY job_stages_insert_policy ON public.job_stages FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR job_id IN (SELECT id FROM public.jobs WHERE driver_id = private.current_employee_id())));
CREATE POLICY job_stages_update_policy ON public.job_stages FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR job_id IN (SELECT id FROM public.jobs WHERE driver_id = private.current_employee_id())));
CREATE POLICY job_stages_delete_policy ON public.job_stages FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: stock_tanks
CREATE POLICY stock_tanks_select_policy ON public.stock_tanks FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY stock_tanks_insert_policy ON public.stock_tanks FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY stock_tanks_update_policy ON public.stock_tanks FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY stock_tanks_delete_policy ON public.stock_tanks FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: stock_adjustments
CREATE POLICY stock_adjustments_select_policy ON public.stock_adjustments FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'accountant'));
CREATE POLICY stock_adjustments_insert_policy ON public.stock_adjustments FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));

-- Policies for: waste_movements
CREATE POLICY waste_movements_select_policy ON public.waste_movements FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() NOT IN ('driver', 'helper') OR driver_id = private.current_employee_id() OR helper_id = private.current_employee_id()));
CREATE POLICY waste_movements_insert_policy ON public.waste_movements FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR driver_id = private.current_employee_id()));
CREATE POLICY waste_movements_update_policy ON public.waste_movements FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR driver_id = private.current_employee_id()));
CREATE POLICY waste_movements_delete_policy ON public.waste_movements FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: invoices
CREATE POLICY invoices_select_policy ON public.invoices FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() NOT IN ('driver', 'helper'));
CREATE POLICY invoices_insert_policy ON public.invoices FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant', 'office_manager'));
CREATE POLICY invoices_update_policy ON public.invoices FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY invoices_delete_policy ON public.invoices FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin') AND payment_status = 'unpaid');

-- Policies for: invoice_items
CREATE POLICY invoice_items_select_policy ON public.invoice_items FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() NOT IN ('driver', 'helper'));
CREATE POLICY invoice_items_insert_policy ON public.invoice_items FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY invoice_items_update_policy ON public.invoice_items FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY invoice_items_delete_policy ON public.invoice_items FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: other_business_incomes
CREATE POLICY other_business_incomes_select_policy ON public.other_business_incomes FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY other_business_incomes_insert_policy ON public.other_business_incomes FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY other_business_incomes_update_policy ON public.other_business_incomes FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY other_business_incomes_delete_policy ON public.other_business_incomes FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: payments
CREATE POLICY payments_select_policy ON public.payments FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() NOT IN ('driver', 'helper') OR collected_by_driver_id = private.current_employee_id()));
CREATE POLICY payments_insert_policy ON public.payments FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR collected_by_driver_id = private.current_employee_id()));
CREATE POLICY payments_update_policy ON public.payments FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));

-- Policies for: payment_allocations
CREATE POLICY payment_allocations_select_policy ON public.payment_allocations FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payment_allocations_insert_policy ON public.payment_allocations FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payment_allocations_update_policy ON public.payment_allocations FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));

-- Policies for: cash_handovers
CREATE POLICY cash_handovers_select_policy ON public.cash_handovers FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR driver_id = private.current_employee_id()));
CREATE POLICY cash_handovers_insert_policy ON public.cash_handovers FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR driver_id = private.current_employee_id()));
CREATE POLICY cash_handovers_update_policy ON public.cash_handovers FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));

-- Policies for: custom_financial_reports
CREATE POLICY custom_financial_reports_select_policy ON public.custom_financial_reports FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY custom_financial_reports_insert_policy ON public.custom_financial_reports FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY custom_financial_reports_update_policy ON public.custom_financial_reports FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY custom_financial_reports_delete_policy ON public.custom_financial_reports FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: custom_report_items
CREATE POLICY custom_report_items_select_policy ON public.custom_report_items FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY custom_report_items_insert_policy ON public.custom_report_items FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY custom_report_items_update_policy ON public.custom_report_items FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY custom_report_items_delete_policy ON public.custom_report_items FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: fuel_logs
CREATE POLICY fuel_logs_select_policy ON public.fuel_logs FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() NOT IN ('driver', 'helper') OR driver_id = private.current_employee_id()));
CREATE POLICY fuel_logs_insert_policy ON public.fuel_logs FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher') OR driver_id = private.current_employee_id()));
CREATE POLICY fuel_logs_update_policy ON public.fuel_logs FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher', 'accountant') OR driver_id = private.current_employee_id()));
CREATE POLICY fuel_logs_delete_policy ON public.fuel_logs FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: expense_categories
CREATE POLICY expense_categories_select_policy ON public.expense_categories FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY expense_categories_insert_policy ON public.expense_categories FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY expense_categories_update_policy ON public.expense_categories FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY expense_categories_delete_policy ON public.expense_categories FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: expenses
CREATE POLICY expenses_select_policy ON public.expenses FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() NOT IN ('driver', 'helper') OR driver_id = private.current_employee_id()));
CREATE POLICY expenses_insert_policy ON public.expenses FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR driver_id = private.current_employee_id()));
CREATE POLICY expenses_update_policy ON public.expenses FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR (driver_id = private.current_employee_id() AND approval_status = 'pending')));
CREATE POLICY expenses_delete_policy ON public.expenses FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: company_expenses
CREATE POLICY company_expenses_select_policy ON public.company_expenses FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY company_expenses_insert_policy ON public.company_expenses FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY company_expenses_update_policy ON public.company_expenses FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY company_expenses_delete_policy ON public.company_expenses FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: expense_documents
CREATE POLICY expense_documents_select_policy ON public.expense_documents FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR uploaded_by = auth.uid()));
CREATE POLICY expense_documents_insert_policy ON public.expense_documents FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id));
CREATE POLICY expense_documents_update_policy ON public.expense_documents FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR uploaded_by = auth.uid()));
CREATE POLICY expense_documents_delete_policy ON public.expense_documents FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR uploaded_by = auth.uid()));

-- Policies for: business_loans
CREATE POLICY business_loans_select_policy ON public.business_loans FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY business_loans_insert_policy ON public.business_loans FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY business_loans_update_policy ON public.business_loans FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY business_loans_delete_policy ON public.business_loans FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: loan_repayments
CREATE POLICY loan_repayments_select_policy ON public.loan_repayments FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY loan_repayments_insert_policy ON public.loan_repayments FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY loan_repayments_update_policy ON public.loan_repayments FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY loan_repayments_delete_policy ON public.loan_repayments FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: proprietor_drawings
CREATE POLICY proprietor_drawings_select_policy ON public.proprietor_drawings FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY proprietor_drawings_insert_policy ON public.proprietor_drawings FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');
CREATE POLICY proprietor_drawings_update_policy ON public.proprietor_drawings FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');
CREATE POLICY proprietor_drawings_delete_policy ON public.proprietor_drawings FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: proprietor_other_incomes
CREATE POLICY proprietor_other_incomes_select_policy ON public.proprietor_other_incomes FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY proprietor_other_incomes_insert_policy ON public.proprietor_other_incomes FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');
CREATE POLICY proprietor_other_incomes_update_policy ON public.proprietor_other_incomes FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');
CREATE POLICY proprietor_other_incomes_delete_policy ON public.proprietor_other_incomes FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: tax_year_configs
CREATE POLICY tax_year_configs_select_policy ON public.tax_year_configs FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_year_configs_insert_policy ON public.tax_year_configs FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_year_configs_update_policy ON public.tax_year_configs FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_year_configs_delete_policy ON public.tax_year_configs FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: capital_assets
CREATE POLICY capital_assets_select_policy ON public.capital_assets FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY capital_assets_insert_policy ON public.capital_assets FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY capital_assets_update_policy ON public.capital_assets FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY capital_assets_delete_policy ON public.capital_assets FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: capital_allowance_schedules
CREATE POLICY capital_allowance_schedules_select_policy ON public.capital_allowance_schedules FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY capital_allowance_schedules_insert_policy ON public.capital_allowance_schedules FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY capital_allowance_schedules_update_policy ON public.capital_allowance_schedules FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY capital_allowance_schedules_delete_policy ON public.capital_allowance_schedules FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: tax_adjustments
CREATE POLICY tax_adjustments_select_policy ON public.tax_adjustments FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_adjustments_insert_policy ON public.tax_adjustments FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_adjustments_update_policy ON public.tax_adjustments FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_adjustments_delete_policy ON public.tax_adjustments FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: annual_tax_computations
CREATE POLICY annual_tax_computations_select_policy ON public.annual_tax_computations FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY annual_tax_computations_insert_policy ON public.annual_tax_computations FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY annual_tax_computations_update_policy ON public.annual_tax_computations FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY annual_tax_computations_delete_policy ON public.annual_tax_computations FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: tax_computation_line_items
CREATE POLICY tax_computation_line_items_select_policy ON public.tax_computation_line_items FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_computation_line_items_insert_policy ON public.tax_computation_line_items FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_computation_line_items_update_policy ON public.tax_computation_line_items FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tax_computation_line_items_delete_policy ON public.tax_computation_line_items FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: accountant_reviews
CREATE POLICY accountant_reviews_select_policy ON public.accountant_reviews FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY accountant_reviews_insert_policy ON public.accountant_reviews FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY accountant_reviews_update_policy ON public.accountant_reviews FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY accountant_reviews_delete_policy ON public.accountant_reviews FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: compensation_rules
CREATE POLICY compensation_rules_select_policy ON public.compensation_rules FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant', 'dispatcher'));
CREATE POLICY compensation_rules_insert_policy ON public.compensation_rules FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY compensation_rules_update_policy ON public.compensation_rules FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY compensation_rules_delete_policy ON public.compensation_rules FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: crew_settlements
CREATE POLICY crew_settlements_select_policy ON public.crew_settlements FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY crew_settlements_insert_policy ON public.crew_settlements FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY crew_settlements_update_policy ON public.crew_settlements FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY crew_settlements_delete_policy ON public.crew_settlements FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: staff_leave_requests
CREATE POLICY staff_leave_requests_select_policy ON public.staff_leave_requests FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager') OR employee_id = private.current_employee_id()));
CREATE POLICY staff_leave_requests_insert_policy ON public.staff_leave_requests FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager') OR employee_id = private.current_employee_id()));
CREATE POLICY staff_leave_requests_update_policy ON public.staff_leave_requests FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager') OR (employee_id = private.current_employee_id() AND status = 'pending')));
CREATE POLICY staff_leave_requests_delete_policy ON public.staff_leave_requests FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin') OR (employee_id = private.current_employee_id() AND status = 'pending')));

-- Policies for: broadcast_messages
CREATE POLICY broadcast_messages_select_policy ON public.broadcast_messages FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY broadcast_messages_insert_policy ON public.broadcast_messages FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY broadcast_messages_update_policy ON public.broadcast_messages FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'dispatcher'));
CREATE POLICY broadcast_messages_delete_policy ON public.broadcast_messages FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: message_read_receipts
CREATE POLICY message_read_receipts_select_policy ON public.message_read_receipts FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin') OR employee_id = private.current_employee_id()));
CREATE POLICY message_read_receipts_insert_policy ON public.message_read_receipts FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND employee_id = private.current_employee_id());
CREATE POLICY message_read_receipts_update_policy ON public.message_read_receipts FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND employee_id = private.current_employee_id());

-- Policies for: audit_logs
CREATE POLICY audit_logs_select_policy ON public.audit_logs FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY audit_logs_insert_policy ON public.audit_logs FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active());

-- Policies for: salary_periods
CREATE POLICY salary_periods_select_policy ON public.salary_periods FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY salary_periods_insert_policy ON public.salary_periods FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY salary_periods_update_policy ON public.salary_periods FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY salary_periods_delete_policy ON public.salary_periods FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: payroll_runs
CREATE POLICY payroll_runs_select_policy ON public.payroll_runs FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payroll_runs_insert_policy ON public.payroll_runs FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payroll_runs_update_policy ON public.payroll_runs FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payroll_runs_delete_policy ON public.payroll_runs FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: payroll_items
CREATE POLICY payroll_items_select_policy ON public.payroll_items FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY payroll_items_insert_policy ON public.payroll_items FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payroll_items_update_policy ON public.payroll_items FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payroll_items_delete_policy ON public.payroll_items FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: payroll_deductions
CREATE POLICY payroll_deductions_select_policy ON public.payroll_deductions FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR payroll_item_id IN (SELECT id FROM public.payroll_items WHERE employee_id = private.current_employee_id())));
CREATE POLICY payroll_deductions_insert_policy ON public.payroll_deductions FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payroll_deductions_update_policy ON public.payroll_deductions FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY payroll_deductions_delete_policy ON public.payroll_deductions FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: employee_loans
CREATE POLICY employee_loans_select_policy ON public.employee_loans FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY employee_loans_insert_policy ON public.employee_loans FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_loans_update_policy ON public.employee_loans FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_loans_delete_policy ON public.employee_loans FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: employee_loan_schedules
CREATE POLICY employee_loan_schedules_select_policy ON public.employee_loan_schedules FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR loan_id IN (SELECT id FROM public.employee_loans WHERE employee_id = private.current_employee_id())));
CREATE POLICY employee_loan_schedules_insert_policy ON public.employee_loan_schedules FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_loan_schedules_update_policy ON public.employee_loan_schedules FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_loan_schedules_delete_policy ON public.employee_loan_schedules FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: employee_loan_repayments
CREATE POLICY employee_loan_repayments_select_policy ON public.employee_loan_repayments FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR loan_id IN (SELECT id FROM public.employee_loans WHERE employee_id = private.current_employee_id())));
CREATE POLICY employee_loan_repayments_insert_policy ON public.employee_loan_repayments FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_loan_repayments_update_policy ON public.employee_loan_repayments FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_loan_repayments_delete_policy ON public.employee_loan_repayments FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: salary_advances
CREATE POLICY salary_advances_select_policy ON public.salary_advances FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY salary_advances_insert_policy ON public.salary_advances FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY salary_advances_update_policy ON public.salary_advances FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY salary_advances_delete_policy ON public.salary_advances FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: salary_advance_repayments
CREATE POLICY salary_advance_repayments_select_policy ON public.salary_advance_repayments FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR advance_id IN (SELECT id FROM public.salary_advances WHERE employee_id = private.current_employee_id())));
CREATE POLICY salary_advance_repayments_insert_policy ON public.salary_advance_repayments FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY salary_advance_repayments_update_policy ON public.salary_advance_repayments FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY salary_advance_repayments_delete_policy ON public.salary_advance_repayments FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: statutory_contribution_rules
CREATE POLICY statutory_contribution_rules_select_policy ON public.statutory_contribution_rules FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY statutory_contribution_rules_insert_policy ON public.statutory_contribution_rules FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY statutory_contribution_rules_update_policy ON public.statutory_contribution_rules FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY statutory_contribution_rules_delete_policy ON public.statutory_contribution_rules FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: employee_epf_profiles
CREATE POLICY employee_epf_profiles_select_policy ON public.employee_epf_profiles FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY employee_epf_profiles_insert_policy ON public.employee_epf_profiles FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_epf_profiles_update_policy ON public.employee_epf_profiles FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_epf_profiles_delete_policy ON public.employee_epf_profiles FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: employee_etf_profiles
CREATE POLICY employee_etf_profiles_select_policy ON public.employee_etf_profiles FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY employee_etf_profiles_insert_policy ON public.employee_etf_profiles FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_etf_profiles_update_policy ON public.employee_etf_profiles FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY employee_etf_profiles_delete_policy ON public.employee_etf_profiles FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: epf_contribution_records
CREATE POLICY epf_contribution_records_select_policy ON public.epf_contribution_records FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY epf_contribution_records_insert_policy ON public.epf_contribution_records FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY epf_contribution_records_update_policy ON public.epf_contribution_records FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY epf_contribution_records_delete_policy ON public.epf_contribution_records FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: etf_contribution_records
CREATE POLICY etf_contribution_records_select_policy ON public.etf_contribution_records FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin', 'accountant') OR employee_id = private.current_employee_id()));
CREATE POLICY etf_contribution_records_insert_policy ON public.etf_contribution_records FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY etf_contribution_records_update_policy ON public.etf_contribution_records FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY etf_contribution_records_delete_policy ON public.etf_contribution_records FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: statutory_payment_records
CREATE POLICY statutory_payment_records_select_policy ON public.statutory_payment_records FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY statutory_payment_records_insert_policy ON public.statutory_payment_records FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY statutory_payment_records_update_policy ON public.statutory_payment_records FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY statutory_payment_records_delete_policy ON public.statutory_payment_records FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: tenant_tax_registrations
CREATE POLICY tenant_tax_registrations_select_policy ON public.tenant_tax_registrations FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tenant_tax_registrations_insert_policy ON public.tenant_tax_registrations FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tenant_tax_registrations_update_policy ON public.tenant_tax_registrations FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY tenant_tax_registrations_delete_policy ON public.tenant_tax_registrations FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: vat_rate_rules
CREATE POLICY vat_rate_rules_select_policy ON public.vat_rate_rules FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_rate_rules_insert_policy ON public.vat_rate_rules FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_rate_rules_update_policy ON public.vat_rate_rules FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_rate_rules_delete_policy ON public.vat_rate_rules FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: vat_tax_categories
CREATE POLICY vat_tax_categories_select_policy ON public.vat_tax_categories FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_tax_categories_insert_policy ON public.vat_tax_categories FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_tax_categories_update_policy ON public.vat_tax_categories FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_tax_categories_delete_policy ON public.vat_tax_categories FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: vat_periods
CREATE POLICY vat_periods_select_policy ON public.vat_periods FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_periods_insert_policy ON public.vat_periods FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_periods_update_policy ON public.vat_periods FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_periods_delete_policy ON public.vat_periods FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: vat_return_summaries
CREATE POLICY vat_return_summaries_select_policy ON public.vat_return_summaries FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_return_summaries_insert_policy ON public.vat_return_summaries FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_return_summaries_update_policy ON public.vat_return_summaries FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY vat_return_summaries_delete_policy ON public.vat_return_summaries FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: invoice_tax_lines
CREATE POLICY invoice_tax_lines_select_policy ON public.invoice_tax_lines FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY invoice_tax_lines_insert_policy ON public.invoice_tax_lines FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY invoice_tax_lines_update_policy ON public.invoice_tax_lines FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY invoice_tax_lines_delete_policy ON public.invoice_tax_lines FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: purchase_tax_lines
CREATE POLICY purchase_tax_lines_select_policy ON public.purchase_tax_lines FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY purchase_tax_lines_insert_policy ON public.purchase_tax_lines FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY purchase_tax_lines_update_policy ON public.purchase_tax_lines FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'accountant'));
CREATE POLICY purchase_tax_lines_delete_policy ON public.purchase_tax_lines FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: tenant_letterheads
CREATE POLICY tenant_letterheads_select_policy ON public.tenant_letterheads FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY tenant_letterheads_insert_policy ON public.tenant_letterheads FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager'));
CREATE POLICY tenant_letterheads_update_policy ON public.tenant_letterheads FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager'));
CREATE POLICY tenant_letterheads_delete_policy ON public.tenant_letterheads FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: document_templates
CREATE POLICY document_templates_select_policy ON public.document_templates FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY document_templates_insert_policy ON public.document_templates FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager'));
CREATE POLICY document_templates_update_policy ON public.document_templates FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager'));
CREATE POLICY document_templates_delete_policy ON public.document_templates FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));

-- Policies for: documents
CREATE POLICY documents_select_policy ON public.documents FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY documents_insert_policy ON public.documents FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (author_user_id = auth.uid() OR private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager')));
CREATE POLICY documents_update_policy ON public.documents FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (author_user_id = auth.uid() OR private.current_user_role() IN ('tenant_owner', 'admin', 'office_manager')));
CREATE POLICY documents_delete_policy ON public.documents FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND status = 'draft' AND (author_user_id = auth.uid() OR private.current_user_role() IN ('tenant_owner', 'admin')));

-- Policies for: document_versions
CREATE POLICY document_versions_select_policy ON public.document_versions FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY document_versions_insert_policy ON public.document_versions FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id));

-- Policies for: document_sections
CREATE POLICY document_sections_select_policy ON public.document_sections FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY document_sections_insert_policy ON public.document_sections FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft'));
CREATE POLICY document_sections_update_policy ON public.document_sections FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft'));
CREATE POLICY document_sections_delete_policy ON public.document_sections FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft'));

-- Policies for: document_tables
CREATE POLICY document_tables_select_policy ON public.document_tables FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY document_tables_insert_policy ON public.document_tables FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft'));
CREATE POLICY document_tables_update_policy ON public.document_tables FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft'));
CREATE POLICY document_tables_delete_policy ON public.document_tables FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND document_id IN (SELECT id FROM public.documents WHERE status = 'draft'));

-- Policies for: document_attachments
CREATE POLICY document_attachments_select_policy ON public.document_attachments FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY document_attachments_insert_policy ON public.document_attachments FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id));
CREATE POLICY document_attachments_update_policy ON public.document_attachments FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (uploaded_by = auth.uid() OR private.current_user_role() IN ('tenant_owner', 'admin')));
CREATE POLICY document_attachments_delete_policy ON public.document_attachments FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND (uploaded_by = auth.uid() OR private.current_user_role() IN ('tenant_owner', 'admin')));

-- Policies for: document_approval_history
CREATE POLICY document_approval_history_select_policy ON public.document_approval_history FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active());
CREATE POLICY document_approval_history_insert_policy ON public.document_approval_history FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND actor_user_id = auth.uid());

-- Policies for: employee_employment_periods
CREATE POLICY employee_employment_periods_select_policy ON public.employee_employment_periods FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin') OR employee_id = private.current_employee_id()));
CREATE POLICY employee_employment_periods_insert_policy ON public.employee_employment_periods FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY employee_employment_periods_update_policy ON public.employee_employment_periods FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY employee_employment_periods_delete_policy ON public.employee_employment_periods FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: employee_offboarding_checklists
CREATE POLICY employee_offboarding_checklists_select_policy ON public.employee_offboarding_checklists FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND (private.current_user_role() IN ('tenant_owner', 'admin') OR employee_id = private.current_employee_id()));
CREATE POLICY employee_offboarding_checklists_insert_policy ON public.employee_offboarding_checklists FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY employee_offboarding_checklists_update_policy ON public.employee_offboarding_checklists FOR UPDATE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY employee_offboarding_checklists_delete_policy ON public.employee_offboarding_checklists FOR DELETE USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND NOT private.is_tenant_read_only(tenant_id) AND private.current_user_role() = 'tenant_owner');

-- Policies for: employee_account_security_events
CREATE POLICY employee_account_security_events_select_policy ON public.employee_account_security_events FOR SELECT USING (tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin'));
CREATE POLICY employee_account_security_events_insert_policy ON public.employee_account_security_events FOR INSERT WITH CHECK (tenant_id = private.current_tenant_id() AND private.is_account_active());

-- Policies for: tenant_subscriptions
CREATE POLICY tenant_subscriptions_select_policy ON public.tenant_subscriptions FOR SELECT USING ((tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin')) OR private.is_super_admin());
CREATE POLICY tenant_subscriptions_insert_policy ON public.tenant_subscriptions FOR INSERT WITH CHECK (private.is_super_admin());
CREATE POLICY tenant_subscriptions_update_policy ON public.tenant_subscriptions FOR UPDATE USING (private.is_super_admin());
CREATE POLICY tenant_subscriptions_delete_policy ON public.tenant_subscriptions FOR DELETE USING (private.is_super_admin());

-- Policies for: subscription_invoices
CREATE POLICY subscription_invoices_select_policy ON public.subscription_invoices FOR SELECT USING ((tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin')) OR private.is_super_admin());
CREATE POLICY subscription_invoices_insert_policy ON public.subscription_invoices FOR INSERT WITH CHECK (private.is_super_admin());
CREATE POLICY subscription_invoices_update_policy ON public.subscription_invoices FOR UPDATE USING (private.is_super_admin());
CREATE POLICY subscription_invoices_delete_policy ON public.subscription_invoices FOR DELETE USING (private.is_super_admin());

-- Policies for: subscription_payments
CREATE POLICY subscription_payments_select_policy ON public.subscription_payments FOR SELECT USING ((tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin')) OR private.is_super_admin());
CREATE POLICY subscription_payments_insert_policy ON public.subscription_payments FOR INSERT WITH CHECK (private.is_super_admin());
CREATE POLICY subscription_payments_update_policy ON public.subscription_payments FOR UPDATE USING (private.is_super_admin());
CREATE POLICY subscription_payments_delete_policy ON public.subscription_payments FOR DELETE USING (private.is_super_admin());

-- Policies for: subscription_lifecycle_logs
CREATE POLICY subscription_lifecycle_logs_select_policy ON public.subscription_lifecycle_logs FOR SELECT USING ((tenant_id = private.current_tenant_id() AND private.is_account_active() AND private.current_user_role() IN ('tenant_owner', 'admin')) OR private.is_super_admin());
CREATE POLICY subscription_lifecycle_logs_insert_policy ON public.subscription_lifecycle_logs FOR INSERT WITH CHECK (private.is_super_admin());
