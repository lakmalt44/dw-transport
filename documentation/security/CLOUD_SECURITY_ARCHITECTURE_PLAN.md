# Cloud-Compatible Security Architecture & Dependency Map
## Refactoring Custom Auth Helpers to Private Schema for Gate 12 Completion

**Project:** Gully Bowser & Wastewater Management System (DW Transport)  
**Date:** November 24, 2026  
**Target Environment:** Supabase Cloud PostgreSQL 17.12 (Project Ref: `vvmnoeqldhtpogozyfnn`)  
**Scope:** Pending Migrations 017–022  
**Untouched Scope:** Applied Migrations 001–016 (Immutable)  

---

## 1. PHASE A — DEPENDENCY & INVENTORY MAP

### 1.1 Root Cause of Cloud Permission Failure
On hosted Supabase Cloud, the migration role `postgres` has `rolsuper: false`. The internal `auth` schema is owned by `supabase_admin` and reserved exclusively for the GoTrue authentication daemon. Running user DDL (such as `CREATE OR REPLACE FUNCTION auth.current_tenant_id()`) fails with:
`ERROR: permission denied for schema auth (SQLSTATE 42501)`

In local Docker development, `postgres` runs with superuser privileges, masking this boundary. On Supabase Cloud, custom functions must reside in a dedicated application schema.

### 1.2 Custom Functions Identified in Pending Migrations (017–022)
Exactly 12 custom application security helper functions were identified across migrations 017–022:

| # | Current Signature | Proposed Namespace | Purpose |
|---|-------------------|--------------------|---------|
| 1 | `auth.current_tenant_id()` | `private.current_tenant_id()` | Resolves active tenant from JWT claim / request header or single default membership |
| 2 | `auth.current_user_role()` | `private.current_user_role()` | Resolves role key from membership, normalizing `admin` to `tenant_admin` |
| 3 | `auth.current_employee_id()` | `private.current_employee_id()` | Resolves `public.employees.id` for current authenticated user |
| 4 | `auth.is_super_admin()` | `private.is_super_admin()` | Verifies `is_super_admin` flag on `public.profiles` |
| 5 | `auth.is_account_active()` | `private.is_account_active()` | Live DB check verifying account status is `'active'` |
| 6 | `auth.is_tenant_read_only(UUID)` | `private.is_tenant_read_only(UUID)` | Checks tenant subscription status and grace period |
| 7 | `auth.has_permission(VARCHAR, VARCHAR)` | `private.has_permission(VARCHAR, VARCHAR)` | Granular module/action RBAC resolution |
| 8 | `auth.current_user_branch_id()` | `private.current_user_branch_id()` | Resolves assigned branch for caller |
| 9 | `auth.can_access_branch(UUID)` | `private.can_access_branch(UUID)` | Fail-closed branch scoping checker |
| 10 | `auth.is_tenant_admin(UUID)` | `private.is_tenant_admin(UUID)` | Recursion-free tenant admin verification |
| 11 | `auth.is_billing_or_admin()` | `private.is_billing_or_admin()` | Checks session role or JWT claim for service_role / super admin |
| 12 | `auth.get_employee_branch_id(UUID)` | `private.get_employee_branch_id(UUID)` | Tenant-isolated branch lookup for employee |

### 1.3 Preserved Native Supabase Functions (NEVER Modified)
- `auth.uid()`: Native Supabase GoTrue function returning authenticated `UUID`.
- `auth.jwt()`: Native Supabase GoTrue function returning token claims.
- `auth.role()`: Native Supabase GoTrue function returning role string.

### 1.4 Migration Occurrence Count Matrix

| Migration File | Custom Helper Definitions | Total Policy & Trigger References | Status |
|:---|:---:|:---:|:---:|
| `001` through `016` | **0** | **0** | **Applied on Cloud DB (Immutable)** |
| `20261123000017_subscriptions_reports_and_rls.sql` | 7 | 46 | Pending |
| `20261123000018_complete_rls_and_harden_security.sql` | 8 | 1,306 | Pending |
| `20261123000019_security_remediation.sql` | 9 | 84 | Pending |
| `20261123000020_fix_migration_019_sql_and_rls_issues.sql` | 12 | 75 | Pending |
| `20261123000021_final_branch_and_subscription_security.sql` | 4 | 394 | Pending |
| `20261123000022_complete_security_gap_remediation.sql` | 6 | 194 | Pending |
| **Total Pending References** | **46 definitions** | **2,099 references** | **To be refactored to `private.*`** |

---

## 2. PHASE B — CLOUD-COMPATIBLE SECURITY ARCHITECTURE

### 2.1 The `private` Schema Design
1. **Schema Creation & Ownership:**
   - Migration 017 creates the schema:
     ```sql
     CREATE SCHEMA IF NOT EXISTS private;
     ALTER SCHEMA private OWNER TO postgres;
     ```
   - On Supabase Cloud, `postgres` owns the `private` schema and has full DDL privileges.

2. **Zero PostgREST Exposure:**
   - In `supabase/config.toml`, PostgREST is configured with:
     ```toml
     schemas = ["public", "storage", "graphql_public"]
     ```
   - Because `private` is not listed in `schemas`, PostgREST **does not expose any endpoints, tables, or RPC functions** under `private`. It is purely an internal database schema.

3. **Least-Privilege Role Grants:**
   - Schema USAGE:
     ```sql
     GRANT USAGE ON SCHEMA private TO authenticated, anon, service_role;
     ```
   - Function EXECUTE:
     ```sql
     REVOKE ALL ON FUNCTION private.<function_name>(...) FROM PUBLIC;
     GRANT EXECUTE ON FUNCTION private.<function_name>(...) TO authenticated, anon, service_role;
     ```
   - `anon` receives execute permissions so that public/unauthenticated queries on RLS tables fail closed gracefully without throwing function permission errors (all functions start with `IF auth.uid() IS NULL THEN RETURN NULL/FALSE; END IF;`).

4. **SECURITY DEFINER & Search Path Hardening:**
   - Every security-sensitive helper function retains `SECURITY DEFINER`.
   - Explicit search path:
     ```sql
     SET search_path = pg_catalog, pg_temp
     ```
   - All object references inside the function bodies are fully qualified:
     `public.tenant_memberships`, `public.tenants`, `public.profiles`, `public.employees`, `private.current_tenant_id()`, and native `auth.uid()`.

---

## 3. PHASE C — REFACTORING IMPLEMENTATION PLAN

1. **Migration 017 (`subscriptions_reports_and_rls.sql`):**
   - Add `CREATE SCHEMA IF NOT EXISTS private;` and `GRANT USAGE ON SCHEMA private TO authenticated, anon, service_role;`.
   - Update functions 1–7 to `private.*`.
   - Update RLS policies in 017 to call `private.*`.

2. **Migration 018 (`complete_rls_and_harden_security.sql`):**
   - Update function definitions to `private.*`.
   - Update all 358 RLS policy expressions across 97 tables: replace `auth.<custom_fn>` with `private.<custom_fn>`.
   - Leave `auth.uid()` unchanged.

3. **Migration 019 (`security_remediation.sql`):**
   - Update trigger functions and helper definitions to `private.*`.
   - Update profile and tenant RLS policies to call `private.*`.

4. **Migration 020 (`fix_migration_019_sql_and_rls_issues.sql`):**
   - Update helper definitions (`private.is_tenant_admin`, `private.can_access_branch`, `private.get_employee_branch_id`, etc.) to `private.*`.
   - Update RLS policies to call `private.*`.

5. **Migration 021 (`final_branch_and_subscription_security.sql`):**
   - Update branch isolation helpers and operational RLS policies to call `private.*`.

6. **Migration 022 (`complete_security_gap_remediation.sql`):**
   - Update consolidated master helper functions (`private.current_tenant_id`, `private.current_user_role`, `private.is_tenant_admin`, `private.is_billing_or_admin`, `private.get_employee_branch_id`, `private.can_access_branch`).
   - Update master triggers (`trg_enforce_tenant_subscription_invariants`, `trg_enforce_job_update_invariants`, `trg_enforce_tenant_membership_invariants`, `trg_enforce_tenant_referential_integrity`).
   - Update RLS policies dropped and recreated.

7. **Test Suites & Static Checkers:**
   - Update `packages/business-logic/test/database-and-security.test.js` to assert `private.*`.
   - Update `packages/business-logic/test/pg-parser-test.js` to parse `private.*`.
   - Run full regression tests (all 4 suites).

---

## 4. PHASE D & E — PRE-FLIGHT VERIFICATION PLAN

1. Parse all 22 migrations with `pgsql-parser` (`libpg_query`).
2. Verify zero occurrences of `CREATE FUNCTION auth.` across all 22 migrations.
3. Verify all 4 automated test suites pass.
4. Verify linked remote project ref is `vvmnoeqldhtpogozyfnn`.
5. Execute `npx.cmd supabase@3.3.0 db push --dry-run --remote` to confirm clean dry run.
6. Push migrations 017–022 sequentially to the live disposable database.
7. Execute live transactional verification queries on `dw-transport-dev-test`.
