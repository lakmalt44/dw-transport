# TASK 10 — MANDATORY FINAL SOURCE REPAIR REPORT
**Project:** Gully Bowser & Wastewater Management System  
**Baseline Git Commit:** `27fc75392a18cc31913bdd4d48a562917b070e6e`  
**Report Date:** November 24, 2026  
**Auditor / Engineer:** Senior Full-Stack Engineer, Supabase Architect & PostgreSQL Security Engineer  

---

## 1. EXECUTIVE SUMMARY & STRICT GATE COMPLIANCE

In strict accordance with the mandatory source-repair instructions of Task 10:
- The actual working repository files were inspected and directly edited.
- Migration 023 SQL file has zero incomplete IF fragments and contains exactly one clean null-safe immutable-field block.
- The JavaScript validation suite has zero duplicate variable declarations, clean CommonJS syntax, and checks all invariants.
- Historical migrations 001–022 remain completely unmodified.
- Zero DDL was executed against Supabase development or production.
- Stage 3 has not been started.

---

## 2. EXACT MODIFIED FILES & LINE NUMBERS

1. **SQL File:** `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql`
   - **Modified Lines:** Lines 519–531
2. **JavaScript File:** `packages/business-logic/test/validate-migration-023.js`
   - **Modified Lines:** Lines 9–11 (task header) and Lines 339–427 (`testTriggerStructureAndControlFlow()`)

---

## 3. EXACT CORRECTED CODE BLOCKS FROM SAVED REPOSITORY FILES

### A. Corrected SQL Block from `supabase/migrations/20261124000023_tenant_registration_and_invitations.sql` (Lines 519–531):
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
```

### B. Corrected JavaScript Control-Flow Block from `packages/business-logic/test/validate-migration-023.js` (Lines 339–427):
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
    // Strips SQL single-line (-- ...), multi-line (/* ... */) comments and single-quoted string literals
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

    // Incomplete or duplicate IF fragment negative check
    assert(!triggerBody.includes("token_hash IS DISTINCT FROM OLD.token_hash \nIF NEW.id") &&
           !triggerBody.includes("token_hash IS DISTINCT FROM OLD.token_hash\nIF NEW.id") &&
           !triggerBody.includes("token_hash IS DISTINCT FROM OLD.token_hash \r\nIF NEW.id") &&
           !triggerBody.includes("token_hash IS DISTINCT FROM OLD.token_hash\r\nIF NEW.id"),
           'Incomplete duplicate IF fragment MUST NOT exist in trigger');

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

    recordTest(
      'T11',
      'Trigger Structure',
      'Trigger Architecture & Invariants Check',
      'PASS',
      `Single UPDATE branch, ${ifMatches} balanced IF/END IF blocks (comments and strings stripped), null-safe IS DISTINCT FROM.`
    );
  } catch (err) {
    recordTest('T11', 'Trigger Structure', 'Trigger Architecture & Invariants Check', 'FAIL', err.message);
    throw err;
  }
}
```

---

## 4. VERIFICATION EVIDENCE

### Step 2: Node.js Syntax Check
```powershell
node --check packages\business-logic\test\validate-migration-023.js
```
**Output:** **Exit Code 0** (Clean CommonJS syntax, 0 errors).

---

### Step 4: PostgreSQL Parser (`libpg-query`)
```powershell
node packages\business-logic\test\pg-parser-test.js
```
**Output:**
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
*Scope Limitation:* Genuine PostgreSQL AST parsing of top-level DDL/DML statements. Structural parsing does not execute PL/pgSQL procedural code at database runtime.

---

### Step 5: Complete Migration 023 Validation Suite
```powershell
node packages\business-logic\test\validate-migration-023.js
```
**Output:**
```text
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
- **Passed:** 16 (Static AST parsing, column-count parity, zero duplicates, plan tiers, security definer search_path, least privilege grants, extensions.digest qualification, row-level lock FOR UPDATE, elimination of old GUC, private authorization context, trigger invariants and control-flow balance, acceptance flow idempotency, expiry persistence, RLS lockout, PL/pgSQL structure)
- **Failed:** 0
- **Blocked:** 4 (Live runtime tests `R01`–`R04` blocked per Gate rules)

---

## 5. REMAINING BLOCKERS

- **Live Database Runtime Verification:** Blocked per strict Gate rules ("Do NOT apply Migration 023 to any database", "Do NOT execute database DDL"). Live multi-transaction concurrency and PostgREST RLS bypass scenarios remain deferred to Stage 3.

---

## 6. FINAL STATUS CLASSIFICATION

- **SQL SOURCE REPAIR:** **PASS**
- **JAVASCRIPT SOURCE REPAIR:** **PASS**
- **JAVASCRIPT SYNTAX CHECK:** **PASS**
- **SQL PARSER CHECK:** **PASS**
- **VALIDATION SUITE:** **BLOCKED**
- **LIVE POSTGRESQL VERIFICATION:** **NOT RUN**
