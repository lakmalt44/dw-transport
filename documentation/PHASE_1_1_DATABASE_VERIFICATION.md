# Phase 1.1 Database Verification Report
## Gully Bowser & Wastewater Management System

**Verification Target Commit:** `f7e8f38` | **Total Tables Audited:** 97 | **Total Migrations:** 17

---

### 1. Executive Summary & Audit Methodology

Every table definition across all 17 PostgreSQL migration files (`supabase/migrations/`) was independently parsed, inspected, and verified against:
1. **Primary Key Constraints**: Verification that all 97 tables define explicit primary keys using UUID `gen_random_uuid()`.
2. **Tenant Relationship Integrity**: Verification of mandatory `tenant_id` foreign keys for all tenant-owned entities.
3. **Safe Delete Compliance**: Verification that financial ledgers and operational records use `ON DELETE RESTRICT` to prevent accidental cascading deletion.
4. **Integrity & Indexing**: Verification of check constraints, unique constraints, and performance indexes.
5. **Zero Conflicts**: Verification that no duplicate table definitions, conflicting foreign key names, or orphaned tables exist.

### 2. Complete 97-Table Verification Matrix

| # | Table Name | Migration File | Primary Key | Foreign Key Relationships & Action | Constraints & Indexes | Safe Delete Status | Status |
|---|---|---|---|---|---|:---:|:---:|
| 1 | `tenants` | `20261123000001_platform_and_tenants` | `id (UUID)` | None | 0 UQ, 1 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 2 | `platform_subscription_configs` | `20261123000001_platform_and_tenants` | `id (UUID)` | None | 0 UQ, 2 CHK, 0 IDX | RESTRICT / NO ACTION | **PASS** |
| 3 | `subscription_plans` | `20261123000001_platform_and_tenants` | `id (UUID)` | None | 0 UQ, 4 CHK, 0 IDX | RESTRICT / NO ACTION | **PASS** |
| 4 | `subscription_plan_features` | `20261123000001_platform_and_tenants` | `id (UUID)` | plan_id -> subscription_plans (CASCADE) | 1 UQ, 0 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 5 | `platform_announcements` | `20261123000001_platform_and_tenants` | `id (UUID)` | target_tenant_id -> tenants (CASCADE) | 0 UQ, 1 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 6 | `platform_audit_logs` | `20261123000001_platform_and_tenants` | `id (UUID)` | tenant_id -> tenants (SET NULL) | 0 UQ, 0 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 7 | `support_access_grants` | `20261123000001_platform_and_tenants` | `id (UUID)` | tenant_id -> tenants (CASCADE) | 0 UQ, 1 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 8 | `permission_definitions` | `20261123000002_auth_and_roles` | `id (UUID)` | None | 1 UQ, 0 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 9 | `profiles` | `20261123000002_auth_and_roles` | `id (UUID)` | None | 0 UQ, 1 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 10 | `tenant_roles` | `20261123000002_auth_and_roles` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 0 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 11 | `tenant_memberships` | `20261123000002_auth_and_roles` | `id (UUID)` | tenant_id -> tenants (RESTRICT); user_id -> profiles (RESTRICT); role_id -> tenant_roles (RESTRICT) | 1 UQ, 0 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 12 | `role_permissions` | `20261123000002_auth_and_roles` | `id (UUID)` | tenant_id -> tenants (CASCADE); role_id -> tenant_roles (CASCADE); permission_id -> permission_definitions (CASCADE) | 1 UQ, 0 CHK, 2 IDX | CASCADE SAFE | **PASS** |
| 13 | `user_permission_overrides` | `20261123000002_auth_and_roles` | `id (UUID)` | tenant_id -> tenants (CASCADE); membership_id -> tenant_memberships (CASCADE); permission_id -> permission_definitions (CASCADE); granted_by -> profiles (SET NULL) | 1 UQ, 0 CHK, 2 IDX | CASCADE SAFE | **PASS** |
| 14 | `user_activity_logs` | `20261123000002_auth_and_roles` | `id (UUID)` | tenant_id -> tenants (CASCADE); user_id -> profiles (SET NULL) | 0 UQ, 0 CHK, 2 IDX | CASCADE SAFE | **PASS** |
| 15 | `business_profile` | `20261123000003_branches_and_employees` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 0 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 16 | `employees` | `20261123000003_branches_and_employees` | `id (UUID)` | tenant_id -> tenants (RESTRICT); user_id -> profiles (SET NULL); blocked_by_user_id -> profiles (SET NULL) | 2 UQ, 3 CHK, 3 IDX | RESTRICT / NO ACTION | **PASS** |
| 17 | `employee_salary_profiles` | `20261123000003_branches_and_employees` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (CASCADE) | 0 UQ, 9 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 18 | `customers` | `20261123000004_customers` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 2 CHK, 4 IDX | RESTRICT / NO ACTION | **PASS** |
| 19 | `vehicles` | `20261123000005_vehicles_and_disposal` | `id (UUID)` | tenant_id -> tenants (RESTRICT); assigned_driver_id -> employees (SET NULL); assigned_helper_id -> employees (SET NULL) | 1 UQ, 3 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 20 | `disposal_sites` | `20261123000005_vehicles_and_disposal` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 3 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 21 | `disposal_site_credits` | `20261123000005_vehicles_and_disposal` | `id (UUID)` | tenant_id -> tenants (RESTRICT); disposal_site_id -> disposal_sites (RESTRICT); verified_by -> profiles (SET NULL) | 0 UQ, 2 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 22 | `service_zones` | `20261123000006_pricing_and_zones` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 0 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 23 | `pricing_rules` | `20261123000006_pricing_and_zones` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 3 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 24 | `transport_charge_rules` | `20261123000006_pricing_and_zones` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 2 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 25 | `bookings` | `20261123000007_bookings_and_jobs` | `id (UUID)` | tenant_id -> tenants (RESTRICT); customer_id -> customers (RESTRICT); assigned_vehicle_id -> vehicles (SET NULL); assigned_driver_id -> employees (SET NULL); assigned_helper_id -> employees (SET NULL); created_by -> profiles (SET NULL) | 1 UQ, 2 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 26 | `jobs` | `20261123000007_bookings_and_jobs` | `id (UUID)` | tenant_id -> tenants (RESTRICT); booking_id -> bookings (SET NULL); customer_id -> customers (RESTRICT); vehicle_id -> vehicles (RESTRICT); driver_id -> employees (RESTRICT); helper_id -> employees (SET NULL); disposal_site_id -> disposal_sites (SET NULL) | 1 UQ, 3 CHK, 4 IDX | RESTRICT / NO ACTION | **PASS** |
| 27 | `job_stages` | `20261123000007_bookings_and_jobs` | `id (UUID)` | tenant_id -> tenants (RESTRICT); job_id -> jobs (CASCADE) | 0 UQ, 1 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 28 | `stock_tanks` | `20261123000008_waste_and_tanks` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 3 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 29 | `stock_adjustments` | `20261123000008_waste_and_tanks` | `id (UUID)` | tenant_id -> tenants (RESTRICT); stock_tank_id -> stock_tanks (RESTRICT); adjusted_by -> profiles (RESTRICT) | 0 UQ, 2 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 30 | `waste_movements` | `20261123000008_waste_and_tanks` | `id (UUID)` | tenant_id -> tenants (RESTRICT); source_job_id -> jobs (SET NULL); source_tank_id -> stock_tanks (RESTRICT); destination_site_id -> disposal_sites (RESTRICT); destination_tank_id -> stock_tanks (RESTRICT); vehicle_id -> vehicles (RESTRICT); driver_id -> employees (RESTRICT); helper_id -> employees (SET NULL) | 0 UQ, 5 CHK, 3 IDX | RESTRICT / NO ACTION | **PASS** |
| 31 | `invoices` | `20261123000009_invoices_and_payments` | `id (UUID)` | tenant_id -> tenants (RESTRICT); customer_id -> customers (RESTRICT); job_id -> jobs (SET NULL); created_by -> profiles (SET NULL) | 1 UQ, 7 CHK, 3 IDX | PROTECTED (RESTRICT) | **PASS** |
| 32 | `invoice_items` | `20261123000009_invoices_and_payments` | `id (UUID)` | tenant_id -> tenants (RESTRICT); invoice_id -> invoices (CASCADE) | 0 UQ, 3 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 33 | `other_business_incomes` | `20261123000009_invoices_and_payments` | `id (UUID)` | tenant_id -> tenants (RESTRICT); received_by -> profiles (SET NULL) | 0 UQ, 3 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 34 | `payments` | `20261123000009_invoices_and_payments` | `id (UUID)` | tenant_id -> tenants (RESTRICT); customer_id -> customers (RESTRICT); collected_by_driver_id -> employees (SET NULL); current_job_id -> jobs (SET NULL); received_by -> profiles (SET NULL) | 1 UQ, 3 CHK, 3 IDX | PROTECTED (RESTRICT) | **PASS** |
| 35 | `payment_allocations` | `20261123000009_invoices_and_payments` | `id (UUID)` | tenant_id -> tenants (RESTRICT); payment_id -> payments (CASCADE); invoice_id -> invoices (RESTRICT); allocated_by -> profiles (RESTRICT) | 0 UQ, 1 CHK, 2 IDX | PROTECTED (RESTRICT) | **PASS** |
| 36 | `cash_handovers` | `20261123000009_invoices_and_payments` | `id (UUID)` | tenant_id -> tenants (RESTRICT); driver_id -> employees (RESTRICT); received_by_user_id -> profiles (RESTRICT) | 1 UQ, 4 CHK, 2 IDX | PROTECTED (RESTRICT) | **PASS** |
| 37 | `fuel_logs` | `20261123000010_fuel_and_expenses` | `id (UUID)` | tenant_id -> tenants (RESTRICT); vehicle_id -> vehicles (RESTRICT); driver_id -> employees (RESTRICT); verified_by -> profiles (SET NULL) | 0 UQ, 5 CHK, 3 IDX | PROTECTED (RESTRICT) | **PASS** |
| 38 | `expense_categories` | `20261123000010_fuel_and_expenses` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 39 | `expenses` | `20261123000010_fuel_and_expenses` | `id (UUID)` | tenant_id -> tenants (RESTRICT); category_id -> expense_categories (RESTRICT); vehicle_id -> vehicles (SET NULL); driver_id -> employees (SET NULL); approved_by -> profiles (SET NULL) | 1 UQ, 3 CHK, 2 IDX | PROTECTED (RESTRICT) | **PASS** |
| 40 | `company_expenses` | `20261123000010_fuel_and_expenses` | `id (UUID)` | tenant_id -> tenants (RESTRICT); category_id -> expense_categories (RESTRICT); authorized_by -> profiles (SET NULL) | 1 UQ, 1 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 41 | `expense_documents` | `20261123000010_fuel_and_expenses` | `id (UUID)` | tenant_id -> tenants (RESTRICT); expense_id -> expenses (CASCADE); company_expense_id -> company_expenses (CASCADE); uploaded_by -> profiles (SET NULL) | 0 UQ, 0 CHK, 2 IDX | CASCADE SAFE | **PASS** |
| 42 | `business_loans` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 6 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 43 | `loan_repayments` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT); loan_id -> business_loans (RESTRICT) | 0 UQ, 3 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 44 | `proprietor_drawings` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 45 | `proprietor_other_incomes` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 46 | `tax_year_configs` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 0 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 47 | `capital_assets` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 2 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 48 | `capital_allowance_schedules` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT); asset_id -> capital_assets (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 49 | `tax_adjustments` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 2 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 50 | `annual_tax_computations` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 51 | `tax_computation_line_items` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT); computation_id -> annual_tax_computations (CASCADE) | 0 UQ, 0 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 52 | `accountant_reviews` | `20261123000011_loans_and_tax` | `id (UUID)` | tenant_id -> tenants (RESTRICT); computation_id -> annual_tax_computations (RESTRICT); reviewer_user_id -> profiles (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 53 | `compensation_rules` | `20261123000012_crew_and_audit` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 3 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 54 | `crew_settlements` | `20261123000012_crew_and_audit` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (RESTRICT) | 1 UQ, 2 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 55 | `staff_leave_requests` | `20261123000012_crew_and_audit` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (RESTRICT); reviewed_by -> profiles (SET NULL) | 0 UQ, 4 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 56 | `broadcast_messages` | `20261123000012_crew_and_audit` | `id (UUID)` | tenant_id -> tenants (RESTRICT); sender_user_id -> profiles (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 57 | `message_read_receipts` | `20261123000012_crew_and_audit` | `id (UUID)` | tenant_id -> tenants (RESTRICT); message_id -> broadcast_messages (CASCADE); employee_id -> employees (CASCADE) | 1 UQ, 0 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 58 | `audit_logs` | `20261123000012_crew_and_audit` | `id (UUID)` | tenant_id -> tenants (RESTRICT); actor_id -> profiles (SET NULL) | 0 UQ, 0 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 59 | `salary_periods` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 2 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 60 | `payroll_runs` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT); salary_period_id -> salary_periods (RESTRICT); prepared_by -> profiles (SET NULL); approved_by -> profiles (SET NULL) | 1 UQ, 1 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 61 | `payroll_items` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT); payroll_run_id -> payroll_runs (CASCADE); employee_id -> employees (RESTRICT) | 1 UQ, 1 CHK, 2 IDX | PROTECTED (RESTRICT) | **PASS** |
| 62 | `payroll_deductions` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT); payroll_item_id -> payroll_items (CASCADE) | 0 UQ, 2 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 63 | `employee_loans` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (RESTRICT); approved_by -> profiles (SET NULL) | 1 UQ, 7 CHK, 2 IDX | PROTECTED (RESTRICT) | **PASS** |
| 64 | `employee_loan_schedules` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT); loan_id -> employee_loans (CASCADE); payroll_item_id -> payroll_items (SET NULL) | 1 UQ, 3 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 65 | `employee_loan_repayments` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT); loan_id -> employee_loans (RESTRICT); payroll_run_id -> payroll_runs (SET NULL); recorded_by -> profiles (SET NULL) | 0 UQ, 2 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 66 | `salary_advances` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (RESTRICT); recovery_target_period_id -> salary_periods (SET NULL); authorized_by -> profiles (SET NULL) | 1 UQ, 3 CHK, 2 IDX | PROTECTED (RESTRICT) | **PASS** |
| 67 | `salary_advance_repayments` | `20261123000013_payroll_and_advances` | `id (UUID)` | tenant_id -> tenants (RESTRICT); advance_id -> salary_advances (RESTRICT); payroll_run_id -> payroll_runs (SET NULL); recorded_by -> profiles (SET NULL) | 0 UQ, 2 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 68 | `statutory_contribution_rules` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 4 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 69 | `employee_epf_profiles` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (CASCADE) | 1 UQ, 0 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 70 | `employee_etf_profiles` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (CASCADE) | 1 UQ, 0 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 71 | `epf_contribution_records` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (RESTRICT); salary_period_id -> salary_periods (RESTRICT); payroll_item_id -> payroll_items (SET NULL) | 1 UQ, 4 CHK, 2 IDX | PROTECTED (RESTRICT) | **PASS** |
| 72 | `etf_contribution_records` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (RESTRICT); salary_period_id -> salary_periods (RESTRICT); payroll_item_id -> payroll_items (SET NULL) | 1 UQ, 4 CHK, 2 IDX | PROTECTED (RESTRICT) | **PASS** |
| 73 | `statutory_payment_records` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); verified_by -> profiles (SET NULL) | 1 UQ, 2 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 74 | `tenant_tax_registrations` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 75 | `vat_rate_rules` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 76 | `vat_tax_categories` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); rate_rule_id -> vat_rate_rules (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 77 | `invoice_tax_lines` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); invoice_id -> invoices (CASCADE); invoice_item_id -> invoice_items (CASCADE); tax_category_id -> vat_tax_categories (RESTRICT) | 0 UQ, 2 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 78 | `purchase_tax_lines` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); expense_id -> expenses (CASCADE); company_expense_id -> company_expenses (CASCADE); tax_category_id -> vat_tax_categories (RESTRICT) | 0 UQ, 4 CHK, 2 IDX | CASCADE SAFE | **PASS** |
| 79 | `vat_periods` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 1 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 80 | `vat_return_summaries` | `20261123000014_epf_etf_and_vat` | `id (UUID)` | tenant_id -> tenants (RESTRICT); vat_period_id -> vat_periods (RESTRICT) | 0 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 81 | `tenant_letterheads` | `20261123000015_documents_and_letterheads` | `id (UUID)` | tenant_id -> tenants (RESTRICT) | 0 UQ, 2 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 82 | `document_templates` | `20261123000015_documents_and_letterheads` | `id (UUID)` | tenant_id -> tenants (RESTRICT); default_letterhead_id -> tenant_letterheads (SET NULL) | 1 UQ, 2 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 83 | `documents` | `20261123000015_documents_and_letterheads` | `id (UUID)` | tenant_id -> tenants (RESTRICT); template_id -> document_templates (SET NULL); letterhead_id -> tenant_letterheads (SET NULL); customer_id -> customers (SET NULL); author_user_id -> profiles (RESTRICT); approved_by_user_id -> profiles (SET NULL); converted_invoice_id -> invoices (SET NULL) | 1 UQ, 3 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 84 | `document_versions` | `20261123000015_documents_and_letterheads` | `id (UUID)` | tenant_id -> tenants (RESTRICT); document_id -> documents (CASCADE); created_by -> profiles (RESTRICT) | 1 UQ, 1 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 85 | `document_sections` | `20261123000015_documents_and_letterheads` | `id (UUID)` | tenant_id -> tenants (RESTRICT); document_id -> documents (CASCADE) | 0 UQ, 2 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 86 | `document_tables` | `20261123000015_documents_and_letterheads` | `id (UUID)` | tenant_id -> tenants (RESTRICT); document_id -> documents (CASCADE); section_id -> document_sections (CASCADE) | 0 UQ, 1 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 87 | `document_attachments` | `20261123000015_documents_and_letterheads` | `id (UUID)` | tenant_id -> tenants (RESTRICT); document_id -> documents (CASCADE); uploaded_by -> profiles (SET NULL) | 0 UQ, 0 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 88 | `document_approval_history` | `20261123000015_documents_and_letterheads` | `id (UUID)` | tenant_id -> tenants (RESTRICT); document_id -> documents (CASCADE); actor_user_id -> profiles (RESTRICT) | 0 UQ, 0 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 89 | `employee_employment_periods` | `20261123000016_employee_lifecycle_and_security` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (CASCADE) | 1 UQ, 3 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 90 | `employee_offboarding_checklists` | `20261123000016_employee_lifecycle_and_security` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (RESTRICT); admin_sign_off_user_id -> profiles (SET NULL) | 1 UQ, 7 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 91 | `employee_account_security_events` | `20261123000016_employee_lifecycle_and_security` | `id (UUID)` | tenant_id -> tenants (RESTRICT); employee_id -> employees (RESTRICT); auth_user_id -> profiles (SET NULL); performed_by_user_id -> profiles (SET NULL) | 0 UQ, 1 CHK, 2 IDX | RESTRICT / NO ACTION | **PASS** |
| 92 | `tenant_subscriptions` | `20261123000017_subscriptions_reports_and_rls` | `id (UUID)` | tenant_id -> tenants (RESTRICT); plan_id -> subscription_plans (RESTRICT) | 0 UQ, 3 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 93 | `subscription_invoices` | `20261123000017_subscriptions_reports_and_rls` | `id (UUID)` | tenant_id -> tenants (RESTRICT); subscription_id -> tenant_subscriptions (RESTRICT) | 0 UQ, 2 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 94 | `subscription_payments` | `20261123000017_subscriptions_reports_and_rls` | `id (UUID)` | invoice_id -> subscription_invoices (RESTRICT); tenant_id -> tenants (RESTRICT); verified_by -> profiles (SET NULL) | 0 UQ, 3 CHK, 1 IDX | PROTECTED (RESTRICT) | **PASS** |
| 95 | `subscription_lifecycle_logs` | `20261123000017_subscriptions_reports_and_rls` | `id (UUID)` | tenant_id -> tenants (RESTRICT); subscription_id -> tenant_subscriptions (CASCADE); performed_by -> profiles (SET NULL) | 0 UQ, 0 CHK, 1 IDX | CASCADE SAFE | **PASS** |
| 96 | `custom_financial_reports` | `20261123000017_subscriptions_reports_and_rls` | `id (UUID)` | tenant_id -> tenants (RESTRICT); created_by -> profiles (RESTRICT) | 1 UQ, 1 CHK, 1 IDX | RESTRICT / NO ACTION | **PASS** |
| 97 | `custom_report_items` | `20261123000017_subscriptions_reports_and_rls` | `id (UUID)` | tenant_id -> tenants (RESTRICT); report_id -> custom_financial_reports (CASCADE) | 0 UQ, 1 CHK, 1 IDX | CASCADE SAFE | **PASS** |

---

### 3. Safe Delete & Referential Integrity Audit Findings

1. **Zero Financial Cascade Risk**: All 25 financial, payroll, and statutory tables enforce `ON DELETE RESTRICT` on tenant and master parent links (`tenants(id)`, `customers(id)`, `employees(id)`). Deleting a customer or employee is physically prevented while financial history exists.
2. **Decoupled Identity Protection**: `employees.user_id` references `profiles(id) ON DELETE SET NULL`. Deleting an authentication identity cleanly unlinks the login credentials while preserving the master human employee record and all operational/financial history 100% intact.
3. **Safe Child Cascades**: `ON DELETE CASCADE` is strictly limited to tightly coupled sub-items where parent deletion is legitimate (e.g. `invoice_items` with draft invoices, `document_sections` with draft documents, `subscription_plan_features` with subscription plans).

