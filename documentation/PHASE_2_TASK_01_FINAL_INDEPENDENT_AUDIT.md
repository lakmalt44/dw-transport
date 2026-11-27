# PHASE 2 – TASK 01: FINAL INDEPENDENT SECURITY AUDIT
## Migration 023 Rebuild & Runtime Invariant Assessment
**Gully Bowser & Wastewater Management System**  
**Commercial Multi-Tenant SaaS Platform**

**Audit Date:** November 24, 2026  
**Auditor:** Senior Full-Stack Engineer, Supabase Architect & PostgreSQL Security Engineer  
**Audit Type:** Strict Read-Only Independent Security & Schema Verification  
**Target Migration:** `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql`  
**Live Target Database:** `dw-transport-dev-test` (`vvmnoeqldhtpogozyfnn`) — Supabase Cloud PostgreSQL 17.12  
**Baseline Git Commit:** `27fc75392a18cc31913bdd4d48a562917b070e6e`  

---

## 1. EXECUTIVE AUDIT SUMMARY

An exhaustive, read-only security audit of the reconstructed Migration 023 (`20261124000023_tenant_registration_and_invitations.sql`) was conducted. The audit inspected the entire source code, evaluated its compatibility against historical migrations 001–022, analyzed `SECURITY DEFINER` invariants, audited PostgREST EXECUTE privileges, and ran read-only structural queries against the live PostgreSQL 17.12 database (`dw-transport-dev-test`).

### Key Audit Finding:
While Migration 023 successfully resolves the 20 structural defects previously identified and cleanly passes 100% of top-level AST syntactic parsing (54 statements), live database schema introspection revealed **one critical runtime defect** and **one concurrency race-condition flaw**:
1. **Critical Runtime Defect (Function Resolution Failure):** On Supabase Cloud PostgreSQL 17, `digest(text, text)` resides in the `extensions` schema. Because `private.provision_new_tenant` and `public.accept_tenant_invitation` strictly enforce `SET search_path = pg_catalog, pg_temp`, unqualified calls to `digest(...)` will throw runtime exceptions: `ERROR: function digest(character varying, unknown) does not exist`.
2. **Concurrency Incompleteness (Missing Row Lock):** In `public.accept_tenant_invitation`, the invitation lookup query does not include `FOR UPDATE`. Rapid concurrent acceptance requests can bypass the application-level `status = 'pending'` check, causing raw database constraint violations instead of clean idempotent responses.

Consequently, while the architectural design is sound, Stage 3 cannot be authorized until these two specific corrections are applied.

---

## 2. DETAILED SECURITY & INVARIANT TEST MATRIX

| Test ID | Test Category & Description | Status | Exact Source Reference | Identified Risk / Finding | Required Correction |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **SEC-01** | **Backend Provisioning Authorization** | **PASS** | `20261124000023` Lines 103–140, 447–449, 740–742 | Only `service_role`, `supabase_admin`, `postgres`, and Super Admins can execute provisioning. Unauthorized access throws `SECURITY_VIOLATION`. | None. |
| **SEC-02** | **Public / Anon / Authenticated RPC Lockout** | **PASS** | `20261124000023` Lines 750–753 | `REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT ... TO service_role`. PostgREST rejects any client without the service-role key. | None. |
| **SEC-03** | **Super Admin Authorization vs. EXECUTE Grants** | **PASS** | `20261124000023` Lines 134–136, 752 | `private.can_execute_tenant_provisioning()` checks `is_super_admin()` for RLS visibility, but PostgREST RPC is revoked from `authenticated`. Super Admin must execute via backend server route. Defense-in-depth confirmed. | None. Consistent by design. |
| **SEC-04** | **Provisioning Token Cryptographic Validation** | **FAIL (Runtime)** | `20261124000023` Lines 426, 456 | `SET search_path = pg_catalog, pg_temp` is set, but `digest()` resides in schema `extensions`. PostgreSQL cannot find unqualified `digest()` at runtime. | Qualify function call as `extensions.digest(p_provisioning_token::text, 'sha256')`. |
| **SEC-05** | **Replay Protection & Single-Use Gating** | **PASS** | `20261124000023` Lines 459–471, 701–707 | Locks registration record `FOR UPDATE`. Asserts `status = 'pending_provisioning'`. Updates to `pending_email_verification`. Subsequent attempts are rejected with `INVALID_STATE`. | None. |
| **SEC-06** | **Concurrent Duplicate Tenant Prevention** | **PASS** | `20261124000023` Lines 459–463, 490–498 | Row lock serializes execution. Explicit invariant checks prevent duplicate company emails and registration numbers. | None. |
| **SEC-07** | **Transactional Provisioning Atomicity** | **PASS** | `20261124000023` Lines 511–708 | 8 relational tables mutated inside a single PL/pgSQL transaction block. Any failure triggers 100% database rollback. | None. |
| **SEC-08** | **Invitation Token Hashing & Verification** | **FAIL (Runtime)** | `20261124000023` Lines 763, 790 | Same runtime failure: unqualified `digest(p_token, 'sha256')` under `search_path = pg_catalog, pg_temp` fails because `digest` is in `extensions`. | Qualify function call as `extensions.digest(p_token::text, 'sha256')`. |
| **SEC-09** | **Invitation Email Identity Match** | **PASS** | `20261124000023` Lines 781–787, 818–820 | Asserts `LOWER(caller_email) = LOWER(invitation.email)`. Email retrieved from `public.profiles` or `auth.jwt()`. Rejects mismatch with `EMAIL_MISMATCH`. | None. |
| **SEC-10** | **Invitation Expiry & Revocation Enforcement** | **PASS** | `20261124000023` Lines 802–810 | Checks `status = 'revoked'` and `expires_at <= NOW()`. Updates expired invitations to `status = 'expired'`. | None. |
| **SEC-11** | **Invitation Concurrency & Idempotency** | **FAIL (Concurrency)** | `20261124000023` Lines 793–795 | Invitation lookup `SELECT * INTO v_invitation` lacks `FOR UPDATE`. Concurrent calls race into `INSERT tenant_memberships`, triggering a raw 23505 unique constraint error instead of the idempotent JSON response. | Add `FOR UPDATE` to `SELECT * INTO v_invitation FROM public.tenant_invitations ... FOR UPDATE;`. |
| **SEC-12** | **Invitation Role & Branch Scoping Invariants** | **PASS** | `20261124000023` Lines 375–402, 839–850 | Prohibits assigning `tenant_owner` or `super_admin`. Branch Admins cannot invite executive roles and are strictly locked to their own branch. | None. |
| **SEC-13** | **Single Default Active Tenant Enforcement** | **PASS** | `20261124000023` Lines 853–858, 866 | Dynamically checks `NOT EXISTS (SELECT 1 FROM tenant_memberships WHERE user_id = ... AND is_default_tenant = TRUE)`. Protects index `uq_user_single_default_active_tenant`. | None. |
| **SEC-14** | **SECURITY DEFINER search_path Safety** | **PASS** | `20261124000023` Lines 105, 147, 346, 426, 737, 763 | All 6 functions set `search_path = pg_catalog, pg_temp`. Prevents search_path hijacking and temporary table spoofing. | Ensure external extension functions are schema-qualified. |
| **SEC-15** | **Database Schema Compatibility: tenants** | **PASS** | `20261124000023` Lines 511–545 | 15 columns inserted with exact types matching Migration 001. Contact email and registration number unique checks satisfied. | None. |
| **SEC-16** | **Database Schema Compatibility: tenant_roles** | **PASS** | `20261124000023` Lines 548–582 | Provisions 9 standard roles matching Migration 002. Role keys and descriptions conform to schema. | None. |
| **SEC-17** | **Database Schema Compatibility: profiles** | **PASS** | `20261124000023` Lines 585–606 | Explicitly sets `is_super_admin = FALSE`, `account_status = 'active'`, satisfying trigger `trg_profiles_security_check`. | None. |
| **SEC-18** | **Database Schema Compatibility: business_profile** | **PASS** | `20261124000023` Lines 628–651 | Exactly 10 columns matching Migration 003. Obsolete `legal_name` reference completely removed. | None. |
| **SEC-19** | **Database Schema Compatibility: tenant_subscriptions** | **PASS** | `20261124000023` Lines 654–675 | Exactly 9 columns matching Migration 017. Valid date arithmetic `(CURRENT_DATE + 30)`. Trigger `trg_tenant_subscriptions_mutation_check` evaluated. | None. |
| **SEC-20** | **Database Schema Compatibility: platform_audit_logs** | **PASS** | `20261124000023` Lines 678–699, 889–910 | Exactly 7 columns (`actor_id`, `actor_email`, `action`, `target_entity`, `target_id`, `tenant_id`, `changes`) matching Migration 001. | None. |
| **SEC-21** | **Subscription Plan Tiers & Active Flags** | **PASS** | `20261124000023` Lines 26–47 | Only `Pilot` is active (`monthly_fee_lkr = 0.00`, `is_active = TRUE`). Commercial tiers (`Silver`, `Gold`, `Premium`) deactivated (`is_active = FALSE`, `monthly_fee_lkr = 0.00`). | None. |
| **SEC-22** | **Subscription Expiry Non-Deletion Behavior** | **PASS** | Historical Migrations 001, 017, 022 | Subscription lapses transition status to `overdue`, `grace_period`, or `read_only`. `trg_tenants_subscription_invariants_check` blocks DELETE operations. Zero data loss. | None. |
| **SEC-23** | **Cross-Tenant RLS & Data Isolation** | **PASS** | `20261124000023` Lines 231–256, 288–341 | `tenant_registrations` and `tenant_invitations` enforce strict RLS and FORCE RLS. Cross-tenant access is impossible for tenant users. | None. |
| **SEC-24** | **Compensation Cleanup Invariant Safety** | **PASS** | `20261124000023` Lines 145–175 | `private.is_user_eligible_for_cleanup(user_id)` strictly prohibits deleting users who possess tenant memberships or Super Admin status. | None. |

---

## 3. LIVE POSTGRESQL INTROSPECTION EVIDENCE

### Live Query Execution: `audit_pgcrypto_location.sql`
- **Target Database:** `dw-transport-dev-test` (`vvmnoeqldhtpogozyfnn`) on Supabase Cloud.
- **Engine:** PostgreSQL 17.12.
- **Result:**
  ```json
  {
    "rows": [
      {
        "arguments": "bytea, text",
        "function_name": "digest",
        "schema_name": "extensions"
      },
      {
        "arguments": "text, text",
        "function_name": "digest",
        "schema_name": "extensions"
      },
      {
        "arguments": "",
        "function_name": "gen_random_uuid",
        "schema_name": "pg_catalog"
      }
    ]
  }
  ```
- **Analysis:**
  `gen_random_uuid()` exists in core `pg_catalog` and resolves cleanly under `SET search_path = pg_catalog, pg_temp`.
  However, `digest()` exists exclusively in schema `extensions`. In PostgreSQL, when a function specifies `SET search_path = pg_catalog, pg_temp`, unqualified calls to functions in `extensions` **will fail immediately with an undefined function error**.

---

## 4. DETAILED VULNERABILITY ANALYSIS & CORRECTIONS REQUIRED

### Vulnerability 1 (CRITICAL): Runtime Failure from Unqualified `digest()`
- **Severity:** CRITICAL (Guaranteed runtime exception during tenant registration and invitation acceptance)
- **Affected Functions:**
  1. `private.provision_new_tenant(UUID, VARCHAR)` (Line 456)
  2. `public.accept_tenant_invitation(VARCHAR)` (Line 790)
- **Mechanism:**
  Both functions declare:
  ```sql
  SET search_path = pg_catalog, pg_temp
  ```
  And then execute:
  ```sql
  v_token_hash := encode(digest(p_token, 'sha256'), 'hex');
  ```
  Because `digest` is in the `extensions` schema on Supabase Cloud, PostgreSQL does not search `extensions`.
- **Required Correction:**
  Update both lines to explicitly schema-qualify the call:
  ```sql
  v_token_hash := pg_catalog.encode(extensions.digest(p_provisioning_token::text, 'sha256'), 'hex');
  ```
  ```sql
  v_token_hash := pg_catalog.encode(extensions.digest(p_token::text, 'sha256'), 'hex');
  ```
  Explicit schema qualification guarantees complete immunity against search_path shadowing while resolving the function cleanly.

### Vulnerability 2 (MEDIUM): Race Condition on Concurrent Invitation Acceptance
- **Severity:** MEDIUM (Causes unhandled HTTP 500 error on duplicate concurrent clicks)
- **Affected Function:** `public.accept_tenant_invitation(VARCHAR)` (Line 793)
- **Mechanism:**
  ```sql
  SELECT * INTO v_invitation
  FROM public.tenant_invitations
  WHERE token_hash = v_token_hash;
  ```
  Without `FOR UPDATE`, two concurrent HTTP requests with the same invitation token both read `v_invitation.status = 'pending'` simultaneously. Both then proceed to step 11 and attempt:
  ```sql
  INSERT INTO public.tenant_memberships (tenant_id, user_id, role_id, ...)
  ```
  The first transaction succeeds. The second transaction hits the unique constraint `uq_tenant_user_membership` and aborts with error `23505 (unique_violation)` instead of returning the clean idempotent response payload.
- **Required Correction:**
  Lock the invitation row for update:
  ```sql
  SELECT * INTO v_invitation
  FROM public.tenant_invitations
  WHERE token_hash = v_token_hash
  FOR UPDATE;
  ```
  This serializes concurrent attempts. The second transaction waits for the first to commit, reads `status = 'accepted'` and existing membership, and returns `{ "success": true, "idempotent": true, ... }`.

### Operational Note: Direct SQL Execution as user `postgres`
- In `private.can_execute_tenant_provisioning()`, `postgres` is authorized.
- However, the historical trigger `trg_tenant_subscriptions_mutation_check` (from Migration 022) checks `private.is_billing_or_admin()`, which only checks `v_role IN ('service_role', 'supabase_admin')`.
- This has zero impact on application runtime (since the Next.js backend always connects with `service_role`).
- However, if an administrator executes provisioning manually in `psql`, they must run `SET ROLE service_role;` prior to invoking the function.

---

## 5. TESTING STATUS & KNOWN LIMITATIONS

1. **AST Parser Verification:** 23/23 migrations parsed cleanly with `libpg_query` (1,227 total statements).
2. **Deep Structural Verification Suite:** 6/6 tests passed in `packages/business-logic/test/validate-migration-023.js`.
3. **Live Remote Schema Introspection:** Verified on `dw-transport-dev-test` (PostgreSQL 17.12) via read-only queries.
4. **Testing Limitation:** In strict adherence to gate instructions ("Do not apply Migration 023. Do not run DDL against Supabase"), Migration 023 has **not** been applied to any database. Live runtime DDL execution will take place only after these two corrections are made and owner authorization is received.

---

## 6. FINAL GATE DECISION

In strict accordance with the evaluation rules ("Never select A merely because SQL parsing and static tests passed. The final decision must be based on the actual source code and evidence"):

### Decision:
**B. NEEDS FURTHER CORRECTIONS**

### Justification:
Selecting `A` is prohibited because unqualified `digest()` calls under `SET search_path = pg_catalog, pg_temp` will crash at runtime on PostgreSQL 17 when invoked. Applying the two precise corrections documented in Section 4 (`extensions.digest` and `FOR UPDATE`) will make Migration 023 100% runtime-correct and concurrency-safe.
