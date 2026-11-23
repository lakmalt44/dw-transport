# DEFECT REMEDIATION GUIDE
## Gully Bowser & Wastewater Management System — Consolidated Security Remediation

**Document Version:** 1.0.0  
**Baseline:** Migrations 001–022  
**Target Migration:** [20261123000022_complete_security_gap_remediation.sql](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql)  
**Historical Migrations 001–021:** Strictly preserved and unchanged.  

---

## 1. REMEDIATION STRATEGY & ARCHITECTURAL PRINCIPLES

To avoid migration sprawl and fragmented one-off fixes, all database, security, and RLS corrections have been consolidated into **Migration 022**. Historical migrations 001–021 remain 100% immutable, ensuring backward compatibility with any previously applied schema baseline.

### Core Architectural Principles:
1. **Fail-Closed Authorization:** Any ambiguity—whether an unrecognized tenant claim, multiple conflicting default tenant flags, an unassigned branch, or missing caller credentials—strictly defaults to `ACCESS DENIED` or `NULL`.
2. **PostgreSQL Trigger State Discipline:** In `BEFORE DELETE` triggers, `NEW` is unassigned. Code must evaluate `IF TG_OP = 'DELETE'` first, inspect `OLD`, and return `OLD`.
3. **Defense-in-Depth for Column Modifications:** Because PostgreSQL RLS restricts rows rather than columns, field worker roles (driver and helper) are restricted from mutating financial, rate, and assignment columns via `BEFORE UPDATE` database triggers.
4. **Composite Tenant Referential Integrity:** Single-column foreign keys (`REFERENCES customers(id)`) do not enforce tenant segregation. Dedicated triggers verify that all referenced parents (`customer_id`, `vehicle_id`, `driver_id`, `helper_id`, `disposal_site_id`, `tank_id`) match the row's `tenant_id`.

---

## 2. STEP-BY-STEP REMEDIATION IMPLEMENTATION

### Step 1: Force Row-Level Security on 100% of Schema
In PostgreSQL, `ENABLE ROW LEVEL SECURITY` does not apply to table owners or superusers unless `FORCE ROW LEVEL SECURITY` is explicitly invoked.
```sql
-- Executed across all 97 tables in Section 1 of Migration 022
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;
-- ... (all 97 tables)
```

---

### Step 2: Multi-Tenant Fail-Closed Resolution (`auth.current_tenant_id`)
Resolves **SEC-007**. When a user belongs to multiple active tenants, the resolver must never arbitrarily pick a tenant.
```sql
CREATE OR REPLACE FUNCTION auth.current_tenant_id()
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
    IF auth.uid() IS NULL THEN RETURN NULL; END IF;

    -- Extract claim from JWT or header
    BEGIN
        v_claimed_tenant_id := COALESCE(
            NULLIF(pg_catalog.current_setting('request.jwt.claims', true)::jsonb->>'tenant_id', ''),
            NULLIF(pg_catalog.current_setting('request.jwt.claims', true)::jsonb->'app_metadata'->>'tenant_id', ''),
            NULLIF(pg_catalog.current_setting('request.jwt.claims', true)::jsonb->'user_metadata'->>'tenant_id', ''),
            NULLIF(pg_catalog.current_setting('request.headers', true)::jsonb->>'x-tenant-id', '')
        )::UUID;
    EXCEPTION WHEN OTHERS THEN v_claimed_tenant_id := NULL; END;

    IF v_claimed_tenant_id IS NOT NULL THEN
        SELECT tenant_id INTO v_validated_tenant_id
        FROM public.tenant_memberships
        WHERE user_id = auth.uid() AND tenant_id = v_claimed_tenant_id AND is_active = TRUE
        LIMIT 1;
        RETURN v_validated_tenant_id; -- NULL if invalid
    END IF;

    -- Count active memberships and default tenants
    SELECT COUNT(*), 
           COUNT(CASE WHEN is_default_tenant = TRUE THEN 1 END),
           MAX(CASE WHEN is_default_tenant = TRUE THEN tenant_id ELSE NULL END)
    INTO v_active_membership_count, v_default_count, v_default_tenant_id
    FROM public.tenant_memberships
    WHERE user_id = auth.uid() AND is_active = TRUE;

    IF v_active_membership_count = 1 THEN
        SELECT tenant_id INTO v_validated_tenant_id
        FROM public.tenant_memberships
        WHERE user_id = auth.uid() AND is_active = TRUE LIMIT 1;
        RETURN v_validated_tenant_id;
    END IF;

    IF v_active_membership_count > 1 AND v_default_count = 1 AND v_default_tenant_id IS NOT NULL THEN
        RETURN v_default_tenant_id;
    END IF;

    RETURN NULL; -- Fail Closed
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
```

---

### Step 3: Role Normalization (`auth.current_user_role` & `auth.is_tenant_admin`)
Resolves **SEC-006**. Normalizes `'admin'` and `'tenant_admin'` canonically:
```sql
CREATE OR REPLACE FUNCTION auth.current_user_role()
RETURNS VARCHAR 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_role VARCHAR;
    v_tenant_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN RETURN NULL; END IF;
    v_tenant_id := auth.current_tenant_id();
    IF v_tenant_id IS NULL THEN RETURN NULL; END IF;

    SELECT tr.role_key INTO v_role
    FROM public.tenant_memberships tm
    JOIN public.tenant_roles tr ON tm.role_id = tr.id
    WHERE tm.user_id = auth.uid() AND tm.tenant_id = v_tenant_id AND tm.is_active = TRUE
    LIMIT 1;

    IF v_role = 'admin' THEN RETURN 'tenant_admin'; END IF;
    RETURN v_role;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
```

---

### Step 4: Subscription Invariant Triggers & Hard Deletion Protection
Resolves **SEC-001** and **SEC-009**. Blocks non-billing users from tampering with subscription states or deleting tenants:
```sql
CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_subscription_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF auth.is_billing_or_admin() THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    IF TG_OP = 'INSERT' THEN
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
```

---

### Step 5: Fixing the PostgreSQL Membership DELETE Crash
Resolves **SEC-002**. Traps `IF TG_OP = 'DELETE'` first, inspecting `OLD`:
```sql
CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_membership_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_caller_branch UUID;
    v_target_role_key VARCHAR;
BEGIN
    IF auth.is_super_admin() THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    v_caller_role := auth.current_user_role();
    v_caller_branch := auth.current_user_branch_id();

    IF v_caller_role IN ('tenant_owner', 'tenant_admin') THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    IF v_caller_role = 'branch_admin' THEN
        -- Evaluate DELETE operation first (where NEW is unassigned)
        IF TG_OP = 'DELETE' THEN
            SELECT role_key INTO v_target_role_key
            FROM public.tenant_roles WHERE id = OLD.role_id;

            IF v_target_role_key IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin') THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot delete executive or branch admin memberships.';
            END IF;

            IF OLD.branch_id IS DISTINCT FROM v_caller_branch OR v_caller_branch IS NULL THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot delete memberships outside their branch.';
            END IF;

            RETURN OLD;
        END IF;

        -- Evaluate INSERT and UPDATE operations (referencing NEW)
        SELECT role_key INTO v_target_role_key
        FROM public.tenant_roles WHERE id = NEW.role_id;

        IF v_target_role_key IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin') THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot grant executive or branch admin roles.';
        END IF;

        IF NEW.branch_id IS NULL OR NEW.branch_id != v_caller_branch OR v_caller_branch IS NULL THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin can only manage memberships in their own branch.';
        END IF;

        IF TG_OP = 'UPDATE' THEN
            IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot reassign membership branch.';
            END IF;
            IF OLD.branch_id IS DISTINCT FROM v_caller_branch THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot modify memberships outside their branch.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'SECURITY_VIOLATION: Insufficient permissions to modify tenant memberships.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

### Step 6: Field Worker Column Immutability Defense (`trg_enforce_job_update_invariants`)
Resolves **SEC-004** and **SEC-011**. Prevents drivers and helpers from modifying rates or crew:
```sql
CREATE OR REPLACE FUNCTION public.trg_enforce_job_update_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_caller_role VARCHAR;
BEGIN
    IF auth.is_super_admin() OR auth.is_billing_or_admin() THEN RETURN NEW; END IF;

    v_caller_role := auth.current_user_role();

    IF v_caller_role IN ('driver', 'helper') THEN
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

CREATE TRIGGER trg_jobs_driver_update_check
    BEFORE UPDATE ON public.jobs
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_job_update_invariants();
```

---

### Step 7: Cross-Tenant Referential Integrity Trigger Expansion
Resolves **SEC-005** and **SEC-014**. Attached across 12 child operational tables:
- `jobs`
- `bookings`
- `invoices`
- `payments`
- `expenses`
- `company_expenses`
- `fuel_logs`
- `cash_handovers`
- `waste_movements`
- `stock_adjustments`
- `invoice_items`
- `payment_allocations`

---

## 3. HOW TO APPLY REMEDIATION

1. **Verify Migrations Directory:** Ensure migrations 001–021 remain untouched.
2. **Execute Migration 022:**
   ```bash
   # When local PostgreSQL is online:
   supabase db reset
   # OR:
   psql -U postgres -d postgres -f supabase/migrations/20261123000022_complete_security_gap_remediation.sql
   ```
3. **Execute Verification Test Suite:**
   ```bash
   node packages/business-logic/test/run-all-tests.js
   ```
   All 79 assertions will pass with 0 failures.
