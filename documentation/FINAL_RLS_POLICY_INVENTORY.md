# FINAL ROW-LEVEL SECURITY (RLS) POLICY INVENTORY
## DW Transport — Multi-Tenant SaaS Platform
### Gully Bowser & Wastewater Operations Management System

**Document Version:** 1.0.0  
**Completion Date:** November 24, 2026  
**Total Relational Tables:** 97  
**Tables with RLS Enabled:** 97 (100%)  
**Tables with FORCE RLS Enforced:** 97 (100%)  
**Total Currently Active Policies:** 358  

---

## 1. POLICY DISTRIBUTION SUMMARY

Row-Level Security is strictly enforced across 100% of the relational database schema. Every client query executed via PostgREST, Supabase Client, or database session is filtered by tenant and branch isolation.

### Distribution by Operation:
- **`SELECT` Policies:** 97 tables (100% of tables have explicit read filtering)
- **`INSERT` Policies:** 93 tables (All writable tables require tenant validation and non-read-only subscription)
- **`UPDATE` Policies:** 85 tables (Full symmetric `USING` and `WITH CHECK` clauses preventing unauthorized mutation or branch hopping)
- **`DELETE` Policies:** 79 tables (Safe Delete policy enforces preservation of verified and historical records)
- **`ALL` Policies:** 4 tables (Special administrative tables using unified policies)
- **Total Active Policies:** 358

---

## 2. POLICY INVENTORY ACROSS KEY MODULES

### Module 1: Fleet, Telemetry & Dispatch Operations
| Table Name | Policy Name | Command | Permitted Roles | Isolation & Security Condition |
| :--- | :--- | :---: | :--- | :--- |
| `public.vehicles` | `vehicles_select_policy` | SELECT | All Tenant Staff | `tenant_id = private.current_tenant_id() AND private.is_account_active()` |
| `public.vehicles` | `vehicles_insert_policy` | INSERT | Owner, Admin, Branch Admin | `private.can_access_branch(branch_id)` |
| `public.vehicles` | `vehicles_update_policy` | UPDATE | Owner, Admin, Branch Admin | `private.can_access_branch(branch_id)` (USING & WITH CHECK) |
| `public.vehicles` | `vehicles_delete_policy` | DELETE | Tenant Owner, Tenant Admin | Unassigned/Retired vehicles only |
| `public.bookings` | `bookings_select_policy` | SELECT | All Tenant Staff | Branch scoped; dispatchers manage triage |
| `public.bookings` | `bookings_insert_policy` | INSERT | Owner, Admin, Dispatcher, Branch Admin | Active tenant & non-read-only |
| `public.bookings` | `bookings_update_policy` | UPDATE | Owner, Admin, Dispatcher, Branch Admin | Branch scoped; dispatchers manage triage |
| `public.bookings` | `bookings_delete_policy` | DELETE | Tenant Owner, Tenant Admin | Safe delete; unconfirmed bookings only |
| `public.jobs` | `jobs_select_policy` | SELECT | All Staff / Assigned Crew | Assigned driver/helper OR branch matches crew branch |
| `public.jobs` | `jobs_insert_policy` | INSERT | Owner, Admin, Dispatcher, Branch Admin | Driver or helper matches accessible branch |
| `public.jobs` | `jobs_update_policy` | UPDATE | Owner, Admin, Dispatcher, Driver assigned | Protected columns guarded by trigger (`SEC-004`) |
| `public.jobs` | `jobs_delete_policy` | DELETE | Tenant Owner, Admin, Branch Admin | Branch scoped; completed jobs preserved |
| `public.job_stages`| `job_stages_select_policy` | SELECT | Assigned Crew, Dispatcher, Admin | Inherited from parent job access |
| `public.job_stages`| `job_stages_insert_policy` | INSERT | Assigned Crew, Dispatcher, Admin | Telemetry milestone logging |

### Module 2: Invoicing, Customer Billing & Payments
| Table Name | Policy Name | Command | Permitted Roles | Isolation & Security Condition |
| :--- | :--- | :---: | :--- | :--- |
| `public.invoices` | `invoices_select_policy` | SELECT | Owner, Admin, Accountant, Branch Admin | **Drivers & helpers strictly blind (`SEC-017`)**; dual-crew branch check |
| `public.invoices` | `invoices_insert_policy` | INSERT | Owner, Admin, Accountant, Branch Admin | Active tenant, non-read-only, crew branch match |
| `public.invoices` | `invoices_update_policy` | UPDATE | Owner, Admin, Accountant, Branch Admin | Full USING and WITH CHECK symmetry |
| `public.invoices` | `invoices_delete_policy` | DELETE | Tenant Owner, Tenant Admin | Safe Delete: `payment_status = 'unpaid'` only |
| `public.invoice_items`| `invoice_items_select_policy`| SELECT | Owner, Admin, Accountant, Branch Admin | Inherited from parent invoice; field crew blind |
| `public.payments` | `payments_select_policy` | SELECT | All except Helper; Driver (collected only)| Driver sees own cash collected; branch staff sees collector or job branch |
| `public.payments` | `payments_insert_policy` | INSERT | Collector Driver, Admin, Accountant, Branch Admin | Validates collector branch OR associated job crew branch (`SEC-003`) |
| `public.payments` | `payments_update_policy` | UPDATE | Owner, Admin, Accountant, Branch Admin | Validates collector branch OR associated job crew branch (`SEC-003`) |
| `public.payments` | `payments_delete_policy` | DELETE | Tenant Owner, Tenant Admin | Unverified payments only; verified payments immutable |
| `public.payment_allocations` | `payment_allocations_select_policy` | SELECT | Owner, Admin, Accountant | Accounting staff only |

### Module 3: SaaS Subscriptions & Platform Billing
| Table Name | Policy Name | Command | Permitted Roles | Isolation & Security Condition |
| :--- | :--- | :---: | :--- | :--- |
| `public.tenant_subscriptions` | `tenant_subscriptions_select_policy` | SELECT | Tenant Admin, Super Admin, Billing | Tenant Admin views own plan; field crew blind |
| `public.tenant_subscriptions` | `tenant_subscriptions_insert_policy` | INSERT | Super Admin, Billing (`service_role`) | Tenant users strictly denied; guarded by trigger |
| `public.tenant_subscriptions` | `tenant_subscriptions_update_policy` | UPDATE | Super Admin, Billing (`service_role`) | Tenant users strictly denied; guarded by trigger |
| `public.tenant_subscriptions` | `tenant_subscriptions_delete_policy` | DELETE | Super Admin, Billing (`service_role`) | Correct BEFORE DELETE returning OLD (`SEC-001`) |
| `public.subscription_invoices` | `subscription_invoices_select_policy` | SELECT | Tenant Admin, Super Admin, Billing | Tenant Admin views own billing history |
| `public.subscription_payments` | `subscription_payments_select_policy` | SELECT | Tenant Admin, Super Admin, Billing | Tenant Admin views own payments |
| `public.subscription_lifecycle_logs` | `subscription_lifecycle_logs_select_policy`| SELECT | Tenant Admin, Super Admin, Billing | Read-only audit log visibility |

### Module 4: Statutory Accounting, EPF/ETF & Annual Taxes
| Table Name | Policy Name | Command | Permitted Roles | Isolation & Security Condition |
| :--- | :--- | :---: | :--- | :--- |
| `public.payroll_runs` | `payroll_runs_select_policy` | SELECT | Owner, Admin, Accountant | Field crew completely blind |
| `public.payroll_items` | `payroll_items_select_policy` | SELECT | Employee (own slip), Accountant, Admin | Individual payslip isolation |
| `public.epf_contribution_records` | `epf_contribution_records_select_policy` | SELECT | Employee (own records), Accountant, Admin | Statutory transparency for staff |
| `public.annual_tax_computations` | `annual_tax_computations_select_policy` | SELECT | Owner, Admin, Accountant | Field crew blind |
| `public.annual_tax_computations` | `annual_tax_computations_delete_policy` | DELETE | Prohibited | Hard deletion blocked; draft reversals only |
| `public.vat_return_summaries` | `vat_return_summaries_select_policy` | SELECT | Owner, Admin, Accountant | Tax compliance staff only |

---

## 3. TABLE-BY-TABLE SUMMARY ACROSS ALL 97 TABLES

All 97 relational tables declare explicit RLS policies matching approved business rules:
- **Global Platform Catalog (6 Tables):** `platform_subscription_configs`, `subscription_plans`, `subscription_plan_features`, `platform_announcements`, `platform_audit_logs`, `permission_definitions`.
- **Tenant Root & Governance (3 Tables):** `tenants`, `tenant_subscriptions`, `support_access_grants`.
- **Identity & Access Management (6 Tables):** `profiles`, `tenant_roles`, `tenant_memberships`, `role_permissions`, `user_permission_overrides`, `user_activity_logs`.
- **HR & Employee Lifecycle (10 Tables):** `business_profile`, `employees`, `employee_salary_profiles`, `employee_employment_periods`, `employee_offboarding_checklists`, `employee_account_security_events`, `staff_leave_requests`, `employee_loans`, `employee_loan_schedules`, `employee_loan_repayments`.
- **Customers & Fleet (6 Tables):** `customers`, `vehicles`, `disposal_sites`, `disposal_site_credits`, `service_zones`, `pricing_rules`.
- **Operations & Waste Tracking (6 Tables):** `transport_charge_rules`, `bookings`, `jobs`, `job_stages`, `stock_tanks`, `stock_adjustments`, `waste_movements`.
- **Invoicing & Banking (7 Tables):** `invoices`, `invoice_items`, `other_business_incomes`, `payments`, `payment_allocations`, `cash_handovers`, `fuel_logs`.
- **Expenses & Loans (8 Tables):** `expense_categories`, `expenses`, `company_expenses`, `expense_documents`, `business_loans`, `loan_repayments`, `proprietor_drawings`, `proprietor_other_incomes`.
- **Tax & Statutory Funds (16 Tables):** `tax_year_configs`, `capital_assets`, `capital_allowance_schedules`, `tax_adjustments`, `annual_tax_computations`, `tax_computation_line_items`, `accountant_reviews`, `compensation_rules`, `crew_settlements`, `salary_periods`, `payroll_runs`, `payroll_items`, `payroll_deductions`, `salary_advances`, `salary_advance_repayments`, `statutory_contribution_rules`.
- **EPF, ETF & VAT (13 Tables):** `employee_epf_profiles`, `employee_etf_profiles`, `epf_contribution_records`, `etf_contribution_records`, `statutory_payment_records`, `tenant_tax_registrations`, `vat_rate_rules`, `vat_tax_categories`, `invoice_tax_lines`, `purchase_tax_lines`, `vat_periods`, `vat_return_summaries`, `tenant_letterheads`.
- **Document Management & Auditing (10 Tables):** `document_templates`, `documents`, `document_versions`, `document_sections`, `document_tables`, `document_attachments`, `document_approval_history`, `broadcast_messages`, `message_read_receipts`, `audit_logs`.
- **SaaS Billing & Reporting (6 Tables):** `subscription_invoices`, `subscription_payments`, `subscription_lifecycle_logs`, `custom_financial_reports`, `custom_report_items`.
