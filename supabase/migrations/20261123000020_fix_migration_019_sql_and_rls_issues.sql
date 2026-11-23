-- ==============================================================================
-- Migration 020: Deep SQL Syntax Correction, Recursion-Free Memberships RLS,
--                Server-Side Subscription Security & Branch Isolation
-- Gully Bowser & Wastewater Management System
-- Commercial Cloud Multi-Tenant SaaS Platform
--
-- REMEDIATIONS & FIXES:
--   1. Fix SQL Syntax: Replace invalid pg_catalog.nullif / pg_catalog.coalesce with bare SQL keywords
--   2. Recursion-Free Memberships RLS: auth.is_tenant_admin() SECURITY DEFINER helper
--   3. Subscription Security: auth.is_billing_or_admin() for server-side billing webhooks
--   4. Profile Security: Cross-tenant modification prevention & privilege freeze
--   5. Branch Isolation: auth.can_access_branch() and auth.get_employee_branch_id()
--   6. Branch-Scoped Policies on jobs, bookings, and vehicles
-- ==============================================================================

-- ==============================================================================
-- SECTION 1: SQL SYNTAX CORRECTION ON ALL 8 SECURITY DEFINER FUNCTIONS
-- Standard SQL NULLIF and COALESCE keywords used instead of pg_catalog prefixes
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
        v_claimed_tenant_id := NULLIF(pg_catalog.current_setting('request.jwt.claims', true)::jsonb->>'tenant_id', '')::UUID;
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

    SELECT COALESCE(is_super_admin, FALSE) INTO v_is_super
    FROM public.profiles 
    WHERE id = auth.uid();

    RETURN COALESCE(v_is_super, FALSE);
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

    SELECT account_status, COALESCE(is_blocked, FALSE)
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

    RETURN COALESCE(v_has_perm, FALSE);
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

-- ==============================================================================
-- SECTION 2: RECURSION-FREE MEMBERSHIP VERIFICATION (SEC-03 FIX)
-- ==============================================================================

-- Security Definer Helper: checks if caller is tenant owner or admin for target tenant
CREATE OR REPLACE FUNCTION auth.is_tenant_admin(p_tenant_id UUID)
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_is_admin BOOLEAN;
BEGIN
    IF auth.uid() IS NULL OR p_tenant_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Runs as postgres (BYPASSRLS): completely bypasses RLS on public.tenant_memberships!
    SELECT EXISTS (
        SELECT 1 
        FROM public.tenant_memberships tm
        JOIN public.tenant_roles tr ON tm.role_id = tr.id
        WHERE tm.user_id = auth.uid()
          AND tm.tenant_id = p_tenant_id
          AND tm.is_active = TRUE
          AND tr.role_key IN ('tenant_owner', 'admin')
    ) INTO v_is_admin;

    RETURN COALESCE(v_is_admin, FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION auth.is_tenant_admin(UUID) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION auth.is_tenant_admin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.is_tenant_admin(UUID) TO authenticated, service_role;

-- Decoupled, recursion-free membership SELECT policy
DROP POLICY IF EXISTS tenant_memberships_select_policy ON public.tenant_memberships;
CREATE POLICY tenant_memberships_select_policy ON public.tenant_memberships
    FOR SELECT USING (
        auth.is_account_active() 
        AND (
            user_id = auth.uid() 
            OR auth.is_tenant_admin(tenant_id)
            OR auth.is_super_admin()
        )
    );

-- ==============================================================================
-- SECTION 3: SERVER-SIDE BILLING & SUBSCRIPTION SECURITY
-- ==============================================================================

-- Helper: Verify if session is Super Admin or Server-Side Billing Service Role
CREATE OR REPLACE FUNCTION auth.is_billing_or_admin()
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_jwt_role VARCHAR;
BEGIN
    IF auth.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    BEGIN
        v_jwt_role := pg_catalog.current_setting('request.jwt.claim.role', true);
    EXCEPTION WHEN OTHERS THEN
        v_jwt_role := NULL;
    END;

    IF v_jwt_role = 'service_role' THEN
        RETURN TRUE;
    END IF;

    IF pg_catalog.session_user = 'postgres' OR pg_catalog.session_user = 'service_role' THEN
        RETURN TRUE;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION auth.is_billing_or_admin() OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION auth.is_billing_or_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.is_billing_or_admin() TO authenticated, service_role;

-- Subscription Trigger on tenants
CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_subscription_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    -- Super Admin or Server-Side Billing Service can update subscription fields
    IF auth.is_billing_or_admin() THEN
        RETURN NEW;
    END IF;

    -- Block non-super admins from modifying subscription lifecycle columns
    IF (
        NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
        OR NEW.read_only_mode IS DISTINCT FROM OLD.read_only_mode
        OR NEW.grace_period_ends_at IS DISTINCT FROM OLD.grace_period_ends_at
        OR NEW.is_pilot_tenant IS DISTINCT FROM OLD.is_pilot_tenant
    ) THEN
        RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin or trusted billing service can alter subscription controls.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_tenant_subscription_invariants() OWNER TO postgres;

-- Mutation Trigger on tenant_subscriptions
CREATE OR REPLACE FUNCTION public.trg_enforce_subscription_table_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF auth.is_billing_or_admin() THEN
        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'SECURITY_VIOLATION: Direct mutation of tenant_subscriptions is prohibited.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_subscription_table_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_tenant_subscriptions_mutation_check ON public.tenant_subscriptions;
CREATE TRIGGER trg_tenant_subscriptions_mutation_check
    BEFORE INSERT OR UPDATE OR DELETE ON public.tenant_subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_enforce_subscription_table_invariants();

-- ==============================================================================
-- SECTION 4: PROFILE PRIVILEGE ESCALATION & CROSS-TENANT DEFENSE
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.trg_enforce_profile_security_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_is_caller_super BOOLEAN;
    v_caller_role VARCHAR;
    v_caller_tenant_id UUID;
    v_is_target_in_tenant BOOLEAN;
BEGIN
    v_is_caller_super := auth.is_super_admin() OR auth.is_billing_or_admin();
    IF v_is_caller_super THEN
        RETURN NEW;
    END IF;

    -- INSERT by non-super admin
    IF TG_OP = 'INSERT' THEN
        IF NEW.is_super_admin = TRUE THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Non-super admin cannot create a Super Admin profile.';
        END IF;
        NEW.account_status := 'active';
        NEW.is_blocked := FALSE;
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
            IF NEW.is_blocked IS DISTINCT FROM OLD.is_blocked THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Users cannot alter their own is_blocked flag.';
            END IF;
        END IF;

        -- Invariant 3: Tenant Admins can only manage members within their active tenant
        v_caller_role := auth.current_user_role();
        v_caller_tenant_id := auth.current_tenant_id();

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
                NEW.is_blocked := OLD.is_blocked;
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

-- ==============================================================================
-- SECTION 5: BRANCH ISOLATION ARCHITECTURE & OPERATIONAL POLICIES
-- ==============================================================================

-- Helper: Resolve an employee's assigned branch
CREATE OR REPLACE FUNCTION auth.get_employee_branch_id(p_employee_id UUID)
RETURNS UUID 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_branch_id UUID;
BEGIN
    IF p_employee_id IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT tm.branch_id INTO v_branch_id
    FROM public.employees e
    JOIN public.tenant_memberships tm ON e.user_id = tm.user_id AND e.tenant_id = tm.tenant_id
    WHERE e.id = p_employee_id
      AND tm.is_active = TRUE
    LIMIT 1;

    RETURN v_branch_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION auth.get_employee_branch_id(UUID) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION auth.get_employee_branch_id(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.get_employee_branch_id(UUID) TO authenticated, service_role;

-- Helper: Validate Branch Authorization Scope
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
REVOKE EXECUTE ON FUNCTION auth.can_access_branch(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.can_access_branch(UUID) TO authenticated, service_role;

-- 1. Branch-Scoped Jobs Select Policy
DROP POLICY IF EXISTS jobs_select_policy ON public.jobs;
CREATE POLICY jobs_select_policy ON public.jobs
    FOR SELECT USING (
        tenant_id = auth.current_tenant_id() 
        AND auth.is_account_active() 
        AND (
            -- Drivers & helpers see assigned jobs
            driver_id = auth.current_employee_id() 
            OR helper_id = auth.current_employee_id()
            OR (
                -- Office staff / branch admins must satisfy branch scope
                auth.current_user_role() NOT IN ('driver', 'helper')
                AND auth.can_access_branch(auth.get_employee_branch_id(driver_id))
            )
        )
    );

-- 2. Branch-Scoped Bookings Select Policy
DROP POLICY IF EXISTS bookings_select_policy ON public.bookings;
CREATE POLICY bookings_select_policy ON public.bookings
    FOR SELECT USING (
        tenant_id = auth.current_tenant_id() 
        AND auth.is_account_active() 
        AND (
            assigned_driver_id = auth.current_employee_id() 
            OR assigned_helper_id = auth.current_employee_id()
            OR (
                auth.current_user_role() NOT IN ('driver', 'helper')
                AND auth.can_access_branch(auth.get_employee_branch_id(assigned_driver_id))
            )
        )
    );

-- 3. Branch-Scoped Vehicles Select Policy
DROP POLICY IF EXISTS vehicles_select_policy ON public.vehicles;
CREATE POLICY vehicles_select_policy ON public.vehicles
    FOR SELECT USING (
        tenant_id = auth.current_tenant_id() 
        AND auth.is_account_active()
        AND (
            assigned_driver_id = auth.current_employee_id()
            OR assigned_helper_id = auth.current_employee_id()
            OR (
                auth.current_user_role() NOT IN ('driver', 'helper')
                AND auth.can_access_branch(auth.get_employee_branch_id(assigned_driver_id))
            )
        )
    );

-- ==============================================================================
-- MIGRATION 020 COMPLETE
-- ==============================================================================
