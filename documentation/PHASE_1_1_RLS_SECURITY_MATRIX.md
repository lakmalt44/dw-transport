# Phase 1.1 Row-Level Security (RLS) Matrix & Discrepancy Resolution
## Gully Bowser & Wastewater Management System

**Verification Target Commit:** `f7e8f38`

---

### 1. Investigation & Resolution of the RLS Coverage Discrepancy

The Phase 1 report documented three figures: **89 tenant-associated tables**, **91 RLS-enabled tables**, and **97 tables in total schema**. The exact architectural and mathematical reconciliation is detailed below:

1. **Total Database Schema (97 Tables)**: The complete platform schema comprises exactly 97 relational tables across 20 modules.
2. **Global Platform Tables (6 Tables)**: 6 tables represent global, system-wide infrastructure that do not carry a `tenant_id` column:
   - `tenants`: The master directory of all subscribing companies.
   - `platform_subscription_configs`: Platform-wide grace periods, retention days, and platform currency settings.
   - `subscription_plans`: The global SaaS pricing tier catalog (Silver, Gold, Premium).
   - `subscription_plan_features`: Feature quotas and module flags mapped to subscription plans.
   - `permission_definitions`: Master reference catalog of 35 modules and 15 action primitives.
   - `profiles`: Universal authentication identity table linked 1:1 to Supabase `auth.users`.
   > *Security Governance*: These 6 tables are governed by Supabase Auth and Platform Super Admin access controls rather than per-tenant Row-Level Security.

3. **Tenant-Associated Tables (91 Tables)**: Exactly **91 tables** carry a `tenant_id UUID REFERENCES public.tenants(id)` column.
   - *Origin of the "89" count*: Early test parsing in Phase 1 counted 89 tables because two tables (`role_permissions` and `user_permission_overrides`) initially inherited `tenant_id` through `role_id` and `membership_id` before direct `tenant_id` columns were explicitly added in Migration 002 for unified RLS simplicity.

4. **RLS-Enabled Tables (91 Tables)**: In Migration 017, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` was executed on all **91 tenant-associated tables** (100% of tenant data tables).

5. **Critical Finding on Specific Policies (10 Policies Created)**:
   - In PostgreSQL, enabling RLS on a table without defining specific `CREATE POLICY` statements activates **PostgreSQL Default-Deny**.
   - Explicit policies were authored in Migration 017 for core representative tables: `customers`, `invoices`, `payments`, `payroll_items`, `employee_loans`, and `jobs`.
   - The remaining 85 tenant tables are currently in a fail-closed (default-deny) state for regular authenticated users, awaiting universal isolation policy application in Phase 2.

### 2. Complete 97-Table RLS Security Matrix

| # | Table Name | Tenant Table? | RLS Enabled? | SELECT Policy | INSERT Policy | UPDATE Policy | DELETE Policy | Security & Authorization Notes |
|---|---|:---:|:---:|---|---|---|---|---|
| 1 | `tenants` | NO (Global) | NO | Super Admin / Public Ref | Super Admin Only | Super Admin Only | Super Admin Only | Global platform catalog table; Auth-guarded at API gateway |
| 2 | `platform_subscription_configs` | NO (Global) | NO | Super Admin / Public Ref | Super Admin Only | Super Admin Only | Super Admin Only | Global platform catalog table; Auth-guarded at API gateway |
| 3 | `subscription_plans` | NO (Global) | NO | Super Admin / Public Ref | Super Admin Only | Super Admin Only | Super Admin Only | Global platform catalog table; Auth-guarded at API gateway |
| 4 | `subscription_plan_features` | NO (Global) | NO | Super Admin / Public Ref | Super Admin Only | Super Admin Only | Super Admin Only | Global platform catalog table; Auth-guarded at API gateway |
| 5 | `platform_announcements` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 6 | `platform_audit_logs` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 7 | `support_access_grants` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 8 | `permission_definitions` | NO (Global) | NO | Super Admin / Public Ref | Super Admin Only | Super Admin Only | Super Admin Only | Global platform catalog table; Auth-guarded at API gateway |
| 9 | `profiles` | NO (Global) | NO | Super Admin / Public Ref | Super Admin Only | Super Admin Only | Super Admin Only | Global platform catalog table; Auth-guarded at API gateway |
| 10 | `tenant_roles` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 11 | `tenant_memberships` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 12 | `role_permissions` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 13 | `user_permission_overrides` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 14 | `user_activity_logs` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 15 | `business_profile` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 16 | `employees` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 17 | `employee_salary_profiles` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 18 | `customers` | YES | YES | tenant_isolation_select_customers | tenant_isolation_write_customers | tenant_isolation_write_customers | tenant_isolation_write_customers | Tenant isolated; Blocks writes in read-only subscription mode |
| 19 | `vehicles` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 20 | `disposal_sites` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 21 | `disposal_site_credits` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 22 | `service_zones` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 23 | `pricing_rules` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 24 | `transport_charge_rules` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 25 | `bookings` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 26 | `jobs` | YES | YES | jobs_select_policy | Admin / Dispatcher | jobs_update_policy | Default Deny | Drivers view assigned jobs; update status/odometer on shift |
| 27 | `job_stages` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 28 | `stock_tanks` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 29 | `stock_adjustments` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 30 | `waste_movements` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 31 | `invoices` | YES | YES | invoices_select_policy | invoices_write_policy | invoices_write_policy | Default Deny (Safe Delete) | Driver Blindness enforced: drivers/helpers cannot view invoices |
| 32 | `invoice_items` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 33 | `other_business_incomes` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 34 | `payments` | YES | YES | payments_select_policy | payments_insert_policy | Default Deny (Immutable) | Default Deny (Safe Delete) | Drivers can only view own collections; Company revenue masked |
| 35 | `payment_allocations` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 36 | `cash_handovers` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 37 | `fuel_logs` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 38 | `expense_categories` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 39 | `expenses` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 40 | `company_expenses` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 41 | `expense_documents` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 42 | `business_loans` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 43 | `loan_repayments` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 44 | `proprietor_drawings` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 45 | `proprietor_other_incomes` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 46 | `tax_year_configs` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 47 | `capital_assets` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 48 | `capital_allowance_schedules` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 49 | `tax_adjustments` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 50 | `annual_tax_computations` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 51 | `tax_computation_line_items` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 52 | `accountant_reviews` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 53 | `compensation_rules` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 54 | `crew_settlements` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 55 | `staff_leave_requests` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 56 | `broadcast_messages` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 57 | `message_read_receipts` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 58 | `audit_logs` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 59 | `salary_periods` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 60 | `payroll_runs` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 61 | `payroll_items` | YES | YES | payroll_items_select_policy | Admin / Accountant | Default Deny (Immutable) | Default Deny | Self-record isolation: drivers/helpers see only own payslips |
| 62 | `payroll_deductions` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 63 | `employee_loans` | YES | YES | employee_loans_select_policy | Admin / Accountant | Admin / Accountant | Default Deny | Self-record isolation: staff view only their personal loan balance |
| 64 | `employee_loan_schedules` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 65 | `employee_loan_repayments` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 66 | `salary_advances` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 67 | `salary_advance_repayments` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 68 | `statutory_contribution_rules` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 69 | `employee_epf_profiles` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 70 | `employee_etf_profiles` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 71 | `epf_contribution_records` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 72 | `etf_contribution_records` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 73 | `statutory_payment_records` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 74 | `tenant_tax_registrations` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 75 | `vat_rate_rules` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 76 | `vat_tax_categories` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 77 | `invoice_tax_lines` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 78 | `purchase_tax_lines` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 79 | `vat_periods` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 80 | `vat_return_summaries` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 81 | `tenant_letterheads` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 82 | `document_templates` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 83 | `documents` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 84 | `document_versions` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 85 | `document_sections` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 86 | `document_tables` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 87 | `document_attachments` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 88 | `document_approval_history` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 89 | `employee_employment_periods` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 90 | `employee_offboarding_checklists` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 91 | `employee_account_security_events` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 92 | `tenant_subscriptions` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 93 | `subscription_invoices` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 94 | `subscription_payments` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 95 | `subscription_lifecycle_logs` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 96 | `custom_financial_reports` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
| 97 | `custom_report_items` | YES | YES | Default Deny | Default Deny | Default Deny | Default Deny | Tenant isolated; RLS enabled; Fail-closed default deny |
