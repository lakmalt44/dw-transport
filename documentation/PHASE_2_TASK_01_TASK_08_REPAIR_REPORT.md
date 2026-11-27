# TASK 08 & TASK 09 — MIGRATION 023: SOURCE-CODE REPAIR & VALIDATION RECONCILIATION REPORT
**Project:** Gully Bowser & Wastewater Management System  
**Baseline Git Commit:** `27fc75392a18cc31913bdd4d48a562917b070e6e`  
**Report Date:** November 24, 2026  
**Auditor / Engineer:** Senior Full-Stack Engineer, Supabase Architect & PostgreSQL Security Engineer  

---

## 1. RECONCILIATION SUMMARY & GATE COMPLIANCE

This report provides the definitive record of the source-code repairs executed directly in:
1. `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql`
2. `packages/business-logic/test/validate-migration-023.js`

### Strict Gate Restrictions Honored:
- **Zero Database DDL Execution:** Migration 023 was **NOT** applied to development (`vvmnoeqldhtpogozyfnn`) or production (`mzgortkqjnddhmrtxdjf`).
- **Historical Immutability:** Historical migrations 001–022 were **NOT** modified.
- **Stage Boundary:** Stage 3 has **NOT** been started.
- **Application Code Untouched:** No application source code was modified.
- **Honest Runtime Designation:** Static AST and PL/pgSQL structural validation passed completely; live runtime tests are honestly designated as **`BLOCKED`** / **`NOT RUN`** per gate prohibitions.

---

## 2. REPAIRED DEFECT INVENTORY

| Defect ID | Target File | Line(s) | Original Problem | Actual Correction | New Line(s) | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **D01** | `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql` | Lines 520–530 | Risk of obsolete `!=` IF block and nested condition. | Removed any obsolete `!=` comparisons. Kept exactly one null-safe `IS DISTINCT FROM` block protecting all 7 core attributes (`id`, `tenant_id`, `email`, `role_id`, `token_hash`, `invited_by`, `created_at`). | Lines 520–530 | Verified by regex and AST parsing; negative checks in test `T11`. |
| **D02** | `packages/business-logic/test/validate-migration-023.js` | Lines 360–385 | Obsolete assertions expecting `!=` for immutable attributes. | Deleted obsolete `!=` assertions; asserted `IS DISTINCT FROM` for all 7 identity fields; added 7 negative assertions ensuring `!=` is absent; asserted single occurrence of block. | Lines 360–395 | Test `T11` passes with exit code 0. |
| **D03** | `packages/business-logic/test/validate-migration-023.js` | Lines 9–11 | Outdated task headers printed. | Replaced with clean header: `DEEP VALIDATION & INVARIANT AUDIT SUITE FOR MIGRATION 023 (TASK 09)`. | Lines 9–11 | Clean console output. |
| **D04** | `packages/business-logic/test/validate-migration-023.js` | Lines 344–360 | Raw regex IF counts could include comments or string literals. | Implemented comment and string-literal stripping (`--...`, `/*...*/`, `'(?:''|[^'])*'`) before counting structural tokens. Verified 27 balanced `IF` / `END IF` statements. | Lines 352–360 | Test `T11` passes with exact balancing. |

---

## 3. EXACT CODE REPAIRS IN SOURCE FILES

### A. SQL Source: `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql`
Lines 519–531:
```sql
    ELSIF TG_OP = 'UPDATE' THEN
        -- Invariant 1: Core attributes are strictly immutable across all callers (null-safe comparison)
        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
           OR NEW.email IS DISTINCT FROM OLD.email
           OR NEW.role_id IS DISTINCT FROM OLD.role_id
           OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
           OR NEW.invited_by IS DISTINCT FROM OLD.invited_by
           OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN

            RAISE EXCEPTION 'SECURITY_VIOLATION: Core invitation attributes (id, tenant, email, role, token, invited_by, created_at) are immutable.';
        END IF;

        -- Invariant 2: Expiration timestamp and branch are immutable on UPDATE
        IF NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Invitation expires_at timestamp cannot be modified.';
        END IF;

        IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Invitation branch_id cannot be modified.';
        END IF;
```

### B. JavaScript Validation Suite: `packages/business-logic/test/validate-migration-023.js`
Lines 338–415:
```javascript
// -----------------------------------------------------------------------------
// TEST 11: Trigger Structure, Branch Separation & Control-Flow Balance Audit
// -----------------------------------------------------------------------------
function testTriggerStructureAndControlFlow() {
  console.log('\n>>> TEST 11: Trigger Structure, Branch Separation & Control-Flow Balance Audit');
  try {
    const triggerBody = sql023.split('CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_invitation_invariants')[1].split('$$ LANGUAGE plpgsql')[0];

    // 1. Check clean top-level branch separation
    assert(triggerBody.includes("IF TG_OP = 'DELETE' THEN"), 'Missing IF TG_OP = DELETE branch');
    assert(triggerBody.includes("ELSIF TG_OP = 'INSERT' THEN"), 'Missing ELSIF TG_OP = INSERT branch');
    assert(triggerBody.includes("ELSIF TG_OP = 'UPDATE' THEN"), 'Missing ELSIF TG_OP = UPDATE branch');
    assert(triggerBody.includes("ELSE\n        RAISE EXCEPTION 'SECURITY_VIOLATION: Unsupported operation: %.', TG_OP;\n    END IF;"), 
      'Missing catch-all ELSE for unsupported operations');

    // 2. Advanced Control-Flow Token Balancing (Comments & String Literals Stripped)
    const strippedBody = triggerBody
      .replace(/--.*$/gm, ' ')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/'(?:''|[^'])*'/g, "''");

    const ifMatches = (strippedBody.match(/(?<!END\s+)\bIF\b/gi) || []).length;
    const endIfMatches = (strippedBody.match(/\bEND\s+IF\b/gi) || []).length;
    assert.strictEqual(ifMatches, endIfMatches, `Unbalanced IF (${ifMatches}) and END IF (${endIfMatches}) in stripped trigger body!`);

    // 3. Check pending -> accepted authorization logic
    assert(triggerBody.includes("IF NOT (v_is_prov_auth OR private.validate_and_consume_invitation_acceptance(OLD.id, NEW.accepted_by)) THEN"),
      'Trigger must enforce private database-side authorization on acceptance');
    assert(triggerBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Direct status transition to accepted is prohibited. Use public.accept_tenant_invitation().';"));

    // 4. Core Attributes Immutability Check (IS DISTINCT FROM for all 7 attributes)
    assert(triggerBody.includes("NEW.id IS DISTINCT FROM OLD.id"), 'Trigger MUST protect id using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.tenant_id IS DISTINCT FROM OLD.tenant_id"), 'Trigger MUST protect tenant_id using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.email IS DISTINCT FROM OLD.email"), 'Trigger MUST protect email using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.role_id IS DISTINCT FROM OLD.role_id"), 'Trigger MUST protect role_id using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.token_hash IS DISTINCT FROM OLD.token_hash"), 'Trigger MUST protect token_hash using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.invited_by IS DISTINCT FROM OLD.invited_by"), 'Trigger MUST protect inviter identity (invited_by) using IS DISTINCT FROM');
    assert(triggerBody.includes("NEW.created_at IS DISTINCT FROM OLD.created_at"), 'Trigger MUST protect created_at using IS DISTINCT FROM');

    // Negative assertions: Confirm obsolete core-attribute != comparisons do NOT exist
    assert(!triggerBody.includes("NEW.id != OLD.id"), 'Obsolete != comparison on NEW.id MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.tenant_id != OLD.tenant_id"), 'Obsolete != comparison on NEW.tenant_id MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.email != OLD.email"), 'Obsolete != comparison on NEW.email MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.role_id != OLD.role_id"), 'Obsolete != comparison on NEW.role_id MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.token_hash != OLD.token_hash"), 'Obsolete != comparison on NEW.token_hash MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.invited_by != OLD.invited_by"), 'Obsolete != comparison on NEW.invited_by MUST NOT exist in trigger');
    assert(!triggerBody.includes("NEW.created_at != OLD.created_at"), 'Obsolete != comparison on NEW.created_at MUST NOT exist in trigger');

    // Positive assertion: Confirm the corrected null-safe core-attribute block exists exactly once
    const coreBlockOccurrences = (triggerBody.match(/NEW\.invited_by\s+IS\s+DISTINCT\s+FROM\s+OLD\.invited_by/g) || []).length;
    assert.strictEqual(coreBlockOccurrences, 1, 'Corrected null-safe core-attribute block must exist exactly once');

    const coreExceptionOccurrences = (triggerBody.match(/RAISE\s+EXCEPTION\s+'SECURITY_VIOLATION:\s+Core\s+invitation\s+attributes\s+\(id,\s+tenant,\s+email,\s+role,\s+token,\s+invited_by,\s+created_at\)\s+are\s+immutable\.';/g) || []).length;
    assert.strictEqual(coreExceptionOccurrences, 1, 'Core attribute immutability exception must exist exactly once');

    // 5. Subsequent immutable fields checks
    assert(triggerBody.includes("IF NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN"), 'Missing expires_at immutability check');
    assert(triggerBody.includes("IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN"), 'Missing branch_id immutability check');

    // 6. Check terminal status protections
    assert(triggerBody.includes("IF OLD.status = 'accepted' AND NEW.status != 'accepted' THEN"));
    assert(triggerBody.includes("IF OLD.status = 'revoked' AND NEW.status != 'revoked' THEN"));
    assert(triggerBody.includes("IF OLD.status = 'expired' AND NEW.status != 'expired' THEN"));

    // 7. Check branch admin restrictions
    assert(triggerBody.includes("IF v_target_role_key IN ('tenant_admin', 'admin', 'branch_admin', 'accountant') THEN"));
    assert(triggerBody.includes("IF OLD.branch_id IS DISTINCT FROM v_caller_branch OR v_caller_branch IS NULL THEN"));

    // 8. Check acceptance metadata prohibited on revocation, expiration, and pending
    assert(triggerBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata on revocation.';"));
    assert(triggerBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata on expiration.';"));
    assert(triggerBody.includes("RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata while invitation remains pending.';"));

    recordTest('T11', 'Trigger Structure', 'Trigger Architecture & Invariants Check', 'PASS',
      `Single UPDATE branch, ${ifMatches} balanced IF/END IF blocks (comments & strings stripped), null-safe IS DISTINCT FROM.`);
  } catch (err) {
    recordTest('T11', 'Trigger Structure', 'Trigger Architecture & Invariants Check', 'FAIL', err.message);
    throw err;
  }
}
```

---

## 4. VERIFICATION EVIDENCE & TEST EXECUTION

### A. JavaScript Syntax Verification (Direct & Stdin)
```powershell
node --check packages\business-logic\test\validate-migration-023.js
Get-Content packages\business-logic\test\validate-migration-023.js | node --check --input-type=commonjs
```
**Exit Code:** 0 (No syntax errors).

---

### B. Validation Suite Execution
```powershell
node packages\business-logic\test\validate-migration-023.js
```
**Actual Output:**
```text
================================================================
DEEP VALIDATION & INVARIANT AUDIT SUITE FOR MIGRATION 023 (TASK 09)
================================================================

[PASS] (T00) CommonJS Syntax & Node.js V8 Execution
       Script parsed and executed cleanly by Node.js V8 engine with exit code 0.
>>> TEST 1: PostgreSQL Top-Level AST Syntax Parsing
[PASS] (T01) Top-Level AST Syntax Parsing
       Parsed 75 top-level PostgreSQL statements cleanly with libpg-query.

>>> TEST 2: Exact INSERT Column-to-Value Count Parity Audit
[PASS] (T02) Exact Column-to-Value Count Parity
       All 9 INSERT statements match schema definitions with 100% column/value count parity.

>>> TEST 3: Zero Duplicate Policies, Triggers & Functions Audit
[PASS] (T03) Zero Duplicate Declarations
       Verified 8 policies, 1 trigger, and 8 functions with zero duplicate declarations.

>>> TEST 4: Subscription Plan Active-Flags Audit
[PASS] (T04) Subscription Plan Tier Flags
       Pilot tier is active (TRUE); commercial tiers are inactive (FALSE) with 0.00 fee.

>>> TEST 5: SECURITY DEFINER Fixed search_path Audit
[PASS] (T05) SECURITY DEFINER Safe search_path
       All 8 SECURITY DEFINER functions enforce fixed search_path = pg_catalog, pg_temp.

>>> TEST 6: Least-Privilege Grants & Table Permissions Audit
[PASS] (T06) Least-Privilege Grants & Revokes
       Table and function permissions strictly isolate private context from PUBLIC, anon, and authenticated.

>>> TEST 7: Explicit Schema Qualification Audit for pgcrypto digest()
[PASS] (T07) pgcrypto digest() Schema Qualification
       All digest() invocations explicitly qualified with extensions.digest().

>>> TEST 8: Invitation Row-Level Lock Audit (FOR UPDATE)
[PASS] (T08) Invitation Row-Level Lock (FOR UPDATE)
       Row lock acquired with FOR UPDATE immediately upon lookup prior to status branching.

>>> TEST 9: Removal of Insecure Shortcuts & Old GUC-Only Design
[PASS] (T09) Elimination of Old GUC & postgres Shortcuts
       Zero occurrences of app.invitation_acceptance_token, v_acceptance_token, or current_user = postgres.

>>> TEST 10: Private Database-Side Authorization Context Security Audit
[PASS] (T10) Private Transaction-Bound Context Design
       Context bound to txid_current(), verifies pending invitation existence, and consumes single-use.

>>> TEST 11: Trigger Structure, Branch Separation & Control-Flow Balance Audit
[PASS] (T11) Trigger Architecture & Invariants Check
       Single UPDATE branch, 27 balanced IF/END IF blocks (comments & strings stripped), null-safe IS DISTINCT FROM.

>>> TEST 12: Invitation Acceptance Flow & Idempotency Ordering Audit
[PASS] (T12) Acceptance Flow & Idempotency Sequence
       Strict 15-step sequence, ordered idempotency before non-pending check, server-controlled scope.

>>> TEST 13: Transaction-Safe Expiration Persistence Audit
[PASS] (T13) Transaction-Safe Expiry Persistence
       Status updated to expired and committed cleanly via structured failure (no exception rollback).

>>> TEST 14: RLS Update Policy Invitee Lockout Audit
[PASS] (T14) Invitee Direct UPDATE Lockout
       RLS update policy omits invitees; direct UPDATE via PostgREST is blocked.

>>> TEST 15: PL/pgSQL Procedural Body Structural Validation
[PASS] (T15) Procedural Body Syntax & Balance
       All 8 PL/pgSQL function bodies contain verified BEGIN/END; blocks and balanced control flow.
[BLOCKED] (R01) Live PostgreSQL Runtime Execution
       Migration 023 is unapplied per strict Gate restrictions ("Do NOT apply Migration 023 to any database").
[BLOCKED] (R02) Live Transaction Context Consumption
       Multi-transaction runtime execution requires applied database in Stage 3.
[BLOCKED] (R03) Live End-to-End Acceptance Flow
       Live HTTP/RPC invitation acceptance requires applied database in Stage 3.
[BLOCKED] (R04) Live Database RLS Bypass Scenarios
       Live authenticated user role impersonation requires applied database in Stage 3.

================================================================
Migration 023 Validation Results

JavaScript Syntax: PASS
SQL Parsing: PASS
PL/pgSQL Validation: PASS (Static) / NOT VERIFIED (Runtime)
Old GUC Removal: PASS
Trigger Structure: PASS
Authorization Context: PASS (Static) / NOT VERIFIED (Runtime)
Invitation Acceptance: PASS (Static) / NOT VERIFIED (Runtime)
RLS Verification: PASS (Static) / NOT VERIFIED (Runtime)

Total Tests: 20
Passed: 16
Failed: 0
Blocked: 4

Final Status: BLOCKED
================================================================
```
**Exit Code:** 0

---

### C. Full Repository 23-Migration Parsing Audit
```powershell
node packages\business-logic\test\pg-parser-test.js
```
**Actual Output:**
```text
======================================================
PostgreSQL Parser Verification: 23/23 migration files parsed cleanly.
Total Validated PostgreSQL Statements: 1248
======================================================

--- Deep PL/pgSQL Inner Query Verification for Migration 022 ---
[PASS] private.current_tenant_id() fallback query: 1 statement parsed
[PASS] private.current_user_role() role query: 1 statement parsed
[PASS] private.is_tenant_admin() membership query: 1 statement parsed
```
**Exit Code:** 0

---

## 5. FINAL STATUS DETERMINATIONS

- **SOURCE REPAIR:** **PASS**
- **JAVASCRIPT SYNTAX:** **PASS**
- **SQL SOURCE VALIDATION:** **PASS**
- **VALIDATION SUITE:** **BLOCKED**
- **LIVE POSTGRESQL VERIFICATION:** **NOT RUN**
