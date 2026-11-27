# PHASE 2 – TASK 01: COMPREHENSIVE ARCHITECTURE & DATABASE AUDIT
## Authentication, Signup & Tenant Registration Foundation
**Gully Bowser & Wastewater Management System**  
**Commercial Multi-Tenant SaaS Platform**

**Audit Date:** November 24, 2026  
**Auditor:** Senior Full-Stack Engineer, Supabase Architect & PostgreSQL Security Engineer  
**Stage:** STAGE 1 — REPOSITORY AND DATABASE AUDIT  
**Status:** COMPLETE — AWAITING STAGE 1 REVIEW BEFORE CODE MODIFICATION  
**Target Database Evaluated:** Supabase Cloud Project `dw-transport-dev-test` (`vvmnoeqldhtpogozyfnn`) — PostgreSQL 17.12  
**Current Baseline Git Commit:** `27fc75392a18cc31913bdd4d48a562917b070e6e`  

---

## 1. EXECUTIVE SUMMARY

This audit inspects the existing repository structure, package configurations, database schema, security policies, and authentication mechanisms across the Gully Bowser & Wastewater Management System monorepo. It establishes the technical baseline, identifies missing components and dependencies, evaluates security risks, and defines the step-by-step implementation plan for **Phase 2 Task 01: Authentication, Signup & Tenant Registration**.

### Key Audit Findings:
1. **Database Schema & Security Foundation (Gate 12 Verified):**
   - Exactly **22 migration files** (`001` to `022`) are applied live to the disposable development database (`vvmnoeqldhtpogozyfnn`).
   - **97 relational tables** exist in `public`, all with `rowsecurity = true` and `forcerowsecurity = true`.
   - **12 security helper functions** exist in the non-exposed `private` schema.
   - **18 active triggers** guard invariants (cross-tenant referential integrity, membership rules, job compensation immutability, subscription expiry read-only enforcement).
2. **Multi-Tenant Identity Architecture:**
   - Identity is decoupled: `auth.users` holds credentials, `public.profiles` holds human profile attributes, and `public.tenant_memberships` links users to tenants with specific `role_id`s.
   - **Crucial Security Gate:** `tenants_insert_policy` requires `private.is_super_admin()`. Public/client anonymous requests CANNOT insert rows into `public.tenants` or `public.tenant_memberships`. All tenant provisioning MUST occur through a trusted server-side process using `service_role`.
3. **Application Workspaces Status:**
   - `packages/shared-types`, `packages/database`, and `packages/business-logic` are structured and tested.
   - `apps/admin-web`, `apps/admin-mobile`, and `apps/driver-mobile` currently exist only as directory skeletons containing `.gitkeep`. They require framework scaffolding and authentication screen implementation.
4. **Missing Database Tables & Seed Data:**
   - `public.subscription_plans`: Table exists but contains **0 rows**. New tenants cannot be assigned a subscription plan without seeded tiers (Pilot/Starter, Silver, Gold, Premium).
   - `public.tenant_invitations`: **Does not exist** in migrations 001–022. Required to support secure tenant staff onboarding without public registration.
   - `public.branches`: **Does not exist** as a dedicated table in migrations 001–022 (`branch_id` is currently an optional UUID on `tenant_memberships` and operational tables).
5. **Sequential Migration Requirement:**
   - In accordance with Non-Negotiable Rule 7, migrations 001–022 remain immutable. All schema additions (invitations table, subscription seeds, and atomic provisioning procedure) will be introduced via **Migration 023** (`20261124000023_tenant_registration_and_invitations.sql`).

---

## 2. REPOSITORY & WORKSPACE INSPECTION

### 2.1 Workspace Structure (`package.json`)
The monorepo is configured with npm workspaces:
```json
{
  "name": "dw-transport-management-system",
  "private": true,
  "workspaces": [
    "apps/*",
    "packages/*"
  ]
}
```

### 2.2 Package State Analysis

| Workspace | Package Name | Current State | Missing Components for Task 01 |
| :--- | :--- | :--- | :--- |
| `packages/shared-types` | `@dw/shared-types` | Defines TypeScript types for auth, customers, documents, finance, fleet, operations, payroll, platform, reports. | Registration request/response DTOs, invitation interfaces, session state types. |
| `packages/database` | `@dw/database` | Contains `createBrowserClient`, `createMobileClient`, `createAdminClient`, custom error classes, basic repositories. | Server-side Tenant Provisioning Service, AuthService, InvitationService, Next.js cookie session client adapter. |
| `packages/business-logic` | `@dw/business-logic` | Contains quotation math, document state machine, employee lifecycle, offboarding, and account security manager. 113 tests pass. | Registration input validation, email normalization, password strength policy, invitation token verification. |
| `apps/admin-web` | N/A | Skeleton directory with `.gitkeep` only. | Next.js 14/15 App Router app, Tailwind CSS, Supabase SSR client, Auth Context, Middleware, 10 Auth & Registration Screens. |
| `apps/admin-mobile` | N/A | Skeleton directory with `.gitkeep` only. | Shared mobile auth client hook with Expo SecureStore session persistence adapter. |
| `apps/driver-mobile` | N/A | Skeleton directory with `.gitkeep` only. | Driver login and session restoration hook (read-only invitation entry, no tenant creation). |

---

## 3. DATABASE SCHEMA & IDENTITY LINKAGE AUDIT

### 3.1 Identity to Multi-Tenant Relationship
The multi-tenant architecture implements a strict Three-Layer Identity & Authorization model:

```
+------------------------------------------------------------+
|                       Supabase Auth                        |
|                        auth.users                          |
|             (UUID, email, encrypted_password,             |
|              email_confirmed_at, raw_user_meta)            |
+-----------------------------+------------------------------+
                              | (1:1 mapping on id)
                              v
+------------------------------------------------------------+
|                       Public Schema                        |
|                      public.profiles                       |
|           (id = auth.users.id, email, full_name,           |
|            account_status = 'active'|'suspended'|'blocked',|
|            is_super_admin = false)                         |
+-----------------------------+------------------------------+
                              | (1:N memberships)
                              v
+------------------------------------------------------------+
|                 public.tenant_memberships                  |
|    (id, tenant_id, user_id, role_id, branch_id,            |
|     is_default_tenant, is_active)                          |
+---------------------+-------------------+------------------+
                      |                   |
                      v                   v
+----------------------------+   +---------------------------+
|       public.tenants       |   |    public.tenant_roles    |
| (id, business_name, email, |   | (id, tenant_id, role_key, |
|  subscription_status, ...) |   |  role_name, ...)          |
+----------------------------+   +---------------------------+
```

### 3.2 Audit of Key Tables for Phase 2 Task 01

#### 1. `public.tenants`
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Key Columns:** `business_name`, `legal_name`, `business_registration_number`, `tax_identification_number`, `contact_email` (UNIQUE), `contact_phone`, `address_line1`, `address_line2`, `city`, `province`, `postal_code`, `country` (DEFAULT 'Sri Lanka'), `subscription_status` (DEFAULT 'active'), `read_only_mode` (DEFAULT FALSE), `is_active` (DEFAULT TRUE).
- **RLS Policy:**
  - `SELECT`: `private.is_super_admin() OR id = private.current_tenant_id()`
  - `INSERT`: `private.is_super_admin()` (Client direct inserts are strictly forbidden).
  - `UPDATE`: Owner/Admin within tenant, blocked if subscription is read-only.
- **Triggers:** `trg_tenants_subscription_invariants_check` blocks tenant admins from altering subscription status and prevents hard-deletion of active tenants.

#### 2. `public.profiles`
- **Primary Key:** `id UUID` (Maps directly to `auth.users.id`).
- **Key Columns:** `email` (UNIQUE), `full_name`, `calling_name`, `phone_number`, `account_status` (CHECK in `'active', 'suspended', 'blocked', 'deleted'`), `is_super_admin` (DEFAULT FALSE).
- **RLS Policy:**
  - `SELECT`: `private.is_super_admin() OR id = auth.uid() OR id IN (members of same active tenant)`.
  - `INSERT`: Allowed during registration if `account_status = 'active'` and `is_super_admin = FALSE`.
- **Triggers:** `trg_profiles_security_check` prevents non-super admins from setting `is_super_admin = true`, blocks users from altering their own `account_status`, and restricts tenant admins from modifying users outside their tenant.

#### 3. `public.tenant_roles`
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Key Columns:** `tenant_id` (NOT NULL, FK to `tenants`), `role_key`, `role_name`, `description`, `is_system_default`, `is_active`.
- **Constraint:** `UNIQUE (tenant_id, role_key)`.
- **Current Database State:** 0 rows. Roles are tenant-scoped.
- **Architectural Requirement:** When a tenant is created, the system must provision the standard default roles for that tenant:
  1. `tenant_owner` (Company Owner & Primary Licensee)
  2. `admin` / `tenant_admin` (General Administrator)
  3. `branch_admin` (Depot / Branch Manager)
  4. `dispatcher` (Fleet Job Dispatcher)
  5. `office_manager` (Administrative & Billing Staff)
  6. `accountant` (Financial & Tax Accountant)
  7. `supervisor` (Field Operations Supervisor)
  8. `driver` (Bowser Driver — Field Worker)
  9. `helper` (Bowser Helper — Field Worker)

#### 4. `public.tenant_memberships`
- **Primary Key:** `id UUID DEFAULT gen_random_uuid()`
- **Key Columns:** `tenant_id`, `user_id`, `role_id`, `branch_id` (nullable), `is_default_tenant` (DEFAULT TRUE), `is_active` (DEFAULT TRUE).
- **Constraints:**
  - `UNIQUE (tenant_id, user_id)` (One membership record per user per tenant).
  - `uq_user_single_default_active_tenant` (Unique index on `user_id` where `is_default_tenant = TRUE AND is_active = TRUE`).
- **RLS Policy:**
  - `SELECT`: User views own memberships; Tenant Owner/Admin views members of active tenant.
  - `INSERT`: `private.is_super_admin() OR private.is_tenant_admin(tenant_id)`.
- **Triggers:** `trg_tenant_memberships_invariants_check` enforces that only super admins, backend service-role (`private.is_billing_or_admin()`), or tenant owners/admins can grant memberships. Branch admins cannot grant executive roles or reassign branches.

#### 5. `public.subscription_plans` & `public.tenant_subscriptions`
- **`subscription_plans` Columns:** `id`, `tier_name` (UNIQUE), `monthly_fee_lkr`, `max_vehicles`, `max_users`, `max_branches`, `storage_limit_mb`, `is_active`.
- **Current Database State:** 0 rows.
- **`tenant_subscriptions` Columns:** `id`, `tenant_id`, `plan_id`, `billing_cycle`, `status` (`'active'`, `'overdue'`, `'grace_period'`, `'read_only'`, `'cancelled'`, `'renewed'`), `current_period_start`, `current_period_end`, `next_billing_date`, `auto_renew`.
- **Architectural Requirement:** Seeding standard subscription plans is mandatory so newly provisioned tenants can be assigned a default active subscription plan.

#### 6. Missing Table: `public.tenant_invitations`
- **Status:** **DOES NOT EXIST** in migrations 001–022.
- **Requirement for Phase E:** Adding non-owner staff (drivers, helpers, accountants, dispatchers) must not use public self-registration. Tenant Admins require an invitation mechanism.
- **Specification for Migration 023:**
  ```sql
  CREATE TABLE public.tenant_invitations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
      email VARCHAR(255) NOT NULL,
      role_id UUID NOT NULL REFERENCES public.tenant_roles(id) ON DELETE RESTRICT,
      branch_id UUID,
      invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
      token_hash VARCHAR(64) NOT NULL UNIQUE,
      status VARCHAR(30) NOT NULL DEFAULT 'pending' 
          CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
      expires_at TIMESTAMPTZ NOT NULL,
      accepted_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_tenant_pending_invite UNIQUE (tenant_id, email, status)
  );
  ```

---

## 4. AUTHENTICATION & PROVISIONING FLOW ANALYSIS

### 4.1 Supabase Auth & Local Configuration (`supabase/config.toml`)
- `site_url = "http://localhost:3000"`
- `additional_redirect_urls = ["http://localhost:3000/**", "exp://**"]`
- `jwt_expiry = 3600` (1 hour)
- `enable_confirmations = true` (Email verification required)
- `enable_signup = false` in `config.toml` (Intended to prevent open, unvetted signups directly into the platform).

### 4.2 Security Analysis of Registration Architectures

#### Vulnerability of Direct Client Registration:
If a client browser could call `supabase.auth.signUp()` and then execute `INSERT INTO public.tenants` and `INSERT INTO public.tenant_memberships`:
1. The user could spoof arbitrary tenant IDs or modify other companies' records.
2. The user could grant themselves `is_super_admin = true` or `role = 'tenant_owner'` across any tenant.
3. RLS already blocks this: `tenants_insert_policy` rejects any client without `is_super_admin()`.

#### Approved Architectural Solution: Server-Side Atomic Provisioning Pipeline
Tenant registration is executed exclusively through a secure server-side workflow:

```
[User Browser]
      |
      | 1. POST /api/auth/register-company
      |    (Company Details, Owner Details, Password)
      v
[Next.js Server Action / Route Handler]
      |
      | 2. Server-side validation (Zod / business-logic)
      |    Normalize email, check duplicates, enforce password policy
      |
      | 3. Create Identity in Supabase Auth via createAdminClient()
      |    adminClient.auth.admin.createUser({ email, password, email_confirm: false })
      |    Triggers official Supabase verification email
      |
      | 4. Execute Atomic Database Provisioning (PostgreSQL Transaction / RPC)
      |    - INSERT public.tenants (contact_email, business_name, ...)
      |    - INSERT public.tenant_roles (provision standard 9 roles for this tenant)
      |    - INSERT public.profiles (id = auth_user_id, email, full_name, ...)
      |    - INSERT public.tenant_memberships (tenant_id, user_id, role_id='tenant_owner')
      |    - INSERT public.business_profile (company_name, phone, address, ...)
      |    - INSERT public.tenant_subscriptions (plan_id = Pilot/Starter tier, status = 'active')
      |    - INSERT public.platform_audit_logs (action = 'TENANT_REGISTERED')
      |
      | 5. Return sanitized result (NO tokens, NO passwords)
      v
[User Browser]
      |
      | 6. Redirect to Email Verification Notice screen (/auth/verify-email)
      |
      v
[Email Verification Link Clicked]
      |
      | 7. User navigates to /auth/callback?token_hash=...
      |    Supabase verifies email -> sets auth.users.email_confirmed_at
      |
      v
[Owner Dashboard Login Allowed]
      |
      | 8. private.current_tenant_id() resolves verified membership
      |    RLS allows data access strictly for the provisioned tenant
```

### 4.3 Idempotency and Rollback Defense
- If user creation succeeds in Supabase Auth but database provisioning fails: The server catches the exception, deletes the created auth user (`adminClient.auth.admin.deleteUser(userId)`), and returns a clean error without leaving orphaned auth identities.
- If database provisioning uses a PostgreSQL stored procedure `private.provision_new_tenant()`, the entire SQL block is transaction-atomic. If any constraint fails (e.g. duplicate email or registration number), PostgreSQL rolls back 100% of the database changes.

---

## 5. REQUIRED NEW FILES & MODIFICATIONS

### 5.1 New Migration Required
- **`supabase/migrations/20261124000023_tenant_registration_and_invitations.sql`**:
  1. Seed default subscription plans in `public.subscription_plans`:
     - `Pilot` (Trial / Development: 5 vehicles, 5 users, 1 branch, 500 MB)
     - `Silver` (Small operator: 3 vehicles, 5 users, 1 branch, 1,000 MB)
     - `Gold` (Growing business: 10 vehicles, 20 users, 3 branches, 5,000 MB)
     - `Premium` (Enterprise: 50 vehicles, 100 users, 10 branches, 20,000 MB)
  2. Create `public.tenant_invitations` table with primary key, foreign keys, status checks, and audit indexes.
  3. Enable RLS and FORCE RLS on `public.tenant_invitations`.
  4. Create RLS policies for `public.tenant_invitations` (Tenant Admin creates/views within tenant; invited user accepts matching email).
  5. Create stored procedure `private.provision_new_tenant(...)` with `SECURITY DEFINER` and safe `search_path = pg_catalog, pg_temp` to execute atomic registration.

### 5.2 Shared Packages Modifications
- **`packages/shared-types/src/auth.ts`**:
  - Add `CompanyRegistrationPayload`, `TenantProvisioningResult`, `TenantInvitation`, `CreateInvitationPayload`.
- **`packages/business-logic/src/auth/`**:
  - `registrationValidator.js`: Validates company name, business registration number, contact email, phone, owner details, password strength, terms acceptance.
  - `invitationValidator.js`: Validates role eligibility (cannot invite as Super Admin), branch scoping, and expiration dates.
- **`packages/database/src/`**:
  - `auth/provisioningService.ts`: Server-side service orchestrating atomic tenant creation.
  - `auth/authService.ts`: Client-side authentication methods (login, logout, resetPassword, session restoration).
  - `auth/invitationService.ts`: Server and client methods for invitation creation and acceptance.

### 5.3 Web Application Implementation (`apps/admin-web`)
- Next.js 14/15 App Router structure with TypeScript.
- Supabase SSR cookie integration (`@supabase/ssr`).
- Global Auth Context & Tenant Context Provider.
- Route Protection Middleware (`middleware.ts`).
- 10 Required Screens:
  1. `app/(auth)/login/page.tsx` — Dual-language login with password toggle, remember me, and account status checks.
  2. `app/(auth)/signup/page.tsx` — Company registration overview / entry.
  3. `app/(auth)/register-company/page.tsx` — Full company & owner registration form with live validation.
  4. `app/(auth)/verify-email/page.tsx` — Resend verification and instructions.
  5. `app/(auth)/callback/route.ts` & `app/(auth)/verified/page.tsx` — Auth code exchange and verification success.
  6. `app/(auth)/forgot-password/page.tsx` — Password recovery request.
  7. `app/(auth)/reset-password/page.tsx` — Secure new password entry.
  8. `app/(auth)/registration-success/page.tsx` — Onboarding orientation.
  9. `app/(auth)/unauthorized/page.tsx` — HTTP 403 Access Denied.
  10. `app/(auth)/account-status/page.tsx` — Suspended or blocked account notification.

### 5.4 Mobile Foundations (`apps/admin-mobile` & `apps/driver-mobile`)
- `@dw/database` mobile client initialization with Expo SecureStore storage adapter.
- Session persistence, token auto-refresh, and logout cache purge.
- Driver login restrictions (drivers enter only via invitation / pre-created credentials; cannot register new companies).

---

## 6. SECURITY RISKS & ARCHITECTURAL MITIGATIONS

| # | Threat Vector | Risk Level | Architectural Mitigation |
| :--- | :--- | :---: | :--- |
| **1** | **Tenant ID Spoofing** | **CRITICAL** | Client requests are never trusted for `tenant_id`. `private.current_tenant_id()` validates tenant claims against live `tenant_memberships` in the database. |
| **2** | **Privilege Self-Promotion** | **CRITICAL** | RLS blocks direct writes to `tenant_memberships` and `profiles`. Trigger `trg_profiles_security_check` prevents setting `is_super_admin = true`. Trigger `trg_tenant_memberships_invariants_check` enforces that only authorized admins can grant roles. |
| **3** | **Unverified Account Access** | **HIGH** | Supabase Auth requires email verification. `private.is_account_active()` and middleware reject access before identity verification. |
| **4** | **Service-Role Key Exposure** | **CRITICAL** | Zero service-role keys in client bundles. Guard in `client.ts` throws fatal runtime error if window/browser execution is detected. Mobile apps use anonymous keys with RLS only. |
| **5** | **Stale Session Abuse (Blocked Account)** | **HIGH** | Even if a user possesses an unexpired 1-hour JWT, `private.is_account_active()` queries `public.profiles.account_status = 'active'` on every database query, immediately terminating access upon administrative block or suspension. |
| **6** | **Account Enumeration** | **MEDIUM** | Auth endpoints return generic messages ("If an account exists with this email, a verification link has been sent"). Password resets and logins avoid revealing user presence. |
| **7** | **Orphaned Database Records** | **HIGH** | All multi-table tenant creation operations are wrapped in an atomic database transaction. If any step fails, the transaction rolls back cleanly. |

---

## 7. STEP-BY-STEP IMPLEMENTATION PLAN

```
+----------------------------------------------------------------------------------+
| STAGE 1: REPOSITORY AND DATABASE AUDIT (CURRENT STAGE)                           |
| Produce documentation/PHASE_2_TASK_01_AUDIT.md and wait for user review.         |
+----------------------------------------------------------------------------------+
                                        |
                                        v
+----------------------------------------------------------------------------------+
| STAGE 2: ARCHITECTURE SPECIFICATION & MIGRATION DESIGN                           |
| Detail exact schemas, TypeScript DTOs, and draft Migration 023.                  |
| Produce documentation/PHASE_2_TASK_01_ARCHITECTURE.md.                           |
+----------------------------------------------------------------------------------+
                                        |
                                        v
+----------------------------------------------------------------------------------+
| STAGE 3: BACKEND AUTHENTICATION & ATOMIC TENANT PROVISIONING                     |
| 1. Apply Migration 023 to dev database (vvmnoeqldhtpogozyfnn).                   |
| 2. Implement validation logic in @dw/business-logic.                             |
| 3. Implement TenantProvisioningService & AuthService in @dw/database.            |
| 4. Implement InvitationService.                                                  |
+----------------------------------------------------------------------------------+
                                        |
                                        v
+----------------------------------------------------------------------------------+
| STAGE 4: ADMIN WEB AUTHENTICATION & REGISTRATION SCREENS                         |
| 1. Initialize Next.js App Router in apps/admin-web.                              |
| 2. Configure @supabase/ssr cookie management & middleware.                      |
| 3. Build all 10 responsive, bilingual (EN/SI) screens with full UX states.       |
+----------------------------------------------------------------------------------+
                                        |
                                        v
+----------------------------------------------------------------------------------+
| STAGE 5: MOBILE AUTHENTICATION FOUNDATIONS                                       |
| 1. Configure Expo SecureStore client in @dw/database for mobile apps.            |
| 2. Implement shared useAuth hook for session persistence & token refresh.        |
| 3. Enforce driver invitation-only entry rule.                                    |
+----------------------------------------------------------------------------------+
                                        |
                                        v
+----------------------------------------------------------------------------------+
| STAGE 6: COMPREHENSIVE AUTOMATED TESTING & VERIFICATION                          |
| 1. Unit tests: input validation, error handling, password policy.                |
| 2. Integration tests: tenant provisioning, duplicate checks, rollback safety.   |
| 3. Live database tests: verify Migration 023 on vvmnoeqldhtpogozyfnn.            |
| 4. Security regression: run node packages/business-logic/test/run-all-tests.js.   |
+----------------------------------------------------------------------------------+
                                        |
                                        v
+----------------------------------------------------------------------------------+
| STAGE 7: DOCUMENTATION, ENVIRONMENT GUIDE & GIT COMMIT                           |
| 1. Create documentation/PHASE_2_AUTH_SETUP.md and update test results.           |
| 2. Verify clean git working tree and commit all changes.                         |
+----------------------------------------------------------------------------------+
```

---

## 8. STAGE 1 COMPLETION DECLARATION

- **Stage 1 (Repository and Database Audit) is 100% COMPLETE.**
- The real repository structure, workspaces, schemas, helper functions, and database invariants on `dw-transport-dev-test` (`vvmnoeqldhtpogozyfnn`) have been inspected and confirmed.
- No application code or database migrations have been modified in Stage 1.
- The project is ready for Stage 2 (Architecture Specification & Migration Design) upon review.
