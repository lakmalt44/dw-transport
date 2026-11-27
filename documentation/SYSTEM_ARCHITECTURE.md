# Gully Bowser & Wastewater Management System — Multi-Tenant SaaS System Architecture

## 1. Architecture Overview

The **Gully Bowser & Wastewater Management System** is built on a commercial, cloud-native, multi-tenant Software-as-a-Service (SaaS) architecture utilizing an **npm workspaces monorepo**. It powers four specialized client applications backed by a single, unified **Supabase PostgreSQL 15+** cloud database engine with strict logical data isolation enforced via **PostgreSQL Row-Level Security (RLS)** across **97 relational database tables organized into 20 modules**.

```mermaid
flowchart TB
    subgraph ClientLayer["Client Layer (Applications)"]
        PlatformPortal["Platform Admin Portal\n(Next.js 14 + TypeScript)\nSuper Admin SaaS Governance"]
        TenantWeb["Tenant Admin Web Portal\n(Next.js 14 + TypeScript)\nDispatch, Financials, Payroll, EPF/ETF, VAT, Documents & Reports"]
        TenantApp["Tenant Admin Mobile App\n(React Native + Expo)\nExecutive Controls, Payroll Approvals, Document Studio & WhatsApp"]
        DriverApp["Driver Mobile App\n(React Native + Expo)\nAndroid First (Rugged, Blind Intake & Personal Finance)"]
    end

    subgraph MonorepoPackages["Shared Workspace Packages"]
        ST["@dw/shared-types\n(97 Table DTOs, Enums, Zod Schemas)"]
        BL["@dw/business-logic\n(Pricing, IRA No. 24 Tax, EPF/ETF, VAT, Document Engine, Lifecycle & Security, 12 Rules)"]
        DB["@dw/database\n(Supabase Client, Repositories, RLS Helpers)"]
    end

    subgraph Backend["Cloud Backend & Infrastructure (Supabase)"]
        Auth["Supabase Auth\n(JWT Tenant Claims, Granular RBAC, Global Sign-Out)"]
        Postgres[("Supabase PostgreSQL 15+\nShared Central Multi-Tenant Database\n(97 Relational Tables & RLS)")]
        Storage["Supabase Storage\n(Job Photos, Fuel 4-Angle Proofs, Invoices, Payslips, Documents)\nIsolated Buckets per Tenant"]
        Realtime["Supabase Realtime\n(Live Fleet Dispatch & Telemetry)"]
    end

    subgraph External["External Services & APIs"]
        GMaps["Google Maps Platform\n(Geocoding, Distance Matrix, Directions)"]
        SMS["Sri Lankan SMS Gateway\n(Dialog / Mobitel / Notify.lk)"]
        AIVoice["AI Voice Telephony\n(Future SIP / Twilio + Sinhala/English LLM)"]
    end

    PlatformPortal --> ST
    PlatformPortal --> DB
    TenantWeb --> ST
    TenantWeb --> BL
    TenantWeb --> DB
    TenantApp --> ST
    TenantApp --> BL
    TenantApp --> DB
    DriverApp --> ST
    DriverApp --> BL
    DriverApp --> DB

    DB --> Auth
    DB --> Postgres
    DB --> Storage
    DB --> Realtime

    TenantWeb --> GMaps
    DriverApp --> GMaps
    Backend --> SMS
    AIVoice --> Postgres
```

---

## 2. Monorepo Organization (npm Workspaces)

The codebase is organized into independent, version-controlled packages under a unified root workspace:

```text
gully-bowser-management-system/
├── apps/
│   ├── platform-admin/    # Super Admin SaaS Portal (Next.js 14 App Router, Tailwind CSS)
│   ├── admin-web/         # Tenant Admin, Manager & Accountant Web Portal (Next.js 14 App Router)
│   ├── admin-mobile/      # Tenant Admin Mobile App (React Native with Expo)
│   └── driver-mobile/     # Driver & Helper Mobile App (React Native with Expo, Android-first)
├── packages/
│   ├── shared-types/      # TypeScript interfaces, enums, DTOs for all 97 database tables
│   ├── business-logic/    # Pure math calculation engines:
│   │                      # - Dual residential/commercial pricing & failed callout fees
│   │                      # - Word-like dynamic table engine, quotation math, letterhead geometry, and Unicode (Sinhala)
│   │                      # - Employee lifecycle state machine, offboarding engine, and account security manager
│   │                      # - Enterprise multi-frequency payroll (Daily, Weekly, Monthly, Turns)
│   │                      # - Statutory EPF (8%/12%) and ETF (3% employer-only) calculation rules
│   │                      # - VAT calculation (18% inclusive/exclusive) and threshold monitoring
│   │                      # - Sri Lankan Inland Revenue Act No. 24 progressive tax slabs
│   │                      # - 12 Anti-Double-Counting Calculation Rules for Custom Reports
│   └── database/          # Supabase client singletons, query repositories, RLS helpers
├── supabase/
│   ├── migrations/        # Versioned SQL migrations (.sql)
│   └── seed/              # Pilot tenant (DW Transport) seed data and Sri Lankan reference lists
└── documentation/         # Comprehensive engineering blueprints and schema specifications
```

---

## 3. Client Application Specifications

### 3.1 Platform Admin Portal (`apps/platform-admin`)
- **Target User**: Super Admin (SaaS Platform Owner).
- **Tech Stack**: Next.js 14 App Router, TypeScript, Tailwind CSS, Recharts.
- **Core Responsibilities**:
  - Global tenant directory (view all subscribing companies, register new tenants, review BRN/TIN).
  - Subscription tier catalog (configure Silver, Gold, Premium monthly prices, user quotas, vehicle limits).
  - Platform MRR analytics and subscription revenue tracking in LKR.
  - Manual payment verification for subscription renewals (bank slip verification).
  - Audited emergency support access protocol (`support_access_grants`) with strict time bounds (max 2 hours).
  - Global system maintenance notices and announcements (`platform_announcements`).

### 3.2 Tenant Admin Web Portal (`apps/admin-web`)
- **Target Users**: Tenant Owner / Admin, Operations Manager, and Certified Accountant.
- **Tech Stack**: Next.js 14 App Router, TypeScript, Tailwind CSS, Shadcn UI, PDF Generation Engine.
- **Core Responsibilities**:
  - Live dispatch board with GPS vehicle tracking and job stage telemetry.
  - Stock tank volume controls with non-hardcoded editable capacities.
  - Granular RBAC and user permission management across 35 business modules.
  - **Employee Lifecycle, Offboarding & Security Studio**: Manage recruitment, resignation, AWOL, termination, suspension, and multi-period re-employment; run dedicated offboarding checklist with strict three-account balance verification and asset return; execute immediate account blocking and global session revocation.
  - Enterprise multi-frequency payroll runs, employee loans, and salary advance recoveries.
  - Statutory EPF (8%/12%) and ETF (3%) contribution registers and bank remittance logging.
  - VAT management: Tax invoice creation (exclusive/inclusive), input VAT classification, and threshold tracking (15M/60M).
  - **Custom Final Financial Report Generator**: Manual transaction picker across non-contiguous dates with zero "Selected" terminology.
  - **Sole Proprietorship Tax Engine**: Category-specific capital allowance schedules, add-back adjustments, and accountant certification portal.
  - **Word-Like Document & Letter Management Studio**: Full rich-text canvas with Sinhala/English Unicode, dynamic tables, letterhead clearance margins, 8 built-in document types, and 1-click duplicate-safe quotation to invoice conversion.

### 3.3 Tenant Admin Mobile App (`apps/admin-mobile`)
- **Target User**: Tenant Business Owner on the go.
- **Tech Stack**: React Native with Expo (iOS and Android).
- **Core Responsibilities**:
  - Executive KPI summary (daily gross revenue, active jobs, bowser status).
  - Real-time stock tank capacity adjustments and volume monitoring.
  - Review and allocate blind previous pending cash collections logged by drivers.
  - Review and approve employee loans, salary advances, and batch payroll runs.
  - **Emergency Account Security Actions**: One-tap "Block Account Now" with instant Supabase Auth global sign-out, session revocation, and mobile offboarding sign-off.
  - Document & Quotation review, formal approvals, client dispatch, and invoice conversion.
  - Saved custom financial report preview and native WhatsApp PDF sharing.

### 3.4 Driver Mobile App (`apps/driver-mobile`)
- **Target Users**: Bowser Drivers and Helpers (Rugged field environment).
- **Tech Stack**: React Native with Expo (Android first), SQLite for offline caching.
- **Core Responsibilities**:
  - Assigned job schedule with Google Maps turn-by-turn navigation.
  - Milestone logger (`Dispatched` -> `Arrived` -> `Suction Completed` -> `Disposed at Plant`).
  - **Server-Enforced Account Status Check & Offline Queue Replay Protection**: Automatic authentication and employment validity checks on launch and reconnect; rejected sync payloads on blocked/suspended status with remote client cache wipe directive.
  - **Blind Previous Pending Cash Collection Intake**: Driver logs amount received today without seeing customer debt or history.
  - **Fuel Tracking**: Diesel log capture with odometer and 4 pump verification photos.
  - **Waste Movement Logging**: Bowser-to-site, bowser-to-yard tank, and yard tank-to-garden sludge flows.
  - **"My Salary & Finance" Personal Dashboard**: Inspect personal earnings, payslips, loan balances, and advance recovery status.
  - **Driver Financial Blindness**: Absolute block on company-wide financial reports, customer balances, and corporate invoices.

---

## 4. Multi-Tenant Database Architecture & Row-Level Security

All client applications connect to a single **Supabase PostgreSQL 15+** database hosting **97 relational tables across 20 cohesive modules**.

```mermaid
flowchart TD
    subgraph JWTClaims["Authenticated Session JWT"]
        TID["tenant_id (UUID)"]
        ROL["user_role (tenant_owner, admin, manager, accountant, driver, helper)"]
        SAD["is_super_admin (BOOLEAN)"]
    end

    JWTClaims --> PostgresEngine["PostgreSQL 15+ Engine (Supabase)"]

    subgraph RLSPolicies["Row-Level Security (RLS) Engine"]
        P1["tenant_isolation_policy:\nWHERE tenant_id = auth.current_tenant_id()"]
        P2["rbac_permission_check:\nauth.has_permission(module, action)"]
        P3["employee_self_record_policy:\nWHERE employee_id = auth.current_employee_id()"]
        P4["driver_blindness_policy:\nWHERE user_role != 'driver' FOR invoices, company P&L"]
        P5["super_admin_emergency_policy:\nWHERE is_super_admin = TRUE AND has_active_support_grant()"]
    end

    PostgresEngine --> RLSPolicies
    RLSPolicies --> DataAccess["Authorized Row Access Only"]
```

### 4.1 Tenant Isolation Strategy
1. **Mandatory Foreign Key**: Every tenant-owned table carries `tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT`.
2. **Server-Side Identity**: The `tenant_id` is derived strictly from trusted JWT claims via `auth.current_tenant_id()`—never from client-supplied URL parameters or query payloads.
3. **Emergency Support Protocol**: Super Admins cannot casually browse tenant business records. Exceptional support access requires a formal record in `support_access_grants` with an explicit reason, tenant admin authorization, and an automatic expiration (maximum 2 hours).

### 4.2 Two Strictly Separated Financial Universes
- **SaaS Platform Ledger**: Tables `subscription_invoices` and `subscription_payments` record SaaS platform revenue (e.g. LKR 8,500/mo) and are accessible only to the Super Admin.
- **Tenant Business Ledger**: Tables `invoices`, `payments`, `expenses`, `payroll_runs`, `employee_loans`, `epf_contribution_records`, and `vat_return_summaries` record the company's revenue and costs. They are completely invisible to other tenants and SaaS platform accounting.

### 4.3 Mandatory Three-Account Separation Engine
- **Account A: Company Payable / Cash Handover**: Money collected from customers on behalf of the company.
- **Account B: Employee Loans**: Long-term loans amortized over agreed repayment schedules.
- **Account C: Salary Advances**: Short-term wage advances recovered via payroll deductions.
- **Invariant**: Automatic cross-offsetting between these three accounts is **strictly prohibited**.

### 4.4 Approved Subscription Expiry Policy
When a company's subscription payment is overdue:
1. An automated grace period (default 7 days) begins.
2. If the grace period expires without verified payment, the database activates **`READ_ONLY` mode**.
3. All `INSERT`, `UPDATE`, and `DELETE` queries on tenant tables are rejected by RLS, while `SELECT` queries remain active so the company can review, search, and export historical records.
4. Tenant records are **never deleted upon expiry** and are preserved for at least **365 days**.

### 4.5 Account Security & Multi-Device Session Revocation Architecture
When an employee resigns, goes AWOL, is suspended, or terminated:
1. **Decoupled Identity Invariant**: An employee master record (`employees`) is strictly separated from login credentials (`profiles` / `auth.users`). Blocking, suspending, or deleting a login account **never cascades or deletes historical operational or financial records** (`jobs`, `fuel_logs`, `cash_handovers`, `payroll_items`). The foreign key `employees.user_id` is nulled (`ON DELETE SET NULL`), preserving all business data.
2. **Immediate Global Sign-Out**: When Admin triggers "Block Account Now", the server invokes Supabase Auth Admin `admin.auth.admin.signOut(userId, 'global')`. This immediately revokes all active refresh tokens across all physical phones, tablets, and desktop browsers without requiring physical access to the device.
3. **Session Invalidation Check**: Access tokens (JWTs) have a short TTL (15-60 min). On every client app launch, network reconnect, and sensitive API request, the client revalidates account status (`account_status = 'active'` and `employment_status = 'active'`). If suspended or blocked, the server immediately returns HTTP 403 Forbidden with `{ error: 'ACCOUNT_DEACTIVATED', purge_cache: true }`.
4. **Offline Sync Queue Replay Protection**: If a deactivated employee attempts to replay locally queued offline sync events (e.g. offline job updates, fuel receipts) after reconnecting, the backend gateway validates the user's active status *before* inserting or processing any queue records. The entire batch is rejected with an immutable security audit entry in `employee_account_security_events`.
5. **Client Local Storage Purge Directive**: When the client app receives an `ACCOUNT_DEACTIVATED` response, it automatically purges all locally cached tenant data in SQLite and removes all stored auth tokens and biometric credentials from device secure storage (Expo SecureStore / React Native EncryptedStorage). The app displays a clear non-dismissible lockout modal: *"Your company account has been deactivated. Please contact your administrator."*
6. **Honest Personal Device Security Caveat**: Remote session revocation guarantees immediate termination of cloud sync, API access, and automatic wiping of the app's local SQLite database upon reconnection. However, standard mobile operating system sandboxing (iOS/Android) means remote commands cannot access or erase pre-existing personal photo galleries (e.g. screenshots of customer phone numbers or fuel meter photos taken with the native camera app outside the app sandbox).

---

## 5. Storage & File Isolation Architecture

Supabase Storage is partitioned into structured directories enforcing tenant boundaries:
- `tenants/{tenant_id}/jobs/{job_id}/`: Pre-suction and post-suction site proof photos.
- `tenants/{tenant_id}/fuel/{vehicle_id}/`: Pump meter, odometer, and refuel bay photos (up to 4 per refuel).
- `tenants/{tenant_id}/expenses/{expense_id}/`: Scanned supplier invoices and workshop receipts.
- `tenants/{tenant_id}/payslips/{payroll_run_id}/`: Digital PDF payslips for employees.
- `tenants/{tenant_id}/statutory/{period}/`: Scanned bank deposit slips for EPF and ETF remittances.
- `tenants/{tenant_id}/tax/{tax_year}/`: Capital asset purchase vouchers and accountant audit sign-offs.
- `tenants/{tenant_id}/documents/{document_id}/`: Scanned signed acceptance slips, site permits, and frozen immutable PDF versions.
- `tenants/{tenant_id}/reports/{report_id}/`: Generated and frozen custom financial report PDFs.
- `platform/invoices/{invoice_id}/`: SaaS subscription invoices issued to tenants.

Cross-tenant storage access is permanently blocked via Supabase Storage RLS policies checking `auth.current_tenant_id()`.

---

## 6. Scalability, High Availability & Disaster Recovery

1. **Connection Pooling**: Managed via Supabase PgBouncer / Supavisor, supporting up to 1,000+ concurrent connections across web and mobile clients.
2. **Composite Tenant Indexing**: All high-volume tables feature composite indexes `(tenant_id, created_at DESC)` and `(tenant_id, is_active)` ensuring fast query execution as data grows.
3. **Backup & Disaster Recovery**:
   - **Continuous Point-in-Time Recovery (PITR)**: Second-by-second WAL archiving allowing database state rollback up to 30 days.
   - **Daily Encrypted Backups**: Automated nightly logical `pg_dump` exports stored in geographically segregated cloud storage.
   - **Target SLA**: Recovery Point Objective (RPO) < 5 minutes; Recovery Time Objective (RTO) < 1 hour.
