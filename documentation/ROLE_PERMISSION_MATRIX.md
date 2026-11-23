# Role & Permission Matrix
## Gully Bowser & Wastewater Management System
**Multi-Tenant Role-Based Access Control (RBAC) Specification**

**Security Standard:** Principle of Least Privilege (PoLP)  
**Baseline Migrations:** 001–022  
**Target Roles Evaluated:** 11 Canonical Roles across 20 Modules  

---

## 1. Canonical Role Hierarchy

```
           [Platform Super Admin] (Global SaaS Oversight)
                     │
              [Tenant Owner] (Full Legal & Financial Authority)
                     │
             [Tenant Admin] (Company Operations & Personnel)
                     │
      ┌──────────────┴──────────────┐
[Branch Admin]                 [Accountant] (Company Financials)
      │
[Dispatcher] ─── [Office Manager / Assistant]
      │
[Supervisor]
      │
┌─────┴─────┐
[Driver]  [Helper] (Field Crew - Operational Self-Service Only)
```

---

## 2. Functional Permission Matrix by Module

| Module / Asset | Super Admin | Tenant Owner | Tenant Admin | Branch Admin | Dispatcher | Accountant | Office Staff | Driver | Helper |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Platform Tenancy** | ALL | MANAGE | VIEW | NONE | NONE | NONE | NONE | NONE | NONE |
| **Subscription Plan** | ALL | VIEW | VIEW | NONE | NONE | NONE | NONE | NONE | NONE |
| **Branch Management** | ALL | ALL | ALL | VIEW (Own) | VIEW (Own) | VIEW | VIEW (Own) | NONE | NONE |
| **User Memberships** | ALL | ALL | ALL | SUBORDINATE | NONE | NONE | NONE | NONE | NONE |
| **Employees Master** | ALL | ALL | ALL | BRANCH (Own) | VIEW (Own) | VIEW | VIEW (Own) | SELF | SELF |
| **Salary Profiles** | ALL | ALL | ALL | NONE | NONE | ALL | NONE | SELF | SELF |
| **Customer Directory** | ALL | ALL | ALL | BRANCH (Own) | BRANCH (Own)| VIEW | BRANCH (Own)| ASSIGNED | ASSIGNED |
| **Vehicles & Fleet** | ALL | ALL | ALL | BRANCH (Own) | BRANCH (Own)| VIEW | VIEW (Own) | ASSIGNED | ASSIGNED |
| **Disposal Sites** | ALL | ALL | ALL | VIEW | VIEW | VIEW | VIEW | VIEW | VIEW |
| **Bookings & Quotes** | ALL | ALL | ALL | BRANCH (Own) | BRANCH (Own)| VIEW | BRANCH (Own)| ASSIGNED | ASSIGNED |
| **Jobs & Scheduling** | ALL | ALL | ALL | BRANCH (Own) | BRANCH (Own)| VIEW | BRANCH (Own)| ASSIGNED | ASSIGNED |
| **Customer Invoices** | ALL | ALL | ALL | BRANCH (Own) | BRANCH (Own)| ALL | BRANCH (Own)| NONE | NONE |
| **Payment Collections**| ALL | ALL | ALL | BRANCH (Own) | BRANCH (Own)| ALL | BRANCH (Own)| COLLECT | NONE |
| **Cash Handovers** | ALL | ALL | ALL | VERIFY (Own) | NONE | ALL | NONE | SELF | NONE |
| **Fuel Refuel Logs** | ALL | ALL | ALL | BRANCH (Own) | BRANCH (Own)| VIEW | NONE | SELF | NONE |
| **Trip Expenses** | ALL | ALL | ALL | APPROVE(Own) | NONE | ALL | NONE | SELF | NONE |
| **Payroll Runs** | ALL | ALL | ALL | NONE | NONE | ALL | NONE | SELF | SELF |
| **Employee Loans** | ALL | ALL | ALL | NONE | NONE | ALL | NONE | SELF | SELF |
| **Tax & VAT Returns** | ALL | ALL | ALL | NONE | NONE | ALL | NONE | NONE | NONE |
| **Company Reports** | ALL | ALL | ALL | BRANCH (Own) | NONE | ALL | NONE | NONE | NONE |

---

## 3. Strict Privilege Escalation Invariants

### 1. Self-Promotion to Super Admin (SEC-01)
- Guaranteed by `trg_enforce_profile_security_invariants()` on `public.profiles`.
- Any attempt by an authenticated user to alter `is_super_admin = TRUE` raises `SECURITY_VIOLATION: Only Platform Super Admin can alter is_super_admin`.

### 2. Blocked Account Freeze (SEC-02)
- Users cannot clear their own `is_blocked` flag or modify `account_status`.
- Even if a client possesses an unexpired JWT, `auth.is_account_active()` evaluates to `FALSE` immediately upon account deactivation in the database.

### 3. Role Hierarchy Invariants on Memberships (GAP-06 / GAP-E5)
- Guaranteed by `trg_enforce_tenant_membership_invariants()` on `public.tenant_memberships`.
- A `branch_admin` cannot assign `role_key IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin')`.
- A `branch_admin` cannot modify or delete memberships outside their own assigned `branch_id`.

### 4. Financial Blindness (PoLP)
- Field drivers and helpers are strictly blocked from viewing company turnover, quotation profit margins, invoice unit prices, or total customer balances.
- Invoices policies explicitly enforce `auth.current_user_role() NOT IN ('driver', 'helper')`.
- Drivers only view their own trip cash collections and fuel logs.
