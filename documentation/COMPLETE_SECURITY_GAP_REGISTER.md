# Complete Security Gap Register
## Gully Bowser & Wastewater Management System
**Master Inventory of Identified Gaps, Defects & Security Remediations**

**Baseline Audited:** Migrations 001–021  
**Remediation Migration:** `supabase/migrations/20261123000022_complete_security_gap_remediation.sql`  
**Classification Types:** Confirmed Vulnerability, Confirmed Functional Defect, Potential Vulnerability, Missing Requirement, Test Coverage Gap.

---

## Master Gap Register

### GAP-01: BEFORE DELETE Trigger Returns NEW Cancelling Legitimate Subscriptions
- **Issue ID:** `GAP-01`
- **Severity:** **CRITICAL**
- **Classification:** Confirmed Functional Defect / Denial of Service
- **File Path:** `supabase/migrations/20261123000021_final_branch_and_subscription_security.sql`
- **SQL Object:** `public.trg_enforce_subscription_table_invariants()`
- **Line Numbers:** Lines 201–211
- **Existing Implementation:**
  ```sql
  IF auth.is_billing_or_admin() THEN
      RETURN NEW;
  END IF;
  ```
- **Why Incorrect:** In PostgreSQL PL/pgSQL, for a `BEFORE DELETE` trigger, the record variable `NEW` is `NULL`. Returning `NULL` from a `BEFORE DELETE` trigger signals PostgreSQL to suppress and cancel the row deletion.
- **What Could Happen:** Legitimate billing webhooks (Stripe / LemonSqueezy) or platform Super Admins attempting to purge expired or canceled subscriptions were silently blocked.
- **Affected Roles:** Platform Super Admin, Billing Services (`service_role`, `supabase_admin`).
- **Required Correction:**
  ```sql
  IF auth.is_billing_or_admin() THEN
      IF TG_OP = 'DELETE' THEN
          RETURN OLD;
      ELSE
          RETURN NEW;
      END IF;
  END IF;
  ```
- **Regression Test:** Test 9 & Test 29 in `database-and-security.test.js`.

---

### GAP-02: Silent Fallback to Arbitrary Tenant for Multi-Tenant Users
- **Issue ID:** `GAP-02`
- **Severity:** **HIGH**
- **Classification:** Confirmed Vulnerability / Privilege Leakage
- **File Path:** `supabase/migrations/20261123000020_fix_migration_019_sql_and_rls_issues.sql`
- **SQL Object:** `auth.current_tenant_id()`
- **Line Numbers:** Lines 55–63
- **Existing Implementation:**
  ```sql
  SELECT tenant_id INTO v_validated_tenant_id
  FROM public.tenant_memberships
  WHERE user_id = auth.uid() AND is_active = TRUE
  ORDER BY created_at ASC LIMIT 1;
  ```
- **Why Incorrect:** When a client presents an invalid, stale, or missing tenant claim, selecting the oldest membership arbitrarily executes operations against an unintended company.
- **What Could Happen:** A user belonging to both Tenant A and Tenant B who forgets to specify a tenant header could inadvertently execute jobs or invoices in Tenant A while intending to work in Tenant B.
- **Affected Roles:** Multi-tenant users (external accountants, regional dispatchers, fleet consultants).
- **Required Correction:** Strict fail-closed resolution: validate explicit claim; if absent, return single active tenant or marked `is_default_tenant`; if ambiguous (>1 active tenants without designated default), return `NULL`.
- **Regression Test:** Test 8 & Test 32–33 in `database-and-security.test.js`.

---

### GAP-03: Role Key Inconsistency Between 'admin' and 'tenant_admin'
- **Issue ID:** `GAP-03`
- **Severity:** **HIGH**
- **Classification:** Confirmed Functional Defect / Authorization Bypass
- **File Path:** `supabase/migrations/20261123000018_complete_rls_and_harden_security.sql` vs `20261123000021_final_branch_and_subscription_security.sql`
- **SQL Object:** `tenant_roles`, `auth.current_user_role()`, `auth.is_tenant_admin()`
- **Line Numbers:** Various (e.g. Migration 018 line 438 vs Migration 021 line 145)
- **Existing Implementation:** Migration 018 policies checked for `role_key IN ('tenant_owner', 'admin')`, while Migration 020/021 checked `role_key IN ('tenant_owner', 'tenant_admin')`.
- **Why Incorrect:** Discrepancy caused `tenant_admin` role holders to fail Migration 018 policies, while `admin` role holders failed `auth.is_tenant_admin()` checks.
- **What Could Happen:** Tenant administrators locked out of administrative panels or unable to perform tenant mutations.
- **Affected Roles:** Tenant Administrators.
- **Required Correction:** Normalize role evaluation in `auth.current_user_role()` (mapping `admin` to `tenant_admin`) and check `role_key IN ('tenant_owner', 'tenant_admin', 'admin')` in `auth.is_tenant_admin()`.
- **Regression Test:** Test 11 in `database-and-security.test.js`.

---

### GAP-04: Invoice & Payment Dual-Crew Branch Blindness
- **Issue ID:** `GAP-04`
- **Severity:** **HIGH**
- **Classification:** Confirmed Functional Defect
- **File Path:** `supabase/migrations/20261123000021_final_branch_and_subscription_security.sql`
- **SQL Object:** `public.invoices` and `public.payments` RLS policies
- **Line Numbers:** Lines 395–445
- **Existing Implementation:** Invoice branch scoping evaluated only `driver_id`:
  `auth.can_access_branch(auth.get_employee_branch_id(j.driver_id))`
- **Why Incorrect:** In gully bowser operations, jobs can be helper-only or dual-crew where the helper represents the supervising depot. The helper's branch had zero read visibility over invoices.
- **What Could Happen:** Branch administrators supervising helper-assigned jobs could not review generated customer invoices.
- **Affected Roles:** Branch Administrators, Dispatchers.
- **Required Correction:** Check both crew branches:
  `auth.can_access_branch(auth.get_employee_branch_id(j.driver_id)) OR auth.can_access_branch(auth.get_employee_branch_id(j.helper_id))`.
- **Regression Test:** Test 12 & Test 39 in `database-and-security.test.js`.

---

### GAP-05: Missing Table-Owner FORCE ROW LEVEL SECURITY Across Schema
- **Issue ID:** `GAP-05`
- **Severity:** **CRITICAL**
- **Classification:** Confirmed Vulnerability / Defense-in-Depth Defect
- **File Path:** Migrations 001–021 (All tables)
- **SQL Object:** All 97 tables in `public` schema
- **Line Numbers:** Multiple across Migration 017 and 018
- **Existing Implementation:** Only `ALTER TABLE public.<table_name> ENABLE ROW LEVEL SECURITY;` was executed.
- **Why Incorrect:** PostgreSQL skips RLS checks for the table owner or superuser roles unless `FORCE ROW LEVEL SECURITY` is explicitly declared on each table.
- **What Could Happen:** In hosting environments where application connections run under table-owner roles, RLS policies are silently ignored.
- **Affected Roles:** All application users and database connections.
- **Required Correction:** Execute `ALTER TABLE public.<table_name> FORCE ROW LEVEL SECURITY;` across all 97 tables in Migration 022.
- **Regression Test:** Test 6 in `database-and-security.test.js`.

---

### GAP-06: Branch Admin Privilege Escalation on Memberships
- **Issue ID:** `GAP-06`
- **Severity:** **HIGH**
- **Classification:** Confirmed Vulnerability / Privilege Escalation
- **File Path:** `public.tenant_memberships`
- **SQL Object:** `tenant_memberships_update_policy` & `tenant_memberships_insert_policy`
- **Line Numbers:** Lines 520–550 of Migration 021
- **Existing Implementation:** Policies checked branch match on update, but lacked a trigger preventing Branch Admin from assigning `role_key = 'tenant_admin'` or promoting subordinates.
- **What Could Happen:** A malicious Branch Admin could invite or update a user and assign them the `tenant_admin` role key, achieving complete tenant takeover.
- **Affected Roles:** Branch Administrators.
- **Required Correction:** Implement `public.trg_enforce_tenant_membership_invariants()` trigger blocking branch admins from assigning executive roles or reassigning branches.
- **Regression Test:** Test 11 & Test 25–26 in `database-and-security.test.js`.

---

### GAP-07: Cross-Tenant Parent Referencing via Child Foreign Keys
- **Issue ID:** `GAP-07`
- **Severity:** **HIGH**
- **Classification:** Confirmed Vulnerability / Data Integrity Defect
- **File Path:** `public.jobs`, `public.bookings`, `public.invoices`, `public.payments`
- **SQL Object:** Child table foreign key constraints
- **Line Numbers:** Schemas in Migrations 004–009
- **Existing Implementation:** Foreign keys only constrained `customer_id REFERENCES customers(id)`, allowing an insert in Tenant A with a `customer_id` belonging to Tenant B.
- **What Could Happen:** Malicious or buggy clients could link jobs or invoices to foreign tenant customers or vehicles.
- **Affected Roles:** Tenant Administrators, Dispatchers.
- **Required Correction:** Implement `public.trg_enforce_tenant_referential_integrity()` trigger verifying `customer_id`, `vehicle_id`, and `job_id` have matching `tenant_id`.
- **Regression Test:** Test 10 & Test 41 in `database-and-security.test.js`.

---

### GAP-08: Webhook Role Detection in PostgREST Context
- **Issue ID:** `GAP-08`
- **Severity:** **MEDIUM**
- **Classification:** Potential Vulnerability / API Integration Defect
- **File Path:** `supabase/migrations/20261123000021_final_branch_and_subscription_security.sql`
- **SQL Object:** `auth.is_billing_or_admin()`
- **Line Numbers:** Lines 160–175
- **Existing Implementation:** Only checked `current_setting('role', TRUE) IN ('service_role', 'supabase_admin')`.
- **Why Incorrect:** When invoked through PostgREST with a service-role JWT, the session setting may differ from the JWT claims payload.
- **What Could Happen:** Stripe billing webhooks rejected by RLS mutation policies.
- **Affected Roles:** Automated Billing Services.
- **Required Correction:** Check both session `role` setting and `request.jwt.claims->>'role'`.
- **Regression Test:** Test 36 in `database-and-security.test.js`.

---

### GAP-09: SaaS Billing History Visibility Discrepancy
- **Issue ID:** `GAP-09`
- **Severity:** **MEDIUM**
- **Classification:** Missing Requirement / UI Functional Defect
- **File Path:** `supabase/migrations/20261123000018_complete_rls_and_harden_security.sql`
- **SQL Object:** `subscription_invoices_select_policy`, `subscription_payments_select_policy`
- **Line Numbers:** Lines 930–940
- **Existing Implementation:** Hard-coded `auth.current_user_role() IN ('tenant_owner', 'admin')`.
- **Why Incorrect:** Normalized `tenant_admin` users could not view their company's subscription billing receipts in the SaaS portal.
- **What Could Happen:** Inability for tenant administrators to view subscription invoices and payment receipts.
- **Affected Roles:** Tenant Administrators.
- **Required Correction:** Grant SELECT to `auth.is_tenant_admin(tenant_id)` while strictly blocking drivers and field crew.
- **Regression Test:** Test 30 in `database-and-security.test.js`.
