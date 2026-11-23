# Phase 1.2 – Step 1: Git Backup, Comprehensive Project Inspection & Security Worklist
## Gully Bowser & Wastewater Management System
**Multi-Tenant Cloud Commercial SaaS Platform**

**Inspection Date:** November 23, 2026  
**Auditor / System Agent:** DeepMind Antigravity  
**Target Repository:** `c:\Users\PC Headquarters\Desktop\dw transport`  
**Execution Phase:** Phase 1.2 – Security Completion & Build Verification (Step 1: Read-Only Inspection & Backup)

---

## 1. Executive Summary & Verification Checkpoints

### 1.1 Product Identity & Scope Confirmation
- **Official Commercial Product Name:** `Gully Bowser & Wastewater Management System`
- **Architecture Model:** Commercial, Cloud-based, Multi-Tenant SaaS platform engineered for wastewater, septic tank evacuation, and gully bowser fleet service companies in Sri Lanka.
- **Pilot Customer / Founding Tenant:** `DW Transport` (Tenant ID 1) operates as the primary founding customer/tenant instance with its own isolated data partition and customized business profile. The codebase, schema, and API services are strictly brand-neutral and multi-tenant.

### 1.2 Git Repository State & Backup Integrity
Before undertaking any security updates or schema revisions in Phase 1.2, a strict repository inspection and non-destructive backup procedure was executed:

| Inspection Checkpoint | Target Specification | Actual Recorded State | Verification Status |
|---|---|---|:---:|
| **Working Directory** | Clean working tree; zero unstaged/staged modifications | Clean (`nothing to commit, working tree clean`) | **PASS** |
| **Active Branch** | Main integration branch | `master` | **PASS** |
| **Active Commit (HEAD)** | Latest Phase 1.1 documentation commit | `db12aa1a9d8e7306ad4637939af4aefb0f827543` (`db12aa1`) | **PASS** |
| **Backup Branch** | Dedicated recovery branch before Phase 1.2 changes | `backup/pre-phase-1-2-security` (points to `db12aa1`) | **PASS** |
| **Checkpoint Tag** | Git tag marking safe rollback baseline | `checkpoint-pre-phase-1-2-security` (points to `db12aa1`) | **PASS** |
| **Unit Test Suite** | 100% pass rate on business logic and migration verification | 38/38 unit tests pass across 3 suites (0 failures) | **PASS** |

```
Commit Hierarchy:
* db12aa1 (HEAD -> master, tag: checkpoint-pre-phase-1-2-security, backup/pre-phase-1-2-security) 
|         docs(audit): generate phase 1.1 database verification, rls matrix, and safety reports
* f7e8f38 feat(database): implement 97-table supabase migrations, multi-tenant rls, database package and shared types
* c9d19ea feat(employees): implement employee lifecycle, offboarding and account security module (97 tables)
```

---

## 2. Phase 1.1 Documentation Audit & Architecture Alignment

All five Phase 1.1 audit deliverables and architectural reports generated under commit `db12aa1` were verified and cross-referenced:

```mermaid
flowchart TD
    subgraph Phase1_1_Audit_Documents["Phase 1.1 Audit Deliverables"]
        Doc1["PHASE_1_1_DATABASE_VERIFICATION.md\n(97 Tables Audited, Constraints & Safe Delete Verified)"]
        Doc2["PHASE_1_1_RLS_SECURITY_MATRIX.md\n(97-Table Matrix, 89 vs 91 Discrepancy Resolved)"]
        Doc3["PHASE_1_1_INTEGRATION_TEST_REPORT.md\n(38 Unit Tests Passed; Local DB Status Documented)"]
        Doc4["PHASE_1_1_MIGRATION_SAFETY_REPORT.md\n(17 Migration Files Verified Sequential & Safe)"]
        Doc5["PHASE_1_1_REMAINING_ISSUES.md\n(P0-P3 Remediation Register & Gated Conditions)"]
    end

    subgraph Security_Gaps_Found["Critical Gaps Requiring Phase 1.2 Remediation"]
        Gap1["Gap 1: 85 Tenant Tables in Default-Deny (Missing RLS Policies)"]
        Gap2["Gap 2: 7 SECURITY DEFINER Functions Missing search_path Protection"]
        Gap3["Gap 3: Missing SQL Privilege Controls (No GRANT/REVOKE Statements)"]
        Gap4["Gap 4: TypeScript Build Blocked (Missing Dependencies/Platform Binary)"]
    end

    Doc1 & Doc2 --> Gap1
    Doc2 --> Gap2
    Doc2 --> Gap3
    Doc3 & Doc5 --> Gap4

    style Doc1 fill:#1E293B,stroke:#38BDF8,color:#fff
    style Doc2 fill:#1E293B,stroke:#38BDF8,color:#fff
    style Doc3 fill:#1E293B,stroke:#38BDF8,color:#fff
    style Doc4 fill:#1E293B,stroke:#38BDF8,color:#fff
    style Doc5 fill:#1E293B,stroke:#38BDF8,color:#fff
    style Gap1 fill:#7F1D1D,stroke:#EF4444,color:#fff
    style Gap2 fill:#7F1D1D,stroke:#EF4444,color:#fff
    style Gap3 fill:#7F1D1D,stroke:#EF4444,color:#fff
    style Gap4 fill:#78350F,stroke:#F59E0B,color:#fff
```

### 2.1 Reconciliation of the 97 vs 91 vs 6 Table Model
The Phase 1.1 audit definitively reconciled the schema layout across the 17 SQL migrations:
- **Total Relational Tables:** Exactly **97 tables** across 20 functional modules.
- **Global Platform Infrastructure (6 Tables):** Tables without `tenant_id` columns, managed exclusively at the platform gateway level:
  1. `tenants` (Master directory of registered companies)
  2. `platform_subscription_configs` (Platform grace periods, retention days, currency defaults)
  3. `subscription_plans` (Commercial SaaS pricing tiers)
  4. `subscription_plan_features` (Feature entitlement quotas)
  5. `permission_definitions` (Master catalog of 35 modules & 15 action primitives)
  6. `profiles` (User identity linking 1:1 to Supabase `auth.users`)
- **Tenant-Associated Tables (91 Tables):** Exactly **91 tables** declare `tenant_id UUID REFERENCES public.tenants(id) ON DELETE RESTRICT/CASCADE`.
- **RLS Activation Status:** All 91 tenant-associated tables have `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;` executed in Migration 017 (`20261123000017_subscriptions_reports_and_rls.sql`).

---

## 3. Security Posture & Vulnerability Analysis

### 3.1 The PostgreSQL "Default-Deny" Reality
In PostgreSQL, when Row-Level Security is enabled on a table (`ENABLE ROW LEVEL SECURITY`) without defining corresponding `CREATE POLICY` statements, PostgreSQL implements a strict **Fail-Closed / Default-Deny** policy:
- No regular authenticated role (e.g., `authenticated`, `anon`) can perform `SELECT`, `INSERT`, `UPDATE`, or `DELETE`.
- Only PostgreSQL superusers, table owners, and roles possessing `BYPASSRLS` can query the table.
- **Current Migration 017 State:** Explicit policies were defined for only **6 tables** (`customers`, `invoices`, `payments`, `payroll_items`, `employee_loans`, `jobs`), totaling 10 individual SQL policies.
- **The Remaining 85 Tables:** Completely inaccessible to tenant users, blocking operational workflows in bookings, dispatching, vehicle maintenance, expense tracking, and document editing until explicit policies are authored.

```
[RLS Policy Status Across 91 Tenant Tables]
========================================================================
Covered by Explicit Policies (6 Tables / 10 Policies):  [■■■■■■              ]  6.6%
Fail-Closed / Default-Deny (85 Tables / 0 Policies):    [■■■■■■■■■■■■■■■■■■■■] 93.4%
========================================================================
```

### 3.2 Vulnerability: `SECURITY DEFINER` Search Path Hijacking
Migration 017 established 7 core authentication and permission evaluation helper functions in the `auth` schema:
1. `auth.current_tenant_id()`
2. `auth.current_user_role()`
3. `auth.current_employee_id()`
4. `auth.is_super_admin()`
5. `auth.is_account_active()`
6. `auth.is_tenant_read_only(p_tenant_id UUID)`
7. `auth.has_permission(p_module VARCHAR, p_action VARCHAR)`

#### Risk Assessment: HIGH
None of these 7 functions specify `SET search_path = public, pg_temp;`. In PostgreSQL, a `SECURITY DEFINER` function executes with the privileges of the function owner (typically `postgres` or `supabase_admin`). If the search path is not explicitly pinned:
- A malicious user or compromised role could create a temporary table or schema object matching a referenced table (e.g. `profiles`, `tenant_memberships`, `employees`).
- When the `SECURITY DEFINER` function executes, it may query the attacker's object instead of the intended public table, leading to privilege escalation, session hijacking, or arbitrary code execution.
- **Required Remediation:** Every `SECURITY DEFINER` function must explicitly include `SET search_path = public, pg_temp;`.

### 3.3 Missing SQL Privilege Governance (`GRANT` / `REVOKE`)
- Zero explicit `GRANT` or `REVOKE` statements exist across all 17 migrations.
- By default in PostgreSQL, the `PUBLIC` pseudo-role has `EXECUTE` privileges on all functions in public schemas.
- If unconstrained, unauthenticated users (`anon`) could execute internal helper functions or trigger compute resources.
- **Required Remediation:** Revoke `EXECUTE` on sensitive `auth.*` functions from `PUBLIC`, and grant `EXECUTE` specifically to `authenticated` and `service_role`.

### 3.4 Subscription Read-Only Enforcement Gaps
Under the approved business requirements, when a tenant enters **Read-Only Mode** (due to subscription expiration past the grace period):
- All tenant users retain full `SELECT` visibility over their historical records.
- All mutating operations (`INSERT`, `UPDATE`, `DELETE`) across all operational tables must be rejected with an immediate database error.
- **Current State:** Only `customers`, `invoices`, and `jobs` check `NOT auth.is_tenant_read_only(tenant_id)`. The remaining tenant operational tables do not yet have read-only guards in SQL.

### 3.5 Driver & Helper Financial Blindness Gaps
The business security model strictly prohibits drivers and helpers from viewing company revenue, billing rates, profit margins, customer invoice totals, or other employees' salaries.
- **Current State:** Enforced only on `invoices`, `payments`, `payroll_items`, and `employee_loans`.
- **Remaining Exposure:** Needs explicit enforcement across `pricing_rules`, `transport_charge_rules`, `disposal_site_credits`, `annual_tax_computations`, `proprietor_drawings`, `business_loans`, and `custom_financial_reports`.

---

## 4. Complete 97-Table Security Worklist & Module Inventory

Below is the complete inventory of all 97 tables, identifying the required policy coverage across all 20 modules:

### Module 1: Multi-Tenant Platform Administration (6 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `tenants` | Global | Bypass/Auth | Global directory. SELECT by Super Admin & Tenant Members (matching ID). Write by Super Admin only. |
| `platform_subscription_configs` | Global | Bypass/Auth | Global config. SELECT by Authenticated. Write by Super Admin only. |
| `subscription_plans` | Global | Bypass/Auth | Global plan catalog. SELECT by Public/Authenticated. Write by Super Admin only. |
| `subscription_plan_features` | Global | Bypass/Auth | Plan features. SELECT by Public/Authenticated. Write by Super Admin only. |
| `platform_announcements` | Tenant | Default-Deny | SELECT for matching `tenant_id` (or NULL for global). Write by Super Admin only. |
| `platform_audit_logs` | Tenant | Default-Deny | SELECT for matching `tenant_id` by Admin/Super Admin. Write by Service Role only (Immutable). |

### Module 2: Security & Dynamic Permissions (5 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `tenant_roles` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Write restricted to Tenant Owner / Admin; blocked if tenant read-only. |
| `tenant_memberships` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Write restricted to Tenant Owner / Admin; blocked if tenant read-only. |
| `role_permissions` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Write restricted to Tenant Owner / Admin; blocked if tenant read-only. |
| `user_permission_overrides` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Write restricted to Tenant Owner / Admin; blocked if tenant read-only. |
| `user_activity_logs` | Tenant | Default-Deny | SELECT for matching `tenant_id` by Admin. INSERT by Authenticated; UPDATE/DELETE blocked (Immutable). |

### Module 3: Organization & Employee Management (4 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `permission_definitions` | Global | Bypass/Auth | Master action reference. SELECT by Authenticated. Write by Super Admin only. |
| `profiles` | Global | Bypass/Auth | Identity profiles. SELECT by matching `auth.uid()` or Tenant Admin. Write by matching `auth.uid()`. |
| `business_profile` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Write restricted to Tenant Owner / Admin; blocked if tenant read-only. |
| `employees` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Drivers/helpers see sanitized view; Write restricted to Admin/HR. Safe Delete enforced. |

### Module 4: Customer Management (1 Table)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `customers` | Tenant | Partial (2 policies) | Refine: SELECT for matching `tenant_id`. INSERT/UPDATE/DELETE restricted to authorized roles; blocked if tenant read-only. |

### Module 5: Fleet & Disposal Infrastructure (3 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `vehicles` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE/DELETE by Admin/Dispatcher; blocked if read-only. |
| `disposal_sites` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE/DELETE by Admin/Dispatcher; blocked if read-only. |
| `disposal_site_credits` | Tenant | Default-Deny | SELECT for Admin/Accountant (Financial Blindness: hidden from drivers). Write by Admin/Accountant. |

### Module 6: Pricing & Service Zones (3 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `service_zones` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE/DELETE by Admin/Dispatcher; blocked if read-only. |
| `pricing_rules` | Tenant | Default-Deny | SELECT for Admin/Dispatcher/Accountant (Financial Blindness: hidden from drivers). Write by Admin. |
| `transport_charge_rules` | Tenant | Default-Deny | SELECT for Admin/Dispatcher/Accountant (Financial Blindness: hidden from drivers). Write by Admin. |

### Module 7: Bookings & Dispatch Management (3 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `bookings` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by Admin/Dispatcher/Driver; blocked if read-only. |
| `jobs` | Tenant | Partial (2 policies) | Refine: SELECT for matching `tenant_id` (drivers see assigned jobs). Drivers update status/meter only. |
| `job_stages` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by assigned Driver or Dispatcher; blocked if read-only. |

### Module 8: Waste Movements & Stock Tanks (3 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `stock_tanks` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE/DELETE by Admin/Dispatcher; blocked if read-only. |
| `stock_adjustments` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT by Admin/Dispatcher; UPDATE/DELETE blocked (Immutable). |
| `waste_movements` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by assigned Driver or Dispatcher; blocked if read-only. |

### Module 9: Invoicing & Billing (2 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `invoices` | Tenant | Partial (2 policies) | Driver Financial Blindness active. INSERT/UPDATE by Admin/Accountant; Safe Delete enforced. |
| `invoice_items` | Tenant | Default-Deny | SELECT by Admin/Accountant (Hidden from drivers). INSERT/UPDATE by Admin/Accountant; blocked if read-only. |

### Module 10: Payments & Financial Reconciliation (4 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `other_business_incomes` | Tenant | Default-Deny | SELECT by Admin/Accountant (Hidden from drivers). Write by Admin/Accountant; blocked if read-only. |
| `payments` | Tenant | Partial (2 policies) | Refine: Drivers view only own collections. Immutable payment logs. Blocked if tenant read-only. |
| `payment_allocations` | Tenant | Default-Deny | SELECT by Admin/Accountant. INSERT by Admin/Accountant; UPDATE/DELETE blocked (Immutable). |
| `cash_handovers` | Tenant | Default-Deny | SELECT by Driver (own handovers) and Admin/Accountant. INSERT by Driver; UPDATE (verification) by Admin. |

### Module 11: Fuel & Expense Management (5 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `fuel_logs` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by assigned Driver or Dispatcher; blocked if read-only. |
| `expense_categories` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Write restricted to Admin/Accountant; blocked if read-only. |
| `expenses` | Tenant | Default-Deny | SELECT by Admin/Accountant (Drivers see only own trip claims). Write by Admin/Accountant. |
| `company_expenses` | Tenant | Default-Deny | SELECT by Admin/Accountant (Financial Blindness). Write by Admin/Accountant; blocked if read-only. |
| `expense_documents` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT by submitter; DELETE restricted to Admin/Accountant. |

### Module 12: Business Loans & Proprietor Drawings (4 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `business_loans` | Tenant | Default-Deny | Strict Financial Blindness: SELECT and Write restricted exclusively to Tenant Owner & Admin. |
| `loan_repayments` | Tenant | Default-Deny | Strict Financial Blindness: SELECT and Write restricted exclusively to Tenant Owner & Admin. |
| `proprietor_drawings` | Tenant | Default-Deny | Strict Financial Blindness: SELECT and Write restricted exclusively to Tenant Owner. |
| `proprietor_other_incomes` | Tenant | Default-Deny | Strict Financial Blindness: SELECT and Write restricted exclusively to Tenant Owner. |

### Module 13: Corporate Tax & Depreciation (7 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `tax_year_configs` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write restricted to Tenant Owner/Admin; blocked if read-only. |
| `capital_assets` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write restricted to Tenant Owner/Admin; blocked if read-only. |
| `capital_allowance_schedules`| Tenant | Default-Deny | SELECT by Admin/Accountant. Write restricted to Tenant Owner/Admin; blocked if read-only. |
| `tax_adjustments` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write restricted to Tenant Owner/Admin; blocked if read-only. |
| `annual_tax_computations` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write restricted to Tenant Owner/Admin; blocked if read-only. |
| `tax_computation_line_items`| Tenant | Default-Deny | SELECT by Admin/Accountant. Write restricted to Tenant Owner/Admin; blocked if read-only. |
| `accountant_reviews` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write restricted to Tenant Owner/Admin; blocked if read-only. |

### Module 14: Crew Compensation & Operational Audit (6 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `compensation_rules` | Tenant | Default-Deny | SELECT by Admin/Dispatcher. Write by Admin; blocked if tenant read-only. |
| `crew_settlements` | Tenant | Default-Deny | SELECT by assigned Crew (own settlement) and Admin/Accountant. Write by Admin/Accountant. |
| `staff_leave_requests` | Tenant | Default-Deny | SELECT by submitting Employee (own requests) and Admin/HR. INSERT by Employee; UPDATE by Admin/HR. |
| `broadcast_messages` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by Admin/Dispatcher; blocked if read-only. |
| `message_read_receipts` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by reading user for their own receipt. |
| `audit_logs` | Tenant | Default-Deny | SELECT by Tenant Admin/Owner only. INSERT by system/triggers; UPDATE/DELETE blocked (Immutable). |

### Module 15: Payroll, Advances & Employee Loans (10 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `employee_salary_profiles` | Tenant | Default-Deny | Self-Record Isolation: SELECT by matching `employee_id` and Admin/Accountant. Write by Admin/HR. |
| `salary_periods` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write by Admin/Accountant; blocked if tenant read-only. |
| `payroll_runs` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write by Admin/Accountant; blocked if tenant read-only. |
| `payroll_items` | Tenant | Partial (1 policy) | Self-Record Isolation: Employee views own payslip; Admin/Accountant views all. Write by Admin. |
| `payroll_deductions` | Tenant | Default-Deny | Self-Record Isolation: Employee views own deductions; Admin/Accountant views all. |
| `employee_loans` | Tenant | Partial (1 policy) | Self-Record Isolation: Employee views own loans; Admin/Accountant views all. Write by Admin. |
| `employee_loan_schedules` | Tenant | Default-Deny | Self-Record Isolation: Employee views own loan schedule; Admin/Accountant views all. |
| `employee_loan_repayments` | Tenant | Default-Deny | Self-Record Isolation: Employee views own repayments; Admin/Accountant views all. |
| `salary_advances` | Tenant | Default-Deny | Self-Record Isolation: Employee views own advances; Admin/Accountant views all. INSERT by Employee/Admin. |
| `salary_advance_repayments`| Tenant | Default-Deny | Self-Record Isolation: Employee views own advance repayments; Admin/Accountant views all. |

### Module 16: Statutory Compliance EPF/ETF (6 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `statutory_contribution_rules`| Tenant | Default-Deny | SELECT by Admin/Accountant. Write by Admin; blocked if tenant read-only. |
| `employee_epf_profiles` | Tenant | Default-Deny | Self-Record Isolation: Employee views own EPF number; Admin/Accountant views all. |
| `employee_etf_profiles` | Tenant | Default-Deny | Self-Record Isolation: Employee views own ETF number; Admin/Accountant views all. |
| `epf_contribution_records` | Tenant | Default-Deny | Self-Record Isolation: Employee views own contributions; Admin/Accountant views all. |
| `etf_contribution_records` | Tenant | Default-Deny | Self-Record Isolation: Employee views own contributions; Admin/Accountant views all. |
| `statutory_payment_records`| Tenant | Default-Deny | SELECT by Admin/Accountant. Write by Admin/Accountant; blocked if tenant read-only. |

### Module 17: VAT Compliance & Reporting (7 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `tenant_tax_registrations` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write by Admin/Accountant; blocked if read-only. |
| `vat_rate_rules` | Tenant | Default-Deny | SELECT by Admin/Accountant/Dispatcher. Write by Admin/Accountant. |
| `vat_tax_categories` | Tenant | Default-Deny | SELECT by Admin/Accountant/Dispatcher. Write by Admin/Accountant. |
| `invoice_tax_lines` | Tenant | Default-Deny | SELECT by Admin/Accountant (Financial Blindness). Write by Admin/Accountant; Safe Delete enforced. |
| `purchase_tax_lines` | Tenant | Default-Deny | SELECT by Admin/Accountant (Financial Blindness). Write by Admin/Accountant. |
| `vat_periods` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write by Admin/Accountant; blocked if read-only. |
| `vat_return_summaries` | Tenant | Default-Deny | SELECT by Admin/Accountant. Write by Admin/Accountant; blocked if read-only. |

### Module 18: Business Documents & Letterhead Management (8 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `tenant_letterheads` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Write restricted to Admin/Owner; blocked if read-only. |
| `document_templates` | Tenant | Default-Deny | SELECT for matching `tenant_id`. Write restricted to Admin/Owner; blocked if read-only. |
| `documents` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by author/Admin; Safe Delete (cannot delete finalized/approved). |
| `document_versions` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT by author/Admin; UPDATE/DELETE blocked (Immutable history). |
| `document_sections` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by author/Admin; blocked if document finalized. |
| `document_tables` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT/UPDATE by author/Admin; blocked if document finalized. |
| `document_attachments` | Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT by author/Admin; DELETE restricted to Admin/author. |
| `document_approval_history`| Tenant | Default-Deny | SELECT for matching `tenant_id`. INSERT by approver; UPDATE/DELETE blocked (Immutable audit trail). |

### Module 19: Employee Lifecycle & Account Security (3 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `employee_employment_periods` | Tenant | Default-Deny | Self-Record Isolation: Employee views own history; Admin/HR views all. Write by Admin/HR. |
| `employee_offboarding_checklists` | Tenant | Default-Deny | SELECT by matching Employee and Admin/HR. Write restricted to Admin/HR. |
| `employee_account_security_events` | Tenant | Default-Deny | SELECT by Admin/Owner only. INSERT by auth system; UPDATE/DELETE blocked (Immutable audit). |

### Module 20: Subscription Lifecycle & Custom Financial Reporting (6 Tables)
| Table Name | Type | RLS Status | Required Security Policy Specification |
|---|:---:|:---:|---|
| `tenant_subscriptions` | Tenant | Default-Deny | SELECT by Tenant Admin/Owner. Write restricted to Super Admin or Billing Webhook. |
| `subscription_invoices` | Tenant | Default-Deny | SELECT by Tenant Admin/Owner. Write restricted to Super Admin or Billing Webhook. |
| `subscription_payments` | Tenant | Default-Deny | SELECT by Tenant Admin/Owner. Write restricted to Super Admin or Billing Webhook. |
| `subscription_lifecycle_logs`| Tenant | Default-Deny | SELECT by Tenant Admin/Owner. Write restricted to Super Admin / System. |
| `custom_financial_reports` | Tenant | Default-Deny | Strict Financial Blindness: SELECT and Write restricted to Tenant Owner & Admin. |
| `custom_report_items` | Tenant | Default-Deny | Strict Financial Blindness: SELECT and Write restricted to Tenant Owner & Admin. |

---

## 5. Security Functions & Hardening Specifications

### 5.1 Remediation of the 7 `SECURITY DEFINER` Functions
To eliminate search path hijacking vulnerabilities, all 7 functions must be recreated with explicit search paths:

```sql
-- Pattern for hardening all auth schema helper functions:
CREATE OR REPLACE FUNCTION auth.<function_name>(...)
RETURNS ... 
SET search_path = public, pg_temp  -- Critical security hardening!
AS $$
...
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
```

### 5.2 SQL Privilege Governance Matrix
In Step 3, the following privilege grants and revocations will be applied:

```sql
-- 1. Revoke public execution
REVOKE EXECUTE ON FUNCTION auth.current_tenant_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.current_user_role() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.current_employee_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_super_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_account_active() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.is_tenant_read_only(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth.has_permission(VARCHAR, VARCHAR) FROM PUBLIC;

-- 2. Grant execution to authenticated users and service_role
GRANT EXECUTE ON FUNCTION auth.current_tenant_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.current_employee_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_super_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_account_active() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.is_tenant_read_only(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.has_permission(VARCHAR, VARCHAR) TO authenticated, service_role;
```

---

## 6. Repository Health & Verification Classification

| System Dimension | Target Requirement | Current Status | Classification | Evidence & Action Item |
|---|---|:---:|:---:|---|
| **Git Working Tree** | Clean working tree; verified tags | `master` @ `db12aa1` | **PASS** | Branch `backup/pre-phase-1-2-security` and tag `checkpoint-pre-phase-1-2-security` established. |
| **Relational Schema** | 97 tables, PK, FK, Safe Delete | 97/97 tables defined | **PASS** | 17 SQL migrations declare all constraints and indexes. |
| **Business Logic Tests**| Document & Employee engines pass | 38/38 passing tests | **PASS** | 12 document tests, 17 employee tests, 9 database/security tests passing. |
| **Tenant Isolation RLS**| Explicit policies on all 91 tables | 6/91 covered | **PARTIAL** | 85 tables in default-deny. Requires authoring Migration 018 in Step 2. |
| **SECURITY DEFINER Safety** | `SET search_path` on all functions | 0/7 protected | **FAIL** | Functions lack `search_path`. Requires patching in Step 3. |
| **SQL Privilege Controls** | Function execution revoked from PUBLIC| 0/7 revoked | **FAIL** | No `REVOKE`/`GRANT` statements exist. Requires patching in Step 3. |
| **TypeScript Compilation**| `tsc` emit type declarations | Blocked on npm install| **BLOCKED** | Workspace lacks `node_modules` and platform binary. Scheduled for Step 5. |
| **Live Database Test** | Live PostgreSQL integration harness | Port 54322 closed | **BLOCKED** | Docker/Supabase local daemon not active. Mocked verification in Step 4. |

---

## 7. Action Plan for Phase 1.2 Execution

The sequential roadmap for executing the remaining steps of Phase 1.2 is defined as follows:

```mermaid
sequenceDiagram
    autonumber
    participant Agent as Antigravity Agent
    participant Git as Git Version Control
    participant Migrations as Supabase Migrations
    participant Test as Test & Verification Suite
    participant User as System Architect / User

    Note over Agent,Git: Step 1 Complete: Backup & Inspection Report Committed
    Agent->>User: Deliver Step 1 Inspection Report & Await Approval

    opt Upon User Approval for Step 2
        Agent->>Migrations: Create 20261123000018_complete_rls_and_security_hardening.sql
        Agent->>Migrations: Implement explicit RLS policies across all remaining 85 tenant tables
        Agent->>Migrations: Harden 7 SECURITY DEFINER functions with search_path = public, pg_temp
        Agent->>Migrations: Add REVOKE / GRANT privilege governance statements
        Agent->>Test: Run test suite & verify 97-table RLS policy coverage
        Agent->>Git: Commit Step 2 & 3 changes to master
    end

    opt Upon User Approval for Steps 4-6
        Agent->>Test: Implement standalone database integration test harness
        Agent->>Test: Verify TypeScript compilation & build requirements
        Agent->>User: Issue Final Phase 1.2 Readiness Sign-Off
    end
```

### Specific Execution Steps:
1. **Step 1 (THIS STEP):** Git backup created, working tree confirmed clean, comprehensive audit report generated (`documentation/PHASE_1_2_STEP_1_GIT_BACKUP_AND_INSPECTION.md`). **COMPLETED**.
2. **Step 2:** Author Migration 018 (`supabase/migrations/20261123000018_complete_rls_and_security_hardening.sql`) providing explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies for all 85 remaining tenant tables and refining the existing 6 tables.
3. **Step 3:** Harden the 7 `SECURITY DEFINER` functions with `SET search_path = public, pg_temp;` and add granular `REVOKE` and `GRANT` privilege controls.
4. **Step 4:** Develop a standalone database integration verification suite that validates SQL policy syntax, cross-tenant isolation predicates, driver blindness, and read-only mode behavior.
5. **Step 5:** Resolve build tooling blockers by running `npm install` and compiling TypeScript declaration files.
6. **Step 6:** Final verification, test execution, and comprehensive completion summary.

---
*Report successfully compiled and verified by Antigravity Agent. Awaiting user instruction before proceeding to Step 2.*
