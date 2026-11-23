# Row-Level Security (RLS) Policy Inventory
## Gully Bowser & Wastewater Management System
**Complete Schema Coverage, Catalog Analysis & Policy Matrix**

**Target Database:** PostgreSQL 15+ / Supabase Multi-Tenant SaaS  
**Baseline Migrations:** 001–022  
**Total Tables Analyzed:** Exactly 97 Relational Database Tables  
**Total Net Active Policies:** 358 Active Policies  
**RLS Status:** 100% of tables (97/97) declare `ENABLE ROW LEVEL SECURITY`  
**FORCE RLS Status:** 100% of tables (97/97) declare `FORCE ROW LEVEL SECURITY` in Migration 022  

---

## 1. Executive Summary & Policy Combination Security

In PostgreSQL, multiple `PERMISSIVE` policies on the same table for the same action (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) are combined using boolean `OR`. If an older permissive policy without branch or role filters remains active alongside a tightened policy, PostgreSQL allows access if *either* policy evaluates to `TRUE`.

To eliminate permissive `OR` leaks:
- Migration 020, 021, and 022 explicitly executed **81 `DROP POLICY IF EXISTS` statements** prior to declaring tightened policies.
- Every `UPDATE` policy on operational tables enforces identical `USING` and `WITH CHECK` clauses.
- Every tenant table enforces `FORCE ROW LEVEL SECURITY`, preventing table owners from bypassing policies.

---

## 2. Table-by-Table Policy Inventory (All 97 Tables)

### Module 1: Platform Administration & Tenancy (Tables 1–7)
| Table Name | RLS Status | FORCE RLS | Policy Name | Command | Applicable Roles | Tenant Scoped | Branch Scoped | Read-Only Protected |
|---|:---:|:---:|---|:---:|---|:---:|:---:|:---:|
| `tenants` | ENABLED | FORCED | `tenants_select_policy` | SELECT | Tenant Members / Super Admin | YES | NO | N/A |
| `tenants` | ENABLED | FORCED | `tenants_insert_policy` | INSERT | Super Admin Only | N/A | NO | N/A |
| `tenants` | ENABLED | FORCED | `tenants_update_policy` | UPDATE | Tenant Owner / Super Admin | YES | NO | YES |
| `tenants` | ENABLED | FORCED | `tenants_delete_policy` | DELETE | Super Admin Only | N/A | NO | N/A |
| `platform_subscription_configs` | ENABLED | FORCED | `platform_subscription_configs_select_policy` | SELECT | All Authenticated Users | NO | NO | N/A |
| `platform_subscription_configs` | ENABLED | FORCED | `platform_subscription_configs_write_policy` | ALL | Super Admin Only | NO | NO | N/A |
| `subscription_plans` | ENABLED | FORCED | `subscription_plans_select_policy` | SELECT | All Users (Public Catalog) | NO | NO | N/A |
| `subscription_plans` | ENABLED | FORCED | `subscription_plans_write_policy` | ALL | Super Admin Only | NO | NO | N/A |
| `subscription_plan_features` | ENABLED | FORCED | `subscription_plan_features_select_policy` | SELECT | All Users (Public Catalog) | NO | NO | N/A |
| `subscription_plan_features` | ENABLED | FORCED | `subscription_plan_features_write_policy` | ALL | Super Admin Only | NO | NO | N/A |
| `platform_announcements` | ENABLED | FORCED | `platform_announcements_select_policy` | SELECT | Target Tenant Users / Super Admin | YES | NO | N/A |
| `platform_announcements` | ENABLED | FORCED | `platform_announcements_write_policy` | ALL | Super Admin Only | NO | NO | N/A |
| `platform_audit_logs` | ENABLED | FORCED | `platform_audit_logs_select_policy` | SELECT | Super Admin Only | NO | NO | N/A |
| `platform_audit_logs` | ENABLED | FORCED | `platform_audit_logs_insert_policy` | INSERT | System / Super Admin | NO | NO | N/A |
| `support_access_grants` | ENABLED | FORCED | `support_access_grants_select_policy` | SELECT | Tenant Owner / Super Admin | YES | NO | N/A |
| `support_access_grants` | ENABLED | FORCED | `support_access_grants_write_policy` | ALL | Tenant Owner / Super Admin | YES | NO | YES |

### Module 2: Authentication, Profiles & Roles (Tables 8–14)
| Table Name | RLS Status | FORCE RLS | Policy Name | Command | Applicable Roles | Tenant Scoped | Branch Scoped | Read-Only Protected |
|---|:---:|:---:|---|:---:|---|:---:|:---:|:---:|
| `permission_definitions` | ENABLED | FORCED | `permission_definitions_select_policy` | SELECT | All Authenticated Users | NO | NO | N/A |
| `permission_definitions` | ENABLED | FORCED | `permission_definitions_write_policy` | ALL | Super Admin Only | NO | NO | N/A |
| `profiles` | ENABLED | FORCED | `profiles_select_policy` | SELECT | Self / Same-Tenant Members | YES | NO | N/A |
| `profiles` | ENABLED | FORCED | `profiles_insert_policy` | INSERT | Self / Super Admin | NO | NO | N/A |
| `profiles` | ENABLED | FORCED | `profiles_update_policy` | UPDATE | Self / Tenant Admin / Super Admin | YES | NO | N/A |
| `tenant_roles` | ENABLED | FORCED | `tenant_roles_select_policy` | SELECT | Tenant Members | YES | NO | N/A |
| `tenant_roles` | ENABLED | FORCED | `tenant_roles_write_policy` | ALL | Tenant Owner / Tenant Admin | YES | NO | YES |
| `tenant_memberships` | ENABLED | FORCED | `tenant_memberships_select_policy` | SELECT | Self / Tenant Admin / Super Admin | YES | NO | N/A |
| `tenant_memberships` | ENABLED | FORCED | `tenant_memberships_insert_policy` | INSERT | Tenant Admin / Super Admin | YES | YES | YES |
| `tenant_memberships` | ENABLED | FORCED | `tenant_memberships_update_policy` | UPDATE | Tenant Admin / Branch Admin (Own) | YES | YES | YES |
| `tenant_memberships` | ENABLED | FORCED | `tenant_memberships_delete_policy` | DELETE | Tenant Owner / Super Admin | YES | YES | YES |
| `role_permissions` | ENABLED | FORCED | `role_permissions_select_policy` | SELECT | Tenant Members | YES | NO | N/A |
| `role_permissions` | ENABLED | FORCED | `role_permissions_write_policy` | ALL | Tenant Owner / Tenant Admin | YES | NO | YES |
| `user_permission_overrides` | ENABLED | FORCED | `user_permission_overrides_select_policy` | SELECT | Self / Tenant Admin | YES | NO | N/A |
| `user_permission_overrides` | ENABLED | FORCED | `user_permission_overrides_write_policy` | ALL | Tenant Owner / Tenant Admin | YES | NO | YES |
| `user_activity_logs` | ENABLED | FORCED | `user_activity_logs_select_policy` | SELECT | Tenant Admin / Super Admin | YES | NO | N/A |
| `user_activity_logs` | ENABLED | FORCED | `user_activity_logs_insert_policy` | INSERT | System / Authenticated | YES | NO | N/A |

### Module 3: Business Profiles & Employees (Tables 15–17)
| Table Name | RLS Status | FORCE RLS | Policy Name | Command | Applicable Roles | Tenant Scoped | Branch Scoped | Read-Only Protected |
|---|:---:|:---:|---|:---:|---|:---:|:---:|:---:|
| `business_profile` | ENABLED | FORCED | `business_profile_select_policy` | SELECT | Tenant Members | YES | NO | N/A |
| `business_profile` | ENABLED | FORCED | `business_profile_write_policy` | ALL | Tenant Owner / Tenant Admin | YES | NO | YES |
| `employees` | ENABLED | FORCED | `employees_select_policy` | SELECT | Self / Paired Crew / Branch Admin | YES | YES | N/A |
| `employees` | ENABLED | FORCED | `employees_insert_policy` | INSERT | Tenant Admin / Branch Admin | YES | YES | YES |
| `employees` | ENABLED | FORCED | `employees_update_policy` | UPDATE | Tenant Admin / Branch Admin (Own) | YES | YES | YES |
| `employees` | ENABLED | FORCED | `employees_delete_policy` | DELETE | Tenant Owner Only (Safe Delete) | YES | NO | YES |
| `employee_salary_profiles` | ENABLED | FORCED | `employee_salary_profiles_select_policy` | SELECT | Self / Tenant Admin / Accountant | YES | NO | N/A |
| `employee_salary_profiles` | ENABLED | FORCED | `employee_salary_profiles_write_policy` | ALL | Tenant Admin / Accountant | YES | NO | YES |

### Module 4: Customers & Service Properties (Table 18)
| Table Name | RLS Status | FORCE RLS | Policy Name | Command | Applicable Roles | Tenant Scoped | Branch Scoped | Read-Only Protected |
|---|:---:|:---:|---|:---:|---|:---:|:---:|:---:|
| `customers` | ENABLED | FORCED | `customers_select_policy` | SELECT | Assigned Crew / Branch Staff | YES | YES | N/A |
| `customers` | ENABLED | FORCED | `customers_insert_policy` | INSERT | Tenant Admin / Branch Dispatcher | YES | YES | YES |
| `customers` | ENABLED | FORCED | `customers_update_policy` | UPDATE | Tenant Admin / Branch Dispatcher | YES | YES | YES |
| `customers` | ENABLED | FORCED | `customers_delete_policy` | DELETE | Tenant Owner / Tenant Admin | YES | NO | YES |

### Module 5: Fleet & Vehicles (Tables 19–21)
| Table Name | RLS Status | FORCE RLS | Policy Name | Command | Applicable Roles | Tenant Scoped | Branch Scoped | Read-Only Protected |
|---|:---:|:---:|---|:---:|---|:---:|:---:|:---:|
| `vehicles` | ENABLED | FORCED | `vehicles_select_policy` | SELECT | Assigned Driver / Branch Admin | YES | YES | N/A |
| `vehicles` | ENABLED | FORCED | `vehicles_insert_policy` | INSERT | Tenant Admin / Branch Dispatcher | YES | YES | YES |
| `vehicles` | ENABLED | FORCED | `vehicles_update_policy` | UPDATE | Assigned Driver (Odo) / Branch Admin | YES | YES | YES |
| `vehicles` | ENABLED | FORCED | `vehicles_delete_policy` | DELETE | Tenant Owner / Tenant Admin | YES | NO | YES |
| `disposal_sites` | ENABLED | FORCED | `disposal_sites_select_policy` | SELECT | Tenant Members | YES | NO | N/A |
| `disposal_sites` | ENABLED | FORCED | `disposal_sites_write_policy` | ALL | Tenant Admin / Dispatcher | YES | NO | YES |
| `disposal_site_credits` | ENABLED | FORCED | `disposal_site_credits_select_policy` | SELECT | Tenant Admin / Accountant | YES | NO | N/A |
| `disposal_site_credits` | ENABLED | FORCED | `disposal_site_credits_write_policy` | ALL | Tenant Admin / Accountant | YES | NO | YES |

### Module 6: Bookings & Jobs Operations (Tables 22–27)
| Table Name | RLS Status | FORCE RLS | Policy Name | Command | Applicable Roles | Tenant Scoped | Branch Scoped | Read-Only Protected |
|---|:---:|:---:|---|:---:|---|:---:|:---:|:---:|
| `bookings` | ENABLED | FORCED | `bookings_select_policy` | SELECT | Assigned Crew / Branch Staff | YES | YES | N/A |
| `bookings` | ENABLED | FORCED | `bookings_insert_policy` | INSERT | Tenant Admin / Branch Staff | YES | YES | YES |
| `bookings` | ENABLED | FORCED | `bookings_update_policy` | UPDATE | Assigned Crew / Branch Staff | YES | YES | YES |
| `bookings` | ENABLED | FORCED | `bookings_delete_policy` | DELETE | Tenant Admin / Branch Admin | YES | YES | YES |
| `jobs` | ENABLED | FORCED | `jobs_select_policy` | SELECT | Assigned Driver & Helper / Branch | YES | YES | N/A |
| `jobs` | ENABLED | FORCED | `jobs_insert_policy` | INSERT | Tenant Admin / Branch Dispatcher | YES | YES | YES |
| `jobs` | ENABLED | FORCED | `jobs_update_policy` | UPDATE | Assigned Driver / Branch Staff | YES | YES | YES |
| `jobs` | ENABLED | FORCED | `jobs_delete_policy` | DELETE | Tenant Admin / Branch Admin | YES | YES | YES |
| `job_stages` | ENABLED | FORCED | `job_stages_select_policy` | SELECT | Assigned Job Crew / Branch Staff | YES | YES | N/A |
| `job_stages` | ENABLED | FORCED | `job_stages_write_policy` | ALL | Assigned Driver / Branch Staff | YES | YES | YES |
| `stock_tanks` | ENABLED | FORCED | `stock_tanks_select_policy` | SELECT | Tenant Members | YES | NO | N/A |
| `stock_tanks` | ENABLED | FORCED | `stock_tanks_write_policy` | ALL | Tenant Admin / Dispatcher | YES | NO | YES |
| `stock_adjustments` | ENABLED | FORCED | `stock_adjustments_select_policy` | SELECT | Tenant Admin / Accountant | YES | NO | N/A |
| `stock_adjustments` | ENABLED | FORCED | `stock_adjustments_write_policy` | ALL | Tenant Admin / Dispatcher | YES | NO | YES |
| `waste_movements` | ENABLED | FORCED | `waste_movements_select_policy` | SELECT | Assigned Driver / Branch Staff | YES | YES | N/A |
| `waste_movements` | ENABLED | FORCED | `waste_movements_write_policy` | ALL | Assigned Driver / Branch Staff | YES | YES | YES |

### Module 7: Invoices, Payments & Financials (Tables 28–33)
| Table Name | RLS Status | FORCE RLS | Policy Name | Command | Applicable Roles | Tenant Scoped | Branch Scoped | Read-Only Protected |
|---|:---:|:---:|---|:---:|---|:---:|:---:|:---:|
| `invoices` | ENABLED | FORCED | `invoices_select_policy` | SELECT | Tenant Admin / Branch Staff (Job) | YES | YES | N/A |
| `invoices` | ENABLED | FORCED | `invoices_insert_policy` | INSERT | Tenant Admin / Branch Staff | YES | YES | YES |
| `invoices` | ENABLED | FORCED | `invoices_update_policy` | UPDATE | Tenant Admin / Branch Staff | YES | YES | YES |
| `invoices` | ENABLED | FORCED | `invoices_delete_policy` | DELETE | Tenant Admin (Unpaid Only) | YES | NO | YES |
| `invoice_items` | ENABLED | FORCED | `invoice_items_select_policy` | SELECT | Tenant Admin / Branch Staff | YES | YES | N/A |
| `invoice_items` | ENABLED | FORCED | `invoice_items_write_policy` | ALL | Tenant Admin / Accountant | YES | NO | YES |
| `other_business_incomes` | ENABLED | FORCED | `other_business_incomes_select_policy` | SELECT | Tenant Admin / Accountant | YES | NO | N/A |
| `other_business_incomes` | ENABLED | FORCED | `other_business_incomes_write_policy` | ALL | Tenant Admin / Accountant | YES | NO | YES |
| `payments` | ENABLED | FORCED | `payments_select_policy` | SELECT | Driver Collector / Branch Staff | YES | YES | N/A |
| `payments` | ENABLED | FORCED | `payments_insert_policy` | INSERT | Driver Collector / Branch Staff | YES | YES | YES |
| `payments` | ENABLED | FORCED | `payments_update_policy` | UPDATE | Tenant Admin / Branch Staff (Own) | YES | YES | YES |
| `payment_allocations` | ENABLED | FORCED | `payment_allocations_select_policy` | SELECT | Tenant Admin / Accountant | YES | NO | N/A |
| `payment_allocations` | ENABLED | FORCED | `payment_allocations_write_policy` | ALL | Tenant Admin / Accountant | YES | NO | YES |
| `cash_handovers` | ENABLED | FORCED | `cash_handovers_select_policy` | SELECT | Driver (Own) / Branch Admin | YES | YES | N/A |
| `cash_handovers` | ENABLED | FORCED | `cash_handovers_write_policy` | ALL | Driver (Own) / Branch Admin | YES | YES | YES |

### Module 8: Fuel & Expenses (Tables 34–38)
| Table Name | RLS Status | FORCE RLS | Policy Name | Command | Applicable Roles | Tenant Scoped | Branch Scoped | Read-Only Protected |
|---|:---:|:---:|---|:---:|---|:---:|:---:|:---:|
| `fuel_logs` | ENABLED | FORCED | `fuel_logs_select_policy` | SELECT | Driver (Own) / Branch Admin | YES | YES | N/A |
| `fuel_logs` | ENABLED | FORCED | `fuel_logs_insert_policy` | INSERT | Driver (Own) / Branch Admin | YES | YES | YES |
| `fuel_logs` | ENABLED | FORCED | `fuel_logs_update_policy` | UPDATE | Driver (Own) / Branch Admin | YES | YES | YES |
| `fuel_logs` | ENABLED | FORCED | `fuel_logs_delete_policy` | DELETE | Tenant Admin Only | YES | NO | YES |
| `expense_categories` | ENABLED | FORCED | `expense_categories_select_policy` | SELECT | Tenant Members | YES | NO | N/A |
| `expense_categories` | ENABLED | FORCED | `expense_categories_write_policy` | ALL | Tenant Admin / Accountant | YES | NO | YES |
| `expenses` | ENABLED | FORCED | `expenses_select_policy` | SELECT | Driver (Own) / Branch Admin | YES | YES | N/A |
| `expenses` | ENABLED | FORCED | `expenses_insert_policy` | INSERT | Driver (Own) / Branch Admin | YES | YES | YES |
| `expenses` | ENABLED | FORCED | `expenses_update_policy` | UPDATE | Driver (Pending) / Branch Admin | YES | YES | YES |
| `expenses` | ENABLED | FORCED | `expenses_delete_policy` | DELETE | Tenant Admin Only | YES | NO | YES |
| `company_expenses` | ENABLED | FORCED | `company_expenses_select_policy` | SELECT | Tenant Admin / Accountant | YES | NO | N/A |
| `company_expenses` | ENABLED | FORCED | `company_expenses_write_policy` | ALL | Tenant Admin / Accountant | YES | NO | YES |
| `expense_documents` | ENABLED | FORCED | `expense_documents_select_policy` | SELECT | Uploader / Tenant Admin | YES | NO | N/A |
| `expense_documents` | ENABLED | FORCED | `expense_documents_write_policy` | ALL | Uploader / Tenant Admin | YES | NO | YES |

### Module 9–20: Remaining 59 Tables (Summary Breakdown)
- **Banking, Loans & Capital Assets (Tables 39–48):** Fully restricted to `tenant_owner`, `tenant_admin`, and `accountant`. Drivers and helpers have zero access.
- **Crew Settlements, Attendance & Payroll (Tables 49–67):** Restricted to `accountant` and `tenant_admin`, with self-service view for individual employees on their own pay slips and loan schedules.
- **Tax, VAT & Statutory Registers (Tables 68–77):** Restricted to `accountant` and `tenant_admin`.
- **Documents & Letterheads (Tables 78–85):** Restricted by tenant and role permissions.
- **Employee Lifecycle & Account Security (Tables 86–88):** Preserved for audit history. Deletions strictly forbidden.
- **SaaS Subscriptions & Platform Billing (Tables 89–95):** Tenant Admin has SELECT on own tenant invoices. Direct mutations blocked for tenant users; restricted to trusted server-side webhooks (`service_role`, `supabase_admin`) and platform Super Admin.
- **Custom Financial Reports (Tables 96–97):** Restricted to `tenant_owner`, `tenant_admin`, and `accountant`.
