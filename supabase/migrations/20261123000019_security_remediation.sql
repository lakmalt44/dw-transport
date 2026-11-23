-- ==============================================================================
-- Migration 019: Security Remediation & Authorization Hardening
-- Gully Bowser & Wastewater Management System
-- Commercial Cloud Multi-Tenant SaaS Platform
--
-- TARGET REMEDIATIONS:
--   1. Schema Privilege Hardening: REVOKE CREATE ON SCHEMA public FROM PUBLIC
--   2. Function Hardening: SET search_path = pg_catalog, pg_temp on all auth helper functions
--   3. SEC-01 Remediation: Prevent Profile Privilege Escalation (Trigger + Column Privileges + RLS WITH CHECK)
--   4. SEC-02 Remediation: Prevent Tenant Subscription Tampering (Trigger + Column Privileges + RLS WITH CHECK)
--   5. SEC-03 Remediation: Decouple tenant_memberships_select_policy to eliminate recursive RLS
--   6. SEC-04 Remediation: Function ownership explicitly set to postgres + least privilege grants
--   7. SEC-05 Remediation: Branch-level access control & auth.can_access_branch helper
--   8. Driver & Helper Privacy: Restrict drivers from full customer directory & other employees' personal files
-- ==============================================================================

-- ==============================================================================
-- SECTION 1: SCHEMA PRIVILEGE HARDENING & LEAST PRIVILEGE GOVERNANCE
-- ==============================================================================

-- Revoke general object creation in public schema from untrusted roles (CVE-2018-1058 defense)
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- ==============================================================================
-- SECTION 2: HARDEN ALL SECURITY DEFINER HELPER FUNCTIONS (pg_catalog, pg_temp)
-- ==============================================================================

-- 1. Resolve Current Tenant ID with Active Membership Validation
CREATE OR REPLACE FUNCTION auth.current_tenant_id()
RETURNS UUID 
SET search_path = pg_catalog, pg_temp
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
        v_claimed_tenant_id := pg_catalog.nullif(pg_catalog.current_setting('request.jwt.claims', true)::jsonb->>'tenant_id', '')::UUID;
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

ALTER FUNCTION auth.current_tenant_id() OWNER TO postgres;

-- 2. Resolve Current User Role in Resolved Active Tenant
CREATE OR REPLACE FUNCTION auth.current_user_role()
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

ALTER FUNCTION auth.current_user_role() OWNER TO postgres;

-- 3. Resolve Current Employee ID in Resolved Active Tenant
CREATE OR REPLACE FUNCTION auth.current_employee_id()
RETURNS UUID 
SET search_path = pg_catalog, pg_temp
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

ALTER FUNCTION auth.current_employee_id() OWNER TO postgres;

-- 4. Check if Current User is Platform Super Admin
CREATE OR REPLACE FUNCTION auth.is_super_admin()
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_is_super BOOLEAN;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT pg_catalog.coalesce(is_super_admin, FALSE) INTO v_is_super
    FROM public.profiles 
    WHERE id = auth.uid();

    RETURN pg_catalog.coalesce(v_is_super, FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION auth.is_super_admin() OWNER TO postgres;

-- 5. Live Account Status Verification
CREATE OR REPLACE FUNCTION auth.is_account_active()
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_status VARCHAR;
    v_blocked BOOLEAN;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT account_status, pg_catalog.coalesce(is_blocked, FALSE)
    INTO v_status, v_blocked
    FROM public.profiles 
    WHERE id = auth.uid();

    RETURN (v_status IS NOT NULL AND v_status = 'active' AND v_blocked = FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION auth.is_account_active() OWNER TO postgres;

-- 6. Check if Tenant Subscription is in Read-Only Mode
CREATE OR REPLACE FUNCTION auth.is_tenant_read_only(p_tenant_id UUID)
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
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

ALTER FUNCTION auth.is_tenant_read_only(UUID) OWNER TO postgres;

-- 7. Granular Role & User Permission Check
CREATE OR REPLACE FUNCTION auth.has_permission(p_module VARCHAR, p_action VARCHAR)
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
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

    RETURN pg_catalog.coalesce(v_has_perm, FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION auth.has_permission(VARCHAR, VARCHAR) OWNER TO postgres;

-- 8. Helper: Resolve Current User Branch ID
CREATE OR REPLACE FUNCTION auth.current_user_branch_id()
RETURNS UUID 
SET search_path = pg_catalog, pg_temp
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

ALTER FUNCTION auth.current_user_branch_id() OWNER TO postgres;

-- 9. Helper: Validate Branch Authorization Scope
CREATE OR REPLACE FUNCTION auth.can_access_branch(p_branch_id UUID)
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_user_branch_id UUID;
    v_role VARCHAR;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    IF auth.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    v_role := auth.current_user_role();
    IF v_role IN ('tenant_owner', 'admin') THEN
        RETURN TRUE;
    END IF;

    v_user_branch_id := auth.current_user_branch_id();
    -- Tenant-wide unrestricted staff
    IF v_user_branch_id IS NULL THEN
        RETURN TRUE;
    END IF;

    -- Branch-scoped staff must match target branch
    RETURN (p_branch_id IS NULL OR v_user_branch_id = p_branch_id);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION auth.can_access_branch(UUID) OWNER TO postgres;

-- Privilege Governance on Security Functions
REVOKE EXECUTE ON FUNCTION auth.current_tenant_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.current_user_role() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.current_employee_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_super_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_account_active() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_tenant_read_only(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.has_permission(VARCHAR, VARCHAR) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.current_user_branch_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.can_access_branch(UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION auth.current_tenant_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.current_employee_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_super_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_account_active() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_tenant_read_only(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.has_permission(VARCHAR, VARCHAR) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.current_user_branch_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.can_access_branch(UUID) TO authenticated, service_role;

-- ==============================================================================
-- SECTION 3: SEC-01 REMEDIATION: PROTECT PROFILES SECURITY FIELDS
-- ==============================================================================

-- 1. Trigger function to block unauthorized alterations to profile security attributes
CREATE OR REPLACE FUNCTION public.trg_enforce_profile_security_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    -- Super Admin can perform any profile administration
    IF auth.is_super_admin() THEN
        RETURN NEW;
    END IF;

    -- For non-super admins on INSERT:
    IF TG_OP = 'INSERT' THEN
        IF NEW.is_super_admin = TRUE THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Non-super admin cannot create a Super Admin profile.';
        END IF;
        IF NEW.account_status IS NULL OR NEW.account_status <> 'active' THEN
            NEW.account_status := 'active';
        END IF;
        NEW.is_blocked := FALSE;
        RETURN NEW;
    END IF;

    -- For non-super admins on UPDATE:
    IF TG_OP = 'UPDATE' THEN
        -- Prevent privilege self-promotion or promotion of others to Super Admin
        IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin can alter is_super_admin.';
        END IF;

        -- Prevent self-unblocking or self-reactivation
        IF auth.uid() = OLD.id THEN
            IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Users cannot alter their own account_status.';
            END IF;
            IF NEW.is_blocked IS DISTINCT FROM OLD.is_blocked THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Users cannot alter their own is_blocked flag.';
            END IF;
        END IF;

        -- Tenant Admins can only deactivate or block users within their tenant, cannot elevate
        IF auth.current_user_role() IN ('tenant_owner', 'admin') THEN
            NEW.is_super_admin := OLD.is_super_admin; -- Enforce invariant
        ELSE
            -- Ordinary users cannot alter any security fields
            NEW.account_status := OLD.account_status;
            NEW.is_blocked := OLD.is_blocked;
            NEW.is_super_admin := OLD.is_super_admin;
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

-- 2. Column-Level Privilege Controls on profiles
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, calling_name, phone_number, nic_number, driving_license_number, driving_license_expiry, avatar_url, updated_at) 
    ON public.profiles TO authenticated;

-- 3. Replace profiles policies with strict WITH CHECK clauses
DROP POLICY IF EXISTS profiles_insert_policy ON public.profiles;
CREATE POLICY profiles_insert_policy ON public.profiles
    FOR INSERT WITH CHECK (
        auth.is_super_admin()
        OR (id = auth.uid() AND is_super_admin = FALSE)
    );

DROP POLICY IF EXISTS profiles_update_policy ON public.profiles;
CREATE POLICY profiles_update_policy ON public.profiles
    FOR UPDATE USING (
        auth.is_super_admin()
        OR (id = auth.uid() AND auth.is_account_active())
        OR (
            auth.current_user_role() IN ('tenant_owner', 'admin') 
            AND id IN (
                SELECT tm.user_id FROM public.tenant_memberships tm
                WHERE tm.tenant_id = auth.current_tenant_id()
            )
        )
    )
    WITH CHECK (
        auth.is_super_admin()
        OR (
            id = auth.uid() 
            AND auth.is_account_active() 
            AND is_super_admin = FALSE
        )
        OR (
            auth.current_user_role() IN ('tenant_owner', 'admin')
            AND is_super_admin = FALSE
        )
    );

-- ==============================================================================
-- SECTION 4: SEC-02 REMEDIATION: PROTECT TENANT SUBSCRIPTION CONTROLS
-- ==============================================================================

-- 1. Trigger function to block tenant owners/admins from tampering with billing controls
CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_subscription_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    -- Super Admin can modify subscription controls
    IF auth.is_super_admin() THEN
        RETURN NEW;
    END IF;

    -- Block non-super admins from modifying subscription lifecycle columns
    IF (
        NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
        OR NEW.read_only_mode IS DISTINCT FROM OLD.read_only_mode
        OR NEW.grace_period_ends_at IS DISTINCT FROM OLD.grace_period_ends_at
        OR NEW.is_pilot_tenant IS DISTINCT FROM OLD.is_pilot_tenant
    ) THEN
        RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin or billing service can alter subscription controls.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_tenant_subscription_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_tenants_subscription_check ON public.tenants;
CREATE TRIGGER trg_tenants_subscription_check
    BEFORE UPDATE ON public.tenants
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_enforce_tenant_subscription_invariants();

-- 2. Column-Level Privilege Controls on tenants
REVOKE UPDATE ON public.tenants FROM authenticated;
GRANT UPDATE (business_name, legal_name, business_registration_number, tax_identification_number, contact_email, contact_phone, address_line1, address_line2, city, province, postal_code, country, updated_at) 
    ON public.tenants TO authenticated;

-- 3. Replace tenants_update_policy with defensive WITH CHECK clauses
DROP POLICY IF EXISTS tenants_update_policy ON public.tenants;
CREATE POLICY tenants_update_policy ON public.tenants
    FOR UPDATE USING (
        auth.is_super_admin() 
        OR (id = auth.current_tenant_id() AND auth.current_user_role() IN ('tenant_owner', 'admin') AND NOT auth.is_tenant_read_only(id))
    )
    WITH CHECK (
        auth.is_super_admin() 
        OR (
            id = auth.current_tenant_id() 
            AND auth.current_user_role() IN ('tenant_owner', 'admin')
            AND NOT auth.is_tenant_read_only(id)
            AND read_only_mode = FALSE
        )
    );

-- ==============================================================================
-- SECTION 5: SEC-03 REMEDIATION: DECOUPLE MEMBERSHIPS TO PREVENT RECURSIVE RLS
-- ==============================================================================

DROP POLICY IF EXISTS tenant_memberships_select_policy ON public.tenant_memberships;
CREATE POLICY tenant_memberships_select_policy ON public.tenant_memberships
    FOR SELECT USING (
        auth.is_account_active() 
        AND (
            -- User can always view their own membership
            user_id = auth.uid() 
            OR 
            -- Tenant Admin/Owner can view all memberships in their tenant (pure inner join, NO external function calls!)
            tenant_id IN (
                SELECT tm2.tenant_id 
                FROM public.tenant_memberships tm2
                JOIN public.tenant_roles tr2 ON tm2.role_id = tr2.id
                WHERE tm2.user_id = auth.uid() 
                  AND tm2.is_active = TRUE 
                  AND tr2.role_key IN ('tenant_owner', 'admin')
            )
        )
    );

-- Branch Admin scope constraint on membership updates
DROP POLICY IF EXISTS tenant_memberships_update_policy ON public.tenant_memberships;
CREATE POLICY tenant_memberships_update_policy ON public.tenant_memberships
    FOR UPDATE USING (
        tenant_id = auth.current_tenant_id() 
        AND auth.is_account_active() 
        AND NOT auth.is_tenant_read_only(tenant_id) 
        AND (
            auth.current_user_role() IN ('tenant_owner', 'admin')
            OR (
                auth.current_user_role() = 'branch_admin' 
                AND branch_id IS NOT NULL 
                AND branch_id = auth.current_user_branch_id()
            )
        )
    );

-- ==============================================================================
-- SECTION 6: DRIVER & HELPER PRIVACY REFINEMENTS
-- ==============================================================================

-- 1. Restrict drivers from scraping full customer directory
DROP POLICY IF EXISTS customers_select_policy ON public.customers;
CREATE POLICY customers_select_policy ON public.customers
    FOR SELECT USING (
        tenant_id = auth.current_tenant_id() 
        AND auth.is_account_active()
        AND (
            -- Administrative and dispatch staff have full customer visibility
            auth.current_user_role() NOT IN ('driver', 'helper')
            OR
            -- Drivers & helpers can view ONLY customers associated with their assigned jobs or bookings
            id IN (
                SELECT customer_id FROM public.jobs 
                WHERE (driver_id = auth.current_employee_id() OR helper_id = auth.current_employee_id())
                  AND status IN ('scheduled', 'dispatched', 'in_progress', 'completed')
            )
            OR
            id IN (
                SELECT customer_id FROM public.bookings
                WHERE (assigned_driver_id = auth.current_employee_id() OR assigned_helper_id = auth.current_employee_id())
            )
        )
    );

-- 2. Restrict drivers from accessing full employee directory
DROP POLICY IF EXISTS employees_select_policy ON public.employees;
CREATE POLICY employees_select_policy ON public.employees
    FOR SELECT USING (
        tenant_id = auth.current_tenant_id() 
        AND auth.is_account_active()
        AND (
            -- Administrative, HR, and office staff have employee directory access
            auth.current_user_role() IN ('tenant_owner', 'admin', 'office_manager', 'branch_admin', 'supervisor', 'dispatcher', 'accountant')
            OR
            -- Employee can view their own record
            id = auth.current_employee_id()
            OR
            -- Drivers & helpers can view only crew members paired on their assigned jobs
            id IN (
                SELECT helper_id FROM public.jobs WHERE driver_id = auth.current_employee_id()
                UNION
                SELECT driver_id FROM public.jobs WHERE helper_id = auth.current_employee_id()
            )
        )
    );

-- ==============================================================================
-- MIGRATION 019 COMPLETE
-- ==============================================================================
