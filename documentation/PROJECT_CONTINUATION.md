# DW Transport — Project Continuation Guide

> [!IMPORTANT]
> **Security First:** Never commit `.env`, `.env.local`, `sb_secret_...` keys, service-role keys, user passwords, or access tokens to GitHub. Always create a **PRIVATE** GitHub repository for this codebase.

---

## 1. Project Overview & Architecture

- **Project Name:** Gully Bowser & Wastewater Management System — **DW Transport Pilot (Ja-Ela Depot)**
- **Architecture:** Single unified Operations REST API & Storage Service ([operations-service.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/database/src/operations-service.js)) serving three connected frontends with dual storage adapters:
  - **Standalone Demo Mode (`DW_STORAGE_MODE=memory`):** Seeded in-memory persistence via `MemoryStorageAdapter`.
  - **Persistent Cloud Mode (`DW_STORAGE_MODE=supabase`):** PostgreSQL + Supabase Auth + RLS via `SupabaseStorageAdapter` and `@supabase/supabase-js`.
- **Apps:**
  - `apps/admin-web` (Port `3000`): Operations Portal + unified `/api/*` HTTP server (`apps/admin-web/server.js`).
  - `apps/driver-mobile` (Port `3001`): Mobile-first Driver Android Web Preview (`apps/driver-mobile/public/index.html`) + legacy React Native `App.js` template.
  - `apps/admin-mobile` (Port `3002`): Mobile Admin Android Web Preview (`apps/admin-mobile/public/index.html`) + legacy React Native `App.js` template.

---

## 2. Folder Structure

```text
dw transport/
├── apps/
│   ├── admin-web/           # Admin Web UI (public/) & Operations API Server (server.js)
│   ├── driver-mobile/       # Driver Mobile Browser Preview (public/index.html, server.js) & RN template (App.js)
│   └── admin-mobile/        # Admin Mobile Browser Preview (public/index.html, server.js) & RN template (App.js)
├── packages/
│   ├── database/            # Supabase client, env loader, repositories, Memory/Supabase adapters, ledger helpers
│   ├── business-logic/      # Document engine, employee lifecycle validator, scripts & 8 test suites
│   └── shared-types/        # Shared TypeScript definitions
├── supabase/
│   ├── migrations/          # 22 applied baseline migrations + unapplied Migration 023 (do not modify/apply blindly)
│   ├── seed/                # SQL seed helpers
│   └── tests/               # SQL verification scripts
├── documentation/           # Project continuation, Supabase setup, audits, and architecture docs
├── .env.example             # Placeholder-only env template (safe to commit)
├── .gitignore               # Ignores node_modules/, .env, .env.*, *.env
├── package.json             # npm workspaces manifest
└── README.md
```

---

## 3. Development Environment & Requirements

- **OS Tested:** Windows (PowerShell 5.1+ — use `npm.cmd` when PowerShell execution policy blocks `npm.ps1`).
- **Node.js & npm:** Node.js v20+ recommended (verified on Node `v26.x` / `npm.cmd`).
- **Key Workspace Dependency:** `@supabase/supabase-js` (`^2.50.0` in `packages/database/package.json`).

---

## 4. GitHub Repository Setup (Current Desktop)

Verified Git status before leaving desktop:
- Active branch: `master`
- Remote configured: **None** (`git remote -v` returned empty; GitHub CLI `gh` is not installed).
- Git safety verified: `.gitignore` excludes `.env`, `.env.local`, `.env.*.local`, and `*.env`. Zero secret keys detected across tracked or non-ignored untracked files.

To push safely to a **PRIVATE** GitHub repository:

1. Create a new **PRIVATE** repository on GitHub (e.g., `dw-transport-gully-bowser`), empty (do **not** initialize with README or license).
2. In PowerShell inside `c:\Users\PC Headquarters\Desktop\dw transport`, stage and commit your work (verify `.env` does NOT appear in `git status`):
   ```powershell
   git status --short
   git add -A
   git status --short
   git commit -m "feat(pilot): complete driver mobile workflows, gov plant balance rules, and continuity docs"
   ```
3. Connect the private remote and push (keep existing history intact):
   ```powershell
   git remote add origin https://github.com/<YOUR_GITHUB_USER>/<YOUR_PRIVATE_REPO>.git
   git push -u origin master
   ```

---

## 5. Clone & Continue Setup on Your Next Laptop (Windows PowerShell)

1. **Install Git for Windows:**
   ```powershell
   winget install --id Git.Git -e --source winget
   ```
   *(Or install from `https://git-scm.com/download/win`.)*
2. **Install Node.js LTS:**
   ```powershell
   winget install --id OpenJS.NodeJS.LTS -e --source winget
   ```
3. **Clone your PRIVATE repository:**
   ```powershell
   git clone https://github.com/<YOUR_GITHUB_USER>/<YOUR_PRIVATE_REPO>.git
   cd <YOUR_PRIVATE_REPO>
   ```
4. **Open in Antigravity:**
   - Open Antigravity and choose **Open Folder**, selecting the cloned repository folder.
5. **Install workspace dependencies:**
   ```powershell
   npm.cmd install
   npm.cmd install --workspace=packages/database
   ```
6. **Configure local `.env` (never commit secrets):**
   ```powershell
   Copy-Item .env.example .env
   ```
   Open `.env` locally and set values from your Supabase Dashboard (`dw-transport-dev-test`):
   ```dotenv
   DW_STORAGE_MODE=supabase
   DW_TENANT_ID=
   SUPABASE_URL=https://<your-project-ref>.supabase.co
   SUPABASE_ANON_KEY=sb_publishable_<your-publishable-key>
   SUPABASE_SERVICE_ROLE_KEY=
   ```
   *(Use `DW_STORAGE_MODE=memory` to run offline Demo Mode without Supabase credentials.)*
7. **Start all 3 Pilot applications (3 PowerShell terminals):**
   - Terminal 1 (Admin Web & API, Port `3000`):
     ```powershell
     # Demo mode:
     $env:DW_STORAGE_MODE="memory"; node apps/admin-web/server.js
     # OR Supabase mode (uses .env):
     # node apps/admin-web/server.js
     ```
   - Terminal 2 (Driver Mobile Preview, Port `3001`):
     ```powershell
     node apps/driver-mobile/server.js
     ```
   - Terminal 3 (Admin Mobile Preview, Port `3002`):
     ```powershell
     node apps/admin-mobile/server.js
     ```
8. **Verify local test suite before resuming feature work:**
   ```powershell
   node packages/business-logic/test/run-all-tests.js
   ```

---

## 6. Current Feature Status, Limitations & Next Tasks

### Completed Features (Pilot MVP + Redesigned Driver App)
- **Admin Web (`http://localhost:3000`):** Supabase login/session + Demo mode, KPI dashboard, Customer CRM (full phone visibility), Job dispatch + **Admin-set Job Price (LKR)** + Driver/Vehicle reassignment, status & evidence dossier, Commercial invoicing (honoring Admin-set Job Price), Payment tracking & Pending payment overview, Cash handover verification, Fuel logs, and Driver Ops & Ledgers view (**Vehicle × Government Plant Load Allocations**, Unloadings & Load-Based Gov Balances, **Vehicle Repairing & Service Requests**, Driver Company Cash Held vs Salary Transactions, Emergency & Cannot-Do reports).
- **Driver Mobile Preview (`http://localhost:3001`):** Completely redesigned modern mobile UI with **Soft Green + White** default theme and **7 persisted themes** (`Soft Green – Default`, `Light Green`, `Light Blue`, `Warm Beige`, `Cool Grey`, `Dark Green`, `Dark Mode`):
  - **Auth & Security:** Login (`Employee ID / Email`, password, show/hide toggle, Remember ID), Forgot Password (real Supabase Auth email recovery; explicit honest error in Demo Mode — zero fake OTPs), Change Password, Logout confirmation.
  - **Privacy:** Server-enforced Customer Telephone Masking (`X-App-Client: driver-mobile` & driver role -> `077 *** **56` + email stripped, zero reveal toggle).
  - **Operations & Workflow:** Home Dashboard, Emergency Message modal (severity + category + camera/file upload), Driver Profile & **Active Vehicle Switcher** (isolated from past jobs), Jobs tab (`Assigned / In Progress / Completed`), Job Details (Google Maps link, read-only Admin-set Job Price, `Accept Job`, `Can Do`, `Cannot Do`), Sequential Trip Stepper & Bowser Load pills (`Full / 3/4 / 1/2 / 1/4` without invented liters), **On-Site Payment (`Yes / No` rule)** + separate **Additional / Previous Pending Receipt**, **Load-Based Vehicle-Specific Government Plant Balance** (shown ONLY when Government Disposal Plant is selected; hidden for Tank/Private/Other), **Fuel Yes/No** (`Litres`, `Total LKR`, `Odometer`, camera photos; no station/cost-per-liter field), **Company Cash Held & Handover**, **Detailed Driver Salary Breakdown & History** (`Today / Week / Month / Custom Date Range` + Daily groups + Job detail modal), **Repairing**, **Service**, **Job/Unloading/Salary Histories**, **Notifications**, **Settings**, **Help & About**.
- **Admin Mobile Preview (`http://localhost:3002`):** Overview KPIs + Urgent Alerts, Jobs (with Admin-set Job Price) + Reassign Driver/Vehicle, Drivers (Cash Held + Salary Summary), Unloadings, Pending/Recent Payments, and Handover Verification.

### Unfinished Features, Schema Gaps & Known Limitations
- **Native Android APK / Expo Runtime:** `apps/driver-mobile/App.js` and `apps/admin-mobile/App.js` are uncompiled React Native templates; current runnable mobile interfaces are browser previews served via Node (`:3001` / `:3002`).
- **Database Schema Gaps (Migrations 001–022 left untouched):**
  1. `public.disposal_site_credits` has no `vehicle_id` column and RLS (`Migration 018`) restricts `SELECT` to Admin/Accountant/Dispatcher; per-vehicle load allocations use Admin-configured runtime/audit state (`VEHICLE_PLANT_ALLOCATION_SET`) without inventing fake balances.
  2. `public.jobs` has no `job_price_lkr` column in SQL; Admin-set Job Price persists via `JOB_CREATED`/`JOB_ASSIGNED` audit metadata in Supabase Mode and direct property in Demo Mode.
  3. No `vehicle_repairs` or `vehicle_service_schedules` tables exist in Migrations `001–022`; Repairing & Service requests persist via `audit_logs` in Supabase Mode and in-memory collections in Demo Mode (`service_records` returns empty honestly rather than inventing synthetic service dates).
- **Migration 023:** Remains unapplied per project policy.

### Recommended Next Development Tasks
1. Approve & apply an additive migration adding `vehicle_id` / load allocation columns on `disposal_site_credits` (or a dedicated table), `job_price_lkr` on `jobs`, `vehicle_repairs`, and `vehicle_service_schedules`.
2. Verify live authenticated Admin + Driver Supabase sign-in and end-to-end DB writes against seeded users in `dw-transport-dev-test`.
3. Configure Expo / EAS build in `apps/driver-mobile` & `apps/admin-mobile` if native Android APKs are needed beyond the mobile web apps.
