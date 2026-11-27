# Gully Bowser & Wastewater Management System — Multi-Tenant SaaS Development Roadmap

## 1. Strategic Phasing Overview

The development lifecycle for the **Gully Bowser & Wastewater Management System** is structured into 10 sequential, milestone-gated phases. Each phase establishes a production-grade foundation before subsequent modules are integrated.

```mermaid
flowchart TD
    P1["Phase 1\nSaaS Architecture & 97-Table Schema Review"] --> P2["Phase 2\nShared Monorepo Packages (97 Tables)"]
    P2 --> P3["Phase 3\nSupabase Cloud Database & Multi-Tenant RLS"]
    P3 --> P4["Phase 4\nSuper Admin Platform Portal"]
    P3 --> P5["Phase 5\nTenant Admin Web Portal (Dispatch & Invoicing)"]
    P3 --> P6["Phase 6\nDriver Mobile App (Android First & Rugged)"]
    P5 --> P7["Phase 7\nTenant Admin Mobile App & WhatsApp Sharing"]
    P5 --> P8["Phase 8\nPayroll, Loans, EPF/ETF, VAT & Custom Report Engine"]
    P6 --> P9["Phase 9\nBilingual Localization, Field Testing & UAT"]
    P4 --> P10["Phase 10\nPayment Gateways & AI Telephone Voice Booking"]
    P9 --> P10
```

---

## 2. Phase-by-Phase Execution Plan

### Phase 1: SaaS Architecture & Database Schema Review (Current Phase)
- **Status**: Completed / Awaiting Business Owner Approval.
- **Objectives**:
  - Author comprehensive architectural specifications and database schema for a commercial multi-company SaaS platform.
  - Finalize **97-table relational schema across 20 operational, financial, payroll, compliance, document management, and employee lifecycle modules**.
  - Establish strict multi-tenant isolation model using Supabase PostgreSQL Row-Level Security (RLS) and server-side JWT claims.
  - Define Super Admin platform dashboard capabilities (23 features) and emergency support access protocol.
  - Define 14-step company registration and onboarding workflow.
  - Specify dynamic subscription plan catalog (Silver: LKR 5,000, Gold: LKR 8,500, Premium: LKR 10,500) and approved Grace Period + Read-Only policy.
  - Preserve all 43 core operational tables (stock tanks, waste movements, turn-based salaries, blind cash intake).
  - Design Granular RBAC (35 modules, 15 action primitives) and strict company financial privacy rules.
  - Design Enterprise Multi-Frequency Payroll (daily, weekly, monthly, per-turn, commission) and three-account separation (Company Payable vs. Employee Loans vs. Salary Advances).
  - Design Statutory EPF (8%/12%) and ETF (3% employer-only) compliance modules.
  - Design Value Added Tax (VAT) accounting, tax invoice calculations (inclusive/exclusive), and rolling 15M/60M threshold monitoring.
  - Design Custom Final Financial Report Generator with manual transaction picker and zero "Selected" terminology.
  - Design Business Document & Letter Management Engine (Word-like editor, letterhead studio, 8 built-in document types, duplicate-safe quotation to invoice conversion).
  - Design Employee Lifecycle, Offboarding & Account Security Engine (decoupled identity, state machine, dedicated offboarding workflow, strict three-account settlement, immediate blocking, and session revocation).
- **Deliverables**:
  - `documentation/DATABASE_SCHEMA_REVIEW.md` (97 Tables, 4,500+ lines)
  - `documentation/PROJECT_OVERVIEW.md`
  - `documentation/SYSTEM_ARCHITECTURE.md`
  - `documentation/DEVELOPMENT_ROADMAP.md`

---

### Phase 2: Shared Monorepo Packages & Domain Foundations
- **Status**: Pending Approval of Phase 1.
- **Objectives**:
  - Configure `@dw/shared-types`: TypeScript interfaces, enums, DTOs, and Zod validation schemas for all 97 database tables.
  - Configure `@dw/business-logic`:
    - Pricing algorithms (residential/commercial dual rates, access lane fees, failed callout charges).
    - Enterprise payroll engine (daily, weekly, monthly, Activity A LKR 1,000, Activity B LKR 500, deduction priorities).
    - Statutory EPF (8%/12%) and ETF (3% employer-only) calculation rules and included/excluded earnings bases.
    - Value Added Tax (VAT) calculation formulas (18% inclusive/exclusive) and input tax eligibility filters.
    - Sri Lankan Inland Revenue Act No. 24 of 2017 progressive tax slabs & capital allowance schedules.
    - **12 Anti-Double-Counting Calculation Rules Engine** for the Custom Financial Report Generator.
    - **Business Document & Quotation Engine**: Word-like dynamic table operations, quotation financial math, A4 letterhead geometry clearance, and Sinhala/English Unicode sanitization.
    - **Employee Lifecycle, Offboarding & Account Security Engine**: Employment status state machine, safe delete prevention, strict three-account offboarding settlement, account suspension/blocking, global session revocation, and offline sync queue protection.
  - Configure `@dw/database`: Typed Supabase client singleton, repository abstractions, and RLS helper queries.
- **Verification Criteria**:
  - 100% TypeScript compilation across shared packages.
  - Unit test suite validating calculation engines, tax formulas, document engines, employee lifecycle/security invariants, and anti-double-counting invariants.

---

### Phase 3: Supabase Cloud Database, Multi-Tenant Migrations & RLS
- **Status**: Scheduled (Requires Business Owner Sign-Off).
- **Objectives**:
  - Author versioned SQL migrations establishing all 97 relational tables across 20 modules.
  - Implement and test PostgreSQL Row-Level Security (RLS) policies enforcing complete tenant isolation.
  - Implement granular RBAC authorization function `auth.has_permission(module, action)`.
  - Implement employee self-record isolation policies for `payroll_items`, `employee_loans`, and `salary_advances`.
  - Implement driver financial blindness policies (invoices, debts, company P&L, and bank ledgers invisible to driver role).
  - Implement emergency support access grant validation (`support_access_grants`).
  - Configure Supabase Storage buckets with tenant folder partitioning.
  - Populate seed data:
    - Sri Lankan administrative divisions (Provinces, Districts, Municipal Councils).
    - Default disposal destinations (Water Board Raddolugama & Ekala, Madampitiya, Udugampola, Ja-Ela).
    - Default subscription plans (Silver, Gold, Premium) and platform configs.
    - Master permission catalog (35 modules and 15 action primitives in `permission_definitions`).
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
  - Initialize Next.js 14 App Router portal for subscribing company owners, managers, and accountants.
  - Implement live dispatch board with Google Maps integration and bowser telemetry.
  - Implement stock tank management: non-hardcoded editable capacities, dip-tape adjustments.
  - Implement billing & invoicing: issue customer invoices, record multi-job cash allocations.
  - Implement previous pending cash collection review & allocation engine.
  - Implement Word-Like Document & Letter Management Studio (rich canvas, letterhead studio, 8 document types, 1-click duplicate-safe quotation to invoice conversion).
  - Implement Employee Lifecycle & Offboarding Management Studio (recruitment, AWOL tracking, termination, resignation, multi-period re-employment, strict three-account offboarding settlement, asset return verification, and immediate account blocking).
  - Implement user management and granular RBAC permission matrix across 35 modules.
- **Verification Criteria**:
  - Desktop and tablet responsive UI operational across all core tenant business workflows.

---

### Phase 6: Driver Mobile App (`apps/driver-mobile`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize React Native Expo app (Android-first, rugged UI).
  - Implement bilingual toggle (Sinhala / English) with high-contrast touch controls.
  - Implement job lifecycle logger (`Dispatched` -> `Arrived` -> `Suction Completed` -> `Disposed`).
  - **Implement Server-Enforced Account Verification & Offline Queue Replay Protection**: Automatic authentication check on launch/reconnect; reject offline sync payloads from suspended/blocked accounts with client cache wipe directive.
  - **Implement Blind Previous Pending Cash Collection Intake**: Driver enters amount received today without seeing customer balances or debt.
  - **Implement Fuel Logging**: Odometer entry with 4 required photo attachments.
  - **Implement Waste Movement Logging**: Bowser-to-site and bowser-to-yard tank sludge transfers.
  - **Implement "My Salary & Finance" Personal Dashboard**: View personal wage slips, loan balances, and advance recoveries.
  - Implement SQLite offline cache for rural network dead zones.
- **Verification Criteria**:
  - Drivers can complete end-to-end trip logging offline and auto-sync when reconnected; deactivated accounts are immediately locked out.

---

### Phase 7: Tenant Admin Mobile App (`apps/admin-mobile`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize React Native Expo app for business owners on the go.
  - Implement executive KPI summary (daily turnover, active trips, bowser status).
  - Implement stock tank capacity editing and volume monitoring.
  - Implement review and allocation of driver blind cash collections.
  - Implement review and one-tap approval of employee loans, salary advances, and payroll runs.
  - **Implement Emergency Account Security Actions**: One-tap "Block Account Now" with instant Supabase Auth global sign-out and mobile offboarding authorization.
  - Implement document and quotation review, formal approvals, client dispatch, and invoice conversion.
  - Implement saved custom financial report preview and native WhatsApp PDF sharing.
- **Verification Criteria**:
  - Real-time synchronization between Admin Web and Admin Mobile apps.

---

### Phase 8: Payroll, Loans, EPF/ETF, VAT, Business Documents & Custom Report Engine
- **Status**: Scheduled.
- **Objectives**:
  - Build enterprise payroll engine: daily, weekly, monthly, and turn-based runs with automated deduction priorities.
  - Build staff loan management and salary advance recovery ledgers with strict three-account separation.
  - Build statutory EPF (8%/12%) and ETF (3% employer-only) monthly registers and bank remittance logging.
  - Build VAT management: tax invoice templates (inclusive/exclusive), input tax classification, and 15M/60M threshold monitoring.
  - Build Custom Final Financial Report Generator with manual transaction picker and zero "Selected" terminology.
  - Build Word-Like Document Editor canvas and A4 multi-page PDF export engine with letterhead clearance margins.
  - Implement multi-page PDF export with repeated headers, page numbers, and Unicode Sinhala/English font rendering.
  - Implement immutable JSON report and document snapshot storage.
- **Verification Criteria**:
  - Itemized multi-page PDF generates cleanly without truncation or text clipping; zero double-counting verified.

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
| **M1: SaaS Architecture** | 97-table schema review, multi-tenant isolation, subscriptions, RBAC, payroll, EPF/ETF, VAT, document engine & employee lifecycle | Phase 1 (Current) |
| **M2: Core Packages** | `@dw/shared-types` (97 tables), `@dw/business-logic` (pricing, tax, EPF/ETF, VAT, documents, lifecycle & security, 12 rules), `@dw/database` | Phase 2 |
| **M3: Database & RLS** | Supabase SQL migrations (97 tables), RLS tenant isolation, DW Transport pilot seed data | Phase 3 |
| **M4: Super Admin Portal** | Next.js platform admin, tenant directory, plan catalog, MRR analytics | Phase 4 |
| **M5: Tenant Web Portal** | Next.js admin web, dispatch board, stock tanks, document studio, employee lifecycle studio, RBAC, tax portal | Phase 5 |
| **M6: Driver Mobile App** | React Native Expo app, blind cash intake, 4-photo fuel logs, "My Salary & Finance", offline queue security, offline cache | Phase 6 |
| **M7: Admin Mobile App** | React Native Expo app, stock controls, loan/payroll approvals, emergency account blocking, document review, WhatsApp sharing | Phase 7 |
| **M8: Payroll & Compliance** | Multi-frequency payroll, loans/advances, EPF (8%/12%), ETF (3%), VAT (18%), custom reports, document engine | Phase 8 |
| **M9: Field Trials & UAT** | Bilingual Sinhala/English UI, SMS alerts, DW Transport live fleet trial | Phase 9 |
| **M10: Commercial Launch** | Online subscription billing, automated renewals, external tenant onboarding | Phase 10 |
