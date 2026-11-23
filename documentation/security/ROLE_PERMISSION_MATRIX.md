# ROLE-PERMISSION ACCESS MATRIX
## Gully Bowser & Wastewater Management System — Role & Privilege Architecture

**Document Version:** 1.0.0  
**Baseline:** Migrations 001–022  
**Target Architecture:** Commercial Multi-Tenant SaaS with Enterprise Branch Isolation  

---

## 1. ROLE HIERARCHY OVERVIEW

The platform implements an 8-tier role hierarchy spanning platform governance, tenant executives, branch managers, administrative staff, and field operations crew:

1. **Platform Super Admin (`super_admin`):** Cross-tenant SaaS operator. Manages platform subscriptions, tenant provisioning, system health, and global audit logs.
2. **Tenant Owner (`tenant_owner`):** Ultimate enterprise authority for a tenant. Full access to finances, banking, proprietor drawings, tenant configuration, and employee management.
3. **Tenant Admin (`tenant_admin` / `admin`):** Company-wide operational and administrative head. Full access across all branches, operations, billing, and staff.
4. **Branch Admin (`branch_admin`):** Scoped exclusively to their assigned branch. Manages branch vehicles, subordinate memberships (drivers, helpers, dispatchers), and branch operational records. Cannot view other branches or grant administrative roles.
5. **Dispatcher / Operations Supervisor (`dispatcher`):** Manages booking intakes, job scheduling, crew dispatching, vehicle assignment, and service stage monitoring.
6. **Accountant / Finance Officer (`accountant`):** Manages customer invoices, payment allocations, bank reconciliations, expense audits, statutory EPF/ETF returns, VAT, and annual tax computations. Blind to Super Admin logs.
7. **Driver (`driver`):** Field operations worker. Operates mobile interface: job status telemetry, odometer tracking, suction volume logging, customer signatures, cash payment collection, fuel logs, and on-road expense logging. **Strictly blind to customer pricing, invoice margins, and company ledgers.**
8. **Helper (`helper`):** Field assistant. Assists driver with hose handling and suction operations. Views assigned jobs; **blind to all financial and billing records.**

---

## 2. FUNCTIONAL MODULE PERMISSION MATRIX

The matrix below defines access levels across the primary system modules:
- **F**: Full Access (SELECT, INSERT, UPDATE, DELETE subject to Safe Delete)
- **R**: Read-Only Access (SELECT)
- **S**: Scoped Access (Branch-filtered or assignment-filtered)
- **X**: No Access (Strictly Denied / Blind)

| Functional Module | Super Admin | Tenant Owner | Tenant Admin | Branch Admin | Dispatcher | Accountant | Driver | Helper |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Platform Subscriptions & Plans** | **F** | R | R | X | X | X | X | X |
| **Tenant Settings & Letterheads** | **F** | **F** | **F** | R | R | R | R | R |
| **Role & Membership Management** | **F** | **F** | **F** | **S** *(1)* | X | X | X | X |
| **Employee Master Records** | **F** | **F** | **F** | **S** *(2)* | R | R | X | X |
| **Employee Salary Profiles** | **F** | **F** | **F** | X | X | **F** | X | X |
| **Customers & Service Zones** | **F** | **F** | **F** | **S** | **F** | R | **S** *(3)* | X |
| **Pricing & Quotation Rules** | **F** | **F** | **F** | R | R | **F** | **X** | **X** |
| **Bookings & Dispatch** | **F** | **F** | **F** | **S** | **F** | R | **S** | X |
| **Jobs Execution & Telemetry** | **F** | **F** | **F** | **S** | **F** | R | **S** *(4)* | **S** *(5)* |
| **Waste Movement & Tank Stock** | **F** | **F** | **F** | **S** | **F** | R | **S** | X |
| **Customer Invoices** | **F** | **F** | **F** | **S** | R | **F** | **X** | **X** |
| **Customer Payments** | **F** | **F** | **F** | **S** | R | **F** | **S** *(6)* | **X** |
| **Fuel Logs & Fleet Expenses** | **F** | **F** | **F** | **S** | R | **F** | **S** *(7)* | **X** |
| **Company Expenses & Loans** | **F** | **F** | **F** | X | X | **F** | **X** | **X** |
| **Payroll Runs & Advances** | **F** | **F** | **F** | X | X | **F** | **S** *(8)* | **S** *(8)* |
| **EPF / ETF Statutory Records** | **F** | **F** | **F** | X | X | **F** | **S** *(8)* | **S** *(8)* |
| **VAT Returns & Annual Tax** | **F** | **F** | **F** | X | X | **F** | **X** | **X** |
| **Proprietor Drawings** | **F** | **F** | X | X | X | R | **X** | **X** |
| **Document Engine & Templates** | **F** | **F** | **F** | **S** | **S** | **F** | X | X |
| **Audit Logs** | **F** | R | R | X | X | X | X | X |

---

## 3. SPECIAL ROLE RESTRICTIONS & GUARD CONDITIONS

### (1) Branch Admin Role Limitations (`trg_enforce_tenant_membership_invariants`)
- Can only insert, update, or delete memberships whose `branch_id` matches their own assigned branch.
- Cannot create or delete executive accounts (`tenant_owner`, `tenant_admin`, `admin`, `branch_admin`).
- Cannot reassign an employee's membership to another branch.
- DELETE operations evaluate `OLD.branch_id` and `OLD.role_id` to prevent deleting higher-tier staff.

### (2) Employee Master Branch Scoping
- Branch Admins only see and manage employee profiles assigned to their own branch.
- Salary profiles and bank account details are hidden from Branch Admins and restricted to Accountants and Tenant Admins.

### (3) Customer Records Scope for Drivers
- Drivers can view customer name, phone number, and site address only for customers associated with active jobs assigned to them.
- Drivers cannot view customer historical invoice balances, credit limits, or total lifetime billings.

### (4) Field Worker Job UPDATE Immutability (`trg_enforce_job_update_invariants`)
Drivers are granted row-level UPDATE on jobs where `driver_id = auth.current_employee_id()`. However, the trigger strictly denies modifying:
- `customer_turn_salary_rate_lkr` (Salary rate manipulation blocked)
- `driver_salary_turn_credited` (Self-crediting bonus blocked)
- `callout_charge_applied` (Billing manipulation blocked)
- `driver_id`, `helper_id`, `vehicle_id`, `customer_id`, `booking_id`, `job_number`, `tenant_id` (Assignment tampering blocked)
- Permitted updates: `service_status`, `odometer_start_km`, `odometer_end_km`, `liters_pumped`, `loads_completed`, `pre_suction_photo_url`, `post_suction_photo_url`, `customer_signature_url`, `notes`.

### (5) Helper Access Scope
- Helpers can view job details (date, customer address, vehicle) for jobs where `helper_id = auth.current_employee_id()`.
- Helpers cannot perform row updates or modify job status; all operational status updates are driver-owned.

### (6) Cash Collection & Payment Visibility
- Drivers can only view payments where `collected_by_driver_id = auth.current_employee_id()`.
- Drivers can insert cash payment receipts for jobs they completed on the road.
- Helpers have zero access to payment records.

### (7) Fuel & On-Road Expenses
- Drivers can log fuel purchases and on-road emergency repairs (`is_on_road_driver_expense = TRUE`).
- Drivers only see fuel logs and expenses that they personally logged.
- General fleet overhaul, insurance, leasing, and office utility expenses are completely invisible to drivers.

### (8) Employee Personal Records
- Drivers and helpers can view their own personal monthly payslip, salary advance requests, loan balances, and statutory EPF/ETF contribution history.
- They cannot view payroll summaries or peers' compensation data.
