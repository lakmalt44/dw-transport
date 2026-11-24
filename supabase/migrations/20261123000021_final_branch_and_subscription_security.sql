-- Migration 021: Final Branch Isolation, Helper Privacy and Subscription Security Remediation
-- Gully Bowser & Wastewater Management System (Commercial Multi-Tenant SaaS Platform)
-- Phase 1.2 - Step 2.4 Final Security Remediation
-- Additive Migration: Preserves all 97 historical tables from Migrations 001-020

-- ==============================================================================
-- SECTION 1: HARDENED HELPER FUNCTIONS (FAIL-CLOSED & PRIVACY ENFORCING)
-- ==============================================================================

-- 1. Helper: private.get_employee_branch_id
-- Enforces tenant isolation: Never discloses branch metadata across tenant boundaries.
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

    -- Platform Super Admin bypass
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

    -- Strict Tenant Isolation: Only return branch_id if employee belongs to the caller's active tenant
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

-- 2. Helper: private.can_access_branch
-- Fail-Closed Authorization:
--   - Tenant-wide administrators (tenant_owner, tenant_admin) and Super Admin have full company-wide access (including unassigned records)
--   - Branch-scoped users (branch_admin, dispatcher, driver, helper) can ONLY access their exact assigned branch
--   - If caller has no branch assigned (NULL user branch), FAIL CLOSED (returns FALSE)
--   - If target record has no branch (p_branch_id IS NULL), branch-scoped users FAIL CLOSED (returns FALSE)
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

    -- Tenant-wide administrator check: tenant_owner and tenant_admin have full cross-branch and unassigned triage rights
    IF private.is_tenant_admin(v_curr_tenant) THEN
        RETURN TRUE;
    END IF;

    -- For all branch-scoped roles, resolve the user's active branch
    v_user_branch_id := private.current_user_branch_id();

    -- If the user has no branch assignment, FAIL CLOSED
    IF v_user_branch_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- If the target record has no branch assignment (NULL), FAIL CLOSED for branch-scoped users
    IF p_branch_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Branch-scoped staff can only access records matching their assigned branch
    RETURN (v_user_branch_id = p_branch_id);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.can_access_branch(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.can_access_branch(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_access_branch(UUID) TO authenticated, anon, service_role;

-- 3. Helper: private.is_tenant_admin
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
          AND tr.role_key IN ('tenant_owner', 'tenant_admin')
    ) INTO v_is_admin;

    RETURN COALESCE(v_is_admin, FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.is_tenant_admin(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.is_tenant_admin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_tenant_admin(UUID) TO authenticated, anon, service_role;

-- 4. Helper: private.is_billing_or_admin
CREATE OR REPLACE FUNCTION private.is_billing_or_admin()
RETURNS BOOLEAN
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF current_setting('role', TRUE) IN ('service_role', 'supabase_admin') THEN
        RETURN TRUE;
    END IF;

    IF private.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.is_billing_or_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.is_billing_or_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_billing_or_admin() TO authenticated, anon, service_role;

-- ==============================================================================
-- SECTION 2: SUBSCRIPTION PLAN & BILLING DATA PROTECTION
-- ==============================================================================

-- 1. Tenant Table Subscription Trigger
CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_subscription_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    -- Only trusted server-side billing operations or Platform Super Admin can alter subscription fields
    IF private.is_billing_or_admin() THEN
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
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_tenant_subscription_invariants() OWNER TO postgres;

-- 2. Tenant Subscriptions Mutation Trigger (Blocks direct modification by tenants)
CREATE OR REPLACE FUNCTION public.trg_enforce_subscription_table_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF private.is_billing_or_admin() THEN
        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'SECURITY_VIOLATION: Direct mutation of tenant_subscriptions is prohibited for tenant users.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_subscription_table_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_tenant_subscriptions_mutation_check ON public.tenant_subscriptions;
CREATE TRIGGER trg_tenant_subscriptions_mutation_check
    BEFORE INSERT OR UPDATE OR DELETE ON public.tenant_subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_enforce_subscription_table_invariants();

-- 3. Subscription Invoices & Payments Policies Hardening
DROP POLICY IF EXISTS subscription_invoices_insert_policy ON public.subscription_invoices;
CREATE POLICY subscription_invoices_insert_policy ON public.subscription_invoices 
    FOR INSERT WITH CHECK (private.is_billing_or_admin());

DROP POLICY IF EXISTS subscription_invoices_update_policy ON public.subscription_invoices;
CREATE POLICY subscription_invoices_update_policy ON public.subscription_invoices 
    FOR UPDATE USING (private.is_billing_or_admin());

DROP POLICY IF EXISTS subscription_invoices_delete_policy ON public.subscription_invoices;
CREATE POLICY subscription_invoices_delete_policy ON public.subscription_invoices 
    FOR DELETE USING (private.is_billing_or_admin());

DROP POLICY IF EXISTS subscription_payments_insert_policy ON public.subscription_payments;
CREATE POLICY subscription_payments_insert_policy ON public.subscription_payments 
    FOR INSERT WITH CHECK (private.is_billing_or_admin());

DROP POLICY IF EXISTS subscription_payments_update_policy ON public.subscription_payments;
CREATE POLICY subscription_payments_update_policy ON public.subscription_payments 
    FOR UPDATE USING (private.is_billing_or_admin());

DROP POLICY IF EXISTS subscription_payments_delete_policy ON public.subscription_payments;
CREATE POLICY subscription_payments_delete_policy ON public.subscription_payments 
    FOR DELETE USING (private.is_billing_or_admin());

DROP POLICY IF EXISTS subscription_lifecycle_logs_insert_policy ON public.subscription_lifecycle_logs;
CREATE POLICY subscription_lifecycle_logs_insert_policy ON public.subscription_lifecycle_logs 
    FOR INSERT WITH CHECK (private.is_billing_or_admin());

-- ==============================================================================
-- SECTION 3: COMPLETE BRANCH-LEVEL RLS (WITH USING & WITH CHECK)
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
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher')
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
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher', 'supervisor')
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
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher', 'supervisor')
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
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin')
        AND (
            private.can_access_branch(private.get_employee_branch_id(driver_id))
            OR private.can_access_branch(private.get_employee_branch_id(helper_id))
        )
    );

-- ------------------------------------------------------------------------------
-- 2. BOOKINGS POLICIES (public.bookings)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS bookings_select_policy ON public.bookings;
CREATE POLICY bookings_select_policy ON public.bookings
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND (
            assigned_driver_id = private.current_employee_id() 
            OR assigned_helper_id = private.current_employee_id()
            OR (
                private.current_user_role() NOT IN ('driver', 'helper')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS bookings_insert_policy ON public.bookings;
CREATE POLICY bookings_insert_policy ON public.bookings
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher', 'office_manager')
        AND (
            private.is_tenant_admin(tenant_id)
            OR private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
            OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
        )
    );

DROP POLICY IF EXISTS bookings_update_policy ON public.bookings;
CREATE POLICY bookings_update_policy ON public.bookings
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            assigned_driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher', 'office_manager')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            assigned_driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher', 'office_manager')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS bookings_delete_policy ON public.bookings;
CREATE POLICY bookings_delete_policy ON public.bookings
    FOR DELETE USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin')
        AND (
            private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
            OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
        )
    );

-- ------------------------------------------------------------------------------
-- 3. VEHICLES POLICIES (public.vehicles)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS vehicles_select_policy ON public.vehicles;
CREATE POLICY vehicles_select_policy ON public.vehicles
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active()
        AND (
            assigned_driver_id = private.current_employee_id()
            OR assigned_helper_id = private.current_employee_id()
            OR (
                private.current_user_role() NOT IN ('driver', 'helper')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS vehicles_insert_policy ON public.vehicles;
CREATE POLICY vehicles_insert_policy ON public.vehicles
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher')
        AND (
            private.is_tenant_admin(tenant_id)
            OR private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
            OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
        )
    );

DROP POLICY IF EXISTS vehicles_update_policy ON public.vehicles;
CREATE POLICY vehicles_update_policy ON public.vehicles
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            assigned_driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher', 'supervisor')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            assigned_driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'dispatcher', 'supervisor')
                AND (
                    private.can_access_branch(private.get_employee_branch_id(assigned_driver_id))
                    OR private.can_access_branch(private.get_employee_branch_id(assigned_helper_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS vehicles_delete_policy ON public.vehicles;
CREATE POLICY vehicles_delete_policy ON public.vehicles
    FOR DELETE USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin')
    );

-- ------------------------------------------------------------------------------
-- 4. EMPLOYEES POLICIES (public.employees)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS employees_select_policy ON public.employees;
CREATE POLICY employees_select_policy ON public.employees
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND (
            id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('driver', 'helper')
                AND id IN (
                    SELECT j.helper_id FROM public.jobs j WHERE j.driver_id = private.current_employee_id() AND j.job_date >= CURRENT_DATE - INTERVAL '7 days'
                    UNION
                    SELECT j.driver_id FROM public.jobs j WHERE j.helper_id = private.current_employee_id() AND j.job_date >= CURRENT_DATE - INTERVAL '7 days'
                )
            )
            OR (
                private.current_user_role() NOT IN ('driver', 'helper')
                AND private.can_access_branch(private.get_employee_branch_id(id))
            )
        )
    );

DROP POLICY IF EXISTS employees_insert_policy ON public.employees;
CREATE POLICY employees_insert_policy ON public.employees
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'office_manager')
    );

DROP POLICY IF EXISTS employees_update_policy ON public.employees;
CREATE POLICY employees_update_policy ON public.employees
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'office_manager')
        AND private.can_access_branch(private.get_employee_branch_id(id))
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'office_manager')
        AND private.can_access_branch(private.get_employee_branch_id(id))
    );

DROP POLICY IF EXISTS employees_delete_policy ON public.employees;
CREATE POLICY employees_delete_policy ON public.employees
    FOR DELETE USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin')
    );

-- ------------------------------------------------------------------------------
-- 5. CUSTOMERS POLICIES (public.customers)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS customers_select_policy ON public.customers;
CREATE POLICY customers_select_policy ON public.customers
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                private.current_user_role() IN ('driver', 'helper')
                AND id IN (
                    SELECT j.customer_id FROM public.jobs j 
                    WHERE (j.driver_id = private.current_employee_id() OR j.helper_id = private.current_employee_id())
                      AND j.service_status IN ('scheduled', 'dispatched', 'in_progress', 'completed', 'en_route', 'on_site', 'pumping', 'dumping')
                    UNION
                    SELECT b.customer_id FROM public.bookings b 
                    WHERE (b.assigned_driver_id = private.current_employee_id() OR b.assigned_helper_id = private.current_employee_id())
                      AND b.booking_status IN ('confirmed', 'dispatched', 'in_progress', 'completed')
                )
            )
            OR (
                private.current_user_role() NOT IN ('driver', 'helper')
                AND (
                    id IN (
                        SELECT j2.customer_id FROM public.jobs j2 
                        WHERE private.can_access_branch(private.get_employee_branch_id(j2.driver_id))
                           OR private.can_access_branch(private.get_employee_branch_id(j2.helper_id))
                        UNION
                        SELECT b2.customer_id FROM public.bookings b2 
                        WHERE private.can_access_branch(private.get_employee_branch_id(b2.assigned_driver_id))
                           OR private.can_access_branch(private.get_employee_branch_id(b2.assigned_helper_id))
                    )
                    OR private.can_access_branch(NULL)
                )
            )
        )
    );

DROP POLICY IF EXISTS customers_insert_policy ON public.customers;
CREATE POLICY customers_insert_policy ON public.customers
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'office_manager', 'dispatcher')
    );

DROP POLICY IF EXISTS customers_update_policy ON public.customers;
CREATE POLICY customers_update_policy ON public.customers
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'office_manager', 'dispatcher')
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'branch_admin', 'office_manager', 'dispatcher')
    );

-- ------------------------------------------------------------------------------
-- 6. INVOICES POLICIES (public.invoices)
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
                AND private.can_access_branch(
                    (SELECT private.get_employee_branch_id(j.driver_id) FROM public.jobs j WHERE j.id = invoices.job_id)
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
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'office_manager', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                job_id IS NOT NULL 
                AND private.can_access_branch(
                    (SELECT private.get_employee_branch_id(j.driver_id) FROM public.jobs j WHERE j.id = job_id)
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
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                job_id IS NOT NULL 
                AND private.can_access_branch(
                    (SELECT private.get_employee_branch_id(j.driver_id) FROM public.jobs j WHERE j.id = invoices.job_id)
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                job_id IS NOT NULL 
                AND private.can_access_branch(
                    (SELECT private.get_employee_branch_id(j.driver_id) FROM public.jobs j WHERE j.id = job_id)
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
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin')
        AND payment_status = 'unpaid'
    );

-- ------------------------------------------------------------------------------
-- 7. PAYMENTS POLICIES (public.payments)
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
                    OR private.can_access_branch(private.get_employee_branch_id(collected_by_driver_id))
                    OR (
                        current_job_id IS NOT NULL 
                        AND private.can_access_branch(
                            (SELECT private.get_employee_branch_id(j.driver_id) FROM public.jobs j WHERE j.id = payments.current_job_id)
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
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(collected_by_driver_id))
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
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant')
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant')
    );

-- ------------------------------------------------------------------------------
-- 8. EXPENSES POLICIES (public.expenses)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS expenses_select_policy ON public.expenses;
CREATE POLICY expenses_select_policy ON public.expenses
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() NOT IN ('driver', 'helper')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS expenses_insert_policy ON public.expenses;
CREATE POLICY expenses_insert_policy ON public.expenses
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS expenses_update_policy ON public.expenses;
CREATE POLICY expenses_update_policy ON public.expenses
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            (driver_id = private.current_employee_id() AND approval_status = 'pending')
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            (driver_id = private.current_employee_id() AND approval_status = 'pending')
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS expenses_delete_policy ON public.expenses;
CREATE POLICY expenses_delete_policy ON public.expenses
    FOR DELETE USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin')
    );

-- ------------------------------------------------------------------------------
-- 9. FUEL LOGS POLICIES (public.fuel_logs)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS fuel_logs_select_policy ON public.fuel_logs;
CREATE POLICY fuel_logs_select_policy ON public.fuel_logs
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() NOT IN ('driver', 'helper')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS fuel_logs_insert_policy ON public.fuel_logs;
CREATE POLICY fuel_logs_insert_policy ON public.fuel_logs
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'dispatcher', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS fuel_logs_update_policy ON public.fuel_logs;
CREATE POLICY fuel_logs_update_policy ON public.fuel_logs
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'dispatcher', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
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
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'dispatcher', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS fuel_logs_delete_policy ON public.fuel_logs;
CREATE POLICY fuel_logs_delete_policy ON public.fuel_logs
    FOR DELETE USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin')
    );

-- ------------------------------------------------------------------------------
-- 10. CASH HANDOVERS POLICIES (public.cash_handovers)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS cash_handovers_select_policy ON public.cash_handovers;
CREATE POLICY cash_handovers_select_policy ON public.cash_handovers
    FOR SELECT USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS cash_handovers_insert_policy ON public.cash_handovers;
CREATE POLICY cash_handovers_insert_policy ON public.cash_handovers
    FOR INSERT WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            driver_id = private.current_employee_id()
            OR (
                private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
                AND (
                    private.is_tenant_admin(tenant_id)
                    OR private.can_access_branch(private.get_employee_branch_id(driver_id))
                )
            )
        )
    );

DROP POLICY IF EXISTS cash_handovers_update_policy ON public.cash_handovers;
CREATE POLICY cash_handovers_update_policy ON public.cash_handovers
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR private.can_access_branch(private.get_employee_branch_id(driver_id))
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND private.current_user_role() IN ('tenant_owner', 'admin', 'tenant_admin', 'accountant', 'branch_admin')
        AND (
            private.is_tenant_admin(tenant_id)
            OR private.can_access_branch(private.get_employee_branch_id(driver_id))
        )
    );

-- ------------------------------------------------------------------------------
-- 11. TENANT MEMBERSHIPS POLICIES (public.tenant_memberships)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS tenant_memberships_update_policy ON public.tenant_memberships;
CREATE POLICY tenant_memberships_update_policy ON public.tenant_memberships
    FOR UPDATE 
    USING (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                private.current_user_role() = 'branch_admin' 
                AND branch_id IS NOT NULL 
                AND branch_id = private.current_user_branch_id()
            )
        )
    )
    WITH CHECK (
        tenant_id = private.current_tenant_id() 
        AND private.is_account_active() 
        AND NOT private.is_tenant_read_only(tenant_id) 
        AND (
            private.is_tenant_admin(tenant_id)
            OR (
                private.current_user_role() = 'branch_admin' 
                AND branch_id IS NOT NULL 
                AND branch_id = private.current_user_branch_id()
            )
        )
    );

-- ==============================================================================
-- MIGRATION 021 COMPLETE
-- ==============================================================================
