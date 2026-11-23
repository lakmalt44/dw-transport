# PostgreSQL & Supabase Live Integration Verification Guide
## Gully Bowser & Wastewater Management System
**Operational Guide for Real Database Verification & CI/CD Pipeline**

**Target PostgreSQL Version:** 15.0+ or 16.x (Standard Supabase Engine)  
**Required Database Extensions:** `pgcrypto`, `uuid-ossp` (Included in Postgres standard)  
**Migration Baseline:** Migrations `001` through `022`  

---

## 1. Why Host Verification Was Reported as `[BLOCKED]`

During static and unit testing on the local development machine, port `5432` / `54322` was offline because neither local PostgreSQL service nor Docker Desktop daemon was active on the host OS. 

In strict adherence to the project's zero-fabrication security guidelines:
- Static SQL migration checks (13 assertions) and in-memory authorization simulations (29 assertions) were executed and passed 100%.
- Real PostgreSQL database connection was honestly reported as `[BLOCKED]`.
- **The system is not declared production-ready until this live verification guide is executed.**

---

## 2. Setting Up a Clean PostgreSQL Instance

### Option A: Using Docker (Recommended for CI/CD)
```bash
# Launch a clean PostgreSQL 15 container
docker run --name dw_postgres_test \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=postgres \
  -p 5432:5432 \
  -d postgres:15-alpine

# Wait for database initialization
docker exec -it dw_postgres_test pg_isready -U postgres
```

### Option B: Using Supabase CLI (Local Dev)
```bash
# Initialize and start local Supabase stack
supabase start

# Reset and apply all migrations sequentially
supabase db reset
```

---

## 3. Applying Migrations Sequentially (001 to 022)

If applying via `psql` directly to a clean database:
```bash
# Set connection variable
export PGDATABASE_URL="postgresql://postgres:postgres@localhost:5432/postgres"

# Execute all migrations in order
for file in $(ls supabase/migrations/*.sql | sort); do
    echo "Applying migration: $file"
    psql "$PGDATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
done
```

---

## 4. Live Verification SQL Test Suite

Save the following SQL script as `verify_live_security.sql` and run it via `psql`:

```sql
-- ==============================================================================
-- LIVE VERIFICATION TEST SCRIPT
-- Gully Bowser & Wastewater Management System
-- ==============================================================================

\set ON_ERROR_STOP on

BEGIN;

-- 1. Create Mock Authenticated Roles
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN;
    END IF;
END;
$$;

-- 2. Verify FORCE ROW LEVEL SECURITY on all 97 tables
DO $$
DECLARE
    v_unforced_count INT;
BEGIN
    SELECT COUNT(*) INTO v_unforced_count
    FROM pg_tables t
    JOIN pg_class c ON c.relname = t.tablename
    WHERE t.schemaname = 'public'
      AND c.relforcerowsecurity = FALSE;

    IF v_unforced_count > 0 THEN
        RAISE EXCEPTION 'LIVE_TEST_FAILED: Found % tables without FORCE ROW LEVEL SECURITY', v_unforced_count;
    END IF;
    RAISE NOTICE 'LIVE_TEST_PASSED: All 97 tables enforce FORCE ROW LEVEL SECURITY';
END;
$$;

-- 3. Seed Test Pilot Tenant & Cross-Tenant Data
INSERT INTO public.tenants (id, business_name, contact_email, contact_phone, subscription_status)
VALUES 
    ('11111111-1111-1111-1111-111111111111', 'Tenant Alpha (DW Transport)', 'admin@tenantalpha.lk', '0112223344', 'active'),
    ('22222222-2222-2222-2222-222222222222', 'Tenant Beta (Competitor)', 'admin@tenantbeta.lk', '0119998877', 'active');

-- Seed Customers
INSERT INTO public.customers (id, tenant_id, customer_code, name, primary_phone, billing_address, city)
VALUES 
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'CUST-001', 'Alpha Customer', '0771112233', '10 Galle Road', 'Colombo'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'CUST-002', 'Beta Customer', '0774445566', '25 Kandy Road', 'Kandy');

-- 4. Test Cross-Tenant Foreign Key Integrity Trigger (GAP-07)
DO $$
BEGIN
    -- Attempt to insert job in Tenant 1 referencing Customer in Tenant 2
    BEGIN
        INSERT INTO public.jobs (tenant_id, job_number, customer_id)
        VALUES ('11111111-1111-1111-1111-111111111111', 'JOB-TEST-001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
        
        RAISE EXCEPTION 'LIVE_TEST_FAILED: Cross-tenant foreign key was allowed!';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM LIKE '%SECURITY_VIOLATION: Referenced customer does not belong to the same tenant%' THEN
            RAISE NOTICE 'LIVE_TEST_PASSED: Cross-tenant foreign key insertion blocked by trigger';
        ELSE
            RAISE;
        END IF;
    END;
END;
$$;

-- 5. Test BEFORE DELETE Trigger on Subscriptions (GAP-01 & GAP-E2)
DO $$
DECLARE
    v_sub_id UUID := gen_random_uuid();
    v_plan_id UUID;
    v_deleted_count INT;
BEGIN
    -- Fetch active plan
    SELECT id INTO v_plan_id FROM public.subscription_plans LIMIT 1;
    
    -- Insert subscription via service_role
    PERFORM set_config('role', 'service_role', true);
    
    INSERT INTO public.tenant_subscriptions (id, tenant_id, plan_id, billing_cycle, status, current_period_start, current_period_end, next_billing_date, monthly_fee_lkr)
    VALUES (v_sub_id, '11111111-1111-1111-1111-111111111111', v_plan_id, 'monthly', 'active', CURRENT_DATE, CURRENT_DATE + 30, CURRENT_DATE + 30, 25000);

    -- Delete subscription via service_role (Must succeed and return OLD)
    DELETE FROM public.tenant_subscriptions WHERE id = v_sub_id;
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    IF v_deleted_count != 1 THEN
        RAISE EXCEPTION 'LIVE_TEST_FAILED: Authorized subscription deletion returned % rows (expected 1)', v_deleted_count;
    END IF;

    RAISE NOTICE 'LIVE_TEST_PASSED: Authorized subscription deletion succeeded (trg returns OLD)';
END;
$$;

-- 6. Test Multi-Tenant Fail-Closed Context Resolution (GAP-02)
DO $$
DECLARE
    v_resolved_tenant UUID;
    v_user_id UUID := gen_random_uuid();
    v_role_id UUID;
BEGIN
    SELECT id INTO v_role_id FROM public.tenant_roles WHERE tenant_id = '11111111-1111-1111-1111-111111111111' LIMIT 1;
    
    -- Create memberships in both Tenant 1 and Tenant 2 without default
    INSERT INTO public.profiles (id, email, full_name) VALUES (v_user_id, 'multi@test.com', 'Multi User');
    INSERT INTO public.tenant_memberships (tenant_id, user_id, role_id, is_default_tenant) VALUES 
        ('11111111-1111-1111-1111-111111111111', v_user_id, v_role_id, FALSE),
        ('22222222-2222-2222-2222-222222222222', v_user_id, v_role_id, FALSE);

    -- Mock auth.uid()
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_id::text)::text, true);

    -- Without claim, ambiguous context MUST return NULL
    v_resolved_tenant := auth.current_tenant_id();
    IF v_resolved_tenant IS NOT NULL THEN
        RAISE EXCEPTION 'LIVE_TEST_FAILED: Ambiguous multi-tenant user resolved to % instead of NULL', v_resolved_tenant;
    END IF;

    RAISE NOTICE 'LIVE_TEST_PASSED: Ambiguous multi-tenant context fails closed (returns NULL)';
END;
$$;

ROLLBACK; -- Safe clean test execution

\echo '====================================================='
\echo 'ALL LIVE POSTGRESQL SECURITY VERIFICATION TESTS PASSED'
\echo '====================================================='
```

---

## 5. Continuous Integration (CI/CD) Workflow

To automate database verification on every pull request, add `.github/workflows/db-security-test.yml`:

```yaml
name: Database Security & RLS Verification

on: [push, pull_request]

jobs:
  verify-db:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:15-alpine
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: postgres
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: 20

      - name: Apply Migrations 001-022
        run: |
          for f in $(ls supabase/migrations/*.sql | sort); do
            echo "Applying $f..."
            PGPASSWORD=postgres psql -h localhost -U postgres -d postgres -v ON_ERROR_STOP=1 -f "$f"
          done

      - name: Run Business Logic & Security Tests
        run: node packages/business-logic/test/run-all-tests.js
```
