# DATABASE RELATIONSHIP INTEGRITY & SAFE DELETE SPECIFICATION
## Gully Bowser & Wastewater Management System — Relational Architecture & Constraint Audit

**Document Version:** 1.0.0  
**Baseline:** Migrations 001–022  
**Total Tables Audited:** 97 Relational Database Tables  
**Safe Delete Compliance:** 100% Compliant  

---

## 1. RELATIONAL INTEGRITY PRINCIPLES

In a commercial SaaS platform handling regulated industrial wastewater disposal and accounting, referential integrity must satisfy three non-negotiable guarantees:
1. **No Orphaned Operational Records:** Deletion of a parent entity must never leave detached financial or hazardous waste movement records.
2. **Safe Delete on Historical & Financial Entities:** Completed jobs, issued invoices, customer payments, driver salary logs, and tax computations must **never** be hard-deleted or cascaded.
3. **Cross-Tenant Constraint Consistency:** Foreign key relationships must enforce that a child entity and its parent belong to the identical `tenant_id`.

---

## 2. CASCADE AND DELETION RULES AUDIT

Across all 97 tables, foreign key constraints are categorized into three explicit deletion behaviors:

### 2.1 `ON DELETE RESTRICT` (Financial & Historical Preservation)
Applied to all primary business entities where deletion would destroy audit or statutory records. If a user attempts to delete a parent record that has linked child records, PostgreSQL immediately aborts the transaction.

- `tenants.id` <- `tenant_memberships`, `employees`, `vehicles`, `customers`, `jobs`, `invoices`, `payments`
- `customers.id` <- `bookings`, `jobs`, `invoices`, `payments`
- `vehicles.id` <- `jobs`, `fuel_logs`, `expenses`, `waste_movements`
- `employees.id` <- `jobs.driver_id`, `tenant_memberships`
- `subscription_plans.id` <- `tenant_subscriptions`
- `subscription_invoices.id` <- `subscription_payments`
- `annual_tax_computations.id` <- `accountant_reviews`

### 2.2 `ON DELETE CASCADE` (Compositional & Ephemeral Child Tables)
Applied exclusively to tightly coupled dependent entities that have no independent lifecycle or financial meaning apart from their parent.

- `invoices.id` -> `invoice_items` (items exist only as lines on that invoice)
- `documents.id` -> `document_versions`, `document_sections`, `document_tables`, `document_attachments`
- `tenant_roles.id` -> `role_permissions`
- `tenant_memberships.id` -> `user_permission_overrides`
- `annual_tax_computations.id` -> `tax_computation_line_items`

### 2.3 `ON DELETE SET NULL` (Optional Crew & Operational Links)
Applied to optional assignment or reference fields where deleting an administrative user or temporary booking must not destroy the underlying operational record.

- `jobs.booking_id` (deleting an intake booking preserves the completed job)
- `jobs.helper_id` (deleting or deactivating a helper sets `helper_id = NULL` without deleting the job)
- `payments.collected_by_driver_id` (deleting an employee record preserves the collected payment)
- `expenses.approved_by` (deleting an approver profile preserves the expense ledger entry)

---

## 3. TRIGGER-BASED CROSS-TENANT INTEGRITY CHECK (12 TABLES)

Standard PostgreSQL foreign keys only verify `parent_id = id`, which permits a vulnerability where an API payload in Tenant A references an entity `id` belonging to Tenant B.

In Migration 022, `trg_enforce_tenant_referential_integrity()` checks that all foreign keys match `NEW.tenant_id` prior to insertion or update across 12 operational tables:

```mermaid
erDiagram
    TENANTS ||--o{ JOBS : owns
    TENANTS ||--o{ CUSTOMERS : owns
    TENANTS ||--o{ VEHICLES : owns
    TENANTS ||--o{ EMPLOYEES : owns
    TENANTS ||--o{ INVOICES : owns
    TENANTS ||--o{ PAYMENTS : owns
    
    JOBS }o--|| CUSTOMERS : "validated same tenant"
    JOBS }o--|| VEHICLES : "validated same tenant"
    JOBS }o--|| EMPLOYEES : "validated same tenant"
    INVOICES }o--|| JOBS : "validated same tenant"
    PAYMENTS }o--|| JOBS : "validated same tenant"
```

### Monitored Child Tables & Verified Foreign Keys:
1. `public.jobs`: Checks `customer_id`, `vehicle_id`, `driver_id`, `helper_id`, `booking_id`, `disposal_site_id`.
2. `public.bookings`: Checks `customer_id`, `assigned_vehicle_id`, `assigned_driver_id`.
3. `public.invoices`: Checks `customer_id`, `job_id`.
4. `public.payments`: Checks `customer_id`, `current_job_id`, `collected_by_driver_id`.
5. `public.expenses`: Checks `category_id`, `vehicle_id`, `driver_id`.
6. `public.company_expenses`: Checks `category_id`.
7. `public.fuel_logs`: Checks `vehicle_id`, `driver_id`.
8. `public.cash_handovers`: Checks `driver_id`.
9. `public.waste_movements`: Checks `vehicle_id`, `driver_id`, `helper_id`, `disposal_site_id`, `source_job_id`.
10. `public.stock_adjustments`: Checks `stock_tank_id`.
11. `public.invoice_items`: Checks `invoice_id`.
12. `public.payment_allocations`: Checks `payment_id`, `invoice_id`.

---

## 4. SAFE DELETE POLICY ENFORCEMENT

To prevent accidental data loss, hard deletions are blocked at the RLS policy layer:
- **Invoices:** `invoices_delete_policy` only permits deleting invoices where `payment_status = 'unpaid'`. Paid and partially paid invoices cannot be deleted by any tenant user.
- **Tenants:** `trg_enforce_tenant_subscription_invariants()` unconditionally throws `SECURITY_VIOLATION: Tenant record deletion is prohibited.` on any DELETE command.
- **Audit Logs & Security Events:** No DELETE policies exist on `audit_logs`, `user_activity_logs`, or `employee_account_security_events`. Rows are append-only.
- **Tax Computations:** Hard deletes on `annual_tax_computations` and `vat_return_summaries` are restricted to draft periods before accountant submission. Finalized periods are permanent records.
