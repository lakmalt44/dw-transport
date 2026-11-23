# TENANT & BRANCH ISOLATION MATRIX
## Gully Bowser & Wastewater Management System — Multi-Tenant & Branch Partitioning Architecture

**Document Version:** 1.0.0  
**Baseline:** Migrations 001–022  
**Target Architecture:** Multi-Tenant SaaS with Hierarchical Branch Scoping  

---

## 1. ISOLATION ARCHITECTURE OVERVIEW

The system enforces a two-tier containment boundary:
1. **Tier 1 — Tenant Isolation (Hard Boundary):** Complete data partition between independent enterprise tenants. No user can view, insert, update, or delete any record outside their active `auth.current_tenant_id()`. Cross-tenant foreign keys are physically blocked by database triggers.
2. **Tier 2 — Branch Isolation (Sub-Tenant Boundary):** Scopes operational staff, fleet assets, and financial documents to specific regional depot branches (e.g., Colombo Central, Negombo, Gampaha, Kandy). Company-wide executives (`tenant_owner`, `tenant_admin`) have visibility across all branches, while branch managers (`branch_admin`) and operational staff are strictly restricted to their designated branch.

---

## 2. BRANCH CONTEXT RESOLUTION & HELPER FUNCTIONS

### 2.1 `auth.can_access_branch(p_branch_id UUID)`
The canonical branch access authorization helper implemented in Migration 022:
```sql
CREATE OR REPLACE FUNCTION auth.can_access_branch(p_branch_id UUID)
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_user_branch_id UUID;
    v_curr_tenant UUID;
BEGIN
    IF auth.uid() IS NULL THEN RETURN FALSE; END IF;
    IF NOT auth.is_account_active() THEN RETURN FALSE; END IF;
    IF auth.is_super_admin() THEN RETURN TRUE; END IF;

    v_curr_tenant := auth.current_tenant_id();
    IF v_curr_tenant IS NULL THEN RETURN FALSE; END IF;

    -- Company-wide administrators have access to all branches
    IF auth.is_tenant_admin(v_curr_tenant) THEN RETURN TRUE; END IF;

    -- Branch-scoped staff must have an assigned branch
    v_user_branch_id := auth.current_user_branch_id();
    IF v_user_branch_id IS NULL THEN RETURN FALSE; END IF;

    -- Fail closed: Branch-scoped staff cannot access records with NULL branch
    IF p_branch_id IS NULL THEN RETURN FALSE; END IF;

    RETURN (v_user_branch_id = p_branch_id);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
```

### 2.2 Rules for Unassigned & NULL Branch Records
- **Fail-Closed Rule:** If an operational record has a `NULL` branch (or unresolved branch via driver/helper), `auth.can_access_branch(NULL)` returns **`FALSE`** for all branch-scoped users.
- **Triage Exclusivity:** Records with `NULL` branch are exclusively viewable and manageable by company-wide administrators (`tenant_owner`, `tenant_admin`) for triage and branch assignment.

### 2.3 Dual-Crew Branch Scoping (Driver vs. Helper)
In wastewater operations, jobs frequently involve cross-depot crews (e.g., a driver from Colombo Depot working with a helper from Gampaha Depot).
- Policies for `jobs`, `invoices`, and `payments` inspect **both** crew members:
  ```sql
  auth.can_access_branch(auth.get_employee_branch_id(driver_id))
  OR auth.can_access_branch(auth.get_employee_branch_id(helper_id))
  ```
- Either branch administrator whose staff is actively assigned to the job is authorized to view the operational telemetry and associated invoices.

---

## 3. ENTITY-BY-ENTITY ISOLATION SPECIFICATION

The following matrix specifies how tenant and branch isolation are enforced across each operational entity:

| Database Entity | Tenant Partition Key | Branch Partition Logic | Cross-Branch Access Rule | Fail-Closed NULL Branch Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `public.tenants` | `id` (PK) | N/A (Tenant Root) | Cross-tenant access denied | Accessible only to Super Admin or Tenant Admin for own row |
| `public.branches` | `tenant_id` | `id` (PK) | Branch Admin sees only own branch | Unassigned users see no branches |
| `public.employees` | `tenant_id` | `tenant_memberships.branch_id` | Branch Admin manages own branch staff | Unassigned staff visible to Tenant Admin only |
| `public.vehicles` | `tenant_id` | `branch_id` | Branch Admin manages branch fleet | Unassigned fleet vehicles triageable by Tenant Admin |
| `public.stock_tanks` | `tenant_id` | `branch_id` | Branch staff manages local depot tanks | Unassigned tanks managed by Tenant Admin |
| `public.stock_adjustments`| `tenant_id` | Via `stock_tanks.branch_id` | Depot supervisor dips own tanks | Blocked if tank unassigned |
| `public.customers` | `tenant_id` | `branch_id` (or primary zone) | Branch staff views customers in branch zone | Unassigned customers visible to Tenant Admin |
| `public.bookings` | `tenant_id` | `branch_id` | Branch dispatch views branch bookings | Dispatchers route unassigned bookings |
| `public.jobs` | `tenant_id` | Derived from Driver OR Helper branch | Dual-crew: either crew branch has access | Unassigned jobs triaged by Tenant Admin |
| `public.job_stages` | `tenant_id` | Inherited from `jobs` | Same as parent job | Blocked if job unassigned |
| `public.waste_movements` | `tenant_id` | Derived from assigned driver/helper | Branch staff tracks branch bowsers | Admin triage if bowser crew unassigned |
| `public.invoices` | `tenant_id` | Derived from associated job crew | Dual-crew: either crew branch has access | Unassigned job invoices managed by Accountant/Admin |
| `public.invoice_items` | `tenant_id` | Inherited from parent invoice | Same as parent invoice | Inherits parent invoice protection |
| `public.payments` | `tenant_id` | Derived from Collector OR Job Crew | Permitted if collector or job matches branch | Admin triage if both collector & job unassigned |
| `public.fuel_logs` | `tenant_id` | Derived from Driver or Vehicle branch| Branch staff audits branch fleet fuel | Admin triage if driver & vehicle unassigned |
| `public.expenses` | `tenant_id` | Derived from Driver or Vehicle branch| Branch staff views branch fleet repairs | Admin triage if unassigned |
| `public.cash_handovers` | `tenant_id` | Derived from Handover Driver / Depot | Depot cashier reconciles own shift | Admin triage if unassigned |
| `public.payroll_runs` | `tenant_id` | N/A (Company Wide) | Invisible to Branch Admins; Accountant only | N/A |
| `public.tax_computations` | `tenant_id` | N/A (Company Wide) | Invisible to Branch Admins; Accountant only | N/A |

---

## 4. CROSS-TENANT REFERENTIAL INTEGRITY CONSTRAINTS

To eliminate foreign-key hopping between tenants, `trg_enforce_tenant_referential_integrity()` intercepts all mutations and enforces composite matching:

```mermaid
graph TD
    T[Tenant ID Context] --> J[Job Record]
    T --> C[Customer Record]
    T --> V[Vehicle Record]
    T --> E_D[Driver Employee]
    T --> E_H[Helper Employee]
    
    J -->|Validates tenant_id match| C
    J -->|Validates tenant_id match| V
    J -->|Validates tenant_id match| E_D
    J -->|Validates tenant_id match| E_H
```

If any referenced foreign key's `tenant_id` differs from the child record's `tenant_id`, the transaction immediately rolls back with:
```text
SECURITY_VIOLATION: Referenced entity does not belong to the same tenant.
```
