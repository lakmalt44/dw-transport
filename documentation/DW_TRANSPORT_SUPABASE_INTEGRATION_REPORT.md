# DW Transport Pilot MVP — Supabase Persistent Database Integration Report

**Product Brand:** Gully Bowser & Wastewater Management System  
**Pilot Customer:** DW Transport Services (Pvt) Ltd (Ja-Ela, Sri Lanka)  
**Integration Date:** 2026-11-25  
**Git Baseline:** Branch `master` | HEAD `27fc75392a18cc31913bdd4d48a562917b070e6e`  
**Backup Location:** `C:\Users\PC Headquarters\.gemini\antigravity\brain\84bf801b-b994-4640-b2aa-8053b23f3f9b\scratch\repo_backup_20261125`  

---

## 1. Executive Summary & Honest Readiness Verdict

Supabase PostgreSQL persistence support has been engineered across the repository while **100% preserving the existing Demo mode (`DW_STORAGE_MODE=memory`)**.

A clean **Storage Adapter Architecture** (`MemoryStorageAdapter` and `SupabaseStorageAdapter`) now backs `DWOperationsService`, connected across Admin Web (`apps/admin-web`), Driver Mobile (`apps/driver-mobile`), and Admin Mobile (`apps/admin-mobile`) through authenticated server REST APIs.

> [!IMPORTANT]
> **Live Database Verification Notice:**
> - Outbound network access to `registry.npmjs.org` failed (`ECONNRESET`) when attempting `npm install @supabase/supabase-js`, so a zero-dependency standards-compliant **PostgREST + GoTrue HTTP Client** (`SupabaseRestClient`) was built alongside official SDK support (`@supabase/supabase-js` is used automatically when installed).
> - No `.env` file or live `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` credentials exist in this environment, and no production or remote database was accessed per safety rules.
> - Consequently, **live Supabase Cloud / local PostgreSQL runtime tests are marked `NOT RUN`**. Persistent CRUD, server-restart survival, cross-application sync, `401` auth enforcement, `403` cross-tenant blocking, and driver privilege checks were verified against a **local disk-backed PostgREST/GoTrue HTTP test server** and are graded honestly below.

### Feature Status Summary (Strict Verification Grading)

| Capability | Status | Verification Scope & Evidence |
| :--- | :---: | :--- |
| Demo Mode Preservation (`DW_STORAGE_MODE=memory`) | **PARTIAL** | Verified passing in Node.js (`operations-service.test.js` 9/9 PASS, `pilot-mvp-e2e.test.js` 10/10 PASS); excluded from live DB grading. |
| Missing/Invalid Config Fail-Closed (`503` / `ConfigurationError`) | **PARTIAL** | Verified via live `apps/admin-web/server.js` (`DW_STORAGE_MODE=supabase` without `.env` returns HTTP `503`) and `supabase-integration.test.js` A2/A3; no live Supabase project queried. |
| Customer CRUD Persistence (`public.customers`) | **NOT RUN** | Repository & adapter implemented and verified against local PostgREST HTTP test server (`B1`); **NOT RUN** against live Supabase. |
| Booking & Job CRUD + Assignment (`public.bookings`, `public.jobs`) | **NOT RUN** | Implemented and verified against local PostgREST HTTP test server (`B2`–`B4`); **NOT RUN** against live Supabase. |
| Job Stage & Audit History (`public.job_stages`, `public.audit_logs`) | **NOT RUN** | Implemented and verified against local PostgREST HTTP test server (`B3`, `B4`); **NOT RUN** against live Supabase. |
| Vehicles, Drivers, Disposal Sites, Tanks | **NOT RUN** | `FleetRepository` implemented against `vehicles`, `employees`, `disposal_sites`, `stock_tanks`; **NOT RUN** against live Supabase. |
| Invoices & Line Items (`public.invoices`, `public.invoice_items`) | **NOT RUN** | Implemented and verified against local PostgREST HTTP test server (`B5`); **NOT RUN** against live Supabase. |
| Payments & Allocations (`public.payments`, `public.payment_allocations`) | **NOT RUN** | Implemented and verified against local PostgREST HTTP test server (`B6`); **NOT RUN** against live Supabase. |
| Cash Handover Submit & Approval (`public.cash_handovers`) | **NOT RUN** | Implemented and verified against local PostgREST HTTP test server (`D3`, `D4`); **NOT RUN** against live Supabase. |
| Fuel Logs (`public.fuel_logs`) | **NOT RUN** | Implemented and verified against local PostgREST HTTP test server (`B7`); **NOT RUN** against live Supabase. |
| Survival Across Server Process Restart | **NOT RUN** | Verified across child `server.js` kill + fresh restart (`C1`, `C2`) against local disk-backed PostgREST test server; **NOT RUN** against live Supabase. |
| Cross-App Sync (Admin Web / Driver Mobile / Admin Mobile) | **NOT RUN** | Verified over HTTP across simulated Admin/Driver flows (`D1`–`D4`) against local PostgREST server; **NOT RUN** against live Supabase. |
| Security: No Service Role Key in Client/Mobile Bundles | **PARTIAL** | Verified via automated source scan across all browser/mobile files (`E4`) + browser guard throw (`E5`) + server auth checks (`E1`–`E3`); live Supabase RLS execution is **NOT RUN**. |
| Migration 023 Preserved Untouched | **PARTIAL** | Confirmed via `git diff --stat supabase/migrations/20261124000023_tenant_registration_and_invitations.sql` (0 changes) and static validation suite (`16 PASS, 0 FAIL, 4 BLOCKED`). |

*(Note: Per Section 12 instructions, `PASS` is reserved strictly for tests verified against actual live Supabase; since live Supabase credentials were unavailable, all Supabase-dependent features are strictly marked `NOT RUN` or `PARTIAL` with exact scope stated.)*

---

## 2. Files Inspected, Created, and Modified

### 2.1 Files Inspected
- `packages/database/src/client.ts`, `errors.ts`, `repositories.ts`, `security.ts`, `operations-service.ts`, `seed-data.ts`
- `packages/shared-types/src/*` (`platform.ts`, `auth.ts`, `customers.ts`, `fleet.ts`, `operations.ts`, `finance.ts`, `payroll.ts`, `employee-lifecycle.ts`, `reports.ts`)
- `apps/admin-web/server.js`, `apps/admin-web/public/index.html`, `apps/admin-web/public/app.js`
- `apps/driver-mobile/server.js`, `apps/driver-mobile/App.js`, `apps/driver-mobile/public/index.html`
- `apps/admin-mobile/server.js`, `apps/admin-mobile/App.js`, `apps/admin-mobile/public/index.html`
- `supabase/migrations/20261123000001..20261123000022` & `supabase/seed/seed.sql` & `supabase/config.toml`
- `.env.example`, `.gitignore`, `package.json`

### 2.2 Files Created
- **Environment, Client & Adapters (`packages/database/src/`):**
  - `packages/database/src/env.js` — Zero-dependency `.env` loader (`loadEnvFiles`), config parser (`getDatabaseConfig`), validator (`validateSupabaseConfig`), and `ConfigurationError`.
  - `packages/database/src/supabase-http-client.js` — PostgREST (`/rest/v1/*`) & GoTrue Auth (`/auth/v1/*`) client (`SupabaseRestClient`, `SupabaseQueryBuilder`).
  - `packages/database/src/client.js` — Runtime factory (`createBrowserClient`, `createUserClient`, `createAdminClient`, `testSupabaseConnection`) preferring `@supabase/supabase-js` if installed, falling back to `SupabaseRestClient`.
  - `packages/database/src/adapters/memory-storage-adapter.js` — Encapsulated Demo mode storage adapter (`MemoryStorageAdapter`).
  - `packages/database/src/adapters/supabase-storage-adapter.js` — Persistent Supabase adapter (`SupabaseStorageAdapter`).
- **Modular Repositories (`packages/database/src/repositories/`):**
  - `packages/database/src/repositories/base-repository.js` — Tenant validation (`requireTenantId`), UUID guard (`isValidUuid`), PostgreSQL/RLS error translator (`handleSupabaseError`).
  - `packages/database/src/repositories/customers-repository.js` — `CustomersRepository` (`public.customers`)
  - `packages/database/src/repositories/bookings-repository.js` — `BookingsRepository` (`public.bookings`)
  - `packages/database/src/repositories/jobs-repository.js` — `JobsRepository` (`public.jobs`, `public.job_stages`, `public.audit_logs`)
  - `packages/database/src/repositories/fleet-repository.js` — `FleetRepository` (`public.vehicles`, `public.employees`, `public.disposal_sites`, `public.stock_tanks`)
  - `packages/database/src/repositories/invoices-repository.js` — `InvoicesRepository` (`public.invoices`, `public.invoice_items`)
  - `packages/database/src/repositories/payments-repository.js` — `PaymentsRepository` (`public.payments`, `public.payment_allocations`)
  - `packages/database/src/repositories/handovers-repository.js` — `CashHandoversRepository` (`public.cash_handovers`)
  - `packages/database/src/repositories/fuel-logs-repository.js` — `FuelLogsRepository` (`public.fuel_logs`)
  - `packages/database/src/repositories/index.js` — Repository exports
- **Automated Integration Tests:**
  - `packages/business-logic/test/supabase-integration.test.js`

### 2.3 Files Modified
- `.env.example` — Added `DW_STORAGE_MODE=memory`, `DW_TENANT_ID=`, `SUPABASE_URL=`, `SUPABASE_ANON_KEY=`, `SUPABASE_SERVICE_ROLE_KEY=`.
- `packages/database/src/client.ts` — Added `createUserClient` for JWT-scoped RLS enforcement.
- `packages/database/src/repositories.ts` — Re-exported persistent repository classes alongside existing `TenantRepository` and `EmployeeRepository`.
- `packages/database/src/operations-service.js` & `packages/database/src/operations-service.ts` — Replaced direct in-memory arrays with adapter delegation (`MemoryStorageAdapter` vs `SupabaseStorageAdapter`), preserving all existing method signatures.
- `apps/admin-web/server.js` — Integrated `.env` loading, `await` adapter routing, fail-closed `503` on missing Supabase config, Bearer JWT verification (`resolveUserContextFromToken`), `401`/`403` enforcement in `supabase` mode, cross-tenant `403` rejection, and new routes (`/api/auth/login`, `/api/auth/session`, `/api/bookings`, `/api/jobs/stages`, `/api/invoices/items`, `/api/payments/allocations`, `/api/audit-logs`).
- `apps/admin-web/public/index.html` & `apps/admin-web/public/app.js` — Added storage mode badge, operator Sign-In modal (in `supabase` mode only), `Authorization: Bearer` header handling, and explicit error alerts on failed writes.
- `apps/driver-mobile/public/index.html` & `apps/driver-mobile/App.js` — Replaced hardcoded driver IDs with dynamic `/api/drivers` loading, added Sign-In modal in `supabase` mode, attached Bearer headers, and prevented false success alerts when API writes fail.
- `apps/admin-mobile/public/index.html` & `apps/admin-mobile/App.js` — Added Sign-In modal in `supabase` mode, attached Bearer headers, and checked `res.ok` before alerting success.
- `packages/business-logic/test/run-all-tests.js` — Registered `supabase-integration.test.js` (8 suites total).

---

## 3. Database Tables & Schema Compatibility Analysis

### 3.1 Tables Targeted
1. `public.tenants` (tenant resolution)
2. `public.profiles` & `public.tenant_memberships` & `public.tenant_roles` (authentication, active account check, role/tenant resolution)
3. `public.customers`
4. `public.bookings`
5. `public.jobs`
6. `public.job_stages` & `public.audit_logs`
7. `public.vehicles`, `public.employees`, `public.disposal_sites`, `public.stock_tanks`
8. `public.invoices` & `public.invoice_items`
9. `public.payments` & `public.payment_allocations`
10. `public.cash_handovers`
11. `public.fuel_logs`

### 3.2 Important Schema & Seed Compatibility Findings (Migrations 001–022)
No DDL migrations were modified or needed, because all 12 required operational tables exist in Migrations 001–022. However, 5 strict PostgreSQL constraints were identified and handled:

1. **Invalid Non-Hex UUIDs in `supabase/seed/seed.sql` (Compatibility Gap in Existing Seed):**
   - `supabase/seed/seed.sql` uses strings such as `'t0000000-...'`, `'v0000000-...'`, `'s0000000-...'`, `'k0000000-...'`, `'r0000000-...'`. Because `'t'`, `'v'`, `'s'`, `'k'`, `'r'` are not hexadecimal characters (`0-9a-f`), PostgreSQL `UUID` columns reject them if executed verbatim.
   - `SupabaseStorageAdapter` avoids these invalid strings entirely and resolves valid tenant/entity UUIDs dynamically via database queries.
2. **Generated Columns Must Be Omitted on Write:**
   - `public.jobs.total_km_run`, `public.invoices.outstanding_balance_lkr`, and `public.payments.unallocated_amount_lkr` are PostgreSQL `GENERATED ALWAYS AS (...) STORED` columns. Repositories strictly omit these columns from `INSERT` and `UPDATE` payloads.
3. **Required Address on `public.customers`:**
   - `billing_address` is `TEXT NOT NULL`. Because the Admin Web form submits only `serviceAddress`, `CustomersRepository.create` defaults `billing_address = input.billingAddress || input.serviceAddress`.
4. **Driver Financial Blindness & `trg_jobs_driver_update_check` (SEC-004):**
   - Under Migration 022, drivers (`role = 'driver'`) are blocked by trigger from updating `jobs.driver_salary_turn_credited` or `customer_turn_salary_rate_lkr`, and blocked by RLS from reading/updating `invoices` or `customers` balances.
   - `SupabaseStorageAdapter` omits `driverSalaryTurnCredited` when `context.role` is `'driver'`/`'helper'`, and skips admin-only invoice allocation when a driver records an on-site collection (recording the receipt cleanly in `public.payments` for office allocation).
5. **`payment_allocations.allocated_by` Foreign Key (`NOT NULL`):**
   - Migration 009 enforces `allocated_by UUID NOT NULL REFERENCES public.profiles(id)`. Allocations are inserted only when an authenticated `profiles.id` (`context.userId`) is available.
6. **Branch Isolation (`dispatcher` vs `tenant_owner`/`admin`):**
   - Migration 021/022 fails closed (`private.can_access_branch`) for `branch_admin` or `dispatcher` if `tenant_memberships.branch_id` is `NULL`, whereas `tenant_owner`, `tenant_admin`, and `admin` bypass branch filtering via `private.is_tenant_admin()`.

---

## 4. Storage Architecture & Security Model

```text
Admin Web (:3000) / Driver Mobile (:3001 / Expo) / Admin Mobile (:3002 / Expo)
        │
        │  HTTP + Authorization: Bearer <Supabase User JWT>
        ▼
apps/admin-web/server.js
        │
        ├─ DW_STORAGE_MODE=memory   ──▶ MemoryStorageAdapter (Demo seed, zero auth)
        │
        └─ DW_STORAGE_MODE=supabase ──▶ Verify JWT via SUPABASE_ANON_KEY
                                        Verify active profile + tenant membership
                                        Create per-request UserClient(URL, ANON_KEY, JWT)
                                        ▼
                                  SupabaseStorageAdapter
                                        ▼
                                  Repositories (Customers, Jobs, Invoices, Payments, etc.)
                                        ▼
                                  Supabase PostgREST (/rest/v1/*) + PostgreSQL RLS
```

### Environment Variables (`.env.example`)
Copy `.env.example` to `.env` (already excluded by `.gitignore`):
```env
DW_STORAGE_MODE=supabase
DW_TENANT_ID=

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-anon-public-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-server-only
```

---

## 5. Verification Execution Results

### 5.1 Executed Automated Tests & Checks
1. **Master 8-Suite Runner (`node packages/business-logic/test/run-all-tests.js`) — EXIT CODE 0:**
   - `document-engine.test.js`: 12/12 passed
   - `employee-lifecycle.test.js`: 17/17 passed
   - `database-and-security.test.js`: 15/15 passed
   - `pg-parser-test.js`: passed
   - `validate-migration-023.js`: 16 passed, 0 failed, 4 blocked (Stage 3 gate)
   - `operations-service.test.js`: 9/9 passed (Demo memory mode)
   - `pilot-mvp-e2e.test.js`: 10/10 passed (Demo 3-app HTTP E2E)
   - `supabase-integration.test.js`: executed with local disk-backed PostgREST test double (`A1–A3`, `A5–A6`, `B1–B7`, `C1–C2`, `D1–D4`, `E1–E5` passed; `A4` live Supabase check `[NOT RUN]`)
2. **Missing Configuration Rejection Test (`DW_STORAGE_MODE=supabase` without `.env`):**
   - `GET /api/health` returned `503 CONFIGURATION_ERROR`
   - `GET /api/customers` returned `503 CONFIGURATION_ERROR` (no silent fallback to memory)
3. **Node.js Syntax Check (`node --check`):**
   - All `.js` files across `packages/database/src`, `apps/admin-web`, `apps/driver-mobile`, and `apps/admin-mobile` passed.
4. **Git & Secret Hygiene Verification:**
   - `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql`: 0 modifications.
   - `.env` file present: `False`.
   - Zero `SERVICE_ROLE` references in `apps/*/public/*`, `apps/driver-mobile/App.js`, or `apps/admin-mobile/App.js`.

### 5.2 Tests NOT Executed (Blocked by Environment / Credentials)
- **Live Supabase Cloud / Local PostgreSQL Connection (`A4`):** `NOT RUN` (no `.env` / live Supabase URL/keys configured, and no local Supabase Docker instance listening on `54321`/`54322`).
- **Live PostgreSQL 17 RLS / Trigger Runtime Execution with Real Auth Users:** `NOT RUN` against an applied cloud/local Supabase DB during this session.
- **Official `@supabase/supabase-js` npm Package Installation:** Failed with `npm error code ECONNRESET` due to network/TLS disconnect from `registry.npmjs.org`. (Mitigated at runtime via built-in `SupabaseRestClient` while keeping `@supabase/supabase-js` compatibility.)

---

## 6. Remaining Limitations Before Real-World Deployment

1. **Provision Live Supabase Project & Configure `.env`:** Apply baseline migrations `001–022` cleanly in a target non-production/pilot project, fix invalid non-hex UUIDs when seeding DW Transport records (without inserting placeholder TIN/bank info), create Auth users in `auth.users` linked to `profiles` + `tenant_memberships` + `employees`, and run `supabase-integration.test.js` against the live project.
2. **Install Official `@supabase/supabase-js` When Online:** Run `npm install` in an environment with registry access so TypeScript compilation and official SDK types are available locally.
3. **Native Android App Packaging & Hardware Camera:** As noted in the previous verification report, `driver-mobile` and `admin-mobile` simulators currently run in browsers on ports `3001`/`3002`; Expo SDK dependencies and `expo-camera` must be built into Android APKs for field devices.
4. **Tax Calculation & Multi-Invoice Allocation:** Operations service still computes `taxLkr = 0` unless explicitly supplied and allocates payments to one invoice at a time.

---

## 7. Startup Commands (All Three Applications)

### Mode 1: Standalone Demo Mode (`DW_STORAGE_MODE=memory`)
```bash
# Terminal 1 — Admin Web & API Server (http://localhost:3000)
node apps/admin-web/server.js

# Terminal 2 — Driver Mobile Simulator (http://localhost:3001)
node apps/driver-mobile/server.js

# Terminal 3 — Admin Mobile Simulator (http://localhost:3002)
node apps/admin-mobile/server.js
```

### Mode 2: Persistent Supabase Mode (`DW_STORAGE_MODE=supabase`)
1. Copy `.env.example` to `.env` and populate `DW_STORAGE_MODE=supabase`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and optionally `DW_TENANT_ID` (and `SUPABASE_SERVICE_ROLE_KEY` for trusted server-only scripts).
2. Start all three servers using PowerShell:
```powershell
# Terminal 1 — Admin Web & Authenticated API Server (http://localhost:3000)
$env:DW_STORAGE_MODE="supabase"; node apps/admin-web/server.js

# Terminal 2 — Driver Mobile Simulator (http://localhost:3001)
node apps/driver-mobile/server.js

# Terminal 3 — Admin Mobile Simulator (http://localhost:3002)
node apps/admin-mobile/server.js
```
Or simply set `DW_STORAGE_MODE=supabase` inside `.env` and run `node apps/admin-web/server.js` directly.

### Run Verification Suite
```bash
node packages/business-logic/test/run-all-tests.js
```
