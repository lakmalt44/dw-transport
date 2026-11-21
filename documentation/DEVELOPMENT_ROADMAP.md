# DW Transport Management System — Development Roadmap

## 1. Roadmap Overview & Strategic Phasing

The development lifecycle for the DW Transport Management System is engineered into 9 sequential, milestone-driven phases. Each phase establishes a stable foundation before subsequent modules are integrated.

```mermaid
flowchart LR
    P1["Phase 1\nFoundation & Scaffolding"] --> P2["Phase 2\nShared Libraries"]
    P2 --> P3["Phase 3\nDatabase & Migrations"]
    P3 --> P4["Phase 4\nWeb Admin Portal"]
    P4 --> P5["Phase 5\nDriver Mobile App"]
    P5 --> P6["Phase 6\nAdmin Mobile App"]
    P6 --> P7["Phase 7\nFinancials & Payroll"]
    P7 --> P8["Phase 8\nLocalization & QA"]
    P8 --> P9["Phase 9\nAI Telephone Booking"]
```

---

## 2. Phase-by-Phase Execution Plan

### Phase 1: Project Foundation & Architecture (Current Phase)
- **Status**: Completed / Awaiting Approval.
- **Objectives**:
  - Establish monorepo structure with npm workspaces (`apps/*`, `packages/*`, `supabase/*`, `documentation/`).
  - Initialize Git repository and standard `.gitignore`.
  - Author comprehensive architectural specifications, database schema plans, and operational workflows tailored to Sri Lankan gully bowser logistics.
- **Deliverables**:
  - `README.md`
  - `package.json` (workspace configuration)
  - `documentation/PROJECT_OVERVIEW.md`
  - `documentation/SYSTEM_ARCHITECTURE.md`
  - `documentation/DATABASE_PLAN.md`
  - `documentation/DEVELOPMENT_ROADMAP.md`

---

### Phase 2: Shared Packages & Domain Foundations
- **Status**: Pending Approval of Phase 1.
- **Objectives**:
  - Configure `@dw/shared-types`: TypeScript interfaces for Users, Roles, Customers, Vehicles, Bookings, Jobs, Invoices, Payments, Fuel, and Settlements.
  - Configure `@dw/business-logic`: Price calculation algorithms (Base charge + per-km fee + capacity multiplier + municipal dump fee), crew trip commission formulas, date/time formatting for `Asia/Colombo`.
  - Configure `@dw/database`: Typed Supabase client singleton, data access abstractions, and query hooks.
- **Verification Criteria**:
  - Shared types compile without errors across all apps.
  - Business logic unit tests pass for Sri Lankan price calculation edge cases.

---

### Phase 3: Supabase Cloud Database & RLS Migrations
- **Status**: Scheduled.
- **Objectives**:
  - Create Supabase SQL migration files covering all 13 database entities.
  - Write SQL triggers for automated `updated_at` timestamps and unique serial codes (`BK-...`, `JOB-...`, `INV-...`).
  - Implement and test Row-Level Security (RLS) policies for `admin`, `manager`, `driver`, and `helper`.
  - Populate seed scripts with Sri Lankan geographical data (districts, councils), vehicle archetypes (5000L, 7000L, 10000L), and test users.
  - Provision Supabase Storage buckets (`job-photos`, `fuel-receipts`, `disposal-slips`, `vehicle-documents`).
- **Verification Criteria**:
  - Clean migration execution with zero schema warnings.
  - RLS policies validated using simulated role-based queries.

---

### Phase 4: Web Admin Portal (`apps/admin-web`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize Next.js 14+ with App Router, TypeScript, and Tailwind CSS.
  - Implement Supabase Auth integration with protected layout routes.
  - Develop Modules:
    1. **Dashboard**: High-level KPIs (active jobs, idle bowsers, revenue today in LKR).
    2. **Booking Management**: Multi-channel intake, triage, and quote generator.
    3. **Dispatch Board & Calendar**: Bowser scheduling, crew assignment (driver + helper).
    4. **Customer CRM**: Residential & corporate directory with GPS coordinates.
    5. **Fleet Manager**: Bowser status, pump specs, revenue license & insurance expiry tracking.
- **Verification Criteria**:
  - Full CRUD operations operational on desktop and tablet viewport sizes.

---

### Phase 5: Driver Mobile App (`apps/driver-mobile`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize React Native app with Expo (Android-first).
  - Implement high-contrast, driver-friendly UI with bilingual toggle (Sinhala / English).
  - Develop Modules:
    1. **My Trips**: Assigned job schedule with customer contacts and address.
    2. **Google Maps Navigation**: One-tap turn-by-turn routing to customer site and dumping plant.
    3. **Trip Stage Execution**: Milestone logger (`En Route` -> `Arrived` -> `Suction Done` -> `Disposed`).
    4. **Proof Capture**: Camera integration for suction levels, disposal tickets, and fuel receipts.
    5. **Cash Collection**: Recording on-site cash receipts.
    6. **Offline Queue**: Safe local caching during cellular dead zones.
- **Verification Criteria**:
  - Tested on Android device or emulator with GPS simulation.

---

### Phase 6: Admin Mobile App (`apps/admin-mobile`)
- **Status**: Scheduled.
- **Objectives**:
  - Initialize React Native app with Expo for management on the go.
  - Executive KPI summary and live map view of bowsers.
  - Quick booking review & instant approval for urgent septic overflows.
  - Push notifications for job completions, cash collection receipts, and vehicle alerts.
- **Verification Criteria**:
  - Realtime synchronization with Web Admin portal.

---

### Phase 7: Financials, Fuel Tracking & Crew Payroll
- **Status**: Scheduled.
- **Objectives**:
  - Invoicing module: Automated PDF invoice generation in LKR with corporate tax breakdowns.
  - Payment reconciliation: Cash handover verification between drivers and managers.
  - Fuel audit module: Odometer vs diesel consumption analytics to spot fuel anomalies.
  - Crew Settlements: Automated calculation of driver and helper trip allowances linked to completed loads.
- **Verification Criteria**:
  - Accurate financial reconciliation ledger matching physical bank deposits and cash vouchers.

---

### Phase 8: Bilingual Localization & Sri Lanka Field Testing
- **Status**: Scheduled.
- **Objectives**:
  - Comprehensive Sinhala (සිංහල) and English (en-LK) translation across all web and mobile screens.
  - Integration with Sri Lankan SMS gateway (Notify.lk / Dialog / Mobitel) for customer SMS notifications.
  - End-to-end user acceptance testing (UAT) with real operational scenarios.
- **Verification Criteria**:
  - Drivers successfully complete a trip using 100% Sinhala interface.

---

### Phase 9: AI Telephone Booking Integration
- **Status**: Future Roadmap.
- **Objectives**:
  - Configure SIP / telephony webhook integration (Twilio / Asterisk).
  - Implement Speech-to-Text pipeline tuned for Sri Lankan Sinhala and English accents.
  - Connect LLM agent to extract customer name, telephone, site address, and tank size.
  - Automatically draft a new record in `bookings` table with audio recording and transcript attached.
  - Web admin alert notifying manager of incoming AI booking for single-click confirmation.
- **Verification Criteria**:
  - Simulated phone calls result in accurate draft bookings in under 15 seconds.

---

## 3. Milestones & Checkpoint Matrix

| Milestone | Deliverables | Target Gate |
|---|---|---|
| **M1: Foundation** | Monorepo structure, Git repo, complete documentation | Task 1 (Current) |
| **M2: Data & Core Packages** | Shared types, business calculations, Supabase schema & migrations | Task 2 |
| **M3: Admin Web Portal** | Next.js portal, booking dispatch, fleet management | Task 3 |
| **M4: Driver Mobile App** | React Native Expo app, GPS tracking, stage logging, camera proof | Task 4 |
| **M5: Admin Mobile App** | Executive mobile dashboard, live dispatch map, push alerts | Task 5 |
| **M6: Finance & Crew Payroll** | LKR Invoicing, fuel audits, trip allowances, cash verification | Task 6 |
| **M7: Localization & UAT** | Sinhala & English complete UI, SMS gateway, field trial | Task 7 |
| **M8: AI Voice Telephony** | Inbound voice agent, automated draft booking generation | Task 8 |
