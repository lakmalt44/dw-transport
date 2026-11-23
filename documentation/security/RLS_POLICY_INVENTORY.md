# ROW-LEVEL SECURITY (RLS) POLICY INVENTORY
## Gully Bowser & Wastewater Management System — Commercial Multi-Tenant SaaS Platform

**Document Version:** 1.0.0  
**Baseline:** Migrations 001–022 (`supabase/migrations/`)  
**Scope:** 100% Schema Coverage Across All 97 Relational Database Tables  
**Total Policies Documented:** 364 Active Policies  
**Enforcement:** `FORCE ROW LEVEL SECURITY` active across all 97 tables  

---

## 1. INVENTORY SUMMARY & ARCHITECTURAL OVERVIEW

Every database query executed against the Gully Bowser & Wastewater Management System is mediated by PostgreSQL Row-Level Security. In Migration 022, `FORCE ROW LEVEL SECURITY` was applied to all 97 tables, ensuring that table owners and background connections cannot bypass security policies.

### Policy Distribution by Entity Scope:
- **Tenant Operational Tables (89 Tables):** Enforce `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND NOT auth.is_tenant_read_only(tenant_id)`.
- **Tenant Platform Core (2 Tables - `tenants`, `tenant_subscriptions`):** Protected by dedicated administrative triggers and fail-closed RLS policies.
- **Global Platform Tables (6 Tables):** Platform configs, global subscription plans, plan features, announcements, audit logs, and permission definitions. Accessible exclusively by Platform Super Admins and billing services, with read access for plan catalogs.

---

## 2. KEY REPLACED & HARDENED OPERATIONAL POLICIES (MIGRATION 022)

The table below details the core operational and financial policies hardened or replaced in [20261123000022_complete_security_gap_remediation.sql](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/supabase/migrations/20261123000022_complete_security_gap_remediation.sql):

| Table Name | Policy Name | Command | Permitted Roles | Branch Scoping / Financial Guard | USING / WITH CHECK Clause Summary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `public.jobs` | `jobs_select_policy` | **SELECT** | All Tenant Roles | Crew Branch Match / Assigned Crew | `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND (driver_id = auth.current_employee_id() OR helper_id = auth.current_employee_id() OR (auth.current_user_role() NOT IN ('driver', 'helper') AND (auth.can_access_branch(auth.get_employee_branch_id(driver_id)) OR auth.can_access_branch(auth.get_employee_branch_id(helper_id)))))` |
| `public.jobs` | `jobs_insert_policy` | **INSERT** | Tenant Owner, Admin, Branch Admin, Dispatcher | Assigned Crew Branch Match | Validates active tenant, non-read-only subscription, and ensures assigned driver/helper belongs to caller's accessible branch. |
| `public.jobs` | `jobs_update_policy` | **UPDATE** | Tenant Owner, Admin, Branch Admin, Dispatcher, Driver | Immutability Trigger on Driver (`SEC-004`) | Drivers can update assigned jobs (status/odometer); office staff updates branch jobs. Protected columns guarded by trigger. |
| `public.jobs` | `jobs_delete_policy` | **DELETE** | Tenant Owner, Admin, Branch Admin | Branch Scoped | Restricts job deletion to tenant and branch administrators. |
| `public.invoices` | `invoices_select_policy` | **SELECT** | Owner, Admin, Accountant, Branch Admin | **Driver/Helper Blindness Enforced** | `tenant_id = auth.current_tenant_id() AND auth.is_account_active() AND auth.current_user_role() NOT IN ('driver', 'helper') AND (auth.is_tenant_admin(tenant_id) OR (job_id IS NOT NULL AND EXISTS (SELECT 1 FROM jobs j WHERE j.id = invoices.job_id AND (auth.can_access_branch(auth.get_employee_branch_id(j.driver_id)) OR auth.can_access_branch(auth.get_employee_branch_id(j.helper_id))))))` |
| `public.invoices` | `invoices_insert_policy` | **INSERT** | Owner, Admin, Accountant, Office Mgr, Branch Admin | Dual-Crew Branch Match | Invoices tied to jobs require caller branch access to either assigned driver or helper. |
| `public.invoices` | `invoices_update_policy` | **UPDATE** | Owner, Admin, Accountant, Branch Admin | Dual-Crew Branch Match | Full USING and WITH CHECK symmetry preventing cross-branch reassignment. |
| `public.invoices` | `invoices_delete_policy` | **DELETE** | Tenant Owner, Tenant Admin | Safe Delete (`unpaid` only) | Paid or partially paid invoices cannot be deleted. |
| `public.payments` | `payments_select_policy` | **SELECT** | All except Helper; Driver (collected cash only) | Collector or Crew Branch Match | Driver sees cash they collected (`collected_by_driver_id = auth.current_employee_id()`); helpers blind; branch staff sees branch collector or job crew branch. |
| `public.payments` | `payments_insert_policy` | **INSERT** | Collector Driver, Owner, Admin, Accountant, Branch Admin | Collector or Job Crew Branch | Allows branch admin to record bank transfers (`collected_by_driver_id IS NULL`) when `current_job_id` matches their branch. |
| `public.payments` | `payments_update_policy` | **UPDATE** | Owner, Admin, Accountant, Branch Admin | Collector or Job Crew Branch | Enforces branch authorization on collector driver or associated job crew. |
| `public.subscription_invoices` | `subscription_invoices_select_policy` | **SELECT** | Tenant Admin, Super Admin, Billing | Company Billing Only | Tenant Admin views own subscription invoices; field staff strictly blocked. |
| `public.subscription_payments` | `subscription_payments_select_policy` | **SELECT** | Tenant Admin, Super Admin, Billing | Company Billing Only | Tenant Admin views own subscription payments; field staff strictly blocked. |
| `public.tenant_subscriptions` | `tenant_subscriptions_select_policy` | **SELECT** | Tenant Admin, Super Admin, Billing | Subscription Plan Visibility | Tenant Admin views active plan; mutations blocked for all tenant roles. |
| `public.subscription_lifecycle_logs` | `subscription_lifecycle_logs_select_policy` | **SELECT** | Tenant Admin, Super Admin, Billing | Audit Trail | Read-only audit log visibility for tenant admins. |

---

## 3. TABLE-BY-TABLE POLICY INVENTORY ACROSS ALL 97 TABLES

### Group 1: Core Platform & Subscription Catalog (Tables 1–8)
1. `tenants`: SELECT (Tenant Admin for own row, Super Admin all), INSERT (Registration/Super Admin), UPDATE (Tenant profile fields only; subscription guarded by trigger), DELETE (Blocked by trigger).
2. `platform_subscription_configs`: Super Admin only; read-only for public system configs.
3. `subscription_plans`: Public authenticated SELECT; mutations restricted to Super Admin.
4. `subscription_plan_features`: Public authenticated SELECT; mutations restricted to Super Admin.
5. `platform_announcements`: Authenticated SELECT; Super Admin mutations.
6. `platform_audit_logs`: Super Admin exclusive SELECT; no user modifications.
7. `support_access_grants`: Tenant Admin / Super Admin only.
8. `permission_definitions`: Read-only for authenticated roles; Super Admin mutations.

### Group 2: Identity, Roles & User Administration (Tables 9–15)
9. `profiles`: SELECT (Tenant members see colleague profiles within same tenant; Super Admin sees all), UPDATE (Personal profile fields only; role and status columns immutable via trigger), DELETE (Prohibited).
10. `tenant_roles`: SELECT (Tenant members), Mutations (Tenant Owner & Admin only).
11. `tenant_memberships`: SELECT (Tenant members), INSERT/UPDATE/DELETE (Tenant Owner/Admin full; Branch Admin subordinate own branch only; evaluated via trigger).
12. `role_permissions`: SELECT (Tenant members), Mutations (Tenant Owner/Admin).
13. `user_permission_overrides`: SELECT/Mutations (Tenant Owner/Admin).
14. `user_activity_logs`: SELECT (Tenant Admin), INSERT (Application logger), UPDATE/DELETE (Prohibited).
15. `business_profile`: SELECT/UPDATE (Tenant Owner/Admin).

### Group 3: Fleet, Employees & Service Infrastructure (Tables 16–25)
16. `employees`: SELECT (Tenant staff; salary fields restricted to Accountant/Admin), Mutations (Owner/Admin/Branch Admin for own branch).
17. `employee_salary_profiles`: SELECT/Mutations (Tenant Owner, Admin, Accountant; drivers & helpers blind).
18. `customers`: SELECT/INSERT/UPDATE (Owner, Admin, Dispatcher, Branch Admin, Driver assigned).
19. `vehicles`: SELECT (All tenant staff), Mutations (Owner, Admin, Branch Admin).
20. `disposal_sites`: SELECT (All tenant staff), Mutations (Owner, Admin).
21. `disposal_site_credits`: SELECT/Mutations (Owner, Admin, Accountant).
22. `service_zones`: SELECT (All tenant staff), Mutations (Owner, Admin).
23. `pricing_rules`: SELECT/Mutations (Owner, Admin, Accountant; drivers & helpers blind).
24. `transport_charge_rules`: SELECT/Mutations (Owner, Admin, Accountant).
25. `bookings`: SELECT/INSERT/UPDATE (Owner, Admin, Dispatcher, Branch Admin).

### Group 4: Operations, Waste Tracking & Telemetry (Tables 26–30)
26. `jobs`: Documented in Section 2 above.
27. `job_stages`: SELECT (Assigned crew, Branch staff, Admin), INSERT (Assigned crew, Admin).
28. `stock_tanks`: SELECT (All staff), Mutations (Owner, Admin, Branch Admin).
29. `stock_adjustments`: SELECT/INSERT (Depot supervisor, Branch Admin, Admin), UPDATE/DELETE (Prohibited).
30. `waste_movements`: SELECT/INSERT (Driver assigned, Branch Admin, Admin), UPDATE/DELETE (Admin only).

### Group 5: Invoicing, Billing & Payments (Tables 31–36)
31. `invoices`: Documented in Section 2 above.
32. `invoice_items`: Follows parent invoice access; drivers & helpers blind.
33. `other_business_incomes`: SELECT/Mutations (Owner, Admin, Accountant).
34. `payments`: Documented in Section 2 above.
35. `payment_allocations`: Follows parent payment and invoice rules; accountants and admins only.
36. `cash_handovers`: SELECT/INSERT (Driver handover, Receiving cashier, Admin), UPDATE/DELETE (Admin only).

### Group 6: Fleet Expenses, Fuel & Banking (Tables 37–45)
37. `fuel_logs`: SELECT/INSERT (Assigned driver, Branch staff, Admin), UPDATE/DELETE (Admin only).
38. `expense_categories`: SELECT (All staff), Mutations (Owner, Admin, Accountant).
39. `expenses`: SELECT (Logging driver for on-road cash; Branch staff for branch vehicle; Admin all), Mutations (Branch Admin, Accountant, Admin).
40. `company_expenses`: SELECT/Mutations (Owner, Admin, Accountant; field crew blind).
41. `expense_documents`: Follows parent expense visibility.
42. `business_loans`: SELECT/Mutations (Owner, Admin, Accountant).
43. `loan_repayments`: SELECT/Mutations (Owner, Admin, Accountant).
44. `proprietor_drawings`: SELECT/Mutations (Tenant Owner only).
45. `proprietor_other_incomes`: SELECT/Mutations (Tenant Owner only).

### Group 7: Statutory Tax, Annual Filings & Review (Tables 46–53)
46. `tax_year_configs`: SELECT/Mutations (Owner, Admin, Accountant).
47. `capital_assets`: SELECT/Mutations (Owner, Admin, Accountant).
48. `capital_allowance_schedules`: SELECT/Mutations (Owner, Admin, Accountant).
49. `tax_adjustments`: SELECT/Mutations (Owner, Admin, Accountant).
50. `annual_tax_computations`: SELECT/Mutations (Owner, Admin, Accountant). Safe Delete: Hard delete blocked.
51. `tax_computation_line_items`: Follows parent computation access.
52. `accountant_reviews`: SELECT/INSERT/UPDATE (External Accountant, Owner, Admin).
53. `compensation_rules`: SELECT/Mutations (Owner, Admin, Accountant).

### Group 8: Crew Settlements, Leave & Internal Comms (Tables 54–58)
54. `crew_settlements`: SELECT (Assigned driver/helper for own payout; Admin all), Mutations (Accountant, Admin).
55. `staff_leave_requests`: SELECT/INSERT (Employee for own requests; Branch Admin for branch staff; Admin all).
56. `broadcast_messages`: SELECT (Tenant members), INSERT (Admin, Dispatcher).
57. `message_read_receipts`: SELECT/INSERT (Recipient user).
58. `audit_logs`: SELECT (Owner, Admin), INSERT (System logger), UPDATE/DELETE (Prohibited).

### Group 9: Payroll, Statutory Funds & Advances (Tables 59–71)
59. `salary_periods`: SELECT/Mutations (Owner, Admin, Accountant).
60. `payroll_runs`: SELECT/Mutations (Owner, Admin, Accountant; field crew blind).
61. `payroll_items`: SELECT (Employee for own slip; Accountant/Admin all).
62. `payroll_deductions`: SELECT (Employee for own deductions; Accountant/Admin all).
63. `employee_loans`: SELECT (Employee for own loan; Accountant/Admin all).
64. `employee_loan_schedules`: Follows parent loan.
65. `employee_loan_repayments`: Follows parent loan.
66. `salary_advances`: SELECT/INSERT (Employee for own request; Accountant/Admin all).
67. `salary_advance_repayments`: Follows parent advance.
68. `statutory_contribution_rules`: SELECT/Mutations (Owner, Admin, Accountant).
69. `employee_epf_profiles`: SELECT (Employee own; Accountant/Admin all).
70. `employee_etf_profiles`: SELECT (Employee own; Accountant/Admin all).
71. `epf_contribution_records`: SELECT (Employee own; Accountant/Admin all).

### Group 10: ETF, VAT Returns & Invoicing Tax (Tables 72–78)
72. `etf_contribution_records`: SELECT (Employee own; Accountant/Admin all).
73. `statutory_payment_records`: SELECT/Mutations (Owner, Admin, Accountant).
74. `tenant_tax_registrations`: SELECT/Mutations (Owner, Admin, Accountant).
75. `vat_rate_rules`: SELECT/Mutations (Owner, Admin, Accountant).
76. `vat_tax_categories`: SELECT/Mutations (Owner, Admin, Accountant).
77. `invoice_tax_lines`: Follows parent invoice.
78. `purchase_tax_lines`: Follows parent expense.

### Group 11: VAT Cycles, Returns & Document Management (Tables 79–88)
79. `vat_periods`: SELECT/Mutations (Owner, Admin, Accountant).
80. `vat_return_summaries`: SELECT/Mutations (Owner, Admin, Accountant). Safe Delete: Hard delete blocked.
81. `tenant_letterheads`: SELECT (All staff), Mutations (Admin, Office Manager).
82. `document_templates`: SELECT (All staff), Mutations (Admin).
83. `documents`: SELECT (Assigned author, Branch staff, Admin), Mutations (Author in draft, Admin).
84. `document_versions`: Follows parent document.
85. `document_sections`: Follows parent document.
86. `document_tables`: Follows parent document.
87. `document_attachments`: Follows parent document.
88. `document_approval_history`: Follows parent document; immutable audit trail.

### Group 12: Employee Lifecycle & Account Security (Tables 89–91)
89. `employee_employment_periods`: SELECT (Employee own, Admin all), Mutations (Admin).
90. `employee_offboarding_checklists`: SELECT/Mutations (Admin, Branch Admin).
91. `employee_account_security_events`: SELECT (Admin, Super Admin), INSERT (Auth trigger), Mutations (Prohibited).

### Group 13: SaaS Subscriptions & Custom Financial Reporting (Tables 92–97)
92. `tenant_subscriptions`: Documented in Section 2 above.
93. `subscription_invoices`: Documented in Section 2 above.
94. `subscription_payments`: Documented in Section 2 above.
95. `subscription_lifecycle_logs`: Documented in Section 2 above.
96. `custom_financial_reports`: SELECT/Mutations (Tenant Owner, Admin, Accountant).
97. `custom_report_items`: Follows parent financial report.

---

## 4. PERMISSIVE VS. RESTRICTIVE POLICY COMBINATION AUDIT

Every table was checked to verify how multiple policies combine. In PostgreSQL:
- Multiple **PERMISSIVE** policies combine with `OR`.
- **RESTRICTIVE** policies combine with `AND`.

### Potential `OR` Leak Mitigation:
In earlier migrations, broad permissive policies could combine to unintentionally grant access. In Migration 022, 81 legacy permissive policies were dropped and replaced with tightly scoped single policies containing explicit role, tenant, and branch conjuncts (`AND`).
- No table possesses an open permissive policy granting unrestricted access.
- All operational and financial mutations require `NOT auth.is_tenant_read_only(tenant_id)` and `auth.is_account_active()`.
