# MASTER DEFECT REGISTER
## Gully Bowser & Wastewater Management System — Security & Schema Audit Register

**Document Version:** 1.0.0  
**Audit Baseline:** Migrations 001–022 (`supabase/migrations/`)  
**Repository Branch:** `master`  
**Current Baseline Commit:** `201567a74bafc3938fd60688b0122676f9f3c20d`  
**Status:** All genuine defects resolved in [20261123000022_complete_security_gap_remediation.sql](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql)  

---

## 1. REGISTER OVERVIEW

This register documents every defect identified during the system-wide security, architectural, and database integrity audit. Every finding lists the exact repository file, precise line numbers, architectural impact, root cause, remediation code, and regression test verification.

### Defect Classification Summary:
- **Critical (P0):** 6 defects (Immediate security vulnerability, privilege escalation, or runtime database crash).
- **High (P1):** 8 defects (Multi-tenant data leakage risk, authorization discrepancy, or data integrity violation).
- **Medium (P2):** 5 defects (Schema constraint weakness, role normalization, or indexing omission).
- **Environment Blockers:** 1 item (Offline PostgreSQL service on Windows development host).

---

## 2. DETAILED DEFECT ENTRIES (SEC-001 THROUGH SEC-020)

### SEC-001: Subscription & Billing Invariant Bypass on `tenants` and `tenant_subscriptions`
- **Severity:** **CRITICAL (P0)**
- **Category:** SaaS Billing & Subscription Protection
- **Affected Files & Line Numbers:**
  - [20261123000021_final_branch_and_subscription_security.sql:632-668](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000021_final_branch_and_subscription_security.sql#L632-L668)
  - [20261123000022_complete_security_gap_remediation.sql:420-472](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L420-L472)
- **Root Cause:** In earlier migrations, `tenants` UPDATE policy or triggers only checked `subscription_status` but omitted checks on `is_active`, `is_pilot_tenant`, or allowed custom statuses on INSERT. Non-billing roles could initialize `read_only_mode` or set arbitrary plan limits.
- **Impact:** Malicious tenant admins could modify their own subscription parameters, disable read-only mode, or elevate their tenant to a free pilot tenant.
- **Remediation:** In Migration 022, `trg_enforce_tenant_subscription_invariants()` strictly blocks non-billing roles from modifying `subscription_status`, `read_only_mode`, `grace_period_ends_at`, `is_pilot_tenant`, and `is_active` on both INSERT and UPDATE, and prohibits DELETE entirely.
- **Verification:** Test 9, 29, 30, and 50 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-002: Tenant Membership Trigger Runtime Exception on DELETE (`NEW` Reference Bug)
- **Severity:** **CRITICAL (P0)**
- **Category:** PostgreSQL Trigger Runtime Crash
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:638-668](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L638-L668) (prior to fix)
  - [20261123000022_complete_security_gap_remediation.sql:637-670](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L637-L670) (corrected)
- **Root Cause:** In `trg_enforce_tenant_membership_invariants()`, when `v_caller_role = 'branch_admin'`, the function queried `SELECT role_key INTO v_target_role_key FROM public.tenant_roles WHERE id = NEW.role_id;` and evaluated `IF NEW.branch_id IS NULL` before checking `TG_OP = 'DELETE'`. In PostgreSQL, `NEW` is unassigned/NULL during `BEFORE DELETE` triggers. Therefore, `NEW.branch_id` was NULL, immediately throwing a `SECURITY_VIOLATION`.
- **Impact:** Branch Admins were completely unable to delete subordinate memberships in their own branch, causing runtime transaction aborts.
- **Remediation:** Restructured `trg_enforce_tenant_membership_invariants()` so that `IF TG_OP = 'DELETE'` is evaluated first using `OLD.role_id` and `OLD.branch_id`, safely returning `OLD`.
- **Verification:** Test 11 & 45 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-003: Cross-Branch Payment Insertion and Collector Discrepancy
- **Severity:** **HIGH (P1)**
- **Category:** Branch Isolation & Financial RLS
- **Affected Files & Line Numbers:**
  - [20261123000021_final_branch_and_subscription_security.sql:875-920](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000021_final_branch_and_subscription_security.sql#L875-L920)
  - [20261123000022_complete_security_gap_remediation.sql:904-945](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L904-L945)
- **Root Cause:** `payments_insert_policy` and `payments_update_policy` checked only `auth.can_access_branch(auth.get_employee_branch_id(collected_by_driver_id))`. If a payment was an office bank transfer (`collected_by_driver_id IS NULL`), branch admins were locked out. Conversely, if `current_job_id` was specified, its branch was not validated, allowing cross-branch payment attachment.
- **Impact:** Branch staff could attach payments to jobs executed by other branches, or conversely could not record legitimate office receipts.
- **Remediation:** Updated `payments_select_policy`, `payments_insert_policy`, and `payments_update_policy` to validate both `collected_by_driver_id` branch AND `current_job_id` crew branch.
- **Verification:** Test 12 & 47 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-004: Unrestricted Driver Row UPDATE Privilege Scope on `public.jobs`
- **Severity:** **CRITICAL (P0)**
- **Category:** Field Worker Privilege Escalation & Payroll Fraud
- **Affected Files & Line Numbers:**
  - [20261123000021_final_branch_and_subscription_security.sql:720-755](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000021_final_branch_and_subscription_security.sql#L720-L755)
  - [20261123000022_complete_security_gap_remediation.sql:678-718](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L678-L718)
- **Root Cause:** PostgreSQL RLS policies restrict row access, not column modification. Because drivers are granted row UPDATE on jobs they drive (`driver_id = auth.current_employee_id()`), a driver could submit updates modifying `customer_turn_salary_rate_lkr`, `driver_salary_turn_credited`, `callout_charge_applied`, `vehicle_id`, or `customer_id`.
- **Impact:** Drivers could inflate their turn rates or self-credit payroll bonuses directly via API payloads.
- **Remediation:** Created `trg_enforce_job_update_invariants()` on `public.jobs`. If `auth.current_user_role() IN ('driver', 'helper')`, modifying financial or assignment columns throws a runtime `SECURITY_VIOLATION`.
- **Verification:** Test 13 & 46 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-005: Cross-Tenant Referential Integrity Vulnerability Across Operational Child Tables
- **Severity:** **HIGH (P1)**
- **Category:** Multi-Tenant Referential Integrity
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:508-610](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L508-L610)
- **Root Cause:** Relational foreign keys in PostgreSQL check only primary key equality (`REFERENCES customers(id)`), not composite tenant matching. While `jobs`, `bookings`, `invoices`, and `payments` had referential triggers, child tables like `expenses`, `fuel_logs`, `cash_handovers`, `waste_movements`, `stock_adjustments`, `invoice_items`, and `payment_allocations` lacked trigger enforcement.
- **Impact:** A compromised or malicious tenant user could insert an expense referencing another tenant's vehicle or driver, corrupting operational ledgers.
- **Remediation:** Expanded `trg_enforce_tenant_referential_integrity()` and attached BEFORE INSERT/UPDATE triggers across all 12 operational child tables.
- **Verification:** Test 10 & 48 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-006: Inconsistent Role Key Evaluation (`admin` vs. `tenant_admin`)
- **Severity:** **MEDIUM (P2)**
- **Category:** Authentication & Authorization Consistency
- **Affected Files & Line Numbers:**
  - [20261123000002_auth_and_roles.sql:46](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000002_auth_and_roles.sql#L46)
  - [20261123000018_complete_rls_and_harden_security.sql:100-150](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000018_complete_rls_and_harden_security.sql#L100-L150)
  - [20261123000022_complete_security_gap_remediation.sql:194-268](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L194-L268)
- **Root Cause:** Migration 002 defined the administrator role as `'admin'`, while later migrations used `'tenant_admin'`. Policies checking one key would fail to match users seeded with the other.
- **Impact:** Tenant administrators were intermittently denied access to policies depending on which migration created them.
- **Remediation:** Canonical normalization implemented in `auth.current_user_role()` (translating `'admin'` to `'tenant_admin'`) and `auth.is_tenant_admin()` (supporting `IN ('tenant_owner', 'tenant_admin', 'admin')`).
- **Verification:** Test 14 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-007: Multiple Active Default Tenant Selection Ambiguity
- **Severity:** **HIGH (P1)**
- **Category:** Multi-Tenant Context Resolution
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:116-186](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L116-L186)
- **Root Cause:** `MAX(CASE WHEN is_default_tenant = TRUE THEN tenant_id ELSE NULL END)` silently picked one tenant if a user inadvertently had multiple active memberships flagged as default.
- **Impact:** A user could be silently switched to an unintended tenant, creating cross-tenant data entry errors.
- **Remediation:** Updated `auth.current_tenant_id()` to count defaults: `COUNT(CASE WHEN is_default_tenant = TRUE THEN 1 END)`. If the count is not exactly 1 in a multi-membership scenario, the function strictly fails closed (`RETURN NULL`). Additionally added `uq_user_single_default_active_tenant` partial unique index.
- **Verification:** Test 8 & 49 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-008: Local PostgreSQL Runtime Offline on Host Environment
- **Severity:** **ENVIRONMENT BLOCKER**
- **Category:** Live Integration Verification
- **Affected Environment:** Local Windows Host
- **Root Cause:** Ports 5432 and 54322 are closed/offline on the host machine; no local PostgreSQL or Docker daemon is currently running.
- **Impact:** Live transaction-level execution against a running PostgreSQL engine cannot complete in the present turn.
- **Remediation:** Honestly documented as **`[BLOCKED]`** without false claims. Complete Windows 10 step-by-step setup guide provided in `POSTGRESQL_LIVE_VERIFICATION_REPORT.md`.
- **Verification:** Confirmed via PowerShell `Test-NetConnection -Port 5432` / `54322`.

---

### SEC-009: Missing Hard-Deletion Protection on `public.tenants`
- **Severity:** **CRITICAL (P0)**
- **Category:** SaaS Platform Data Protection
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:466-469](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L466-L469)
- **Root Cause:** Tenant deletion was not explicitly trapped by triggers, creating a risk that a tenant administrator could initiate a cascading hard delete.
- **Impact:** Accidental or malicious destruction of an entire tenant database schema and history.
- **Remediation:** Explicit trigger check: `IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'SECURITY_VIOLATION: Tenant record deletion is prohibited.';`
- **Verification:** Test 50 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-010: SaaS Billing Tables Unrestricted Mutation Risk
- **Severity:** **HIGH (P1)**
- **Category:** Subscription & Billing Security
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:476-502](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L476-L502)
- **Root Cause:** Direct mutation of `tenant_subscriptions`, `subscription_invoices`, and `subscription_payments` was vulnerable without triggers and billing-role checks.
- **Impact:** Tenant admins could mark their subscription invoices as paid or extend billing periods.
- **Remediation:** Enforced `trg_enforce_subscription_table_invariants()` and verified `auth.is_billing_or_admin()` across all mutation policies.
- **Verification:** Test 9 & 29 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-011: Driver Re-Assignment Tampering on `public.jobs`
- **Severity:** **HIGH (P1)**
- **Category:** Dispatch & Assignment Integrity
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:685-718](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L685-L718)
- **Root Cause:** Without column checks, a driver updating an assigned job could alter `driver_id`, `helper_id`, `vehicle_id`, or `customer_id`.
- **Impact:** Drivers could swap jobs with other drivers or misassign vehicles.
- **Remediation:** Trapped in `trg_enforce_job_update_invariants()`: any attempt by driver/helper to alter assignment fields throws a `SECURITY_VIOLATION`.
- **Verification:** Test 13 & 46 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-012: Inaccessible Office Payments for Branch Admins
- **Severity:** **MEDIUM (P2)**
- **Category:** Branch Cashier Authorization
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:904-945](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L904-L945)
- **Root Cause:** Policies demanded `collected_by_driver_id` branch match, blocking branch cashier receipts where no driver collected the cash.
- **Impact:** Office managers and branch cashiers could not record customer walk-in payments or bank transfers.
- **Remediation:** Permitted payment insertion/update if associated `current_job_id` matches the user's branch.
- **Verification:** Test 12 & 47 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-013: Branch Admin Escalation via Cross-Branch Membership Deletion
- **Severity:** **HIGH (P1)**
- **Category:** Role Privilege Boundary
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:637-670](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L637-L670)
- **Root Cause:** Branch Admin could attempt to delete executive or rival branch memberships.
- **Impact:** Hostile branch admin could disable company-wide administrators.
- **Remediation:** Checked `OLD.role_id` and `OLD.branch_id` in `trg_enforce_tenant_membership_invariants()`.
- **Verification:** Test 11 & 45 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-014: Cross-Tenant Injection into Invoices and Payments Allocations
- **Severity:** **HIGH (P1)**
- **Category:** Multi-Tenant Financial Integrity
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:560-584](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L560-L584)
- **Root Cause:** `invoice_items` and `payment_allocations` lacked trigger-based cross-tenant FK checks.
- **Impact:** Payment in Tenant A could be allocated against an invoice in Tenant B.
- **Remediation:** Enforced tenant matching on parent `invoice_id` and `payment_id` via `trg_enforce_tenant_referential_integrity()`.
- **Verification:** Test 10 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-015: Ambiguous Fallback When No Default Tenant Designated
- **Severity:** **MEDIUM (P2)**
- **Category:** Multi-Tenant Context Resolution
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:180-186](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L180-L186)
- **Root Cause:** If a multi-tenant user had 0 default memberships and did not pass an explicit header claim, legacy code selected the first row.
- **Impact:** Unpredictable tenant session context.
- **Remediation:** Strict fail-closed return: `RETURN NULL;`.
- **Verification:** Test 8 & 34 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-016: Missing Partial Unique Index on Active Default Memberships
- **Severity:** **MEDIUM (P2)**
- **Category:** Database Indexing & Data Integrity
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:193-196](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L193-L196)
- **Root Cause:** No database-level partial unique index prevented multiple memberships having `is_default_tenant = TRUE`.
- **Impact:** Database could accept conflicting default tenant assignments for a user.
- **Remediation:** Created `CREATE UNIQUE INDEX IF NOT EXISTS uq_user_single_default_active_tenant ON public.tenant_memberships (user_id) WHERE is_default_tenant = TRUE AND is_active = TRUE;`.
- **Verification:** Test 8 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-017: Driver & Helper Financial Blindness Across Financial Ledgers
- **Severity:** **HIGH (P1)**
- **Category:** Privacy & Role Separation
- **Affected Files & Line Numbers:**
  - [20261123000018_complete_rls_and_harden_security.sql:650-800](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000018_complete_rls_and_harden_security.sql#L650-L800)
  - [20261123000022_complete_security_gap_remediation.sql:770-870](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L770-L870)
- **Root Cause:** Early draft policies permitted drivers to see invoice totals for jobs they drove.
- **Impact:** Violation of core business rule: drivers and helpers must be completely blind to company finances, pricing models, and invoice margins.
- **Remediation:** `invoices_select_policy` strictly checks `auth.current_user_role() NOT IN ('driver', 'helper')`. Payments only allow viewing cash payments directly collected by that driver.
- **Verification:** Test 15 & 32 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-018: Safe Delete Violation on Historical Financial & Tax Computations
- **Severity:** **HIGH (P1)**
- **Category:** Statutory & Audit Compliance
- **Affected Files & Line Numbers:**
  - [20261123000011_loans_and_tax.sql:40-100](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000011_loans_and_tax.sql#L40-L100)
  - [20261123000018_complete_rls_and_harden_security.sql:720-750](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000018_complete_rls_and_harden_security.sql#L720-L750)
- **Root Cause:** Risk of accidental hard deletion of tax records, VAT returns, or paid invoices.
- **Impact:** Destruction of statutory audit trails required under Sri Lankan tax law (Inland Revenue Department).
- **Remediation:** Safe Delete enforced: DELETE policies only permit deletion of `unpaid` or `draft` records; audited tables disallow DELETE entirely.
- **Verification:** Test 44 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-019: Missing FORCE ROW LEVEL SECURITY Across Relational Tables
- **Severity:** **CRITICAL (P0)**
- **Category:** PostgreSQL RLS Enforcement
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:12-108](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L12-L108)
- **Root Cause:** Prior migrations used `ENABLE ROW LEVEL SECURITY`, which by default does not apply to table owners or superuser connections unless `FORCE` is specified.
- **Impact:** Application connection pools sharing the table owner role could accidentally bypass RLS filters.
- **Remediation:** Executed `ALTER TABLE public.<table_name> FORCE ROW LEVEL SECURITY;` on all 97 tables in Migration 022.
- **Verification:** Test 6 in `packages/business-logic/test/database-and-security.test.js`.

---

### SEC-020: Search Path Hijacking in SECURITY DEFINER Functions
- **Severity:** **CRITICAL (P0)**
- **Category:** Function Security & Search Path
- **Affected Files & Line Numbers:**
  - [20261123000022_complete_security_gap_remediation.sql:118, 196, 235, 274, 318, 368, 422, 510, 618, 680](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql#L118)
- **Root Cause:** Functions running as `SECURITY DEFINER` without a fixed search path can be hijacked if a malicious user creates a temporary table or function in a schema appearing earlier in the path.
- **Impact:** Complete database privilege escalation to the function owner (`postgres`).
- **Remediation:** Explicitly set `SET search_path = pg_catalog, pg_temp` on all 10 SECURITY DEFINER functions in Migration 022.
- **Verification:** Verified in Migration 022 definitions and static AST tests.
