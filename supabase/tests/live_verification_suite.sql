-- ==============================================================================
-- Gully Bowser & Wastewater Management System — Live Runtime Security Verification
-- Target: Supabase Cloud PostgreSQL 17 (dw-transport-dev-test / vvmnoeqldhtpogozyfnn)
-- ==============================================================================

DO $$
DECLARE
    v_mig_count INT;
    v_table_count INT;
    v_rls_enabled_count INT;
    v_force_rls_count INT;
    v_private_func_count INT;
    v_auth_custom_func_count INT;
BEGIN
    RAISE NOTICE '===============================================================';
    RAISE NOTICE '>>> Gully Bowser & Wastewater Management System: Live Database Verification';
    RAISE NOTICE '===============================================================';

    -- 1. Verify Applied Migrations
    SELECT COUNT(*) INTO v_mig_count FROM supabase_migrations.schema_migrations;
    RAISE NOTICE '[CHECK 1] Total applied migrations in schema_migrations: % (Expected: 22)', v_mig_count;
    IF v_mig_count < 22 THEN
        RAISE EXCEPTION 'Migration count mismatch: expected at least 22, got %', v_mig_count;
    END IF;

    -- 2. Verify Relational Tables
    SELECT COUNT(*) INTO v_table_count 
    FROM pg_tables 
    WHERE schemaname = 'public';
    RAISE NOTICE '[CHECK 2] Total public schema tables: % (Expected: 97)', v_table_count;
    IF v_table_count != 97 THEN
        RAISE EXCEPTION 'Table count mismatch: expected 97 tables in public schema, got %', v_table_count;
    END IF;

    -- 3. Verify Row Level Security (RLS) on 100% of tables
    SELECT COUNT(*) INTO v_rls_enabled_count
    FROM pg_tables t
    JOIN pg_class c ON c.relname = t.tablename
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    WHERE t.schemaname = 'public' AND c.relrowsecurity = true;
    RAISE NOTICE '[CHECK 3] Tables with Row-Level Security enabled: % / %', v_rls_enabled_count, v_table_count;
    IF v_rls_enabled_count != v_table_count THEN
        RAISE EXCEPTION 'RLS is not enabled on all tables: % / %', v_rls_enabled_count, v_table_count;
    END IF;

    -- 4. Verify FORCE Row Level Security on 100% of tables
    SELECT COUNT(*) INTO v_force_rls_count
    FROM pg_tables t
    JOIN pg_class c ON c.relname = t.tablename
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    WHERE t.schemaname = 'public' AND c.relforcerowsecurity = true;
    RAISE NOTICE '[CHECK 4] Tables with FORCE Row-Level Security enabled: % / %', v_force_rls_count, v_table_count;
    IF v_force_rls_count != v_table_count THEN
        RAISE EXCEPTION 'FORCE RLS is not enabled on all tables: % / %', v_force_rls_count, v_table_count;
    END IF;

    -- 5. Verify Private Helper Schema Functions
    SELECT COUNT(*) INTO v_private_func_count
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'private';
    RAISE NOTICE '[CHECK 5] Total security helper functions in private schema: % (Expected: >= 12)', v_private_func_count;
    IF v_private_func_count < 12 THEN
        RAISE EXCEPTION 'Private helper functions missing: expected >= 12, got %', v_private_func_count;
    END IF;

    -- 6. Verify Zero Custom Functions in auth schema
    SELECT COUNT(*) INTO v_auth_custom_func_count
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth' 
      AND p.proname IN ('current_tenant_id', 'current_user_role', 'is_tenant_admin', 'current_employee_id', 'can_access_branch');
    RAISE NOTICE '[CHECK 6] Custom helper functions in reserved auth schema: % (Must be 0)', v_auth_custom_func_count;
    IF v_auth_custom_func_count != 0 THEN
        RAISE EXCEPTION 'Prohibited custom functions detected in auth schema: %', v_auth_custom_func_count;
    END IF;

    RAISE NOTICE '[PASS] All 6 Structural Integrity Checks Passed!';
END $$;

-- ------------------------------------------------------------------------------
-- Functional Runtime Security Scenario Tests (Transactional Rollback)
-- ------------------------------------------------------------------------------
BEGIN;

DO $$
DECLARE
    v_tenant_a UUID := gen_random_uuid();
    v_tenant_b UUID := gen_random_uuid();
    v_user_admin_a UUID := gen_random_uuid();
    v_user_driver_a UUID := gen_random_uuid();
    v_user_admin_b UUID := gen_random_uuid();
    v_branch_a UUID := gen_random_uuid();
    v_branch_b UUID := gen_random_uuid();
    v_emp_admin_a UUID := gen_random_uuid();
    v_emp_driver_a UUID := gen_random_uuid();
    v_cust_a UUID := gen_random_uuid();
    v_cust_b UUID := gen_random_uuid();
    v_veh_a UUID := gen_random_uuid();
    v_job_a UUID := gen_random_uuid();
    v_inv_a UUID := gen_random_uuid();
    v_sub_plan UUID := gen_random_uuid();
    v_count INT;
    v_caught_exception BOOLEAN := FALSE;
BEGIN
    RAISE NOTICE '===============================================================';
    RAISE NOTICE '>>> Gully Bowser & Wastewater Management System: Security Invariant Tests';
    RAISE NOTICE '===============================================================';

    -- Setup: Create Test Tenants
    INSERT INTO public.tenants (id, name, slug, email, phone)
    VALUES 
        (v_tenant_a, 'Alpha Bowser Services', 'alpha-bowser', 'admin@alpha.test', '+94112223344'),
        (v_tenant_b, 'Beta Waste Solutions', 'beta-waste', 'admin@beta.test', '+94119998877');

    -- Setup: Create Subscription Plan & Subscriptions
    INSERT INTO public.subscription_plans (id, plan_code, name, monthly_fee_lkr, max_vehicles, max_branches, max_users, features)
    VALUES (v_sub_plan, 'enterprise_test', 'Enterprise Test', 50000.00, 100, 10, 50, '{"all": true}'::jsonb);

    INSERT INTO public.subscriptions (tenant_id, plan_id, status, current_period_start, current_period_end)
    VALUES 
        (v_tenant_a, v_sub_plan, 'active', NOW() - INTERVAL '1 day', NOW() + INTERVAL '30 days'),
        (v_tenant_b, v_sub_plan, 'active', NOW() - INTERVAL '1 day', NOW() + INTERVAL '30 days');

    -- Setup: Create Branches
    INSERT INTO public.branches (id, tenant_id, branch_code, name, is_active)
    VALUES 
        (v_branch_a, v_tenant_a, 'BR-A1', 'Alpha Colombo Branch', true),
        (v_branch_b, v_tenant_b, 'BR-B1', 'Beta Kandy Branch', true);

    -- Setup: Create Employees
    INSERT INTO public.employees (id, tenant_id, branch_id, employee_number, first_name, last_name, role, status)
    VALUES 
        (v_emp_admin_a, v_tenant_a, v_branch_a, 'EMP-A01', 'Anura', 'Perera', 'admin', 'active'),
        (v_emp_driver_a, v_tenant_a, v_branch_a, 'EMP-A02', 'Sunil', 'Silva', 'driver', 'active');

    -- Setup: Link to auth / profiles
    INSERT INTO public.profiles (id, full_name, role)
    VALUES 
        (v_user_admin_a, 'Anura Perera', 'admin'),
        (v_user_driver_a, 'Sunil Silva', 'driver'),
        (v_user_admin_b, 'Beta Admin', 'admin');

    UPDATE public.employees SET user_id = v_user_admin_a WHERE id = v_emp_admin_a;
    UPDATE public.employees SET user_id = v_user_driver_a WHERE id = v_emp_driver_a;

    -- Setup: Tenant Memberships
    INSERT INTO public.tenant_memberships (tenant_id, user_id, role, is_active, is_default)
    VALUES 
        (v_tenant_a, v_user_admin_a, 'admin', true, true),
        (v_tenant_a, v_user_driver_a, 'driver', true, true),
        (v_tenant_b, v_user_admin_b, 'admin', true, true);

    -- Setup: Customers
    INSERT INTO public.customers (id, tenant_id, customer_code, name, primary_phone)
    VALUES 
        (v_cust_a, v_tenant_a, 'CUST-A1', 'Alpha Client 1', '+94771112233'),
        (v_cust_b, v_tenant_b, 'CUST-B1', 'Beta Client 1', '+94779998877');

    -- Setup: Vehicle & Job for Tenant A
    INSERT INTO public.vehicles (id, tenant_id, branch_id, registration_number, vehicle_type, tank_capacity_liters, status)
    VALUES (v_veh_a, v_tenant_a, v_branch_a, 'WP-CAA-1234', 'gully_bowser', 6000, 'available');

    INSERT INTO public.jobs (id, tenant_id, job_number, customer_id, vehicle_id, driver_id, service_status, customer_turn_salary_rate_lkr, driver_salary_turn_credited)
    VALUES (v_job_a, v_tenant_a, 'JOB-A001', v_cust_a, v_veh_a, v_emp_driver_a, 'scheduled', 1500.00, false);

    -- Setup: Invoice for Tenant A
    INSERT INTO public.invoices (id, tenant_id, branch_id, invoice_number, customer_id, invoice_date, due_date, subtotal_lkr, total_amount_lkr, status)
    VALUES (v_inv_a, v_tenant_a, v_branch_a, 'INV-A001', v_cust_a, CURRENT_DATE, CURRENT_DATE + 30, 25000.00, 25000.00, 'issued');

    RAISE NOTICE '[SETUP] Test dataset generated successfully in isolated transaction.';

    -- --------------------------------------------------------------------------
    -- TEST SCENARIO 1: Driver Rate & Salary Tampering Defense (SEC-004)
    -- A driver attempting to update job financial columns MUST be blocked by trg_enforce_job_update_invariants
    -- --------------------------------------------------------------------------
    v_caught_exception := FALSE;
    BEGIN
        -- Simulate Driver A attempting to elevate their turn rate from 1500 to 9999
        -- Setting request context for Driver A
        PERFORM set_config('request.jwt.claim.sub', v_user_driver_a::text, true);
        PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

        UPDATE public.jobs 
        SET customer_turn_salary_rate_lkr = 9999.00
        WHERE id = v_job_a;
    EXCEPTION WHEN OTHERS THEN
        v_caught_exception := TRUE;
        RAISE NOTICE '[PASS] Scenario 1 (SEC-004): Driver rate manipulation blocked by trigger: %', SQLERRM;
    END;

    IF NOT v_caught_exception THEN
        RAISE EXCEPTION '[FAIL] Scenario 1: Driver was able to modify job financial rate!';
    END IF;

    -- --------------------------------------------------------------------------
    -- TEST SCENARIO 2: Cross-Tenant Referential Integrity Enforcement (SEC-005)
    -- Inserting a job for Tenant A referencing a customer from Tenant B must FAIL
    -- --------------------------------------------------------------------------
    v_caught_exception := FALSE;
    BEGIN
        INSERT INTO public.jobs (tenant_id, job_number, customer_id, vehicle_id, driver_id, service_status)
        VALUES (v_tenant_a, 'JOB-X002', v_cust_b, v_veh_a, v_emp_driver_a, 'scheduled');
    EXCEPTION WHEN OTHERS THEN
        v_caught_exception := TRUE;
        RAISE NOTICE '[PASS] Scenario 2 (SEC-005): Cross-tenant FK injection blocked: %', SQLERRM;
    END;

    IF NOT v_caught_exception THEN
        RAISE EXCEPTION '[FAIL] Scenario 2: Cross-tenant foreign key injection was permitted!';
    END IF;

    -- --------------------------------------------------------------------------
    -- TEST SCENARIO 3: Membership Privilege Escalation Prevention (SEC-002)
    -- Non-admin cannot promote themselves or create admin memberships
    -- --------------------------------------------------------------------------
    v_caught_exception := FALSE;
    BEGIN
        PERFORM set_config('request.jwt.claim.sub', v_user_driver_a::text, true);
        PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

        UPDATE public.tenant_memberships 
        SET role = 'admin' 
        WHERE user_id = v_user_driver_a AND tenant_id = v_tenant_a;
    EXCEPTION WHEN OTHERS THEN
        v_caught_exception := TRUE;
        RAISE NOTICE '[PASS] Scenario 3 (SEC-002): Driver role self-promotion blocked: %', SQLERRM;
    END;

    IF NOT v_caught_exception THEN
        RAISE EXCEPTION '[FAIL] Scenario 3: Driver was able to self-promote to admin!';
    END IF;

    -- --------------------------------------------------------------------------
    -- TEST SCENARIO 4: Subscription Expiry Read-Only Mode (SEC-021)
    -- When a tenant subscription is expired or cancelled, writes must be blocked
    -- --------------------------------------------------------------------------
    -- Set subscription to expired
    UPDATE public.subscriptions 
    SET status = 'expired', current_period_end = NOW() - INTERVAL '5 days'
    WHERE tenant_id = v_tenant_a;

    v_caught_exception := FALSE;
    BEGIN
        PERFORM set_config('request.jwt.claim.sub', v_user_admin_a::text, true);
        PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

        -- Attempting to create an invoice while subscription is expired
        INSERT INTO public.invoices (tenant_id, branch_id, invoice_number, customer_id, invoice_date, due_date, subtotal_lkr, total_amount_lkr)
        VALUES (v_tenant_a, v_branch_a, 'INV-FAIL', v_cust_a, CURRENT_DATE, CURRENT_DATE + 30, 10000.00, 10000.00);
    EXCEPTION WHEN OTHERS THEN
        v_caught_exception := TRUE;
        RAISE NOTICE '[PASS] Scenario 4 (SEC-021): Write blocked on expired subscription: %', SQLERRM;
    END;

    IF NOT v_caught_exception THEN
        RAISE EXCEPTION '[FAIL] Scenario 4: Write was allowed for expired tenant subscription!';
    END IF;

    -- --------------------------------------------------------------------------
    -- TEST SCENARIO 5: Safe Delete Prevents Deletion of Active Tenant (SEC-001/SEC-009)
    -- Deleting a tenant with active records or subscriptions must be rejected
    -- --------------------------------------------------------------------------
    v_caught_exception := FALSE;
    BEGIN
        DELETE FROM public.tenants WHERE id = v_tenant_a;
    EXCEPTION WHEN OTHERS THEN
        v_caught_exception := TRUE;
        RAISE NOTICE '[PASS] Scenario 5 (SEC-001): Tenant hard-deletion blocked by invariant trigger: %', SQLERRM;
    END;

    IF NOT v_caught_exception THEN
        RAISE EXCEPTION '[FAIL] Scenario 5: Tenant record was deleted!';
    END IF;

    RAISE NOTICE '===============================================================';
    RAISE NOTICE '>>> ALL 5 LIVE DATABASE SECURITY SCENARIO TESTS PASSED (100%%) <<<';
    RAISE NOTICE '===============================================================';

END $$;

-- Rollback the temporary test records to keep the database clean
ROLLBACK;
