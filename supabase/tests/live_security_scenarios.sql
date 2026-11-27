-- ==============================================================================
-- Gully Bowser & Wastewater Management System — Live Runtime Security Scenarios
-- ==============================================================================

DO $$
DECLARE
    v_tenant_a UUID := gen_random_uuid();
    v_tenant_b UUID := gen_random_uuid();
    v_user_admin UUID := gen_random_uuid();
    v_user_driver UUID := gen_random_uuid();
    v_role_admin_a UUID := gen_random_uuid();
    v_role_driver_a UUID := gen_random_uuid();
    v_emp_driver UUID := gen_random_uuid();
    v_cust_a UUID := gen_random_uuid();
    v_cust_b UUID := gen_random_uuid();
    v_veh_a UUID := gen_random_uuid();
    v_job_a UUID := gen_random_uuid();
    v_plan_id UUID := gen_random_uuid();
    v_caught_exception BOOLEAN;
    v_res_tenant UUID;
    v_res_role VARCHAR;
    v_res_admin BOOLEAN;
    v_res_read_only BOOLEAN;
BEGIN
    RAISE NOTICE '>>> STARTING LIVE RUNTIME SECURITY SCENARIOS <<<';

    -- --------------------------------------------------------------------------
    -- 1. Helper Function Verification in Isolation
    -- --------------------------------------------------------------------------
    -- Without claims, private.current_tenant_id() must return NULL (fail-closed)
    PERFORM set_config('request.jwt.claims', '', true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.headers', '', true);
    
    v_res_tenant := private.current_tenant_id();
    IF v_res_tenant IS NOT NULL THEN
        RAISE EXCEPTION 'private.current_tenant_id() did not fail closed with empty claims!';
    END IF;
    RAISE NOTICE '[PASS] Helper Test 1: private.current_tenant_id() fails closed when unauthenticated';

    -- With JWT claim sub and tenant_id
    PERFORM set_config('request.jwt.claim.sub', v_user_admin::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_admin::text, 'tenant_id', v_tenant_a::text)::text, true);
    v_res_tenant := private.current_tenant_id();
    -- Without an active membership in DB yet, private.current_tenant_id() validates against tenant_memberships
    -- So before DB membership insertion, unverified claim fails closed
    IF v_res_tenant IS NOT NULL THEN
        RAISE EXCEPTION 'private.current_tenant_id() allowed unverified tenant_id before membership exists!';
    END IF;
    RAISE NOTICE '[PASS] Helper Test 2: private.current_tenant_id() strictly rejects unverified tenant claims';

    -- --------------------------------------------------------------------------
    -- 2. Setup Real Multi-Tenant Records (Running under backend service_role)
    -- --------------------------------------------------------------------------
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}'::text, true);

    INSERT INTO public.tenants (id, business_name, contact_email, contact_phone, subscription_status)
    VALUES 
        (v_tenant_a, 'Alpha Waste Logistics Ltd', 'admin@alpha-waste.lk', '+94112223344', 'active'),
        (v_tenant_b, 'Beta Environmental Services', 'ops@beta-env.lk', '+94119998877', 'active');

    INSERT INTO public.profiles (id, email, full_name, phone_number, account_status, is_super_admin)
    VALUES 
        (v_user_admin, 'admin@alpha-waste.lk', 'Admin User', '+94771112233', 'active', false),
        (v_user_driver, 'driver@alpha-waste.lk', 'Driver Silva', '+94775556677', 'active', false);

    INSERT INTO public.tenant_roles (id, tenant_id, role_key, role_name, is_system_default, is_active)
    VALUES 
        (v_role_admin_a, v_tenant_a, 'admin', 'Administrator', true, true),
        (v_role_driver_a, v_tenant_a, 'driver', 'Bowser Driver', true, true);

    INSERT INTO public.tenant_memberships (tenant_id, user_id, role_id, is_default_tenant, is_active)
    VALUES 
        (v_tenant_a, v_user_admin, v_role_admin_a, true, true),
        (v_tenant_a, v_user_driver, v_role_driver_a, true, true);

    INSERT INTO public.employees (id, tenant_id, user_id, employee_number, full_name, calling_name, nic_number, designation, phone_primary, joined_date, account_status)
    VALUES 
        (v_emp_driver, v_tenant_a, v_user_driver, 'EMP-001', 'Sunil Silva', 'Sunil', '198512345678', 'Bowser Driver', '+94775556677', CURRENT_DATE, 'active');

    INSERT INTO public.customers (id, tenant_id, customer_code, customer_type, name, primary_phone, billing_address, service_address, city, district)
    VALUES 
        (v_cust_a, v_tenant_a, 'CUST-A-001', 'commercial', 'Alpha Client Hotel', '+94117778899', '123 Galle Rd, Colombo', '123 Galle Rd, Colombo', 'Colombo', 'Colombo'),
        (v_cust_b, v_tenant_b, 'CUST-B-001', 'industrial', 'Beta Factory Zone', '+94118889900', '456 Kandy Rd, Kandy', '456 Kandy Rd, Kandy', 'Kandy', 'Kandy');

    INSERT INTO public.vehicles (id, tenant_id, registration_number, vehicle_type, make, model, tank_capacity_liters)
    VALUES 
        (v_veh_a, v_tenant_a, 'WP-CAA-5566', 'gully_bowser', 'Isuzu', 'Forward', 7000);

    INSERT INTO public.jobs (id, tenant_id, job_number, customer_id, vehicle_id, driver_id, service_status, customer_turn_salary_rate_lkr, driver_salary_turn_credited)
    VALUES 
        (v_job_a, v_tenant_a, 'JOB-2026-001', v_cust_a, v_veh_a, v_emp_driver, 'scheduled', 1200.00, false);

    RAISE NOTICE '[PASS] Setup: Multi-tenant test dataset inserted successfully';

    -- --------------------------------------------------------------------------
    -- 3. Invariant SEC-005: Cross-Tenant Referential Integrity
    -- Attempting to insert a job for Tenant A referencing a customer from Tenant B
    -- --------------------------------------------------------------------------
    v_caught_exception := FALSE;
    BEGIN
        INSERT INTO public.jobs (tenant_id, job_number, customer_id, vehicle_id, driver_id, service_status)
        VALUES (v_tenant_a, 'JOB-ILLEGAL-001', v_cust_b, v_veh_a, v_emp_driver, 'scheduled');
    EXCEPTION WHEN OTHERS THEN
        v_caught_exception := TRUE;
        RAISE NOTICE '[PASS] Invariant SEC-005: Cross-tenant foreign key blocked with: %', SQLERRM;
    END;
    IF NOT v_caught_exception THEN
        RAISE EXCEPTION 'SEC-005 FAILED: Cross-tenant reference was accepted!';
    END IF;

    -- --------------------------------------------------------------------------
    -- 4. Invariant SEC-004: Driver Job Financial Protection
    -- Driver context updating job rate or credited flag must be blocked by trigger
    -- --------------------------------------------------------------------------
    v_caught_exception := FALSE;
    BEGIN
        -- Set driver context
        PERFORM set_config('request.jwt.claim.sub', v_user_driver::text, true);
        PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_driver::text, 'tenant_id', v_tenant_a::text, 'role', 'driver')::text, true);

        UPDATE public.jobs 
        SET customer_turn_salary_rate_lkr = 5000.00
        WHERE id = v_job_a;
    EXCEPTION WHEN OTHERS THEN
        v_caught_exception := TRUE;
        RAISE NOTICE '[PASS] Invariant SEC-004: Driver financial manipulation blocked with: %', SQLERRM;
    END;
    IF NOT v_caught_exception THEN
        RAISE EXCEPTION 'SEC-004 FAILED: Driver was permitted to alter job compensation rate!';
    END IF;

    -- --------------------------------------------------------------------------
    -- 5. Invariant SEC-001: Subscription Status Read-Only Enforcement
    -- --------------------------------------------------------------------------
    UPDATE public.tenants 
    SET subscription_status = 'read_only', read_only_mode = true 
    WHERE id = v_tenant_a;

    v_res_read_only := private.is_tenant_read_only(v_tenant_a);
    IF NOT v_res_read_only THEN
        RAISE EXCEPTION 'SEC-021 FAILED: private.is_tenant_read_only() returned false for read_only tenant!';
    END IF;
    RAISE NOTICE '[PASS] Invariant SEC-021: Tenant read-only state correctly recognized';

    -- --------------------------------------------------------------------------
    -- 6. Invariant SEC-001/SEC-009: Tenant Safe Delete Defense
    -- Deleting tenant with dependent active records must be blocked
    -- --------------------------------------------------------------------------
    v_caught_exception := FALSE;
    BEGIN
        DELETE FROM public.tenants WHERE id = v_tenant_a;
    EXCEPTION WHEN OTHERS THEN
        v_caught_exception := TRUE;
        RAISE NOTICE '[PASS] Invariant SEC-001/009: Tenant deletion rejected with: %', SQLERRM;
    END;
    IF NOT v_caught_exception THEN
        RAISE EXCEPTION 'SEC-001 FAILED: Tenant deletion succeeded despite active child records!';
    END IF;

    RAISE NOTICE '>>> ALL LIVE DATABASE RUNTIME SECURITY TESTS PASSED (100%%) <<<';

    -- Clean up test records
    DELETE FROM public.jobs WHERE id = v_job_a;
    DELETE FROM public.vehicles WHERE id = v_veh_a;
    DELETE FROM public.customers WHERE id IN (v_cust_a, v_cust_b);
    DELETE FROM public.employees WHERE id = v_emp_driver;
    DELETE FROM public.tenant_memberships WHERE tenant_id IN (v_tenant_a, v_tenant_b);
    DELETE FROM public.tenant_roles WHERE tenant_id IN (v_tenant_a, v_tenant_b);
    DELETE FROM public.profiles WHERE id IN (v_user_admin, v_user_driver);
    DELETE FROM public.tenants WHERE id IN (v_tenant_a, v_tenant_b);

    RAISE NOTICE '[PASS] Teardown: Test records cleanly removed';
END $$;
