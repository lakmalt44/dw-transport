# DW Transport Management System — Multi-Tenant SaaS Development Roadmap

## 1. Strategic Phasing Overview

The development lifecycle for the **DW Transport Multi-Tenant SaaS Platform** is structured into 10 sequential, milestone-gated phases. Each phase establishes a production-grade foundation before subsequent modules are integrated.

```mermaid
flowchart TD
    P1["Phase 1\nSaaS Architecture & 57-Table Schema Review"] --> P2["Phase 2\nShared Monorepo Packages"]
    P2 --> P3["Phase 3\nSupabase Cloud Database & Multi-Tenant RLS"]
    P3 --> P4["Phase 4\nSuper Admin Platform Portal"]
    P3 --> P5["Phase 5\nTenant Admin Web Portal"]
    P3 --> P6["Phase 6\nDriver Mobile App (Android First)"]
    P5 --> P7["Phase 7\nTenant Admin Mobile App"]
    P5 --> P8["Phase 8\nCustom Report Generator & PDF Engine"]
    P6 --> P9["Phase 9\nBilingual Localization & Field UAT"]
    P4 --> P10["Phase 10\nPayment Gateways & AI Telephone Booking"]
    P9 --> P10
```

---

## 2. Phase-by-Phase Execution Plan

### Phase 1: SaaS Architecture & Database Schema Review (Current Phase)
- **Status**: Completed / Awaiting Business Owner Approval.
- **Objectives**:
  - Author comprehensive architectural specifications and database schema for a commercial multi-company SaaS platform.
  - Finalize 57-table relational schema across 12 operational, financial, and governance modules.
  - Establish strict multi-tenant isolation model using Supabase PostgreSQL Row-Level Security (RLS) and server-side JWT claims.
  - Define Super Admin platform dashboard capabilities (23 features) and emergency support access protocol.
  - Define 14-step company registration and onboarding workflow.
  - Specify dynamic subscription plan catalog (Silver: LKR 5,000, Gold: LKR 8,500, Premium: LKR 10,500) and approved Grace Period + Read-Only policy.
  - Preserve all 43 DW Transport core operational tables (stock tanks, waste movements, turn-based salaries, blind cash intake).
  - Design Custom Final Financial Report Generator with manual transaction picker and zero "Selected" terminology.
- **Deliverables**:
  - `documentation/DATABASE_SCHEMA_REVIEW.md` (57 Tables, 2,740+ lines)
  - `documentation/PROJECT_OVERVIEW.md`
  - `documentation/SYSTEM_ARCHITECTURE.md`
  - `documentation/DEVELOPMENT_ROADMAP.md`

---

### Phase 2: Shared Monorepo Packages & Domain Foundations
- **Status**: Pending Approval of Phase 1.
- **Objectives**:
  - Configure `@dw/shared-types`: TypeScript interfaces, enums, DTOs, and Zod validation schemas for all 57 database tables.
  - Configure `@dw/business-logic`:
    - Pricing algorithms (residential/commercial dual rates, access lane fees, failed callout charges).
    - Turn-based driver payroll engine (Activity A: LKR 1,000, Activity B: LKR 500).
    - Sri Lankan Inland Revenue Act No. 24 of 2017 progressive tax slabs & capital allowance schedules.
    - **12 Anti-Double-Counting Calculation Rules Engine** for the Custom Financial Report Generator.
  - Configure `@dw/database`: Typed Supabase client singleton, repository abstractions, and RLS helper queries.
- **Verification Criteria**:
  - 100% TypeScript compilation across shared packages.
  - Unit test suite validating calculation engines and anti-double-counting invariants.

---

### Phase 3: Supabase Cloud Database, Multi-Tenant Migrations & RLS
- **Status**: Scheduled (Requires Business Owner Sign-Off).
- **Objectives**:
  - Author versioned SQL migrations establishing all 57 relational tables.
  - Implement and test PostgreSQL Row-Level Security (RLS) policies enforcing complete tenant isolation.
  - Implement driver financial blindness policies (invoices, debts, and reports invisible to driver role).
  - Implement emergency support access grant validation (`support_access_grants`).
  - Configure Supabase Storage buckets with tenant folder partitioning.
  - Populate seed data:
    - Sri Lankan administrative divisions (Provinces, Districts, Municipal Councils).
    - Default disposal destinations (Water Board Raddolugama & Ekala, Madampitiya, Udugampola, Ja-Ela).
    - Default subscription plans (Silver, Gold, Premium) and platform configs.
    - **Founding Pilot Tenant: DW Transport** with full bowser fleet, stock tanks, and staff accounts.
- **Verification Criteria**:
  - Zero migration errors on clean Supabase instance.
  - Automated RLS penetration tests confirming cross-tenant data access is 100% blocked.

---

### Phase 4: Super Admin Platform Portal (`apps/platform-admin`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize Next.js 14 App Router portal for the SaaS platform owner.
  - Implement tenant directory: view all registered companies, review BRN/TIN, approve registrations.
  - Implement subscription plan manager: configure monthly prices in LKR, vehicle limits, and user quotas.
  - Build platform MRR analytics dashboard and subscription invoice tracking.
  - Build manual subscription payment verification workflow (review bank deposit slips).
  - Build audited emergency support access generator (max 2-hour duration).
  - Build platform announcement broadcast tool.
- **Verification Criteria**:
  - Super Admin can successfully onboard a new company and modify subscription tiers without touching source code.

---

### Phase 5: Tenant Admin Web Portal (`apps/admin-web`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize Next.js 14 App Router portal for subscribing company owners and managers.
  - Implement live dispatch board with Google Maps integration and bowser telemetry.
  - Implement stock tank management: non-hardcoded editable capacities, dip-tape adjustments.
  - Implement billing & invoicing: issue customer invoices, record multi-job cash allocations.
  - Implement previous pending cash collection review & allocation engine.
  - Implement sole proprietorship tax portal: capital asset register, tax adjustments, accountant certification sign-off.
- **Verification Criteria**:
  - Desktop and tablet responsive UI operational across all core tenant business workflows.

---

### Phase 6: Driver Mobile App (`apps/driver-mobile`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize React Native Expo app (Android-first, rugged UI).
  - Implement bilingual toggle (Sinhala / English) with high-contrast touch controls.
  - Implement job lifecycle logger (`Dispatched` -> `Arrived` -> `Suction Completed` -> `Disposed`).
  - **Implement Blind Previous Pending Cash Collection Intake**: Driver enters amount received today without seeing customer balances or debt.
  - **Implement Fuel Logging**: Odometer entry with 4 required photo attachments.
  - **Implement Waste Movement Logging**: Bowser-to-site and bowser-to-yard tank sludge transfers.
  - Implement SQLite offline cache for rural network dead zones.
- **Verification Criteria**:
  - Drivers can complete end-to-end trip logging offline and auto-sync when reconnected.

---

### Phase 7: Tenant Admin Mobile App (`apps/admin-mobile`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize React Native Expo app for business owners on the go.
  - Implement executive KPI summary (daily turnover, active trips, bowser status).
  - Implement stock tank capacity editing and volume monitoring.
  - Implement review and allocation of driver blind cash collections.
  - Implement saved custom financial report preview and native WhatsApp PDF sharing.
- **Verification Criteria**:
  - Real-time synchronization between Admin Web and Admin Mobile apps.

---

### Phase 8: Custom Financial Report Generator & Full Itemized PDF Engine
- **Status**: Scheduled.
- **Objectives**:
  - Build manual transaction picker interface supporting multi-date non-contiguous selection.
  - Support independent selection of Income, Expenses, and Salaries with search and multi-filters.
  - Enforce zero occurrences of "Selected" in final outputs (*Total Income*, *Total Expenses*, *Total Salaries*, *Net Profit / Net Balance*).
  - Implement PDF rendering engine with repeated table headers, page numbering, and Unicode Sinhala/English font rendering.
  - Implement immutable JSON report snapshot storage in `custom_financial_reports.frozen_report_data`.
  - Implement CSV and Excel data export.
- **Verification Criteria**:
  - Itemized multi-page PDF generates cleanly without truncation or text clipping.

---

### Phase 9: Bilingual Localization, Field Testing & Sri Lankan UAT
- **Status**: Scheduled.
- **Objectives**:
  - Complete Sinhala (`si-LK`) and English (`en-LK`) localization across all screens.
  - Integrate Sri Lankan transactional SMS gateway (Notify.lk / Dialog / Mobitel).
  - Conduct field user acceptance testing with DW Transport drivers and operations staff.
  - Perform live field trials with the two DW Transport bowsers.
- **Verification Criteria**:
  - Drivers successfully operate the mobile app using 100% Sinhala interface.

---

### Phase 10: Commercial SaaS Scaling & Future Integrations
- **Status**: Future Roadmap.
- **Objectives**:
  - Integrate Sri Lankan online payment gateways (PayHere, WebXPay, Genie) for automated subscription renewal.
  - Integrate automated SMS and WhatsApp renewal reminders for tenant admins.
  - Implement AI Telephone Voice Booking agent for 24/7 inbound customer booking triage.
  - Onboard external gully bowser companies onto the commercial SaaS platform.

---

## 3. Milestones & Checkpoint Matrix

| Milestone | Key Deliverables | Scope / Gate |
|---|---|---|
| **M1: SaaS Architecture** | 57-table schema review, multi-tenant isolation, subscription plans, report generator | Phase 1 (Current) |
| **M2: Core Packages** | `@dw/shared-types`, `@dw/business-logic` (pricing, tax, 12 rules), `@dw/database` | Phase 2 |
| **M3: Database & RLS** | Supabase SQL migrations, RLS tenant isolation, DW Transport pilot seed data | Phase 3 |
| **M4: Super Admin Portal** | Next.js platform admin, tenant directory, plan catalog, MRR analytics | Phase 4 |
| **M5: Tenant Web Portal** | Next.js admin web, dispatch board, stock tanks, sole proprietorship tax portal | Phase 5 |
| **M6: Driver Mobile App** | React Native Expo app, blind cash intake, 4-photo fuel logs, offline cache | Phase 6 |
| **M7: Admin Mobile App** | React Native Expo app, stock controls, WhatsApp PDF report sharing | Phase 7 |
| **M8: Custom Report Engine** | Manual transaction picker, itemized multi-page PDF, frozen JSON snapshots | Phase 8 |
| **M9: Field Trials & UAT** | Bilingual Sinhala/English UI, SMS alerts, DW Transport live fleet trial | Phase 9 |
| **M10: Commercial Launch** | Online subscription billing, automated renewals, external tenant onboarding | Phase 10 |
