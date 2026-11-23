# Supabase Database Guide — Gully Bowser & Wastewater Management System

This directory contains the complete database migration scripts, configuration, and seed data for the **Gully Bowser & Wastewater Management System** (97 relational tables across 20 modules).

## Directory Structure

```text
supabase/
├── config.toml             # Local Supabase CLI configuration
├── migrations/             # 17 Sequential SQL migration files (97 tables + RLS)
│   ├── 20261123000001_platform_and_tenants.sql
│   ├── 20261123000002_auth_and_roles.sql
│   ├── 20261123000003_branches_and_employees.sql
│   ├── 20261123000004_customers.sql
│   ├── 20261123000005_vehicles_and_disposal.sql
│   ├── 20261123000006_pricing_and_zones.sql
│   ├── 20261123000007_bookings_and_jobs.sql
│   ├── 20261123000008_waste_and_tanks.sql
│   ├── 20261123000009_invoices_and_payments.sql
│   ├── 20261123000010_fuel_and_expenses.sql
│   ├── 20261123000011_loans_and_tax.sql
│   ├── 20261123000012_crew_and_audit.sql
│   ├── 20261123000013_payroll_and_advances.sql
│   ├── 20261123000014_epf_etf_and_vat.sql
│   ├── 20261123000015_documents_and_letterheads.sql
│   ├── 20261123000016_employee_lifecycle_and_security.sql
│   └── 20261123000017_subscriptions_reports_and_rls.sql
├── seed/
│   └── seed.sql            # Master reference seed (divisions, roles, pilot tenant)
└── README.md               # This guide
```

## Local Development Quickstart

1. **Install Supabase CLI** (if not already installed):
   ```bash
   # Windows (Scoop or npm)
   npm install -g supabase
   # macOS (Homebrew)
   brew install supabase/tap/supabase
   ```

2. **Start Local Supabase Stack**:
   ```bash
   supabase start
   ```

3. **Apply Database Migrations**:
   ```bash
   supabase migration up
   ```

4. **Seed the Local Database**:
   ```bash
   supabase db reset
   ```

## Deploying to Hosted Supabase Cloud

1. Log in to Supabase CLI:
   ```bash
   supabase login
   ```

2. Link to your hosted project:
   ```bash
   supabase link --project-ref <your-project-id>
   ```

3. Push migrations to production:
   ```bash
   supabase db push
   ```
