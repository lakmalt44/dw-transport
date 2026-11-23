# SECURITY REGRESSION TEST MATRIX
## Gully Bowser & Wastewater Management System — Test Coverage & Assertion Trace

**Document Version:** 1.0.0  
**Test Suite File:** [packages/business-logic/test/database-and-security.test.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/business-logic/test/database-and-security.test.js)  
**Test Runner:** [packages/business-logic/test/run-all-tests.js](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/packages/business-logic/test/run-all-tests.js)  
**Total Assertions:** 79 Passed, 0 Failed, 1 Blocked (Live DB)  

---

## 1. TEST SUITE ARCHITECTURE & EXECUTION SUMMARY

The test suite systematically validates every security boundary, schema rule, trigger invariant, and RLS predicate across the 97 tables and 22 SQL migrations.

### Test Category Breakdown:
1. **Static SQL AST & Migration Schema Analysis:** 15 assertions
2. **Domain Logic & Invariant Simulations:** 35 assertions
3. **Business Document & Letterhead Engine Unit Tests:** 12 assertions
4. **Employee Lifecycle & Account Security Unit Tests:** 17 assertions
5. **Live PostgreSQL Network Integration:** 1 check (`[BLOCKED]`)

---

## 2. DETAILED REGRESSION TEST MATRIX

| Test ID | Test Name / Scenario | Target Entity | Category | Expected Result | Actual Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **T-01** | Migration File Ordering & Count | Migrations 001–022 | Static AST | Exactly 22 SQL files in order | **PASS** |
| **T-02** | 97 Unique Relational Tables | Schema Definition | Static AST | Exactly 97 unique tables defined | **PASS** |
| **T-03** | 100% Primary Key Enforcement | Schema Definition | Static AST | 97/97 tables declare PRIMARY KEY | **PASS** |
| **T-04** | 89 Direct Tenant Foreign Keys | Schema Definition | Static AST | 89 direct tables declare tenant FK | **PASS** |
| **T-05** | 100% RLS Enablement | Table Security | Static AST | 97/97 tables declare ENABLE RLS | **PASS** |
| **T-06** | 100% FORCE RLS Enforcement | Table Security | Static AST | 97/97 tables declare FORCE RLS | **PASS** |
| **T-07** | SQL Syntax Keyword Validation | Migration 022 | Static AST | Zero pg_catalog.nullif/coalesce calls | **PASS** |
| **T-08** | Multi-Tenant Fail-Closed Resolution | `auth.current_tenant_id` | Static AST | Returns NULL on ambiguity; index declared | **PASS** |
| **T-09** | Subscription Trigger BEFORE DELETE | `trg_enforce_subscription` | Static AST | Returns OLD on DELETE, NEW on INSERT | **PASS** |
| **T-10** | Cross-Tenant Referential Triggers | 12 Operational Tables | Static AST | Triggers attached to all 12 tables | **PASS** |
| **T-11** | Membership Trigger DELETE Behavior | `tenant_memberships` | Static AST | Evaluates OLD on DELETE | **PASS** |
| **T-12** | Payment Dual-Crew Branch RLS | `public.payments` | Static AST | Checks collector & job crew branches | **PASS** |
| **T-13** | Field Worker Column Immutability | `public.jobs` | Static AST | Prohibits rate & crew modifications | **PASS** |
| **T-14** | Role Key Canonical Normalization | `auth.current_user_role` | Static AST | Normalizes admin to tenant_admin | **PASS** |
| **T-15** | Static Policy Predicate Audit | Migrations 018–022 | Static AST | 100% tenant policies check active acct | **PASS** |
| **S-01** | Cross-Tenant SELECT Isolation | Tenant Operational Data| Simulation | Foreign tenant read denied | **PASS** |
| **S-02** | Cross-Tenant INSERT Isolation | Tenant Operational Data| Simulation | Foreign tenant insert denied | **PASS** |
| **S-03** | Cross-Tenant UPDATE & Re-Homing | Tenant Operational Data| Simulation | Modifying foreign record or tenant_id denied | **PASS** |
| **S-04** | Cross-Tenant DELETE Isolation | Tenant Operational Data| Simulation | Foreign tenant delete denied | **PASS** |
| **S-05** | Cross-Branch SELECT Scoping | `public.jobs` / Fleet | Simulation | Branch Admin cannot see foreign branch | **PASS** |
| **S-06** | Cross-Branch INSERT Scoping | `public.jobs` / Fleet | Simulation | Branch Admin cannot insert foreign branch | **PASS** |
| **S-07** | Cross-Branch UPDATE Scoping | `public.jobs` / Fleet | Simulation | USING and WITH CHECK deny foreign branch | **PASS** |
| **S-08** | Cross-Branch DELETE Scoping | `public.jobs` / Fleet | Simulation | Branch Admin cannot delete foreign branch | **PASS** |
| **S-09** | NULL Branch Access Fail-Closed | Branch Helper | Simulation | NULL branch returns false for branch staff | **PASS** |
| **S-10** | Unassigned Job Triage Rule | `public.jobs` | Simulation | Unassigned jobs reserved for Tenant Admin | **PASS** |
| **S-11** | Dual-Crew Branch Access | `public.jobs` | Simulation | Permits both driver and helper branches | **PASS** |
| **S-12** | Branch Admin Role Escalation | `tenant_memberships` | Simulation | Branch Admin cannot grant executive roles | **PASS** |
| **S-13** | Membership Branch Reassignment | `tenant_memberships` | Simulation | Branch Admin cannot move member to branch | **PASS** |
| **S-14** | Subscription Plan Tampering | `tenant_subscriptions` | Simulation | Tenant Admin cannot alter plan_id | **PASS** |
| **S-15** | Subscription Status Tampering | `public.tenants` | Simulation | Tenant Admin cannot alter status or grace | **PASS** |
| **S-16** | Subscription BEFORE DELETE Purge | `tenant_subscriptions` | Simulation | Authorized billing role returns OLD | **PASS** |
| **S-17** | SaaS Billing Read Permissions | `subscription_invoices` | Simulation | Tenant Admin views own; drivers blind | **PASS** |
| **S-18** | Helper Function Tenant Privacy | `get_employee_branch_id`| Simulation | Returns NULL across tenant boundaries | **PASS** |
| **S-19** | Multi-Tenant Unambiguous Default | `auth.current_tenant_id`| Simulation | Selects default; fails closed on ambiguity | **PASS** |
| **S-20** | Invalid Tenant Claim Rejection | `auth.current_tenant_id`| Simulation | Stale/forged claim fails closed (NULL) | **PASS** |
| **S-21** | Blocked Account Token Rejection | `auth.is_account_active` | Simulation | Unexpired JWT rejected if account blocked | **PASS** |
| **S-22** | Read-Only Subscription Writes | Tenant Mutating Operations| Simulation | Read-only mode blocks INSERT/UPDATE/DELETE | **PASS** |
| **S-23** | Billing Webhook Session Auth | PostgreSQL Session Role | Simulation | `service_role` session authorized | **PASS** |
| **S-24** | Billing Webhook JWT Auth | PostgREST JWT Claim | Simulation | `service_role` JWT claim authorized | **PASS** |
| **S-25** | Super Admin Cross-Tenant Audit | System Administration | Simulation | Super Admin bypasses with audit logging | **PASS** |
| **S-26** | Permissive OR Bypass Elimination | RLS Policy Cleanup | Simulation | 81 permissive policies dropped cleanly | **PASS** |
| **S-27** | Helper-Only Assigned Jobs | `public.invoices` | Simulation | Helper branch granted invoice visibility | **PASS** |
| **S-28** | Payment Branch Reassignment | `public.payments` | Simulation | WITH CHECK blocks branch hopping | **PASS** |
| **S-29** | Cross-Tenant Foreign Key Block | Child Operational Tables| Simulation | Trigger denies cross-tenant parent ID | **PASS** |
| **S-30** | Historical Financial Safe Delete | `invoices` & `payments` | Simulation | Paid records permanently locked from delete | **PASS** |
| **S-31** | Branch Admin Safe DELETE Logic | `trg_enforce_memberships`| Simulation | Evaluates OLD role and branch correctly | **PASS** |
| **S-32** | Driver/Helper Column Immutability | `trg_enforce_job_update`| Simulation | Prohibits rate, salary, and crew tampering | **PASS** |
| **S-33** | Office Payment Branch Match | `payments_insert_policy` | Simulation | Allows branch payment if job matches branch | **PASS** |
| **S-34** | Referential Integrity on Expenses | `expenses` & `fuel_logs` | Simulation | Denies foreign vehicle or category ID | **PASS** |
| **S-35** | Corrupted Multiple Defaults Fail-Closed| Multi-Tenant Resolver | Simulation | Fails closed (NULL) if >1 default records | **PASS** |
| **S-36** | Tenant Hard Deletion Prohibition | `public.tenants` | Simulation | Trigger blocks DELETE for tenant admins | **PASS** |
| **DOC-01**| Quotation Math & Volume Calculation | Document Engine | Unit Test | Accurate math, liters, and line totals | **PASS** |
| **DOC-02**| VAT-Inclusive Pricing Math | Document Engine | Unit Test | Calculates 18% VAT separation correctly | **PASS** |
| **DOC-03**| Quotation to Invoice Conversion | Document Engine | Unit Test | Successfully transforms accepted quote | **PASS** |
| **DOC-04**| Duplicate Conversion Prevention | Document Engine | Unit Test | Rejects converting already-converted quote | **PASS** |
| **DOC-05**| Non-Accepted Quote Rejection | Document Engine | Unit Test | Rejects converting draft/rejected quotes | **PASS** |
| **DOC-06**| Document State Machine Transitions | Document Engine | Unit Test | Enforces draft -> review -> approved | **PASS** |
| **DOC-07**| Illegal State Transition Blocker | Document Engine | Unit Test | Blocks jumping from draft to finalized | **PASS** |
| **DOC-08**| Document Safe Delete Enforcement | Document Engine | Unit Test | Permits deleting draft; blocks finalized | **PASS** |
| **DOC-09**| Dynamic Table Rendering Engine | Document Engine | Unit Test | Column balancing, row sums, formatting | **PASS** |
| **DOC-10**| Sinhala Unicode & Bandi Akuru | Document Engine | Unit Test | Preserves ZWJ ligatures and Sinhala text | **PASS** |
| **DOC-11**| Letterhead Header/Footer Bounds | Document Engine | Unit Test | Prevents content overlap on margins | **PASS** |
| **DOC-12**| Multi-Page Document Page Breaks | Document Engine | Unit Test | Computes correct page breaks for reports | **PASS** |
| **EMP-01**| Employee Resigns with Notice | Employee Lifecycle | Unit Test | Creates notice period and offboarding task | **PASS** |
| **EMP-02**| Employee Leaves AWOL | Employee Lifecycle | Unit Test | Transitions to AWOL pending admin review | **PASS** |
| **EMP-03**| Automated System Cannot Resign Staff| Employee Lifecycle | Unit Test | Requires manual admin confirmation | **PASS** |
| **EMP-04**| Employee Terminated for Cause | Employee Lifecycle | Unit Test | Immediate lock and revocations | **PASS** |
| **EMP-05**| Employee Temporary Suspension | Employee Lifecycle | Unit Test | Account suspended, session revoked | **PASS** |
| **EMP-06**| Emergency Block by Administrator | Account Security | Unit Test | Immediate token revocation | **PASS** |
| **EMP-07**| Blocked Employee Login Attempt | Account Security | Unit Test | Rejected at authentication gateway | **PASS** |
| **EMP-08**| Stale Session Reuse Attempt | Account Security | Unit Test | Rejected when token validated against DB | **PASS** |
| **EMP-09**| Blocked Device API Access | Account Security | Unit Test | Returns HTTP 403 Forbidden | **PASS** |
| **EMP-10**| Offline Queued Operations Rejection | Mobile Sync Engine | Unit Test | Directs client local cache wipe | **PASS** |
| **EMP-11**| Historical Record Retention | Audit Compliance | Unit Test | Offboarded staff records preserved | **PASS** |
| **EMP-12**| Former Employee Profile Query | Admin Ledger | Unit Test | Admin can inspect past work history | **PASS** |
| **EMP-13**| Former Employee Access Rejection | Auth Gateway | Unit Test | Blocked from company endpoints | **PASS** |
| **EMP-14**| Re-Employment History Continuity | HR Records | Unit Test | New period links to original profile | **PASS** |
| **EMP-15**| Login Deletion Preserves Master Record| Identity Separation | Unit Test | Auth record deleted; HR record intact | **PASS** |
| **EMP-16**| Safe Delete Blocks Staff Purge | Historical Ledger | Unit Test | Hard delete rejected if linked to jobs | **PASS** |
| **EMP-17**| Three-Account Separation Enforced | Accounting Architecture | Unit Test | Salary, loans, and cash never commingled | **PASS** |
| **L-01** | Live PostgreSQL Daemon Connection | Network Socket Probe | Live Engine | Sockets offline on Windows host | **`[BLOCKED]`** |
