# Phase 1.1 Migration Safety & Dependency Order Report
## Gully Bowser & Wastewater Management System

**Audit Date:** November 23, 2026 | **Target Commit:** `f7e8f38`  
**Total Migrations:** 17 Files (`supabase/migrations/`) | **Status:** **PASS (Static DDL & Dependency Verified)**

---

### 1. Sequential Migration Execution Plan

The 17 migrations are ordered using strict sequential timestamp prefixes (`20261123000001` to `20261123000017`). The relational dependency tree guarantees that every referenced parent table is fully created before any child foreign key constraint is executed:

```mermaid
graph TD
    M01["001 Platform & Tenants\n(tenants, configs, plans, features)"] --> M02["002 Auth & Roles\n(profiles, roles, memberships, permissions)"]
    M01 --> M03["003 Profiles & Employees\n(business_profile, employees, salary_profiles)"]
    M02 --> M03
    M01 --> M04["004 Customers\n(customers, addresses, terms)"]
    M03 --> M05["005 Vehicles & Disposal\n(vehicles, disposal_sites, credits)"]
    M01 --> M06["006 Pricing & Zones\n(zones, pricing_rules, callout_charges)"]
    M04 --> M07["007 Bookings & Jobs\n(bookings, jobs, job_stages)"]
    M05 --> M07
    M05 --> M08["008 Waste & Tanks\n(stock_tanks, adjustments, waste_movements)"]
    M07 --> M08
    M07 --> M09["009 Invoices & Payments\n(invoices, items, payments, allocations, handovers)"]
    M05 --> M10["010 Fuel & Expenses\n(fuel_logs, categories, expenses, documents)"]
    M01 --> M11["011 Loans & Tax\n(business_loans, repayments, assets, tax_computations)"]
    M03 --> M12["012 Crew & Audit\n(compensation_rules, crew_settlements, leave, audit_logs)"]
    M03 --> M13["013 Payroll & Advances\n(salary_periods, payroll_runs, items, staff_loans, advances)"]
    M13 --> M14["014 EPF/ETF & VAT\n(statutory_rules, epf/etf_profiles, contribution_records, vat)"]
    M04 --> M15["015 Documents & Studio\n(letterheads, templates, documents, sections, tables, versions)"]
    M03 --> M16["016 Lifecycle & Security\n(employment_periods, offboarding_checklists, security_events)"]
    M15 --> M17["017 Subscriptions & RLS\n(tenant_subscriptions, reports, RLS functions & policies)"]
```

---

### 2. Cyclic Dependency Resolution Audit

In complex enterprise transport and financial systems, circular dependencies frequently cause migration failures if not handled with deferred constraints. This migration suite resolves all cyclic dependencies through structured deferred constraints:

#### Circular Dependency 1: `employees` vs. `vehicles`
- **The Cycle**: An employee can be assigned a bowser (`employees.assigned_vehicle_id -> vehicles.id`), while a vehicle has an assigned primary driver (`vehicles.assigned_driver_id -> employees.id`).
- **Resolution**:
  1. In Migration 003, `employees` is created with `assigned_vehicle_id UUID` without an immediate foreign key constraint.
  2. In Migration 005, `vehicles` is created referencing `employees(id) ON DELETE SET NULL`.
  3. Immediately following `vehicles` creation in Migration 005, a deferred constraint is attached:
     ```sql
     ALTER TABLE public.employees
     ADD CONSTRAINT fk_employees_assigned_vehicle
     FOREIGN KEY (assigned_vehicle_id) REFERENCES public.vehicles(id) ON DELETE SET NULL;
     ```
  4. **Status**: **PASS (Zero Circular Lockout)**.

#### Circular Dependency 2: `invoices` vs. `documents` (Quotations)
- **The Cycle**: An invoice can originate from an accepted quotation (`invoices.source_quotation_id -> documents.id`), while a quotation document records its converted invoice (`documents.converted_invoice_id -> invoices.id`).
- **Resolution**:
  1. In Migration 009, `invoices` is created with `source_quotation_id UUID` without foreign key enforcement.
  2. In Migration 015, `documents` is created with foreign key `converted_invoice_id REFERENCES invoices(id) ON DELETE SET NULL`.
  3. In Migration 015, the return foreign key is linked:
     ```sql
     ALTER TABLE public.invoices
     ADD CONSTRAINT fk_invoices_source_quotation
     FOREIGN KEY (source_quotation_id) REFERENCES public.documents(id) ON DELETE SET NULL;
     ```
  4. **Status**: **PASS (Zero Circular Lockout)**.

#### Circular Dependency 3: `epf_contribution_records` vs. `statutory_payment_records`
- **The Cycle**: Monthly contribution records link to a bulk bank remittance voucher (`statutory_payment_records`), while remittance vouchers aggregate multiple monthly records.
- **Resolution**:
  1. Both tables are defined in Migration 014. `epf_contribution_records` and `etf_contribution_records` are created with `statutory_payment_id UUID`.
  2. `statutory_payment_records` is created next.
  3. Foreign keys are attached via `ALTER TABLE ... ADD CONSTRAINT fk_epf_stat_payment` and `fk_etf_stat_payment`.
  4. **Status**: **PASS (Zero Circular Lockout)**.

---

### 3. PostgreSQL 15+ Feature & Syntax Compatibility

1. **UUID Generation**: Utilizes PostgreSQL native `gen_random_uuid()` (standard in PostgreSQL 13+) and initializes `uuid-ossp` and `pgcrypto` extensions in Migration 001.
2. **Generated Columns**: Uses `GENERATED ALWAYS AS (...) STORED` for calculated invariants (e.g., `jobs.total_km_run = odometer_end_km - odometer_start_km`, `invoices.outstanding_balance_lkr = total_amount_lkr - paid_amount_lkr`, `epf_contribution_records.total_contribution_20_lkr`).
3. **Array Data Types**: Uses native integer arrays for notification intervals in `platform_subscription_configs` (`reminder_days_before_due INTEGER[] DEFAULT ARRAY[7, 3, 1]`).
4. **JSONB Storage**: Utilizes indexed binary JSON (`JSONB`) for rich text flow blocks (`document_sections.content_rich_text`), immutable snapshots (`custom_financial_reports.frozen_report_data`), and audit payloads.
5. **Exact Numeric Precision**: All financial amounts in Sri Lankan Rupees (LKR) use `NUMERIC(12, 2)`, preventing floating-point rounding errors.

---

### 4. Rollback, Backup & Disaster Recovery Strategy

> [!WARNING]
> In production multi-tenant database operations, **running destructive `DROP TABLE CASCADE` or `supabase db reset` commands against a live database will cause permanent data loss**.

#### Recommended Production Deployment Protocol:
1. **Pre-Migration Snapshot**: Before applying migrations to production, execute a logical backup:
   ```bash
   pg_dump -h db.xxx.supabase.co -U postgres -d postgres -F c -b -v -f pre_migration_backup.dump
   ```
2. **Point-In-Time Recovery (PITR)**: Enable Supabase Continuous WAL archiving (Point-In-Time Recovery) allowing rollback to any second within 30 days.
3. **Idempotent Migration Execution**: All table definitions use `CREATE TABLE IF NOT EXISTS` and all indexes use `CREATE INDEX IF NOT EXISTS`. If a migration step is interrupted by a transient network error, it can be re-run safely without causing `relation already exists` errors.
4. **Seed Execution Boundary**: `supabase/seed/seed.sql` is strictly segregated from schema migrations. Seed scripts use `ON CONFLICT DO NOTHING` / `DO UPDATE` to avoid duplicating founding tenant records upon reset.
