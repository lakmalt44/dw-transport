# PHASE 2 – TASK 01: ARCHITECTURE SPECIFICATION & MIGRATION DESIGN
## Authentication, Signup & Tenant Registration Foundation
**Gully Bowser & Wastewater Management System**  
**Commercial Multi-Tenant SaaS Platform**

**Specification Date:** November 24, 2026 (Updated with Security Review Corrections)  
**Author:** Senior Full-Stack Engineer, Supabase Architect & PostgreSQL Security Engineer  
**Document Status:** COMPLETE — STAGE 2 SECURITY CORRECTIONS APPLIED  
**Target Environment:** Disposable Development Project `dw-transport-dev-test` (`vvmnoeqldhtpogozyfnn`) — PostgreSQL 17.12  
**Baseline Git Commit:** `27fc75392a18cc31913bdd4d48a562917b070e6e`  

---

## 1. EXECUTIVE ARCHITECTURE SUMMARY

This document establishes the production-grade authentication and tenant registration architecture for the Gully Bowser & Wastewater Management System. 

The architecture is built on three core pillars:
1. **Decoupled Identity & Tenant Membership:** Supabase Auth manages encrypted credentials and session tokens (`auth.users`), PostgreSQL `public.profiles` manages human identity, and `public.tenant_memberships` dynamically binds users to isolated company tenants with fine-grained roles.
2. **Resilient Two-Phase Provisioning with Cryptographic Token Gating:** Supabase Auth identity creation and PostgreSQL database provisioning are distinct distributed operations. This architecture does not rely on a single transaction to span both systems; rather, it implements an **Idempotent Multi-Stage Provisioning Pipeline** with single-use secret token verification, non-reusable registration states, safe compensating rollbacks, and orphan reconciliation.
3. **Defense-in-Depth Service-Role & Database Access:** The frontend client never possesses `SUPABASE_SERVICE_ROLE_KEY` and cannot directly write to `public.tenants` or `public.tenant_memberships`. All administrative provisioning is strictly executed by server-side route handlers. Furthermore, no open, reusable public RPC endpoint exists that could create arbitrary tenants; provisioning requires an active, unexpired, un-provisioned registration record and matching secret token.

---

## 2. AUTHENTICATION & DATABASE ATOMICITY ARCHITECTURE

### 2.1 The Two-Phase Problem & Why a Single Transaction is Insufficient
In Supabase, `auth.users` is managed by GoTrue over HTTP/REST, while relational tenant data is managed within PostgreSQL. 
A PostgreSQL transaction block cannot roll back an HTTP API call to GoTrue, and GoTrue user creation cannot roll back a committed PostgreSQL transaction. 

Claiming that a PostgreSQL transaction makes both operations atomic is architecturally incorrect. A network partition, process crash, or constraint violation between step 1 and step 2 can cause:
- **Orphaned Auth Users:** A user exists in `auth.users` who can authenticate, but has no `profiles` or `tenant_memberships` record and cannot access any tenant.
- **Orphaned Tenants:** A tenant record exists in `public.tenants` without a verified owner or subscription.
- **Duplicate Registration Collisions:** Retrying a failed registration might fail because the email is already taken in `auth.users` while the tenant was never created in PostgreSQL.

### 2.2 The Solution: Token-Gated Two-Phase Provisioning with Safe Compensation

```
+---------------------------------------------------------------------------------------------------------+
|                                    STAGE 1: PRE-VALIDATION & REGISTRATION QUEUING                       |
| - Verify client-generated UUID idempotency_key in public.tenant_registrations                           |
| - Generate 32-byte cryptographically secure provisioning_token; hash with SHA-256                      |
| - Validate company registration number, email uniqueness, and password strength (Zod)                   |
| - Record pending registration with company details: status = 'pending_auth'                             |
+----------------------------------------------------+----------------------------------------------------+
                                                     |
                                                     v
+---------------------------------------------------------------------------------------------------------+
|                                    STAGE 2: AUTH IDENTITY CREATION                                       |
| - Call Supabase Auth: adminClient.auth.admin.createUser({ email, password, email_confirm: false })      |
| - IF FAILURE: Update tenant_registrations (status = 'auth_failed'), return error.                       |
| - IF SUCCESS: Capture auth_user_id, update status = 'pending_provisioning'                              |
+----------------------------------------------------+----------------------------------------------------+
                                                     |
                                                     v
+---------------------------------------------------------------------------------------------------------+
|                               STAGE 3: TOKEN-GATED ATOMIC POSTGRESQL PROVISIONING                       |
| - Call private.provision_new_tenant(p_registration_id, p_provisioning_token)                             |
| - Procedure locks tenant_registrations row FOR UPDATE:                                                  |
|   1. Asserts status = 'pending_provisioning' and expires_at > NOW()                                     |
|   2. Verifies SHA-256(p_provisioning_token) == provisioning_token_hash                                  |
|   3. Transitions status = 'provisioning' (burns token against replay)                                   |
|   4. Reads company & owner metadata directly from locked registration record                            |
|   5. Atomically creates tenant, 9 tenant roles, profile, owner membership, business profile, sub        |
|   6. Transitions status = 'pending_email_verification' and sets tenant_id                               |
+--------------------+---------------------------------------------------------------+--------------------+
                     | SUCCESS                                                       | FAILURE (EXCEPTION)
                     v                                                               v
+----------------------------------------------------+     +-----------------------------------------------+
| STAGE 4: CLIENT REDIRECT TO EMAIL NOTICE           |     | COMPENSATING ROLLBACK:                        |
| - Supabase Auth dispatches confirmation email      |     | 1. PostgreSQL transaction rolls back 100%     |
| - Client navigates to /auth/verify-email           |     | 2. Check private.is_user_eligible_for_cleanup |
| - Tenant remains in pending_email_verification     |     | 3. IF eligible: deleteUser(auth_user_id)      |
+----------------------------------------------------+     | 4. Update status = 'provisioning_failed'      |
                                                           +-----------------------------------------------+
```

### 2.3 Registration State Machine (`public.tenant_registrations`)

The table `public.tenant_registrations` tracks the exact lifecycle of every company signup:

| State | Description | Next Permitted State |
| :--- | :--- | :--- |
| `pending_auth` | Registration details recorded; awaiting Auth user creation. | `pending_provisioning`, `auth_failed` |
| `pending_provisioning` | `auth.users` row created; awaiting atomic database provisioning. | `provisioning`, `provisioning_failed` |
| `provisioning` | Database transaction currently in-flight; row locked. Prevents concurrent replays. | `pending_email_verification`, `provisioning_failed` |
| `pending_email_verification` | Database records created; awaiting email confirmation link click. | `completed`, `expired` |
| `completed` | Email confirmed; `auth.users.email_confirmed_at IS NOT NULL`; tenant active. | Terminal State |
| `auth_failed` | GoTrue rejected credentials (e.g. invalid password or email format). | Safe Retry Allowed |
| `provisioning_failed` | Database provisioning failed; compensating rollback executed. | Safe Retry Allowed |
| `expired` | Verification link not clicked within 24 hours. | Cleaned by Reaper Job |

### 2.4 Server Crash Recovery & Safe Cleanup Invariants
1. **Never Delete Users with Memberships:**
   Before any `adminClient.auth.admin.deleteUser(userId)` is executed (in catch blocks or reaper jobs), the database invariant `private.is_user_eligible_for_cleanup(userId)` must return `TRUE`. It strictly verifies that:
   - The user has **ZERO** tenant memberships (`NOT EXISTS (SELECT 1 FROM tenant_memberships WHERE user_id = p_user_id)`).
   - The user is **NOT** a platform super admin (`is_super_admin = FALSE`).
   - The user is linked to an incomplete registration in `tenant_registrations`.
2. **Server Crash Recovery (The In-Flight Crash Problem):**
   If the server crashes *after* Auth user creation but *before* provisioning completes:
   - The registration record remains in `pending_provisioning` with `tenant_id IS NULL`.
   - On user retry: The server detects the existing pending registration for that email. It verifies that `auth_user_id` has no memberships via `is_user_eligible_for_cleanup()`. The server can safely clean the unverified identity and restart the provisioning cleanly.
   - On background reaper execution: A periodic reconciliation job identifies registrations in `pending_provisioning` or `provisioning` older than 1 hour with no tenant, marks them `expired`, and emits orphan IDs for cleanup.

---

## 3. SEQUENCE DIAGRAMS

### 3.1 Token-Gated Tenant Registration & Provisioning Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Company Owner (Browser)
    participant Web as Admin Web (Next.js)
    participant API as /api/auth/register-company
    participant Auth as Supabase Auth (GoTrue)
    participant DB as PostgreSQL (public & private)
    participant Email as Supabase SMTP / Email

    Owner->>Web: Submits Company & Owner Registration Form
    Web->>API: POST /api/auth/register-company (with idempotencyKey)
    Note over API: Step 1: Input Validation & Duplicate Checks
    API->>DB: Check duplicate email, company reg number & idempotency_key
    DB-->>API: Uniqueness Confirmed
    Note over API: Step 2: Generate 32-byte provisioningToken & SHA-256 hash
    API->>DB: INSERT tenant_registrations (status: 'pending_auth', provisioning_token_hash)
    
    Note over API: Step 3: Auth Identity Creation
    API->>Auth: adminClient.auth.admin.createUser({ email, password, email_confirm: false })
    alt Auth User Creation Fails
        Auth-->>API: Error (Invalid credentials / Rate limited)
        API->>DB: UPDATE tenant_registrations (status: 'auth_failed')
        API-->>Web: HTTP 400 Bad Request
        Web-->>Owner: Display user-friendly error
    else Auth User Creation Succeeds
        Auth-->>API: Returns auth_user_id
        API->>DB: UPDATE tenant_registrations (status: 'pending_provisioning', auth_user_id)
        
        Note over API: Step 4: Token-Gated Atomic Provisioning
        API->>DB: CALL public.provision_tenant_from_registration(registration_id, provisioning_token)
        alt Database Provisioning Throws Exception
            DB-->>API: Error (Rollback 100% of SQL mutations)
            Note over API: Safe Compensating Rollback
            API->>DB: SELECT private.is_user_eligible_for_cleanup(auth_user_id)
            alt User is Eligible (0 Memberships)
                API->>Auth: adminClient.auth.admin.deleteUser(auth_user_id)
            end
            API->>DB: UPDATE tenant_registrations (status: 'provisioning_failed')
            API-->>Web: HTTP 500 Provisioning Error
            Web-->>Owner: Display "Provisioning failed, safe retry available"
        else Database Provisioning Succeeds
            DB-->>API: Success { tenant_id, owner_membership_id, plan_id }
            API->>Auth: Trigger Email Verification Dispatch
            Auth->>Email: Send "Confirm Your Email" with secure token hash
            API-->>Web: HTTP 201 Created { registration_id, email, status: 'pending_email_verification' }
            Web-->>Owner: Redirect to /auth/verify-email
        end
    end
```

### 3.2 Email Verification & Activation Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Company Owner (Email Client)
    participant Web as Admin Web (Next.js /auth/callback)
    participant Auth as Supabase Auth (GoTrue)
    participant API as /api/auth/activate-tenant
    participant DB as PostgreSQL (public & private)

    Owner->>Web: Clicks link: /auth/callback?token_hash=xyz&type=signup
    Web->>Auth: supabase.auth.verifyOtp({ token_hash, type: 'signup' })
    Auth-->>Web: Session Established (email_confirmed_at = NOW())
    
    Web->>API: POST /api/auth/activate-tenant (with Auth Session Cookie)
    API->>DB: SELECT email_confirmed_at FROM auth.users WHERE id = auth.uid()
    alt Email Not Confirmed
        DB-->>API: email_confirmed_at IS NULL
        API-->>Web: HTTP 403 Forbidden (Email not verified)
        Web-->>Owner: Redirect to /auth/verify-email
    else Email Confirmed
        API->>DB: UPDATE tenant_registrations SET status = 'completed', activated_at = NOW()
        API->>DB: INSERT platform_audit_logs (action: 'TENANT_ACTIVATED')
        DB-->>API: Confirmation Success
        API-->>Web: HTTP 200 OK
        Web-->>Owner: Redirect to /auth/verified?status=success -> /dashboard
    end
```

---

## 4. DEDICATED INITIAL PROVISIONING AUTHORIZATION MECHANISM

### 4.1 Deficiencies of Generic `is_billing_or_admin()`
In Stage 1/2 review, the check `IF NOT private.is_billing_or_admin() THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;` was critically evaluated:
1. **Direct Database Connection Mismatch:** Under direct PostgreSQL connections (e.g. `DATABASE_URL` as user `postgres`), `current_setting('role')` returns `'postgres'`, which is NOT in `('service_role', 'supabase_admin')`. Direct administrative scripts would fail authorization.
2. **Unrestricted Service-Role RPC Threat:** A generic public endpoint taking arbitrary parameters callable by any service-role holder could be abused to generate arbitrary tenants without an audit trail or registration lifecycle.

### 4.2 Dedicated Authorization Helper: `private.can_execute_tenant_provisioning()`
A dedicated authorization helper explicitly validates provisioning credentials across both environments:
```sql
CREATE OR REPLACE FUNCTION private.can_execute_tenant_provisioning()
RETURNS BOOLEAN
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_role TEXT;
    v_jwt_role TEXT;
BEGIN
    -- 1. Direct PostgreSQL local session role (supports service_role, supabase_admin, postgres)
    BEGIN
        v_role := pg_catalog.current_setting('role', TRUE);
    EXCEPTION WHEN OTHERS THEN
        v_role := NULL;
    END;

    IF v_role IN ('service_role', 'supabase_admin', 'postgres') THEN
        RETURN TRUE;
    END IF;

    -- 2. PostgREST JWT claim role
    BEGIN
        v_jwt_role := pg_catalog.current_setting('request.jwt.claims', TRUE)::jsonb->>'role';
    EXCEPTION WHEN OTHERS THEN
        v_jwt_role := NULL;
    END;

    IF v_jwt_role IN ('service_role', 'supabase_admin') THEN
        RETURN TRUE;
    END IF;

    -- 3. Platform Super Admin
    IF private.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
```

### 4.3 Elimination of Reusable Public Provisioning Endpoints
The previous free-form RPC function `public.provision_tenant_account` has been replaced by:
```sql
public.provision_tenant_from_registration(
    p_registration_id UUID,
    p_provisioning_token VARCHAR
)
```
- **Takes NO Company Details:** Company name, registration number, address, phone numbers, and plan choices cannot be injected at the RPC layer; they are read directly from the locked `tenant_registrations` row.
- **Takes NO Tenant ID or Role ID:** IDs are generated securely within the function.
- **Cryptographic Gate:** Execution requires providing the exact plaintext `p_provisioning_token` that matches `v_reg.provisioning_token_hash`.
- **Single-Use Burn:** The status is immediately updated to `'provisioning'` upon lock, preventing concurrent executions or re-runs.
- **Revoked from Public:**
  ```sql
  REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM anon;
  REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM authenticated;
  GRANT EXECUTE ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) TO service_role;
  ```

---

## 5. SUBSCRIPTION PLANS: PILOT ACTIVE & PROVISIONAL PLACEHOLDERS

### 5.1 Business Sign-Off Boundary
Commercial pricing, fleet quotas, user seats, and branch limits are not yet formally signed off by DW Transport commercial leadership.

To ensure safety:
1. **`Pilot` Tier is ACTIVE (`is_active = TRUE`):** Formally designated for the DW Transport pilot company (`monthly_fee_lkr = 0.00`, 10 vehicles, 20 users, 3 branches, 5120 MB storage).
2. **Commercial Tiers are DEACTIVATED (`is_active = FALSE`):** Seeded with provisional placeholders so database relations are intact, but **deactivated** so no user or automated billing workflow can select or activate an unapproved commercial tier.

### 5.2 Subscription Matrix & Required Business Decisions

| Tier Name | Status in DB | Monthly Fee (LKR) | Vehicles | Users | Branches | Storage | Business Approval Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`Pilot`** | **`ACTIVE`** | `0.00` | 10 | 20 | 3 | 5,120 MB | **Approved for initial pilot operations.** |
| **`Commercial_Tier_1_Provisional`** | **`DEACTIVATED`** | `0.00 [PLACEHOLDER]` | 3 | 5 | 1 | 2,048 MB | **Pending business approval on entry pricing.** |
| **`Commercial_Tier_2_Provisional`** | **`DEACTIVATED`** | `0.00 [PLACEHOLDER]` | 10 | 20 | 3 | 10,240 MB | **Pending business approval on mid-tier pricing.** |
| **`Commercial_Tier_3_Provisional`** | **`DEACTIVATED`** | `0.00 [PLACEHOLDER]` | 50 | 100 | 10 | 51,200 MB | **Pending business approval on enterprise pricing.** |

---

## 6. TENANT STAFF INVITATIONS LIFECYCLE & SECURITY

### 6.1 Invitation Lifecycle States
```
     +-------------------+
     |      pending      | <--- 7-day TTL (expires_at)
     +---------+---------+
               |
       +-------+-------+
       |               |
       v               v
+--------------+ +-----------+
|   accepted   | |  revoked  | (Admin revokes before acceptance)
+--------------+ +-----------+
       |
       +---> [expired] (Current time > expires_at)
```

### 6.2 Verified Invitation Acceptance (`public.accept_tenant_invitation`)
1. **Verified Email Match:** Requires caller to be authenticated (`auth.uid() IS NOT NULL`). Asserts `LOWER(caller_profile_email) == LOWER(invitation.email)`.
2. **Cryptographic Token Hash:** Computes `encode(digest(p_token, 'sha256'), 'hex')` and queries `public.tenant_invitations WHERE token_hash = v_token_hash`.
3. **Revocation & Expiration Check:** Explicitly checks and rejects `revoked` and `expired` invitations.
4. **Server-Controlled Scope:** Role and branch assignments are sourced strictly from the pre-existing invitation record. The client passes zero role or branch IDs.
5. **No Owner or Super Admin Escalation:** Trigger `trg_enforce_tenant_invitation_invariants` rejects any invitation created for `tenant_owner` or `super_admin`.
6. **Idempotent Acceptance:** If the user is already an active member of the tenant with the assigned role, the function returns idempotent success rather than failing.

---

## 7. MIGRATION 023 DETAILED SPECIFICATION & COLUMN VERIFICATION

The draft file `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql` was audited against the live PostgreSQL 17 schema:

| Table | Operation in Migration 023 | Schema Verification Details |
| :--- | :--- | :--- |
| `public.subscription_plans` | `INSERT ... ON CONFLICT (tier_name)` | All 7 columns verified against Migration 001. |
| `public.subscription_plan_features` | `INSERT ... ON CONFLICT DO NOTHING` | All 5 columns verified against Migration 001. |
| `public.permission_definitions` | `INSERT ... ON CONFLICT (module, action)` | All 4 columns verified against Migration 002. |
| `public.tenants` | `INSERT INTO public.tenants` | All 15 columns verified against Migration 001. |
| `public.tenant_roles` | `INSERT INTO public.tenant_roles` | 9 default roles provisioned; unique `(tenant_id, role_key)`. |
| `public.profiles` | `INSERT ... ON CONFLICT (id)` | Correctly sets `is_super_admin = FALSE`, `account_status = 'active'`. |
| `public.tenant_memberships` | `INSERT INTO public.tenant_memberships` | Verified foreign keys to `tenants`, `profiles`, `tenant_roles`. |
| `public.business_profile` | `INSERT INTO public.business_profile` | Verified columns (`company_name`, `registration_number`, `tax_identification_number`, `primary_phone`, `email`, `address_line1`, `city`, `province`, `postal_code`). Corrected previous bug (removed non-existent `legal_name`). |
| `public.tenant_subscriptions` | `INSERT INTO public.tenant_subscriptions` | Verified columns against Migration 017. |
| `public.platform_audit_logs` | `INSERT INTO public.platform_audit_logs` | Verified exact column schema (`actor_id`, `actor_email`, `action`, `target_entity`, `target_id`, `tenant_id`, `changes`). Corrected previous bug (aligned with Migration 001). |

---

## 8. STAGE 2 REVIEW GATE DECLARATION

- Stage 2 Migration 023 Rebuild is **COMPLETE & INTERNALLY CONSISTENT**.
- All 54 top-level SQL statements in `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql` have been validated using the genuine PostgreSQL `libpg_query` AST parser.
- All 6 deep structural verification checks (AST parse, column/value count parity, duplicate detection, active-flag audit, fixed search_path, least privilege) pass with zero errors.
- It is explicitly acknowledged that parser validation alone does not prove runtime correctness on live PostgreSQL; runtime execution is deferred strictly to Stage 3 upon owner authorization.
- Migration 023 is **NOT APPLIED** to any database.
- Historical migrations 001–022 remain 100% immutable.
- Application source code has not been modified.
- Production project remains untouched and unlinked.

### Final Gate Status:
**READY FOR OWNER FINAL REVIEW**
