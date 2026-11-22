# DW Transport Management System — Multi-Tenant SaaS Platform Master Database Design Review (Phase 2)
## Enterprise Multi-Company Architecture, Tenant Isolation, Subscription Plans, Custom Financial Reporting & 57-Table Relational Schema

---

## 1. Executive Summary & SaaS Business Model Architecture

### 1.1 Commercial Multi-Company SaaS Transformation
The **DW Transport Management System** is architected not merely as a single-company utility, but as a **commercial, cloud-based, multi-company SaaS platform** designed to be licensed, subscribed to, and operated by independent gully-bowser (cesspool emptying and wastewater transport) service providers across Sri Lanka.

- **DW Transport as Pilot Tenant**: **DW Transport** is established as the founding/first subscribing tenant (Tenant 1) of the platform.
- **Independent Subscribing Companies**: External commercial competitors and regional operators (e.g. *ABC Gully Bowser Service*, *XYZ Environmental Services*, and future subscribing logistics companies) register, subscribe, pay monthly platform fees, and operate their businesses in 100% complete logical data isolation.
- **Unified Codebase & Central Infrastructure**: The platform utilizes a single, centrally maintained software repository (monorepo) and a shared **Supabase PostgreSQL** cloud database. No separate codebases or fragmented database instances are created per company.
- **Strict Multi-Tenant Isolation**: One tenant can **NEVER** view, search, edit, delete, export, or access another tenant's private business data, customer lists, fleet telemetry, pricing tariffs, bank accounts, or financial records.

---

### 1.2 Two Strictly Separated Financial Universes

A fundamental architectural mandate is the **absolute separation** between the SaaS platform's finances and each tenant's private business ledger:

```mermaid
flowchart TD
    subgraph SaaSPlatformFinances["A. SaaS Platform Owner's Financial System (Global)"]
        SP1["Subscription Plans (Silver, Gold, Premium)"]
        SP2["Platform Invoices & Renewal Receipts"]
        SP3["Platform MRR & Subscription Revenue in LKR"]
        SP4["Tenant Subscription Invoices (e.g. LKR 8,500/mo)"]
    end

    subgraph TenantBusinessFinances["B. Subscribing Tenant's Gully Bowser Financials (Tenant-Isolated)"]
        TB1["Bowser Suction Job Revenue & Invoices"]
        TB2["Customer Cash, Cheque & Bank Collections"]
        TB3["Previous Pending Customer Debt Allocations"]
        TB4["Fleet Diesel, Maintenance & On-Road Expenses"]
        TB5["Company Operating Overheads (Rent, CEB, Water, Telecom)"]
        TB6["Driver & Helper Crew Payroll Settlements"]
        TB7["Statutory Tax Computations (Inland Revenue Act No. 24)"]
    end

    SaaSPlatformFinances -.->|"STRICT BOUNDARY: Platform fees NEVER enter tenant P&L"| TenantBusinessFinances
    TenantBusinessFinances -.->|"STRICT BOUNDARY: Customer cash NEVER enters SaaS MRR"| SaaSPlatformFinances
```

1. **Platform Revenue**: Monthly and annual subscription payments made by tenant companies (e.g. LKR 5,000, LKR 8,500, LKR 10,500) are recorded in the global SaaS billing ledger (`subscription_invoices`, `subscription_payments`). They constitute **SaaS platform revenue** and **never appear as gully-bowser income in any tenant's P&L**.
2. **Tenant Business Revenue**: Gully bowser customer billings, callout fees, and payments received from residential or industrial clients are strictly tenant-owned (`invoices`, `payments`). They **never appear in SaaS platform income or another tenant's accounts**.

---

### 1.3 Classification of the 57 Database Tables

The master schema comprises **57 tables** categorized into 4 architectural tiers:

```mermaid
graph TD
    subgraph T1["Tier 1: Global Platform & SaaS Governance Tables (11 Tables)"]
        G1["tenants
subscription_plans
subscription_plan_features
tenant_subscriptions
subscription_invoices
subscription_payments
subscription_lifecycle_logs
platform_subscription_configs
platform_announcements
platform_audit_logs
support_access_grants"]
    end

    subgraph T2["Tier 2: Tenant-User Membership & Access Tables (1 Table)"]
        M1["tenant_memberships"]
    end

    subgraph T3["Tier 3: Core Operational & Financial Tenant Tables (43 Tables)"]
        C1["business_profile, profiles, customers, vehicles, disposal_sites, stock_tanks, stock_adjustments, waste_movements, disposal_site_credits, service_zones, pricing_rules, transport_charge_rules, bookings, jobs, job_stages, invoices, invoice_items, other_business_incomes, payments, payment_allocations, cash_handovers, fuel_logs, expense_categories, expenses, company_expenses, expense_documents, business_loans, loan_repayments, proprietor_drawings, proprietor_other_incomes, tax_year_configs, capital_assets, capital_allowance_schedules, tax_adjustments, annual_tax_computations, tax_computation_line_items, accountant_reviews, compensation_rules, crew_settlements, staff_leave_requests, broadcast_messages, message_read_receipts, audit_logs"]
    end

    subgraph T4["Tier 4: Custom Financial Report Generator Tables (2 Tables)"]
        R1["custom_financial_reports
custom_report_items"]
    end

    T1 --> T2
    T2 --> T3
    T3 --> T4
```

1. **Global Platform Tables (11 Tables)**: Managed exclusively by the Super Admin platform operator. Governs company registrations, subscription tiers, platform invoices, lifecycle transitions, announcements, and platform audit trails.
2. **Tenant-User Membership Tables (1 Table)**: Maps authenticated user identities (`profiles`) to tenant companies (`tenants`) with assigned roles and permission scopes (`tenant_memberships`).
3. **Tenant-Owned Business Tables (43 Tables)**: The complete suite of operational, fleet, logistics, pricing, customer, invoicing, expense, tax, and payroll tables. Every table carries a mandatory `tenant_id UUID NOT NULL REFERENCES tenants(id)`.
4. **Custom Financial Report Generator Tables (2 Tables)**: Tenant-owned tables supporting non-contiguous manual transaction selection across dates and storing immutable report snapshots with exact terminology (`custom_financial_reports`, `custom_report_items`).

---

## 2. Tenant Isolation, Database Security & Supabase RLS Architecture

### 2.1 Tenant Identity & Trusted Session Context
- **Trusted JWT Claims**: Supabase Auth encodes the user's active tenant membership into the secure JWT token under `app_metadata.tenant_id`.
- **Zero Client Trust**: The system **never trusts an arbitrary client-supplied tenant ID** sent via request bodies or HTTP query parameters. All database operations extract the active tenant ID server-side via the PostgreSQL helper function:
  ```sql
  CREATE OR REPLACE FUNCTION auth.current_tenant_id() RETURNS UUID AS $$
    SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'tenant_id', '')::UUID;
  $$ LANGUAGE sql STABLE;
  ```
- **Tenant Context Enforcement**: Every query executed against tenant-owned tables is evaluated against `tenant_id = auth.current_tenant_id()`. If a user attempts to query or mutate a record belonging to another tenant, PostgreSQL returns 0 rows or denies the operation with an authorization exception.

---

### 2.2 Strict Database-Level RLS Enforcement Matrix
Row Level Security (RLS) is enabled and enforced on **100% of tables**. No user role (other than audited platform Super Admins operating through explicit access grants) can bypass tenant filtering.

```mermaid
flowchart TD
    API["Client Request (REST / GraphQL / PostgREST)"] --> AuthCheck["Supabase Auth Token Verification"]
    AuthCheck --> ExtractJWT["Extract auth.uid() & auth.current_tenant_id()"]
    
    ExtractJWT --> RoleSwitch{User Role Scope}
    
    RoleSwitch -->|Tenant Admin| PolicyAdmin["Tenant Admin Policy:
tenant_id = auth.current_tenant_id()
Full CRUD across tenant data"]
    RoleSwitch -->|Operations Manager| PolicyMgr["Manager Policy:
tenant_id = auth.current_tenant_id()
Ops CRUD, verify payments, cannot access proprietor taxes"]
    RoleSwitch -->|Bowser Driver| PolicyDrv["Driver Policy:
tenant_id = auth.current_tenant_id()
AND (driver_id = auth.uid())
Restricted to assigned dispatch & own collections"]
    RoleSwitch -->|Super Admin| PolicySuper["Super Admin Policy:
Global SaaS tables only.
Tenant business tables locked unless active support_access_grant exists"]
    
    PolicyAdmin --> DB[(PostgreSQL Database Tables)]
    PolicyMgr --> DB
    PolicyDrv --> DB
    PolicySuper --> DB
```

---

### 2.3 Prevention of Insecure Direct Object References (IDOR) & Data Leakage
1. **Composite Foreign Keys & Indices**: Every foreign key on tenant-owned child tables verifies that both the record ID and the `tenant_id` match the parent entity. Composite unique indexes on `(tenant_id, id)` prevent cross-tenant referencing.
2. **Storage Separation**: Supabase Storage buckets organize files by tenant path prefixes: `tenant_assets/{tenant_id}/jobs/{job_id}/*` and `tenant_assets/{tenant_id}/expenses/{expense_id}/*`. Storage RLS policies ensure users can only generate signed download URLs for objects under their own `tenant_id`.
3. **Background Job Isolation**: Background workers (e.g. automated reminder crons, invoice overdue flaggers, PDF generation tasks) run with tenant-scoped parameters. Workers iterate tenant by tenant, isolating memory state and database connections.

---

### 2.4 Tenant Data Ownership, Backup, Restore & Retention Policy
1. **Data Ownership Guarantee**: Every subscribing company retains 100% legal ownership of its proprietary customer database, job histories, pricing matrices, and financial records. The SaaS platform operator acts strictly as a data processor.
2. **Export on Demand**: Tenants have an unconditional right to export their complete business records at any time in standard formats (JSON, CSV, Excel `.xlsx`, and consolidated PDF statements), including during read-only subscription periods.
3. **Automated Point-in-Time Recovery (PITR)**: Supabase PostgreSQL continuous WAL archiving provides 30-day point-in-time recovery. Daily logical backups are segregated and encrypted with tenant-specific metadata.
4. **Data Retention & Account Termination**:
   - Expired subscriptions enter `READ_ONLY` mode and are **never deleted automatically**.
   - If a tenant formally requests account termination, a 90-day grace period is initiated.
   - Permanent data deletion occurs only after explicit Super Admin dual-authorization and after the mandatory `platform_subscription_configs.data_retention_period_days` (minimum 365 days) has expired, complying with Sri Lankan commercial and tax audit record retention mandates.

---

## 3. Super Admin Platform Dashboard Architecture

### 3.1 23 Super Admin Platform Dashboard Capabilities
The platform operator utilizes a dedicated, highly secure **Platform Administration Dashboard** (`apps/platform-admin`) completely isolated from tenant business portals.

| # | Super Admin Capability | Functional Description |
|---|---|---|
| **1** | **View All Registered Companies** | Master directory of all tenant companies, legal entities, contact persons, and registration dates. |
| **2** | **Register New Companies** | Administrative onboarding tool to manually register prospective logistics companies. |
| **3** | **Approve / Reject Registrations** | Vetting portal for self-registered companies requiring document verification before platform access. |
| **4** | **View Company Profile Information** | Inspect business registration numbers, depot addresses, contact phones, and assigned admin users. |
| **5** | **View Subscription Plans** | Review the complete catalog of active and legacy tiers (Silver, Gold, Premium, Custom Enterprise). |
| **6** | **Assign or Change Subscription Plans** | Upgrade, downgrade, or migrate a tenant's subscription tier with prorated billing adjustments. |
| **7** | **View Subscription Start & Expiry Dates** | Live calendar and table view of all tenant billing cycles, due dates, and renewal milestones. |
| **8** | **View Payment Status** | Real-time status indicators (Paid, Payment Due, In Grace Period, Read-Only, Suspended). |
| **9** | **View Pending Subscription Payments** | Review incoming bank transfer slips, cheque deposits, and unverified renewal claims. |
| **10**| **View Subscription Lifecycle States** | Filter tenants by state: Trial, Active, Payment Due, Grace Period, Read-Only, Suspended, Cancelled. |
| **11**| **Activate / Suspend Subscriptions** | Administrative override switches to suspend non-compliant tenants or extend grace periods. |
| **12**| **Platform-Wide Subscription Revenue** | Aggregate financial analytics showing gross platform revenues across all subscribing companies. |
| **13**| **Monthly Recurring Revenue (MRR)** | Financial reporting tracking MRR, Annual Run Rate (ARR), churn rate, and expansion revenue. |
| **14**| **New Registrations Tracking** | Analytics monitoring platform customer acquisition velocity and regional growth in Sri Lanka. |
| **15**| **Subscription Renewals Journal** | Audit journal tracking successful monthly and annual subscription renewals. |
| **16**| **Failed & Overdue Payments Monitor** | Alert feed highlighting tenants with overdue invoices, bounced cheques, or failed renewal transactions. |
| **17**| **Configure Subscription Prices** | Dynamic management interface to update monthly and annual prices in LKR without code changes. |
| **18**| **Configure Plan Features & Quotas** | Manage plan quotas (max vehicles, max drivers, max stock tanks) and feature flag entitlements. |
| **19**| **Manage Trial Periods** | Configure standard trial durations (e.g. 14 days), extend trials, or waive trial requirements. |
| **20**| **Send Platform Announcements** | Broadcast high-priority platform maintenance, holiday alerts, or system updates to all tenant admins. |
| **21**| **Platform Support Tickets** | Review and manage technical support requests escalated by tenant administrators. |
| **22**| **View Platform Audit Logs** | Immutable security log tracking all Super Admin operations, logins, rate changes, and plan updates. |
| **23**| **Manage Platform Configuration** | Global settings: default grace period days, reminder intervals, data retention policies, tax settings. |

---

### 3.2 Audited Emergency Support Access Protocol (`support_access_grants`)
Super Admins are **strictly barred from casually browsing tenant private business data** (customer names, invoice values, job charges, driver payroll). When technical troubleshooting is required:

```mermaid
sequenceDiagram
    autonumber
    actor SA as Super Admin
    actor TA as Tenant Admin
    participant DB as Supabase PostgreSQL (support_access_grants)
    participant Log as platform_audit_logs

    SA->>TA: Request emergency support access (ticket ID, technical reason)
    TA->>DB: Approve support grant (max duration e.g. 2 hours)
    DB->>Log: Record grant approval (timestamp, user, duration, reason)
    SA->>DB: Access tenant workspace with temporary scoped JWT
    DB->>DB: Enforce read-only constraint & auto-expiry at end of duration
    SA->>DB: Perform diagnostic queries (every SQL read logged)
    DB->>Log: Log every accessed table & record ID
    Note over DB,SA: Timer expires -> Access grant revoked automatically
```

- **Mandatory Requirements**:
  1. A formal support ticket reference must exist.
  2. The Tenant Admin must grant authorization (or in emergency downtime, dual Super Admin authorization is logged).
  3. The grant has an explicit expiration timestamp (default: 60 minutes, max: 4 hours).
  4. Access is strictly read-only; mutations inside the tenant workspace are blocked.
  5. Every accessed record and query is recorded in Table 2.56 `platform_audit_logs`.

---

## 4. Company Registration & Onboarding Lifecycle

### 4.1 14-Step Onboarding Workflow

```mermaid
flowchart TD
    S1["1. Visit SaaS Landing Portal"] --> S2["2. Submit Company Registration Form"]
    S2 --> S3["3. Enter Legal Business & Depot Details"]
    S3 --> S4["4. Select Subscription Plan (Silver / Gold / Premium)"]
    S4 --> S5["5. Create Initial Tenant Admin Account"]
    S5 --> S6["6. Verify Phone (SMS OTP) & Email"]
    S6 --> S7["7. Complete Subscription Payment or Trial Activation"]
    S7 --> S8["8. Automated Provisioning of Tenant Workspace"]
    S8 --> S9["9. Configure Physical Depots / Branches"]
    S9 --> S10["10. Register Gully Bowser Fleet Vehicles"]
    S10 --> S11["11. Onboard Drivers & Helpers (Mobile Credentials)"]
    S11 --> S12["12. Configure Service Logistics Zones & Yard Sites"]
    S12 --> S13["13. Configure Tariff Rules & Transport Charge Matrix"]
    S13 --> S14["14. Operational Readiness: Begin Taking Live Bookings"]
```

---

### 4.2 Comprehensive Company Profile Schema
When a tenant company registers, its profile is captured in Table 2.1 `business_profile` linked to Table 2.46 `tenants`:
- **Legal Identity**: Registered business name, trading name, Business Registration Number (BRN).
- **Physical Locations**: Head office address, dispatch yard depot address, administrative district, province.
- **Hotline & Communications**: Hotline phone, secondary phone, WhatsApp dispatch number, billing email.
- **Branding Assets**: Company logo URL (high-res PNG/SVG) rendered on customer invoices, statements, and driver apps.
- **Taxation & Statutory Identifiers**: Inland Revenue Taxpayer Identification Number (TIN), VAT registration status (formally initialized as **NOT REGISTERED** for new tenants).
- **Banking Coordinates**: Bank name, branch code, account number, account holder name (printed on customer invoices for direct transfer remittances).
- **Regional Settings**: Timezone (`Asia/Colombo`), Currency (`LKR`), Preferred UI language (`si` for Sinhala, `en` for English), Financial year cycle (01 April to 31 March compliant with Sri Lankan law).

---

### 4.3 Support for Diverse Company Sizes & Branch Architecture
The platform accommodates gully bowser operators across the entire commercial spectrum:
1. **Single-Truck Sole Proprietorships**: An owner-operator with 1 bowser truck and 1 helper uses the streamlined Silver plan. No branches required; base dispatch operates directly from the home yard.
2. **Growing Regional Operators**: Mid-sized companies with 3 to 8 bowsers, holding stock tanks, and dedicated office managers utilize the Gold plan.
3. **Multi-Branch Corporate Fleets**: Enterprise operations (e.g. DW Transport, large municipal contractors) with multiple depots (e.g. Nugegoda Central Depot, Ekala Industrial Yard, Katunayake Branch) utilize the Premium plan with multi-branch dispatch, bulk transfer movements, and prepaid disposal credit accounts.

---

## 5. Subscription Plans, Pricing & Commercial Models

### 5.1 Three Starting Plans: Feature Matrix

The platform launches with three core subscription plans designed for the Sri Lankan gully-bowser market. **All prices and limits are dynamically configurable by the Super Admin in the database (never hardcoded in application logic)**:

| Feature / Quota Dimension | Silver Plan (Small Operator) | Gold Plan (Growing Business) | Premium Plan (Enterprise Fleet) |
|---|---|---|---|
| **Proposed Monthly Price (LKR)** | **LKR 5,000 / month** | **LKR 8,500 / month** | **LKR 10,500 / month** |
| **Target Fleet Size** | 1 to 2 Gully Bowsers | 3 to 6 Gully Bowsers | 7+ Bowsers (Unlimited) |
| **Max Fleet Bowsers Allowed** | 2 Vehicles | 6 Vehicles | Unlimited (Configurable Quota) |
| **Max Driver/Helper Accounts** | 4 Mobile Users | 12 Mobile Users | Unlimited |
| **Physical Depot Branches** | 1 Main Yard | Up to 2 Branches | Unlimited Multi-Branch |
| **Internal Stock Tanks** | Disabled (0 Tanks) | Up to 2 Holding Tanks | Unlimited Stock Tanks |
| **Customer Directory & Bookings**| Full Access | Full Access | Full Access |
| **Live Job Dispatch & Driver App**| Full Access (Accept/Reject, GPS)| Full Access | Full Access |
| **Invoicing & Cash Collections** | Full Access | Full Access | Full Access |
| **Multi-Job Payment Allocations** | Basic Single-Job Only | Full Multi-Job Allocations | Full Multi-Job Allocations |
| **Previous Pending Cash Intake** | Included | Included | Included |
| **Fuel & Mileage Tracking** | Basic Odometer Log | Full 4-Angle Photo Verification| Full 4-Angle Photo + Fuel Analytics |
| **Driver Payroll Settlements** | Basic Per-Turn Only | Multi-Model (Turn, Comm, Allow) | Multi-Model + Frozen Rate Snapshots |
| **Waste Movement Ledger** | Direct Disposal Only | Direct + Yard Stock Movements | Complete Multi-Leg Sludge Transfers |
| **Prepaid Disposal Credits** | Disabled | Disabled | Full Automated Gate Credit Deductions |
| **Sole Proprietor Tax Module** | Disabled | Standard Reports | Full Inland Revenue Act Working Papers |
| **Custom Financial Report Generator**| Basic Date Filters | Full Multi-Date Itemized Selector| Full Multi-Date + Immutable Snapshots |
| **Report Export Formats** | Standard PDF | Branded PDF + Excel (.xlsx) | Branded PDF, Excel, Native WhatsApp Share |
| **AI Telephone Hotline Agent** | Optional Paid Add-on | Optional Paid Add-on | Priority Integration Ready |
| **Customer Support SLA** | Standard Email (48h) | WhatsApp & Phone (12h) | Dedicated Account Manager (2h) |

---

### 5.2 Dynamic Super Admin Pricing & Quota Management (Non-Hardcoded)
- **Database-Driven Rates**: All plan names, pricing tiers in LKR, vehicle limits, user limits, branch limits, and feature flags are stored in Table 2.48 `subscription_plans` and Table 2.49 `subscription_plan_features`.
- **Effective Dating**: Pricing revisions support scheduled effective dates (`effective_from`, `effective_to`). Updating a plan's price for future subscribers **never retroactively modifies active recurring contracts** without an explicit migration workflow.
- **Tenant-Specific Overrides**: The Super Admin can create custom enterprise plans or assign grandfathered rates to founding tenants like DW Transport.

---

### 5.3 Commercial Models: Monthly SaaS, Annual SaaS & One-Time Licenses
The platform accommodates three commercial engagement models:
1. **Monthly Hosted SaaS Subscription**: The primary commercial model. Tenants pay monthly in advance (LKR 5,000, 8,500, or 10,500). Includes continuous cloud hosting, database maintenance, automatic updates, and technical support.
2. **Annual Hosted SaaS Subscription**: Tenants pay 12 months in advance with a standard commercial incentive (e.g. 2 months free: 10x monthly fee). Locks in pricing and simplifies accounting.
3. **One-Time Software License Option**: For municipal councils or enterprise logistics firms requiring a perpetual software license.
   - **Crucial Distinction**: The software license grant is separate from ongoing operational costs.
   - The contract explicitly defines ongoing cloud infrastructure hosting fees, Supabase database storage fees, Google Maps API usage, SMS gateway pass-through costs, and annual maintenance/support contracts (AMC). A one-time license **never guarantees unlimited free cloud infrastructure or lifetime engineering support**.
4. **Optional Add-On Modules**: Modular subscriptions for high-consumption features:
   - Extra Bowser Fleet Pack (+5 Vehicles: LKR 2,500/mo).
   - Dedicated AI Telephone Voice Agent Channel (SIP integration + LLM minutes).
   - Automated WhatsApp SMS Dispatch Notification Pack.

---

### 5.4 The 10-Stage Subscription Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> TRIAL : Self-Registration / Free Trial
    TRIAL --> PENDING_PAYMENT : Trial Expired (Invoice Issued)
    TRIAL --> ACTIVE : Early Subscription Payment Verified
    
    PENDING_PAYMENT --> ACTIVE : Renewal Payment Verified by Super Admin
    PENDING_PAYMENT --> GRACE_PERIOD : Due Date Passed Without Payment
    
    ACTIVE --> RENEWAL_DUE : 7 Days Prior to Period Expiration
    RENEWAL_DUE --> ACTIVE : Renewal Verified Early
    RENEWAL_DUE --> GRACE_PERIOD : Period Expired (Due Date Passed)
    
    GRACE_PERIOD --> ACTIVE_AFTER_VERIFIED_RENEWAL : Payment Verified During Grace
    GRACE_PERIOD --> READ_ONLY : Grace Period Lapsed (Automatic Lockdown)
    
    READ_ONLY --> ACTIVE_AFTER_VERIFIED_RENEWAL : Overdue Payment Verified by Super Admin
    READ_ONLY --> SUSPENDED : 60 Days Unpaid (Super Admin Action)
    
    SUSPENDED --> CANCELLED : 90 Days Unpaid (Formal Notice)
    CANCELLED --> [*] : Permanent Data Purge (After 365 Days Retention)
    
    ACTIVE_AFTER_VERIFIED_RENEWAL --> ACTIVE : System State Restored
```

1. **`TRIAL`**: 14-day evaluation period. Full access to Silver/Gold plan features. Quota capped.
2. **`ACTIVE`**: Verified paid subscription. Unrestricted read/write access to all plan modules.
3. **`RENEWAL_DUE`**: Triggered 7 days prior to billing cycle end. Pro-forma invoice issued in `subscription_invoices`. Automated notifications sent to Tenant Admin. Full access continues.
4. **`PENDING_PAYMENT`**: Awaiting verification of bank transfer slip or cheque clearance.
5. **`GRACE_PERIOD`**: Initiated immediately when the due date passes. Super Admin configurable duration (default: 7 days, configurable to 14 or 30 days). Warning banner displayed on Admin Web & Mobile. Operations continue uninhibited so customer waste jobs are not disrupted.
6. **`READ_ONLY`**: Triggered automatically when the Grace Period expires without verified payment. Database blocks all `INSERT`, `UPDATE`, and `DELETE` operations. Driver mobile apps cannot submit field logs. Authorized tenant users can view historical records, download reports, export business data, and view renewal payment instructions.
7. **`ACTIVE_AFTER_VERIFIED_RENEWAL`**: Intermediate state during atomic execution of `restore_tenant_subscription()`. Restores full write access, clears grace period flags, advances billing periods, and records full audit logs.
8. **`SUSPENDED`**: Severe non-payment (60+ days overdue) or breach of platform terms. Tenant users are barred from logging in except the primary Tenant Admin who sees only a suspension notice and payment portal.
9. **`CANCELLED`**: Formal termination requested by tenant or executed after 90 days of suspension.
10. **`EXPIRED`**: Legacy or historical state for lapsed temporary/promotional contracts.

---

### 5.5 Approved Grace Period + Read-Only Policy Technical Execution
- **Backend & Database Enforcement**: Rather than relying on frontend client UI flags, write protection is enforced directly in PostgreSQL via trigger function `check_tenant_write_permission()` and Supabase RLS across all 45 tenant business tables.
- **Driver Mobile App Behavior**: Driver apps cannot submit suction records, stage completions, cash collections, or fuel entries. The app displays an informative notice and receives a standardized HTTP 403 Forbidden code: `SUBSCRIPTION_READ_ONLY`.
- **Mobile Offline Queue Quarantine**: When a mobile device reconnects while the tenant is in `READ_ONLY` mode, queued offline sync requests are rejected and quarantined locally in a retry pool rather than written or bypassing subscription gates.
- **AI Phone Booking Integration**: Inbound telephone calls to the AI Voice Agent receive a polite temporary downtime notice (`TENANT_IN_READ_ONLY`) and reject new booking intake.
- **Preservation of Historical Data Visibility**: Authorized tenant users continue to view their own historical records according to normal role permissions (view jobs, customer directory, bowser fleet, invoices, payment history, expenses, salaries, reports).
- **Report Downloads & Data Export Rights**: Tenant Admins retain full rights to download previously generated PDFs, view existing reports, and access data export functions (CSV, Excel `.xlsx`) to safeguard business continuity and proprietary records.
- **Privacy Boundaries Uncompromised**: Read-only mode **never bypasses tenant isolation or driver privacy barriers** (drivers still cannot see company P&L, expenses, or debtor balances).
- **Separation of Expiry vs. Termination**: Subscription expiry (temporary read-only state) is strictly segregated from formal account termination (governed by Super Admin policy under `platform_subscription_configs.data_retention_period_days = 365`). The approved **SAFE DELETE** policy is fully preserved.

---

## 6. Custom Final Financial Report Generator & Full Itemized PDF

Every subscribing company possesses its own completely isolated **Custom Final Financial Report Generator**. This engine allows the Tenant Admin to compile defensible, precision audit statements by manually selecting specific, non-contiguous transactions across multiple operating dates.

### 6.1 Multi-Date Non-Contiguous Transaction Selection Workflow
In real-world Sri Lankan gully bowser operations, an administrator often needs to compile a financial statement for specific completed trips and cash reconciliations across different dates, while excluding disputed jobs or unverified expenses.

```mermaid
flowchart TD
    AdminUI["Admin Report Builder Interface (Web / Mobile)"]
    
    subgraph SelectionEngine["Independent Transaction Picker Across Dates"]
        D1["Date 1: 5 Jobs Available ➔ Admin Checks 2 Jobs"]
        D2["Date 2: 5 Jobs Available ➔ Admin Checks 4 Jobs"]
        D3["Date 3: 10 Jobs Available ➔ Admin Checks All 10 Jobs"]
        
        I1["Income Tab: Independently Select 8 Verified Receipts"]
        E1["Expense Tab: Independently Select 5 Approved Invoices"]
        S1["Salary Tab: Independently Select 3 Driver Turn Settlements"]
    end
    
    AdminUI --> D1
    AdminUI --> D2
    AdminUI --> D3
    AdminUI --> I1
    AdminUI --> E1
    AdminUI --> S1
    
    D1 & D2 & D3 --> Aggregate["Total Exactly 16 Jobs Selected"]
    I1 & E1 & S1 --> Aggregate
    
    Aggregate --> SaveSnapshot["Save Report Snapshot to Database
(custom_financial_reports & custom_report_items)"]
    SaveSnapshot --> RenderPDF["Generate Full Itemized Professional PDF
(Zero use of the word 'Selected')"]
```

---

### 6.2 Selection Controls & Independent Category Selection
1. **Selection Tools**:
   - **Select All**: Check all items currently matching filters.
   - **Deselect All**: Clear selections across all dates.
   - **Select All Filtered Results**: Compound multi-filter criteria and check all matches.
   - **Individual Checkboxes**: Precision toggle per transaction row.
   - **Persistent Cross-Date State**: Selections are preserved in local application state while the admin navigates between calendar dates, search queries, and category tabs.
   - **Real-Time Running Totals**: The interface displays a persistent floating counter: `Selected Jobs: 16 (LKR 245,000.00) | Selected Expenses: 5 (LKR 38,000.00) | Selected Salaries: 3 (LKR 22,000.00)`.
2. **Independent Selection Categories**:
   - **Income Selection**: Bowser job revenue, failed-job transport callout charges, other business income (commercial cleaning, equipment rental).
   - **Expense Selection**: Driver on-road expenses, diesel fuel logs, vehicle mechanical repairs, municipal dumping gate fees, company operating overheads (rent, CEB electricity, water, telecom).
   - **Salary Selection**: Driver and helper crew settlements. Displays employee name, salary period, calculation method, completed turns, base pay, allowances, deductions, and net payable amount.

---

### 6.3 Strict Business Terminology Invariant (Zero "Selected" in Final PDF)

> [!IMPORTANT]
> **Strict Legal & Commercial Terminology Mandate**:
> The word **"Selected"** is permitted **ONLY inside the internal Admin report preparation screen**.
> 
> Under no circumstances does the word "Selected" appear anywhere on the generated customer/corporate PDF, Excel export, or saved financial statement.
> 
> The final report must look like a formal, authoritative corporate financial statement.

#### Required Exact Labels in Final Report:
| Internal Report Builder Label (Admin UI Only) | Exact Label Required on Final Exported PDF / Excel / Saved Report |
|---|---|
| `Selected Jobs` | **Job Details** |
| `Selected Income` | **Income Details** |
| `Selected Expenses` | **Expense Details** |
| `Selected Salaries` | **Salary Details** |
| `Total Selected Income` | **Total Income** |
| `Total Selected Expenses` | **Total Expenses** |
| `Total Selected Salaries` | **Total Salaries** |
| `Net Selected Balance` | **Net Profit / Net Balance** |

---

### 6.4 12 Core Calculation Accuracy Rules (Zero Double-Counting)

1. **Explicit Whitelist Inclusion**: Only records whose unique IDs are explicitly linked in Table 2.23 `custom_report_items` contribute to financial totals. Unchecked transactions are strictly excluded.
2. **No Automatic Backfill**: Unselected jobs occurring on dates within the reporting range are **never automatically added**.
3. **Invoicing vs. Payment Separation**: An invoice and its corresponding payment receipt are never added together in the same income column to prevent doubling gross revenue.
4. **Accrual Turnover vs. Cash Flow**: The report clearly indicates whether turnover represents Billed Invoices (accrual) or Collected Cash.
5. **Historical Debt Collections Isolated**: Cash collected today for past jobs is reported under debt recovery allocations and **never counted as today's operating turnover**.
6. **Expense Uniqueness**: An expense recorded in `expenses` or `company_expenses` is counted once; sub-document items are never aggregated a second time.
7. **Transaction Reference Integrity**: Every line item displays its permanent unique sequence number (`JOB-...`, `INV-...`, `REC-...`, `EXP-...`, `PAY-...`).
8. **Exclusion of Reversed/Cancelled Records**: Cancelled jobs, reversed payments, and voided invoices are excluded by default. If included for audit transparency, their values are factored as LKR 0.00 with an explicit status stamp.
9. **Stock Transfers Generate Zero Financials**: Sludge movements between bowsers and yard stock tanks have zero financial value and are barred from income or expense totals.
10. **Salaries Displayed in Dedicated Column**: Driver/helper payroll is displayed in its own dedicated section and summary card.
11. **No Double Deduction of Salaries**: Crew settlements are deducted exactly once in the final formula.
12. **Defensible Calculation Formula**:
    $$\text{Net Profit / Net Balance} = \text{Total Income} - \text{Total Expenses (Excluding Salaries)} - \text{Total Salaries}$$

---

### 6.5 Full Itemized Final Report Layout & Fields

A summary-only report is strictly rejected. The exported PDF must display the **complete itemized particulars of every single included transaction**:

#### 1. Executive Summary Cards (Top of Report)
- **Total Income**: LKR `XXX,XXX.XX`
- **Total Expenses**: LKR `XXX,XXX.XX`
- **Total Salaries**: LKR `XXX,XXX.XX`
- **Net Profit / Net Balance**: LKR `XXX,XXX.XX`

#### 2. Section: Job Details (Grouped by Actual Service Date)
*Table repeating header on every page:*
- Service Date & Time
- Job Number
- Customer / Corporate Name & Contact
- Service Address / GPS Location
- Assigned Vehicle Registration & Driver / Helper Names
- Number of Customer Turns Completed
- Actual Waste Quantity (Litres Pumped)
- Service Classification (Residential Septic, Industrial Sludge, Commercial Grease)
- Base Tariff Charge (LKR)
- Additional Surcharges (Distance, Extra Hose, Emergency) (LKR)
- Manager Authorized Discounts (LKR)
- Final Job Amount (LKR)
- Payment Status & Remittance Method (Cash, Bank Transfer, Cheque, Credit)
- Actual Amount Collected (LKR)
- Outstanding Balance Due (LKR)
- Trip Status & Driver Notes

#### 3. Section: Income Details (Individual Itemized Journal)
- Transaction Date
- Income Sequence Reference (`INC-...` or `REC-...`)
- Revenue Category (Gully Bowser Service, Callout Fee, Commercial Cleaning, Equipment Rental)
- Customer / Remitting Client Name
- Description & Scope of Service Rendered
- Related Job Number (if applicable)
- Payment Method & Transaction Reference / Cheque Number
- Received Amount in LKR
- Payment Clearance Status

#### 4. Section: Expense Details (Individual Itemized Journal)
- Incurred Date
- Expense Sequence Reference (`EXP-...` or `CO-EXP-...`)
- Category (Fuel Diesel, Vehicle Mechanical Repair, Dump Gate Fee, Office Rent, CEB Electricity)
- Description & Justification
- Supplier / Workshop / Payee Name & Supplier TIN
- Vehicle Registration or Staff Profile (where applicable)
- Payment Method & Reference
- Incurred Amount in LKR
- Manager Approval Status & Tax Deductibility Tag

#### 5. Section: Salary Details (Individual Itemized Payroll Journal)
- Staff Member Name & Role (Driver / Helper)
- Payroll Settlement Number (`PAY-...`)
- Covered Payroll Cycle Dates
- Applied Compensation Model (Per-Turn, Commission, Base+Turn)
- Activity Breakdown: Customer Turns count (Activity A) & Stock Transfer Turns count (Activity B)
- Applicable Rate Snapshot (LKR 1,000 / LKR 500)
- Monthly Base Salary (LKR)
- Trip Allowances & Incentive Bonuses (LKR)
- Authorized Deductions & Cash Advances (LKR)
- Net Payable Payout Amount (LKR)
- Payout Settlement Status & Payment Method

---

### 6.6 Saved Report Snapshots & Immutable JSON State
- **Audit Defensibility**: When an administrator saves a custom report, the system creates a master record in Table 2.22 `custom_financial_reports` and links each transaction in Table 2.23 `custom_report_items`.
- **Immutable JSON Freeze**: An exact, unalterable snapshot of all computed line items and totals is frozen into `custom_financial_reports.frozen_report_data (JSONB)`.
- **Historical Preservation**: If underlying job amounts, fuel costs, or customer details are subsequently modified in the operational database, **the saved historical report remains 100% frozen and unchanged**, ensuring absolute fidelity for tax audits and certified accountant sign-offs.

---

---

## 7. Complete 57-Table Relational Database Schema Specification

The master database schema is organized into 12 cohesive operational, logistics, financial, and multi-tenant SaaS governance modules:

```mermaid
erDiagram
    TENANTS ||--o{ TENANT_MEMBERSHIPS : "has_members"
    TENANTS ||--o{ SUBSCRIPTION_INVOICES : "billed_for"
    TENANTS ||--o{ SUBSCRIPTION_LIFECYCLE_LOGS : "logs_state"
    TENANTS ||--o{ SUPPORT_ACCESS_GRANTS : "grants_support"
    TENANTS ||--o| TENANT_SUBSCRIPTIONS : "subscribes_via"
    TENANTS ||--o| BUSINESS_PROFILE : "legal_identity"
    TENANTS ||--o{ CUSTOMERS : "owns_customers"
    TENANTS ||--o{ VEHICLES : "owns_fleet"
    TENANTS ||--o{ DISPOSAL_SITES : "configures_sites"
    TENANTS ||--o{ STOCK_TANKS : "manages_tanks"
    TENANTS ||--o{ SERVICE_ZONES : "defines_zones"
    TENANTS ||--o{ BOOKINGS : "receives_bookings"
    TENANTS ||--o{ JOBS : "executes_jobs"
    TENANTS ||--o{ INVOICES : "issues_invoices"
    TENANTS ||--o{ OTHER_BUSINESS_INCOMES : "commercial_income"
    TENANTS ||--o{ PAYMENTS : "collects_receipts"
    TENANTS ||--o{ CASH_HANDOVERS : "shift_handovers"
    TENANTS ||--o{ CUSTOM_FINANCIAL_REPORTS : "saves_reports"
    TENANTS ||--o{ EXPENSES : "incurs_expenses"
    TENANTS ||--o{ COMPANY_EXPENSES : "incurs_overheads"
    TENANTS ||--o{ BUSINESS_LOANS : "commercial_loans"
    TENANTS ||--o{ PROPRIETOR_DRAWINGS : "proprietor_draws"
    TENANTS ||--o{ PROPRIETOR_OTHER_INCOMES : "external_income"
    TENANTS ||--o{ TAX_YEAR_CONFIGS : "indexes_tax_years"
    TENANTS ||--o{ CAPITAL_ASSETS : "asset_register"
    TENANTS ||--o{ COMPENSATION_RULES : "payroll_rules"
    TENANTS ||--o{ CREW_SETTLEMENTS : "payroll_settlements"
    TENANTS ||--o{ STAFF_LEAVE_REQUESTS : "leave_requests"
    TENANTS ||--o{ BROADCAST_MESSAGES : "broadcasts"
    TENANTS ||--o{ AUDIT_LOGS : "tenant_audit_trail"
    SUBSCRIPTION_PLANS ||--o{ SUBSCRIPTION_PLAN_FEATURES : "defines_features"
    SUBSCRIPTION_PLANS ||--o{ TENANT_SUBSCRIPTIONS : "plan_tier"
    SUBSCRIPTION_INVOICES ||--o{ SUBSCRIPTION_PAYMENTS : "settled_by"
    PLATFORM_SUBSCRIPTION_CONFIGS ||--o{ TENANTS : "platform_policy"
    PROFILES ||--o{ TENANT_MEMBERSHIPS : "belongs_to_tenants"
    CUSTOMERS ||--o{ BOOKINGS : "places"
    CUSTOMERS ||--o{ INVOICES : "billed_to"
    CUSTOMERS ||--o{ PAYMENTS : "remits"
    SERVICE_ZONES ||--o{ PRICING_RULES : "governs_pricing"
    SERVICE_ZONES ||--o{ TRANSPORT_CHARGE_RULES : "governs_callout"
    PRICING_RULES ||--o{ JOBS : "applies_tariff"
    TRANSPORT_CHARGE_RULES ||--o{ JOBS : "applies_callout_rule"
    VEHICLES ||--o{ JOBS : "assigned_to"
    VEHICLES ||--o{ FUEL_LOGS : "consumes"
    VEHICLES ||--o{ EXPENSES : "fleet_maintenance"
    VEHICLES ||--o{ WASTE_MOVEMENTS : "transports"
    VEHICLES ||--o{ COMPENSATION_RULES : "vehicle_rates"
    DISPOSAL_SITES ||--o{ JOBS : "dumped_at"
    DISPOSAL_SITES ||--o{ WASTE_MOVEMENTS : "receives_sludge"
    DISPOSAL_SITES ||--o{ DISPOSAL_SITE_CREDITS : "holds_credit"
    STOCK_TANKS ||--o{ STOCK_ADJUSTMENTS : "adjusted_by"
    STOCK_TANKS ||--o{ WASTE_MOVEMENTS : "stores_or_dispatches"
    BOOKINGS ||--o| JOBS : "converts_to"
    JOBS ||--o{ JOB_STAGES : "milestones"
    JOBS ||--o| INVOICES : "generates_bill"
    JOBS ||--o{ WASTE_MOVEMENTS : "generates_sludge_flow"
    INVOICES ||--o{ INVOICE_ITEMS : "details"
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : "settled_by"
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : "distributes_funds"
    CUSTOM_FINANCIAL_REPORTS ||--o{ CUSTOM_REPORT_ITEMS : "includes_items"
    EXPENSE_CATEGORIES ||--o{ EXPENSES : "fleet_categories"
    EXPENSE_CATEGORIES ||--o{ COMPANY_EXPENSES : "overhead_categories"
    EXPENSES ||--o{ EXPENSE_DOCUMENTS : "supported_by"
    COMPANY_EXPENSES ||--o{ EXPENSE_DOCUMENTS : "supported_by"
    BUSINESS_LOANS ||--o{ LOAN_REPAYMENTS : "serviced_by"
    CAPITAL_ASSETS ||--o{ CAPITAL_ALLOWANCE_SCHEDULES : "depreciates"
    TAX_YEAR_CONFIGS ||--o{ ANNUAL_TAX_COMPUTATIONS : "annual_computation"
    ANNUAL_TAX_COMPUTATIONS ||--o{ TAX_COMPUTATION_LINE_ITEMS : "tax_lines"
    COMPENSATION_RULES ||--o{ CREW_SETTLEMENTS : "determines_pay"
    BROADCAST_MESSAGES ||--o{ MESSAGE_READ_RECEIPTS : "tracks_reads"
```

---

### Module 1: Tenant Identity & Business Entity Management

#### 2.1 Table: `business_profile`
- **Purpose**: Singleton company configuration anchoring the subscribing tenant's legal identity, registration numbers, tax status, and bank coordinates.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique profile record ID |
| `tenant_id` | `UUID` | UNIQUE, NOT NULL, FK -> `tenants(id)` ON DELETE CASCADE | None | Associated subscribing tenant organization |
| `business_name` | `VARCHAR(200)` | NOT NULL | None | Legal trading name (e.g. "DW Transport") |
| `entity_type` | `VARCHAR(50)` | NOT NULL, CHECK (`entity_type IN ('sole_proprietorship', 'partnership', 'private_limited')`) | `'sole_proprietorship'` | Legal entity classification |
| `proprietor_full_name`| `VARCHAR(200)` | NOT NULL | None | Legal name of Sole Proprietor / Managing Director |
| `tin_number` | `VARCHAR(30)` | NOT NULL | None | Inland Revenue Taxpayer Identification Number |
| `is_vat_registered` | `BOOLEAN` | NOT NULL | `FALSE` | **Initial Status: NOT REGISTERED** |
| `vat_registration_number`| `VARCHAR(50)` | NULL | None | Required only if `is_vat_registered = TRUE` |
| `vat_effective_from_date`| `DATE` | NULL | None | Date VAT registration takes effect in future |
| `vat_deregistration_date`| `DATE` | NULL | None | Date deregistered (if applicable) |
| `registered_address` | `TEXT` | NOT NULL | None | Official depot and administrative address |
| `contact_phone` | `VARCHAR(20)` | NOT NULL | None | Primary business hotline |
| `secondary_phone` | `VARCHAR(20)` | NULL | None | Alternative office / dispatch number |
| `billing_email` | `VARCHAR(100)` | NOT NULL | None | Invoicing and official correspondence email |
| `logo_url` | `TEXT` | NULL | None | Supabase Storage URL of tenant company logo |
| `bank_name` | `VARCHAR(100)` | NOT NULL | None | Commercial bank for customer remittances |
| `bank_branch` | `VARCHAR(100)` | NOT NULL | None | Bank branch name |
| `bank_account_number` | `VARCHAR(50)` | NOT NULL | None | Account number printed on customer invoices |
| `bank_account_name` | `VARCHAR(150)` | NOT NULL | None | Exact name on bank account |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.2 Table: `profiles`
- **Purpose**: Authenticated user accounts tied to Supabase Auth.
- **Ownership Scope**: **Tenant-Scoped** via `tenant_id` and mapped through `tenant_memberships`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK, FK -> `auth.users(id)` ON DELETE CASCADE | None | Matches Supabase Auth user ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Active primary tenant organization |
| `role` | `VARCHAR(20)` | NOT NULL, CHECK (`role IN ('super_admin', 'admin', 'manager', 'accountant', 'driver', 'helper')`) | `'driver'` | Authorization role |
| `full_name` | `VARCHAR(150)` | NOT NULL | None | Employee / user full name |
| `phone_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan mobile number (e.g. `+94771234567`) |
| `nic_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | National Identity Card number |
| `profile_photo_url` | `TEXT` | NULL | None | Driver / staff avatar photo |
| `preferred_language` | `VARCHAR(10)` | NOT NULL, CHECK (`preferred_language IN ('si', 'en')`) | `'si'` | UI language (`si` = Sinhala, `en` = English) |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Account enable/disable switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 2: Customer Relationship Management & Debtors

#### 2.3 Table: `customers`
- **Purpose**: Subscribing tenant's directory of residential and corporate septic service clients.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique customer identifier |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Tenant organization owning this client |
| `customer_code` | `VARCHAR(30)` | NOT NULL | None | e.g. `CUST-DW-00104` |
| `customer_type` | `VARCHAR(25)` | NOT NULL, CHECK (`customer_type IN ('residential', 'commercial_hotel', 'industrial_factory', 'government_institution')`) | `'residential'` | Market segment |
| `full_name` | `VARCHAR(200)` | NOT NULL | None | Person name or company name |
| `contact_person` | `VARCHAR(150)` | NULL | None | For corporate accounts |
| `phone_primary` | `VARCHAR(20)` | NOT NULL | None | Primary mobile/landline |
| `phone_secondary` | `VARCHAR(20)` | NULL | None | Alternative phone |
| `email` | `VARCHAR(100)` | NULL | None | Billing email |
| `tin_number` | `VARCHAR(30)` | NULL | None | Customer TIN (for corporate tax invoices) |
| `vat_number` | `VARCHAR(30)` | NULL | None | Customer VAT number |
| `address_line1` | `VARCHAR(255)` | NOT NULL | None | Physical service location |
| `address_line2` | `VARCHAR(255)` | NULL | None | Landmark / Suburb |
| `city` | `VARCHAR(100)` | NOT NULL | None | City (e.g. Mahabage, Negombo, Wattala) |
| `postal_code` | `VARCHAR(10)` | NULL | None | Sri Lankan postal code |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded longitude |
| `access_lane_class` | `VARCHAR(30)` | NOT NULL, CHECK (`access_lane_class IN ('narrow_under_10ft', 'standard_10_to_15ft', 'broad_over_15ft')`) | `'standard_10_to_15ft'` | Road constraint |
| `credit_terms_days` | `INTEGER` | NOT NULL, CHECK (`credit_terms_days >= 0`) | `0` | Payment term (`0` for residential COD cash) |
| `credit_limit_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`credit_limit_lkr >= 0`) | `0.00` | Approved credit ceiling |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Customer active status |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, customer_code)`

---

### Module 3: Fleet Assets, Stock Tanks & Disposal Destinations

#### 2.4 Table: `vehicles`
- **Purpose**: Tenant's gully bowser trucks, vacuum pumps, capacities, hose reach, and road lane class.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Vehicle asset ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `registration_number` | `VARCHAR(20)` | NOT NULL | None | Sri Lankan license plate (e.g. `WP CAA-5412`) |
| `vehicle_make_model` | `VARCHAR(100)` | NOT NULL | None | e.g. Isuzu Forward, Tata LPT 1613 |
| `tank_capacity_liters`| `INTEGER` | NOT NULL, CHECK (`tank_capacity_liters > 0`) | None | e.g. 4000, 6000, 10000 |
| `max_hose_reach_meters`| `INTEGER`| NOT NULL, CHECK (`max_hose_reach_meters > 0`)| `60` | Max hose length carried on vehicle |
| `minimum_lane_width_ft`| `NUMERIC(4, 1)`| NOT NULL, CHECK (`minimum_lane_width_ft > 0`)| `9.0` | Vehicle width clearance required |
| `access_class_compatibility`| `VARCHAR(30)`| NOT NULL, CHECK (`access_class_compatibility IN ('compact_narrow_lanes', 'medium_access', 'heavy_highway_only')`)| `'medium_access'`| Dispatch compatibility |
| `chassis_number` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | Vehicle VIN |
| `engine_number` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | Engine serial number |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('active', 'on_job', 'maintenance', 'retired')`) | `'active'` | Operational status |
| `current_odometer` | `INTEGER` | NOT NULL, CHECK (`current_odometer >= 0`) | `0` | Latest recorded mileage in KM |
| `insurance_expiry_date`| `DATE` | NOT NULL | None | Commercial insurance expiration date |
| `revenue_license_expiry`|`DATE` | NOT NULL | None | Sri Lankan annual revenue license expiration |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Fleet active switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, registration_number)`

#### 2.5 Table: `disposal_sites`
- **Purpose**: Authorized wastewater treatment plants and private garden sites configured by each tenant.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Disposal facility ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `site_name` | `VARCHAR(150)` | NOT NULL | None | e.g. "Water Board – Raddolugama Plant", "Ja-Ela Garden" |
| `site_type` | `VARCHAR(40)` | NOT NULL, CHECK (`site_type IN ('municipal_treatment_plant', 'water_board_plant', 'mc_pumping_station', 'private_garden', 'authorized_sludge_bed')`) | None | Facility classification |
| `address` | `TEXT` | NOT NULL | None | Physical depot/site address |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded longitude |
| `gate_fee_model` | `VARCHAR(30)` | NOT NULL, CHECK (`gate_fee_model IN ('free', 'flat_per_dump', 'per_1000_liters', 'monthly_pass')`) | `'flat_per_dump'` | Fee calculation model |
| `current_fee_rate_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`current_fee_rate_lkr >= 0`)| `0.00` | Tariff in LKR |
| `prepaid_credit_balance_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`prepaid_credit_balance_lkr >= 0`)| `0.00` | Running balance of prepaid unloading credit |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active destination toggle |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, site_name)`

#### 2.6 Table: `stock_tanks`
- **Purpose**: Internal yard buffer holding tanks with non-hardcoded, fully editable capacity.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Holding tank ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `tank_code` | `VARCHAR(30)` | NOT NULL | None | e.g. `TANK-EKALA-01` |
| `tank_name` | `VARCHAR(100)` | NOT NULL | None | e.g. "Ekala Yard Primary Buffer Tank" |
| `yard_location` | `VARCHAR(150)` | NOT NULL | None | Depot/yard premises |
| `max_capacity_liters` | `INTEGER` | NOT NULL, CHECK (`max_capacity_liters > 0`) | None | Editable maximum storage volume in litres |
| `current_stock_liters`| `INTEGER` | NOT NULL, CHECK (`current_stock_liters >= 0 AND current_stock_liters <= max_capacity_liters`)| `0` | Real-time calculated volume in litres |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('active', 'maintenance', 'decommissioned')`) | `'active'` | Tank operational state |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active tank toggle |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, tank_code)`

#### 2.7 Table: `stock_adjustments`
- **Purpose**: Audited manual tank stock corrections (increase/decrease, zero revenue impact).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Adjustment entry ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `adjustment_number` | `VARCHAR(30)` | NOT NULL | None | Formatted sequence (e.g. `ADJ-2026-00042`) |
| `stock_tank_id` | `UUID` | NOT NULL, FK -> `stock_tanks(id)` ON DELETE RESTRICT | None | Target holding tank |
| `adjustment_type` | `VARCHAR(20)` | NOT NULL, CHECK (`adjustment_type IN ('increase', 'decrease')`) | None | Correction direction |
| `delta_liters` | `INTEGER` | NOT NULL, CHECK (`delta_liters > 0`) | None | Absolute volume of adjustment in litres |
| `previous_stock_liters`| `INTEGER` | NOT NULL, CHECK (`previous_stock_liters >= 0`) | None | Snapshot before adjustment |
| `new_stock_liters` | `INTEGER` | NOT NULL, CHECK (`new_stock_liters >= 0`) | None | Snapshot after adjustment |
| `reason_code` | `VARCHAR(40)` | NOT NULL, CHECK (`reason_code IN ('meter_calibration', 'unrecorded_spill', 'physical_dipstick_audit', 'settling_evaporation', 'sludge_dewatering', 'other')`) | None | Standardized reason code |
| `justification_notes`| `TEXT` | NOT NULL | None | Mandatory explanation |
| `adjusted_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Admin user executing adjustment |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Immutable timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, adjustment_number)`

#### 2.8 Table: `waste_movements`
- **Purpose**: Sludge movement ledger (Bowser/Tank/Site flows, load splitting, gate/meter proofs). Generates ZERO revenue.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Movement record ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `movement_number` | `VARCHAR(30)` | NOT NULL | None | Formatted sequence (e.g. `MOV-2026-00104`) |
| `movement_type` | `VARCHAR(40)` | NOT NULL, CHECK (`movement_type IN ('bowser_to_external_site', 'bowser_to_stock_tank', 'stock_tank_to_external_site', 'stock_tank_to_stock_tank')`) | None | Flow archetype |
| `job_id` | `UUID` | NULL, FK -> `jobs(id)` ON DELETE SET NULL | None | Originating customer job (NULL for bulk secondary transfers) |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Bowser truck performing movement |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver performing transport |
| `source_stock_tank_id`| `UUID` | NULL, FK -> `stock_tanks(id)` ON DELETE RESTRICT | None | Source holding tank (if tank transfer/dispatch) |
| `destination_stock_tank_id`| `UUID`| NULL, FK -> `stock_tanks(id)` ON DELETE RESTRICT | None | Destination tank (if buffering in yard) |
| `destination_disposal_site_id`| `UUID`| NULL, FK -> `disposal_sites(id)` ON DELETE RESTRICT| None | Destination disposal site (if dumping) |
| `volume_liters` | `INTEGER` | NOT NULL, CHECK (`volume_liters > 0`) | None | Physical sludge volume in litres |
| `load_fraction` | `VARCHAR(30)` | NOT NULL, CHECK (`load_fraction IN ('quarter', 'half', 'three_quarter', 'full', 'custom_liters')`) | `'full'` | Nominal fraction |
| `gate_fee_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`gate_fee_lkr >= 0`) | `0.00` | Gate fee paid at destination |
| `gate_pass_slip_photo_url`| `TEXT` | NULL | None | Photo of printed municipal disposal receipt |
| `flow_meter_photo_url`| `TEXT` | NULL | None | Photo of yard flow meter / sight tube |
| `recorded_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Actual execution timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, movement_number)`

#### 2.9 Table: `disposal_site_credits`
- **Purpose**: Audited ledger of prepaid disposal credits & deductions triggered upon confirmed unloading.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Credit ledger entry ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `transaction_number` | `VARCHAR(30)` | NOT NULL | None | Formatted sequence (e.g. `CRD-2026-00084`) |
| `disposal_site_id` | `UUID` | NOT NULL, FK -> `disposal_sites(id)` ON DELETE RESTRICT | None | Plant facility |
| `transaction_type` | `VARCHAR(25)` | NOT NULL, CHECK (`transaction_type IN ('prepaid_topup', 'unloading_deduction', 'manual_adjustment', 'refund')`) | None | Entry type |
| `amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`amount_lkr > 0`) | None | Monetary value in LKR |
| `previous_balance_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`previous_balance_lkr >= 0`) | None | Balance before transaction |
| `new_balance_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`new_balance_lkr >= 0`) | None | Balance after transaction |
| `waste_movement_id` | `UUID` | NULL, FK -> `waste_movements(id)` ON DELETE SET NULL | None | Linked movement (mandatory for unloading deductions) |
| `payment_reference` | `VARCHAR(100)` | NULL | None | Cheque number or bank deposit slip for top-ups |
| `proof_document_url` | `TEXT` | NULL | None | Photo of bank receipt or official plant slip |
| `recorded_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Staff logging the entry |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, transaction_number)`

---

### Module 4: Pricing, Service Zones & Tariffs

#### 2.10 Table: `service_zones`
- **Purpose**: Tenant's geographical operational areas governing localized base tariffs.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Zone ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `zone_name` | `VARCHAR(100)` | NOT NULL | None | e.g. "Colombo Metro Area", "Gampaha Suburban" |
| `district` | `VARCHAR(50)` | NOT NULL | `'Colombo'` | Administrative district |
| `base_dispatch_yard_name`| `VARCHAR(100)`| NOT NULL | `'Main Depot - Nugegoda'`| Reference yard |
| `description` | `TEXT` | NULL | None | Boundary notes |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active indicator |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, zone_name)`

#### 2.11 Table: `pricing_rules`
- **Purpose**: Tenant's configurable tariff engine removing hardcoded prices from the codebase.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Pricing rule ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `rule_code` | `VARCHAR(50)` | NOT NULL | None | e.g. `PR-COL-5000L-2026` |
| `service_zone_id` | `UUID` | NOT NULL, FK -> `service_zones(id)` ON DELETE RESTRICT | None | Applicable logistics zone |
| `capacity_tier_liters` | `INTEGER` | NOT NULL, CHECK (`capacity_tier_liters > 0`) | None | e.g. 4000, 6000, 10000 |
| `customer_type` | `VARCHAR(20)` | NOT NULL, CHECK (`customer_type IN ('household', 'company', 'all')`) | `'all'` | Target segment |
| `base_fare_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`base_fare_lkr >= 0`) | None | Base service fee |
| `included_distance_km` | `NUMERIC(6, 2)` | NOT NULL, CHECK (`included_distance_km >= 0`) | `10.00` | Roundtrip KM covered by base fare |
| `extra_per_km_rate_lkr` | `NUMERIC(8, 2)` | NOT NULL, CHECK (`extra_per_km_rate_lkr >= 0`) | `180.00` | Surcharge beyond included distance |
| `standard_included_hose_meters`| `INTEGER` | NOT NULL | `30` | Standard hose reach included |
| `extra_hose_per_meter_lkr` | `NUMERIC(8, 2)`| NOT NULL | `150.00` | Surcharge per additional meter |
| `emergency_surcharge_lkr` | `NUMERIC(10, 2)`| NOT NULL | `2500.00` | Surcharge for urgent same-day overflows |
| `night_surcharge_lkr` | `NUMERIC(10, 2)`| NOT NULL | `3000.00` | Surcharge for night operations (8PM - 6AM) |
| `effective_from` | `DATE` | NOT NULL | None | Activation date |
| `effective_to` | `DATE` | NULL | None | Expiration date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active rule switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, rule_code)`

#### 2.12 Table: `transport_charge_rules` (Failed Job Transport / Callout Rates)
- **Purpose**: Configurable tariff matrix governing callout fees when a bowser visits a customer site but cannot complete suction.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Callout rule ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `rule_name` | `VARCHAR(100)` | NOT NULL | None | e.g. "Colombo - Narrow Access Callout - Medium" |
| `vehicle_class` | `VARCHAR(50)` | NOT NULL, CHECK (`vehicle_class IN ('small_bowser', 'medium_bowser', 'large_bowser', 'any')`) | `'any'` | Applicable vehicle size |
| `service_zone_id` | `UUID` | NULL, FK -> `service_zones(id)` ON DELETE SET NULL | None | Applicable zone (NULL = all zones) |
| `failure_reason` | `VARCHAR(50)` | NOT NULL, CHECK (`failure_reason IN ('road_blocked_too_narrow', 'hose_length_insufficient', 'customer_unreachable', 'customer_cancelled_on_arrival', 'solidified_sludge_unpumpable', 'disposal_site_closed', 'unsafe_pit_condition', 'wrong_address', 'any')`) | `'any'` | Reason code |
| `min_charge_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`min_charge_lkr >= 0`) | `0.00` | Minimum permissible transport charge |
| `default_charge_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`default_charge_lkr >= min_charge_lkr AND default_charge_lkr <= max_charge_lkr`) | `3000.00` | Default rate on mobile app |
| `max_charge_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`max_charge_lkr >= default_charge_lkr`) | `6000.00` | Maximum charge driver can enter |
| `is_driver_negotiable`| `BOOLEAN` | NOT NULL | `TRUE` | Whether driver can adjust within bounds |
| `allow_zero_waiver`| `BOOLEAN` | NOT NULL | `TRUE` | Whether driver/admin can waive charge to LKR 0 |
| `effective_from` | `DATE` | NOT NULL | None | Activation date |
| `effective_to` | `DATE` | NULL | None | Expiration date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active rule switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, rule_name)`

---

### Module 5: Bookings, Jobs & Live Trip Tracking

#### 2.13 Table: `bookings`
- **Purpose**: Inbound customer requests initiated via office phone, Web Admin, or AI Telephone Voice Agent.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Booking ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `booking_number` | `VARCHAR(30)` | NOT NULL | None | e.g. `BK-DW-2026-00452` |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Associated client |
| `source` | `VARCHAR(25)` | NOT NULL, CHECK (`source IN ('phone_call', 'web_admin', 'ai_voice_call', 'whatsapp', 'walk_in')`) | `'phone_call'` | Inbound intake source |
| `requested_service_date`| `DATE` | NOT NULL | None | Target execution date |
| `requested_time_slot` | `VARCHAR(30)` | NOT NULL, CHECK (`requested_time_slot IN ('morning_8_12', 'afternoon_12_4', 'evening_4_8', 'night_emergency')`) | `'morning_8_12'` | Time window |
| `estimated_load_fraction`| `VARCHAR(30)` | NOT NULL, CHECK (`estimated_load_fraction IN ('quarter', 'half', 'three_quarter', 'full', 'custom_liters')`) | `'full'` | Fractional estimate |
| `estimated_waste_liters`| `INTEGER` | NOT NULL, CHECK (`estimated_waste_liters > 0`) | `5000` | Estimated volume in litres |
| `estimated_hose_length_meters`| `INTEGER` | NULL | `30` | Estimated distance to pit |
| `access_lane_notes` | `TEXT` | NULL | None | Road width notes |
| `urgency` | `VARCHAR(20)` | NOT NULL, CHECK (`urgency IN ('normal', 'urgent', 'emergency_overflow')`) | `'normal'` | Priority |
| `site_address` | `TEXT` | NOT NULL | None | Service destination address |
| `site_latitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded latitude |
| `site_longitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded longitude |
| `quoted_price_lkr` | `NUMERIC(10, 2)`| NULL | None | Price estimate quoted to customer |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('pending_review', 'confirmed', 'assigned_to_job', 'cancelled')`) | `'pending_review'` | Lifecycle status |
| `ai_call_session_id` | `VARCHAR(100)` | NULL | None | Telephony/SIP call session ID |
| `cancellation_reason` | `TEXT` | NULL | None | If cancelled prior to dispatch |
| `notes` | `TEXT` | NULL | None | Dispatcher remarks |
| `created_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Dispatcher who logged booking (NULL for AI) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, booking_number)`

#### 2.14 Table: `jobs`
- **Purpose**: Central operational trip execution entity with dual price retention, failure callout charges, and volume tracking.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Operational job ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `job_number` | `VARCHAR(30)` | NOT NULL | None | e.g. `JOB-DW-2026-00318` |
| `booking_id` | `UUID` | UNIQUE, NOT NULL, FK -> `bookings(id)` ON DELETE RESTRICT | None | Originating customer booking |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Billed client |
| `vehicle_id` | `UUID` | NOT NULL, FK -> `vehicles(id)` ON DELETE RESTRICT | None | Assigned bowser |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Assigned bowser driver |
| `helper_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Assigned helper / crew member |
| `primary_disposal_site_id`| `UUID`| NULL, FK -> `disposal_sites(id)` ON DELETE RESTRICT | None | Primary planned dump facility |
| `pricing_rule_id` | `UUID` | NOT NULL, FK -> `pricing_rules(id)` ON DELETE RESTRICT | None | Active pricing rule applied |
| `scheduled_date` | `DATE` | NOT NULL | None | Operational Job Date |
| `scheduled_time_slot` | `VARCHAR(30)` | NOT NULL | None | Time window |
| `original_quoted_price_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`original_quoted_price_lkr >= 0`) | None | Quoted price at booking creation |
| `final_agreed_price_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`final_agreed_price_lkr >= 0`) | None | Final price billed for suction |
| `price_adjustment_reason`| `TEXT` | NULL | None | Required if `final_agreed_price_lkr != original_quoted_price_lkr` |
| `driver_acceptance_status`| `VARCHAR(20)`| NOT NULL, CHECK (`driver_acceptance_status IN ('assigned', 'accepted', 'rejected')`) | `'assigned'` | Driver acknowledgement |
| `status` | `VARCHAR(30)` | NOT NULL, CHECK (`status IN ('scheduled', 'driver_accepted', 'en_route_pickup', 'arrived_at_site', 'suction_in_progress', 'suction_completed', 'en_route_disposal', 'disposal_in_progress', 'job_completed', 'failed', 'cancelled')`) | `'scheduled'` | Real-time status |
| `failure_reason` | `VARCHAR(50)` | NULL, CHECK (`failure_reason IN ('road_blocked_too_narrow', 'hose_length_insufficient', 'customer_unreachable', 'customer_cancelled_on_arrival', 'solidified_sludge_unpumpable', 'vehicle_breakdown', 'disposal_site_closed', 'unsafe_pit_condition', 'wrong_address', 'other')`) | NULL | Failure code |
| `failure_notes` | `TEXT` | NULL | None | Detailed failure notes |
| `failure_evidence_photos`| `TEXT[]` | NOT NULL | `ARRAY[]::TEXT[]` | Photos documenting obstruction |
| `transport_charge_rule_id`| `UUID` | NULL, FK -> `transport_charge_rules(id)` ON DELETE SET NULL | None | Applied callout rule |
| `transport_charge_rate_snapshot_lkr`| `NUMERIC(10, 2)`| NULL, CHECK (`transport_charge_rate_snapshot_lkr >= 0`)| None | Frozen rule rate at time of failure |
| `transport_charge_invoiced_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`transport_charge_invoiced_lkr >= 0`)| `0.00` | Callout fee billed |
| `transport_charge_collected_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`transport_charge_collected_lkr >= 0 AND transport_charge_collected_lkr <= transport_charge_invoiced_lkr`)| `0.00` | Cash collected on site |
| `transport_charge_payment_method`| `VARCHAR(25)`| NOT NULL, CHECK (`transport_charge_payment_method IN ('unpaid', 'cash', 'bank_transfer', 'cheque', 'waived')`)| `'unpaid'` | Payment method |
| `transport_charge_status`| `VARCHAR(25)`| NOT NULL, CHECK (`transport_charge_status IN ('none', 'unpaid', 'collected', 'waived', 'disputed', 'reversed')`)| `'none'` | Callout state |
| `transport_charge_waiver_reason`| `TEXT` | NULL | None | Explanation if fee waived to LKR 0 |
| `transport_charge_approved_by_id`| `UUID` | NULL, FK -> `profiles(id)` | None | Approving Admin |
| `transport_charge_approval_status`| `VARCHAR(25)`| NOT NULL, CHECK (`transport_charge_approval_status IN ('pending', 'approved', 'corrected', 'reversed', 'waived')`)| `'pending'` | Review status |
| `start_odometer` | `INTEGER` | NULL, CHECK (`start_odometer >= 0`) | None | Odometer upon leaving yard |
| `end_odometer` | `INTEGER` | NULL, CHECK (`end_odometer >= start_odometer`) | None | Odometer upon return |
| `total_km_travelled` | `INTEGER` | GENERATED ALWAYS AS (`end_odometer - start_odometer`) STORED | NULL | Computed KM |
| `actual_waste_liters` | `INTEGER` | NULL, CHECK (`actual_waste_liters > 0`) | None | Calibrated physical waste volume |
| `load_measurement_method`| `VARCHAR(40)` | NULL | NULL | Measurement source |
| `actual_hose_deployed_meters`| `INTEGER`| NULL | `30` | Deployed hose length |
| `driver_notes` | `TEXT` | NULL | None | Driver remarks |
| `customer_signature_url`| `TEXT` | NULL | None | Digital signature image URL |
| `started_at` | `TIMESTAMPTZ` | NULL | None | embarks trip |
| `completed_at` | `TIMESTAMPTZ` | NULL | None | completion/failure timestamp |
| `is_archived` | `BOOLEAN` | NOT NULL | `FALSE` | Archival toggle |
| `archived_at` | `TIMESTAMPTZ` | NULL | None | Archival timestamp |
| `archived_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Archiving admin |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, job_number)`

#### 2.15 Table: `job_stages`
- **Purpose**: High-resolution GPS and photographic milestone log during trip execution.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Stage entry ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `job_id` | `UUID` | NOT NULL, FK -> `jobs(id)` ON DELETE CASCADE | None | Linked operational job |
| `stage_name` | `VARCHAR(30)` | NOT NULL, CHECK (`stage_name IN ('dispatched', 'arrived_at_site', 'suction_started', 'suction_completed', 'arrived_at_dump', 'dump_completed', 'returned_to_yard')`) | None | Operational milestone |
| `recorded_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Precise timestamp |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | Device GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | Device GPS longitude |
| `photo_urls` | `TEXT[]` | NOT NULL | `ARRAY[]::TEXT[]` | Array of photo URLs uploaded to Supabase Storage |
| `notes` | `TEXT` | NULL | None | Stage remarks |

---

### Module 6: Billing, Invoicing, Custom Reports & Multi-Job Payment Allocations

#### 2.16 Table: `invoices`
- **Purpose**: Formal billing records in LKR tracking cleared collections, pending uncleared cheques, and outstanding balances.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Invoice ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `invoice_number` | `VARCHAR(30)` | NOT NULL | None | e.g. `INV-DW-2026-00215` |
| `job_id` | `UUID` | UNIQUE, NOT NULL, FK -> `jobs(id)` ON DELETE RESTRICT | None | Billed operational job |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Customer debtor |
| `subtotal_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`subtotal_lkr >= 0`) | None | Line items subtotal before tax |
| `discount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`discount_lkr >= 0`) | `0.00` | Authorized discount |
| `is_tax_applicable` | `BOOLEAN` | NOT NULL | `FALSE` | Locked to FALSE while VAT is Not Registered |
| `tax_rate_percent` | `NUMERIC(5, 2)` | NOT NULL, CHECK (`tax_rate_percent >= 0`) | `0.00` | `0.00` while VAT is Not Registered |
| `tax_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`tax_amount_lkr >= 0`) | `0.00` | `0.00` while VAT is Not Registered |
| `total_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_amount_lkr >= 0`) | None | Net payable amount in LKR |
| `cleared_paid_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`cleared_paid_amount_lkr >= 0`) | `0.00` | Bank-cleared funds received |
| `pending_cheque_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`pending_cheque_amount_lkr >= 0`)| `0.00` | Allocations from uncleared cheques |
| `balance_due_lkr` | `NUMERIC(12, 2)`| NOT NULL | None | Outstanding unpaid balance |
| `payment_status` | `VARCHAR(30)` | NOT NULL, CHECK (`payment_status IN ('unpaid', 'partially_paid', 'pending_cheque_clearance', 'paid', 'overdue', 'written_off', 'cancelled')`) | `'unpaid'` | Collection state |
| `due_date` | `DATE` | NOT NULL | None | Due date |
| `issued_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Invoice issuance timestamp |
| `cancellation_reason`| `TEXT` | NULL | None | Reason if cancelled |
| `is_archived` | `BOOLEAN` | NOT NULL | `FALSE` | Soft-delete / archival flag |
| `archived_at` | `TIMESTAMPTZ` | NULL | None | Archival timestamp |
| `archived_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Archiving admin |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, invoice_number)`

#### 2.17 Table: `invoice_items`
- **Purpose**: Itemized billing breakdown (base suction, extra hose, distance surcharge, gate pass fee, callout fee).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Item ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `invoice_id` | `UUID` | NOT NULL, FK -> `invoices(id)` ON DELETE CASCADE | None | Associated invoice |
| `item_description` | `VARCHAR(200)` | NOT NULL | None | Line item title |
| `item_type` | `VARCHAR(30)` | NOT NULL, CHECK (`item_type IN ('base_suction_fee', 'distance_surcharge', 'extra_hose_charge', 'municipal_dump_fee', 'emergency_surcharge', 'cancellation_fee', 'failed_job_transport_charge', 'other')`) | `'base_suction_fee'` | Classification |
| `quantity` | `NUMERIC(8, 2)` | NOT NULL, CHECK (`quantity > 0`) | `1.00` | Quantity |
| `unit_price_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`unit_price_lkr >= 0`) | None | Rate per unit in LKR |
| `total_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_lkr >= 0`) | None | Line total (`quantity * unit_price_lkr`) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.18 Table: `other_business_incomes` (Commercial Non-Bowser Revenue)
- **Purpose**: Commercial revenue streams (labour contracts, commercial cleaning, general transport, vehicle/pump rentals).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Income receipt ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `income_number` | `VARCHAR(30)` | NOT NULL | None | e.g. `INC-DW-2026-00045` |
| `income_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date received / earned |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Sri Lankan tax year |
| `category` | `VARCHAR(50)` | NOT NULL, CHECK (`category IN ('labour_services', 'cleaning_services', 'general_transport', 'vehicle_rental', 'equipment_rental', 'other_non_bowser_service')`) | None | Revenue category |
| `customer_id` | `UUID` | NULL, FK -> `customers(id)` ON DELETE SET NULL | None | Registered client |
| `client_name_manual`| `VARCHAR(150)` | NULL | None | Walk-in / non-registered client |
| `description` | `TEXT` | NOT NULL | None | Service scope description |
| `amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`amount_lkr > 0`) | None | Revenue in LKR |
| `payment_method` | `VARCHAR(25)` | NOT NULL, CHECK (`payment_method IN ('cash', 'bank_transfer', 'cheque', 'receivable_pending')`) | `'cash'` | Settlement method |
| `payment_reference`| `VARCHAR(100)` | NULL | None | Transfer ref / cheque number |
| `cheque_number` | `VARCHAR(50)` | NULL | None | Cheque number |
| `cheque_status` | `VARCHAR(25)` | NULL, CHECK (`cheque_status IN ('received', 'deposited', 'cleared', 'bounced')`) | NULL | Cheque status |
| `document_urls` | `TEXT[]` | NOT NULL | `ARRAY[]::TEXT[]` | Contract / invoice attachments |
| `created_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Creator profile |
| `approval_status` | `VARCHAR(25)` | NOT NULL, CHECK (`approval_status IN ('draft', 'pending_approval', 'approved', 'rejected', 'reversed', 'cancelled')`) | `'pending_approval'` | Approval state |
| `tax_classification`| `VARCHAR(40)` | NOT NULL, CHECK (`tax_classification IN ('business_trading_income', 'exempt_income', 'capital_receipt', 'requires_review')`) | `'business_trading_income'` | Inland Revenue category |
| `is_archived` | `BOOLEAN` | NOT NULL | `FALSE` | Archival toggle |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, income_number)`

#### 2.19 Table: `payments` (Actual Payment Receipts)
- **Purpose**: Physical and electronic payment receipts (current job cash, callout fee, blind previous collections, cheques).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Receipt ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `receipt_number` | `VARCHAR(30)` | NOT NULL | None | e.g. `REC-DW-2026-00412` |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Remitting client |
| `collection_type` | `VARCHAR(40)` | NOT NULL, CHECK (`collection_type IN ('current_job', 'previous_pending_collection', 'failed_job_transport_charge', 'office_direct', 'customer_advance')`) | `'current_job'` | Intake classification |
| `originating_job_id` | `UUID` | NULL, FK -> `jobs(id)` ON DELETE SET NULL | None | Current operational trip |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Operating bowser |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash', 'bank_transfer', 'cheque')`) | `'cash'` | Remittance method |
| `total_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_amount_lkr > 0`) | None | Total gross payment received |
| `allocated_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`allocated_amount_lkr >= 0 AND allocated_amount_lkr <= total_amount_lkr`)| `0.00` | Sum of allocations to jobs |
| `unallocated_amount_lkr`| `NUMERIC(12, 2)`| GENERATED ALWAYS AS (`total_amount_lkr - allocated_amount_lkr`) STORED | NULL | Open customer credit |
| `payment_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date funds accepted |
| `collected_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver or Manager recipient |
| `cheque_number` | `VARCHAR(50)` | NULL | None | Physical cheque number |
| `cheque_status` | `VARCHAR(25)` | NULL, CHECK (`cheque_status IN ('received', 'deposited', 'cleared', 'bounced')`) | NULL | Cheque clearing status |
| `accounting_status` | `VARCHAR(25)` | NOT NULL, CHECK (`accounting_status IN ('funds_pending', 'funds_cleared', 'funds_reversed', 'voided')`) | `'funds_cleared'` | Funds availability |
| `is_verified_by_manager`| `BOOLEAN`| NOT NULL | `FALSE` | Manager verification |
| `is_cancelled` | `BOOLEAN` | NOT NULL | `FALSE` | Reversal/cancellation flag |
| `cancellation_reason`| `TEXT` | NULL | None | Cancellation note |
| `is_archived` | `BOOLEAN` | NOT NULL | `FALSE` | Archival switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, receipt_number)`

#### 2.20 Table: `payment_allocations` (Bridge Between Payments & Jobs)
- **Purpose**: Handles both single partial job payments and bulk multi-job payments for the tenant's clients.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Allocation ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `allocation_number` | `VARCHAR(30)` | NOT NULL | None | e.g. `ALC-DW-2026-00912` |
| `payment_id` | `UUID` | NOT NULL, FK -> `payments(id)` ON DELETE RESTRICT | None | Source payment receipt |
| `job_id` | `UUID` | NOT NULL, FK -> `jobs(id)` ON DELETE RESTRICT | None | Operational job credited |
| `invoice_id` | `UUID` | NOT NULL, FK -> `invoices(id)` ON DELETE RESTRICT | None | Invoiced bill settled |
| `allocated_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`allocated_amount_lkr > 0`) | None | Portioned amount in LKR |
| `allocation_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date allocation executed |
| `allocated_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Manager performing allocation |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('active', 'reversed')`) | `'active'` | Status (`reversed` if bounced) |
| `reversal_reason` | `TEXT` | NULL | None | Reversal explanation |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, allocation_number)`

#### 2.21 Table: `cash_handovers`
- **Purpose**: End-of-day driver cash settlement and company payable reconciliation.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Handover ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `handover_number` | `VARCHAR(30)` | NOT NULL | None | e.g. `HND-DW-2026-00084` |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver remitting cash |
| `manager_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Manager counting cash |
| `handover_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date of settlement |
| `total_cash_collected_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_cash_collected_lkr >= 0`)| None | Total cash collected from customers |
| `approved_expenses_deducted_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`approved_expenses_deducted_lkr >= 0`)| `0.00` | Approved cash expenses (fuel, punctures) |
| `previous_unpaid_payable_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`previous_unpaid_payable_lkr >= 0`)| `0.00` | Carried forward unpaid balance |
| `net_company_payable_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Expected cash handover |
| `actual_cash_handed_over_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`actual_cash_handed_over_lkr >= 0`)| None | Physical cash received |
| `discrepancy_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Cash shortage / overage |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('pending_manager_count', 'verified_match', 'verified_with_shortage', 'disputed')`)| `'pending_manager_count'` | Audit state |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, handover_number)`

#### 2.22 Table: `custom_financial_reports` (Saved Custom Report Snapshots)
- **Purpose**: Tenant-owned registry of custom generated financial statements. Stores metadata, summary metrics, and an immutable JSON snapshot of all included line items (Jobs, Income, Expenses, Salaries).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique report ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `report_number` | `VARCHAR(50)` | NOT NULL | None | Sequence (e.g. `REP-DW-2026-00012`) |
| `report_title` | `VARCHAR(200)` | NOT NULL | None | Custom title (e.g. "Operational Audit - First Half November 2026") |
| `period_start_date` | `DATE` | NOT NULL | None | Earliest transaction date included |
| `period_end_date` | `DATE` | NOT NULL | None | Latest transaction date included |
| `total_income_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`total_income_lkr >= 0`) | None | Total Income |
| `total_expenses_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`total_expenses_lkr >= 0`) | None | Total Expenses (excluding salaries) |
| `total_salaries_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`total_salaries_lkr >= 0`) | None | Total Salaries |
| `net_profit_balance_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | Net Profit / Net Balance (`income - expenses - salaries`) |
| `included_jobs_count`| `INTEGER` | NOT NULL, CHECK (`included_jobs_count >= 0`) | `0` | Number of included jobs |
| `included_income_count`| `INTEGER` | NOT NULL, CHECK (`included_income_count >= 0`) | `0` | Number of included income receipts |
| `included_expenses_count`| `INTEGER`| NOT NULL, CHECK (`included_expenses_count >= 0`) | `0` | Number of included expenses |
| `included_salaries_count`| `INTEGER`| NOT NULL, CHECK (`included_salaries_count >= 0`) | `0` | Number of included salary settlements |
| `frozen_report_data`| `JSONB` | NOT NULL | None | **Immutable snapshot of all included itemized rows and totals** |
| `pdf_storage_url` | `TEXT` | NULL | None | Supabase Storage URL of exported branded PDF |
| `generated_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Admin user who generated report |
| `is_archived` | `BOOLEAN` | NOT NULL | `FALSE` | Soft-delete / archival flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Generation timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, report_number)`

#### 2.23 Table: `custom_report_items` (Bridge Linking Reports to Individual Transactions)
- **Purpose**: Relational bridge recording exactly which individual jobs, incomes, expenses, and salary settlements were manually checked and included in each custom report.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Link record ID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `report_id` | `UUID` | NOT NULL, FK -> `custom_financial_reports(id)` ON DELETE CASCADE | None | Parent custom financial report |
| `item_type` | `VARCHAR(30)` | NOT NULL, CHECK (`item_type IN ('job', 'other_income', 'expense', 'company_expense', 'crew_settlement')`) | None | Transaction category |
| `item_id` | `UUID` | NOT NULL | None | Foreign key to underlying operational/financial table |
| `transaction_date` | `DATE` | NOT NULL | None | Service / expense / payment date |
| `transaction_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Amount contributing to report totals |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (report_id, item_type, item_id)`

---

### Module 7: Fleet Fuel, Company Overhead & Operating Expenses (With Multi-Document Proof)

#### 2.24 Table: `fuel_logs`
- **Purpose**: Diesel refuelling ledger tracking fuel efficiency, pump station receipts, and odometer readings. Supports up to 4 pump photo attachments and strict pilferage detection.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Fuel record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `vehicle_id` | `UUID` | NOT NULL, FK -> `vehicles(id)` ON DELETE RESTRICT | None | Bowser refuelled |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Operating driver logging fuel |
| `refuel_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date of refuel |
| `refuel_time` | `TIME` | NOT NULL | `CURRENT_TIME` | Time of refuel |
| `liters_pumped` | `NUMERIC(8, 2)` | NOT NULL, CHECK (`liters_pumped > 0`) | None | Diesel litres dispensed |
| `cost_per_liter_lkr` | `NUMERIC(8, 2)` | NOT NULL, CHECK (`cost_per_liter_lkr > 0`) | None | Unit diesel price in LKR |
| `total_cost_lkr` | `NUMERIC(10, 2)` | NOT NULL, CHECK (`total_cost_lkr > 0`) | None | Total refuel amount in LKR |
| `odometer_reading_km`| `INTEGER` | NOT NULL, CHECK (`odometer_reading_km > 0`) | None | Dashboard odometer reading |
| `distance_since_last_refuel_km`| `INTEGER`| NULL | None | Computed delta kilometres |
| `fuel_efficiency_km_per_liter`| `NUMERIC(6, 2)`| NULL | None | Computed efficiency (km/L) |
| `fuel_station_name` | `VARCHAR(150)` | NOT NULL | None | Filling station name & branch |
| `fuel_station_location`| `TEXT` | NULL | None | Geographic location of station |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash_by_driver', 'fuel_card', 'company_credit', 'company_cheque', 'bank_transfer')`) | `'cash_by_driver'` | Payment settlement method |
| `receipt_number` | `VARCHAR(50)` | NULL | None | Filling station printed slip number |
| `pump_meter_photo_url`| `TEXT` | NULL | None | Photo of fuel pump display |
| `odometer_photo_url` | `TEXT` | NULL | None | Photo of dashboard odometer |
| `printed_receipt_photo_url`| `TEXT`| NULL | None | Photo of printed fuel bill |
| `vehicle_at_pump_photo_url`| `TEXT`| NULL | None | Photo of bowser at filling bay |
| `driver_notes` | `TEXT` | NULL | None | Driver field remarks |
| `is_verified` | `BOOLEAN` | NOT NULL | `FALSE` | Verified by fleet manager |
| `verified_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Manager UUID who audited fuel |
| `verified_at` | `TIMESTAMPTZ` | NULL | None | Verification timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |

- **Indexes**: `CREATE INDEX idx_fuel_logs_tenant_vehicle ON fuel_logs(tenant_id, vehicle_id, refuel_date DESC);`

---

#### 2.25 Table: `expense_categories` (Configurable Chart of Accounts)
- **Purpose**: Tenant-specific master categories for classifying all operational fleet expenses and company administrative overheads.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Category UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `category_name` | `VARCHAR(100)` | NOT NULL | None | Category name |
| `category_code` | `VARCHAR(30)` | NOT NULL | None | Short code (`FUEL`, `REPAIR`, `OFFICE_RENT`) |
| `expense_scope` | `VARCHAR(30)` | NOT NULL, CHECK (`expense_scope IN ('fleet_operational', 'company_overhead', 'crew_salary')`) | `'fleet_operational'` | Accounting classification |
| `is_tax_deductible` | `BOOLEAN` | NOT NULL | `TRUE` | Allowable deduction under IRA No. 24 |
| `tax_deduction_rate_pct`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`tax_deduction_rate_pct BETWEEN 0 AND 100`) | `100.00` | Allowable percentage (e.g. 100% or 0%) |
| `description` | `TEXT` | NULL | None | Guidance for bookkeepers |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active in dropdown pickers |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, category_code)`

---

#### 2.26 Table: `expenses` (Fleet Maintenance & Driver On-Road Expenses)
- **Purpose**: Operational expense ledger tracking vehicle repairs, spare parts, tyre replacements, lubrication, roadside emergency tolls, and driver on-duty disbursements.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Expense record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `expense_number` | `VARCHAR(50)` | NOT NULL | None | Formatted expense ID (`EXP-2026-0001`) |
| `category_id` | `UUID` | NOT NULL, FK -> `expense_categories(id)` ON DELETE RESTRICT | None | Expense category |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Associated vehicle (if fleet-related) |
| `driver_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Driver claiming reimbursement |
| `job_id` | `UUID` | NULL, FK -> `jobs(id)` ON DELETE SET NULL | None | Specific job linked (if job-related) |
| `expense_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date incurred |
| `amount_lkr` | `NUMERIC(10, 2)` | NOT NULL, CHECK (`amount_lkr > 0`) | None | Total expense amount in LKR |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash_by_driver', 'petty_cash', 'company_bank_transfer', 'cheque', 'credit_card')`) | `'cash_by_driver'` | Settlement method |
| `payee_name` | `VARCHAR(150)` | NOT NULL | None | Workshop / supplier / mechanic name |
| `description` | `TEXT` | NOT NULL | None | Detailed work or item description |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('pending_review', 'approved', 'rejected', 'audited', 'cancelled')`) | `'pending_review'` | Verification state |
| `has_receipt` | `BOOLEAN` | NOT NULL | `TRUE` | Document proof available |
| `missing_receipt_reason`| `TEXT` | NULL | None | Mandatory explanation if `has_receipt = FALSE` |
| `approved_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Manager / Admin who approved |
| `approved_at` | `TIMESTAMPTZ` | NULL | None | Approval timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, expense_number)`

---

#### 2.27 Table: `company_expenses` (Company Operating Overheads)
- **Purpose**: Captures corporate administrative expenses, yard/depot rent, utility bills, telecoms, licensing, municipal rates, professional fees, and general business overheads.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Company expense UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `expense_number` | `VARCHAR(50)` | NOT NULL | None | Reference code (`CO-EXP-2026-0001`) |
| `category_id` | `UUID` | NOT NULL, FK -> `expense_categories(id)` ON DELETE RESTRICT | None | Expense category |
| `expense_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date incurred |
| `amount_lkr` | `NUMERIC(12, 2)` | NOT NULL, CHECK (`amount_lkr > 0`) | None | Incurred expense amount in LKR |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash', 'cheque', 'bank_transfer', 'credit_card', 'direct_debit')`) | `'bank_transfer'` | Method of settlement |
| `payee_name` | `VARCHAR(150)` | NOT NULL | None | Entity paid (CEB, Water Board, Landlord) |
| `billing_period_start`| `DATE` | NULL | None | Billing cycle start |
| `billing_period_end` | `DATE` | NULL | None | Billing cycle end |
| `description` | `TEXT` | NOT NULL | None | Detailed overhead narration |
| `is_tax_deductible` | `BOOLEAN` | NOT NULL | `TRUE` | Tax deductible under IRA No. 24 |
| `approved_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Admin/Manager who authorized |
| `approved_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Approval timestamp |
| `is_cancelled` | `BOOLEAN` | NOT NULL | `FALSE` | Reversal flag |
| `cancellation_reason`| `TEXT` | NULL | None | Reason if cancelled |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, expense_number)`

---

#### 2.28 Table: `expense_documents`
- **Purpose**: Document repository linking multiple scanned receipts, bills, workshop invoices, and payment slips to either a fleet expense (`expenses`) or an overhead expense (`company_expenses`).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Document UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `parent_expense_type`| `VARCHAR(30)` | NOT NULL, CHECK (`parent_expense_type IN ('fleet_expense', 'company_expense')`) | None | Type of linked expense |
| `parent_expense_id` | `UUID` | NOT NULL | None | Foreign UUID of parent record |
| `document_type` | `VARCHAR(30)` | NOT NULL, CHECK (`document_type IN ('printed_bill', 'tax_invoice', 'cash_receipt', 'bank_slip', 'cheque_leaf', 'handwritten_voucher', 'other')`) | `'printed_bill'` | Document categorization |
| `document_url` | `TEXT` | NOT NULL | None | File path in Supabase Storage |
| `file_name` | `VARCHAR(255)` | NOT NULL | None | Original upload filename |
| `file_size_bytes` | `INTEGER` | NOT NULL | None | Stored document size |
| `mime_type` | `VARCHAR(100)` | NOT NULL | None | Format (`image/jpeg`, `application/pdf`) |
| `is_verified` | `BOOLEAN` | NOT NULL | `FALSE` | Document audited by accountant |
| `verified_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Accountant / Admin UUID |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Upload timestamp |

- **Indexes**: `CREATE INDEX idx_exp_docs_parent ON expense_documents(tenant_id, parent_expense_type, parent_expense_id);`

---

### Module 8: Commercial Financing & Business Loans

#### 2.29 Table: `business_loans`
- **Purpose**: Tracks formal commercial loans, leasing facilities, and bank borrowings obtained for bowser acquisitions or business capitalization.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Loan facility UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `lender_name` | `VARCHAR(150)` | NOT NULL | None | Bank / Leasing company name |
| `loan_reference_number`| `VARCHAR(50)` | NOT NULL | None | Loan agreement account number |
| `facility_type` | `VARCHAR(30)` | NOT NULL, CHECK (`facility_type IN ('term_loan', 'vehicle_lease', 'overdraft', 'personal_capital_loan')`) | `'vehicle_lease'` | Borrowing structure |
| `principal_amount_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`principal_amount_lkr > 0`) | None | Total initial principal borrowed |
| `annual_interest_rate_pct`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`annual_interest_rate_pct >= 0`) | None | Annual nominal interest rate (%) |
| `loan_term_months` | `INTEGER` | NOT NULL, CHECK (`loan_term_months > 0`) | None | Total repayment period in months |
| `start_date` | `DATE` | NOT NULL | None | Loan disbursement / effective date |
| `maturity_date` | `DATE` | NOT NULL | None | Final scheduled installment date |
| `monthly_installment_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`monthly_installment_lkr > 0`) | None | Scheduled monthly EMI amount |
| `current_principal_outstanding_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | Remaining principal balance |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('active', 'fully_settled', 'restructured', 'defaulted')`) | `'active'` | Status of loan |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, loan_reference_number)`

---

#### 2.30 Table: `loan_repayments`
- **Purpose**: Enforces the statutory accounting rule separating loan repayments into **non-deductible principal repayment** and **tax-deductible interest expense**.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Repayment UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `loan_id` | `UUID` | NOT NULL, FK -> `business_loans(id)` ON DELETE RESTRICT | None | Parent loan facility |
| `payment_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date installment debited |
| `total_installment_paid_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_installment_paid_lkr > 0`) | None | Total cash paid in LKR |
| `principal_portion_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`principal_portion_lkr >= 0`) | None | Principal repaid (Balance Sheet reduction) |
| `interest_portion_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`interest_portion_lkr >= 0`) | None | Interest charged (P&L Tax Deductible Expense) |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('standing_order', 'bank_transfer', 'cheque', 'cash')`) | `'standing_order'` | Payment channel |
| `bank_reference_number`| `VARCHAR(50)` | NULL | None | Bank transaction reference |
| `bank_statement_slip_url`| `TEXT` | NULL | None | Proof of debit |
| `is_reconciled` | `BOOLEAN` | NOT NULL | `FALSE` | Verified against bank statement |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Invariant Validation**: `CHECK (total_installment_paid_lkr = principal_portion_lkr + interest_portion_lkr)`

---

### Module 9: Proprietor Personal Drawings & Multi-Source Global Incomes

#### 2.31 Table: `proprietor_drawings`
- **Purpose**: Records cash withdrawals and personal asset appropriations by the business owner. Strictly maintained **outside business expenses** to ensure zero tax evasion.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Drawing UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `drawing_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Withdrawal date |
| `amount_lkr` | `NUMERIC(12, 2)` | NOT NULL, CHECK (`amount_lkr > 0`) | None | Drawn cash amount in LKR |
| `drawing_method` | `VARCHAR(20)` | NOT NULL, CHECK (`drawing_method IN ('cash_from_depot', 'bank_transfer_to_personal', 'direct_personal_expense_paid', 'cheque')`) | `'bank_transfer_to_personal'` | Method |
| `description` | `TEXT` | NOT NULL | None | Reason / personal appropriation note |
| `bank_account_debited` | `VARCHAR(50)` | NULL | None | Source business bank account |
| `is_audited` | `BOOLEAN` | NOT NULL | `FALSE` | Certified by accountant |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Statutory Mandate**: Drawings are an equity withdrawal and **never** an allowable deduction for business income tax.

---

#### 2.32 Table: `proprietor_other_incomes`
- **Purpose**: Records non-business personal earnings (external employment, personal rental, dividends, interest) to prepare the consolidated Individual Income Tax return.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Linked tax assessment year |
| `income_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Receipt date |
| `source_type` | `VARCHAR(30)` | NOT NULL, CHECK (`source_type IN ('employment', 'rental_property', 'bank_interest', 'company_dividend', 'other_personal')`) | `'rental_property'` | Classification |
| `payer_or_source_name`| `VARCHAR(150)` | NOT NULL | None | Employer, tenant, or bank name |
| `gross_amount_lkr` | `NUMERIC(12, 2)` | NOT NULL, CHECK (`gross_amount_lkr > 0`) | None | Gross personal income earned |
| `tax_withheld_at_source_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`tax_withheld_at_source_lkr >= 0`) | `0.00` | WHT / APIT withheld at source |
| `withholding_certificate_url`| `TEXT` | NULL | None | T10 / WHT certificate scan |
| `description` | `TEXT` | NULL | None | Notes |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 10: Tax Years, Category-Specific Capital Allowances & Computations

#### 2.33 Table: `tax_year_configs`
- **Purpose**: Governs Sri Lankan Inland Revenue statutory tax assessment years (01 April to 31 March), active progressive tax brackets, and personal tax-free allowances.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Tax year UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `tax_year_code` | `VARCHAR(20)` | NOT NULL | None | Inland Revenue code (`2024/2025`) |
| `start_date` | `DATE` | NOT NULL | None | Start date (Always `01-April`) |
| `end_date` | `DATE` | NOT NULL | None | End date (Always `31-March`) |
| `personal_relief_allowance_lkr`| `NUMERIC(12, 2)`| NOT NULL | `1200000.00` | Statutory personal tax-free threshold |
| `tax_brackets_json` | `JSONB` | NOT NULL | None | Progressive tax rate slabs |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('active', 'closed', 'audited')`) | `'active'` | Status of tax year |
| `is_current` | `BOOLEAN` | NOT NULL | `FALSE` | Current operating tax year flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, tax_year_code)`

---

#### 2.34 Table: `capital_assets` (Asset Register)
- **Purpose**: Master asset register for gully bowsers, vacuum pumps, suction tanks, IT hardware, and workshop machinery qualifying for statutory Capital Allowances.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Asset UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `asset_tag` | `VARCHAR(50)` | NOT NULL | None | Asset identifier (`AST-BOWSER-01`) |
| `asset_name` | `VARCHAR(150)` | NOT NULL | None | Asset description |
| `asset_category` | `VARCHAR(50)` | NOT NULL, CHECK (`asset_category IN ('motor_vehicle', 'plant_and_machinery', 'computers_and_data_equipment', 'office_furniture', 'storage_tanks_structures')`) | `'motor_vehicle'` | Asset statutory classification |
| `acquisition_date` | `DATE` | NOT NULL | None | Date asset acquired / placed in service |
| `purchase_cost_lkr` | `NUMERIC(14, 2)` | NOT NULL, CHECK (`purchase_cost_lkr > 0`) | None | Total capitalized historical cost |
| `salvage_value_lkr` | `NUMERIC(12, 2)` | NOT NULL | `0.00` | Estimated scrap value |
| `accounting_useful_life_years`| `INTEGER` | NOT NULL | `5` | Financial depreciation lifespan |
| `tax_depreciation_rate_pct`| `NUMERIC(5, 2)`| NOT NULL | None | Category-specific Capital Allowance rate |
| `linked_vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Linked bowser vehicle |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Operational asset flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, asset_tag)`

---

#### 2.35 Table: `capital_allowance_schedules`
- **Purpose**: Computes and tracks annual statutory Capital Allowances (wear and tear deductions) per asset across tax years under the Inland Revenue Act No. 24 of 2017.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Schedule UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `asset_id` | `UUID` | NOT NULL, FK -> `capital_assets(id)` ON DELETE RESTRICT | None | Linked capital asset |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Assessment year |
| `opening_tax_written_down_value_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | Beginning tax written down value |
| `capital_allowance_rate_pct`| `NUMERIC(5, 2)`| NOT NULL | None | Applied statutory rate (%) |
| `allowance_claimed_lkr` | `NUMERIC(14, 2)`| NOT NULL | None | Deductible allowance for current year |
| `closing_tax_written_down_value_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | Ending tax written down value |
| `is_fully_depreciated`| `BOOLEAN` | NOT NULL | `FALSE` | Zero remaining tax value flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, asset_id, tax_year_id)`

---

#### 2.36 Table: `tax_adjustments`
- **Purpose**: Stores certified accounting adjustments converting net accounting profit into statutory taxable business income (adding back non-allowable expenses and deducting capital allowances).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Adjustment UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Assessment year |
| `adjustment_type` | `VARCHAR(40)` | NOT NULL, CHECK (`adjustment_type IN ('add_back_non_deductible_expense', 'add_back_fines_and_penalties', 'add_back_accounting_depreciation', 'deduct_capital_allowances', 'deduct_exempt_income', 'other_statutory_adjustment')`) | None | Type of tax adjustment |
| `description` | `TEXT` | NOT NULL | None | Legal explanation / justification |
| `amount_lkr` | `NUMERIC(12, 2)` | NOT NULL, CHECK (`amount_lkr > 0`) | None | Adjustment amount in LKR |
| `inland_revenue_act_section`| `VARCHAR(50)` | NULL | None | Specific statutory clause reference |
| `created_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Accountant / Admin who recorded |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.37 Table: `annual_tax_computations`
- **Purpose**: Master tax filing record computing final individual assessable income, qualifying reliefs, and progressive income tax payable to the Inland Revenue Department.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Computation UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Assessment year |
| `computation_number` | `VARCHAR(50)` | NOT NULL | None | Reference code (`TAX-2024-2025-01`) |
| `gross_business_revenue_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | 100% unaltered business turnover |
| `net_accounting_profit_lkr` | `NUMERIC(14, 2)`| NOT NULL | None | Book profit before tax adjustments |
| `total_add_backs_lkr` | `NUMERIC(14, 2)`| NOT NULL | `0.00` | Non-allowable items added back |
| `total_capital_allowances_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Statutory wear and tear deductions |
| `taxable_business_profit_lkr` | `NUMERIC(14, 2)`| NOT NULL | None | Net assessable income from bowser trade |
| `proprietor_other_income_lkr` | `NUMERIC(14, 2)`| NOT NULL | `0.00` | Personal employment / rental income |
| `total_assessable_income_lkr` | `NUMERIC(14, 2)`| NOT NULL | None | Combined individual assessable income |
| `personal_relief_claimed_lkr` | `NUMERIC(12, 2)`| NOT NULL | `1200000.00` | Personal tax-free statutory relief |
| `taxable_income_lkr` | `NUMERIC(14, 2)`| NOT NULL | None | Income subject to progressive tax |
| `gross_tax_payable_lkr` | `NUMERIC(12, 2)`| NOT NULL | None | Progressive tax calculated |
| `tax_credits_and_wht_lkr` | `NUMERIC(12, 2)`| NOT NULL | `0.00` | Prepaid taxes & withholding credits |
| `net_income_tax_payable_lkr` | `NUMERIC(12, 2)`| NOT NULL | None | Balance tax due to Inland Revenue |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('draft', 'under_accountant_review', 'accountant_approved', 'submitted_to_ird', 'finalized')`) | `'draft'` | Computation lifecycle status |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, tax_year_id)`

---

#### 2.38 Table: `tax_computation_line_items`
- **Purpose**: Itemized lines forming the tax computation worksheet supporting full forensic drill-down into every income source, expense deduction, and add-back.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Line item UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `computation_id` | `UUID` | NOT NULL, FK -> `annual_tax_computations(id)` ON DELETE CASCADE | None | Parent tax computation |
| `line_type` | `VARCHAR(30)` | NOT NULL, CHECK (`line_type IN ('income_addition', 'expense_deduction', 'tax_add_back', 'capital_allowance', 'personal_relief', 'tax_credit')`) | None | Tax line categorization |
| `line_code` | `VARCHAR(30)` | NOT NULL | None | Worksheet line code |
| `description` | `VARCHAR(255)` | NOT NULL | None | Description |
| `amount_lkr` | `NUMERIC(14, 2)` | NOT NULL | None | Value in LKR |
| `statutory_section_reference`| `VARCHAR(50)` | NULL | None | Section in Inland Revenue Act |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.39 Table: `accountant_reviews`
- **Purpose**: Certified tax accountant sign-off repository recording professional review, formal approval or rejection notes, and formal practitioner credentials.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Review UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `computation_id` | `UUID` | NOT NULL, FK -> `annual_tax_computations(id)` ON DELETE RESTRICT | None | Reviewed computation |
| `accountant_user_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Certified accountant user UUID |
| `review_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date audited |
| `review_status` | `VARCHAR(30)` | NOT NULL, CHECK (`review_status IN ('certified_approved', 'revision_required', 'rejected')`) | None | Professional opinion |
| `formal_opinion_text`| `TEXT` | NOT NULL | None | Detailed audit opinion & remarks |
| `accountant_credential_number`| `VARCHAR(50)` | NOT NULL | None | CA Sri Lanka / CIMA / AAT number |
| `accountant_signature_url`| `TEXT` | NULL | None | Digital / scanned signature |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 11: Payroll, HR & Governance Audit Ledger

#### 2.40 Table: `compensation_rules`
- **Purpose**: Configurable remuneration matrix defining driver and helper base salaries, customer collection turn allowances (Activity A), and stock tank unloading allowances (Activity B).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Rule UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `role` | `VARCHAR(20)` | NOT NULL, CHECK (`role IN ('driver', 'helper')`) | `'driver'` | Crew role |
| `compensation_model` | `VARCHAR(30)` | NOT NULL, CHECK (`compensation_model IN ('per_turn', 'trip_commission', 'base_plus_turn', 'fixed_monthly')`) | `'base_plus_turn'` | Remuneration model |
| `monthly_base_salary_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Fixed monthly base salary |
| `customer_turn_rate_lkr`| `NUMERIC(8, 2)`| NOT NULL | `1000.00` | **Activity A: Customer Collection Turn** (Default: LKR 1,000) |
| `stock_transfer_turn_rate_lkr`| `NUMERIC(8, 2)`| NOT NULL | `500.00` | **Activity B: Stock Tank to Garden** (Default: LKR 500) |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE CASCADE | None | Specific bowser vehicle (if vehicle-specific) |
| `effective_from_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Effective start date |
| `effective_to_date` | `DATE` | NULL | None | Expiry date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Rule active flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, role, vehicle_id, effective_from_date)`

---

#### 2.41 Table: `crew_settlements`
- **Purpose**: Monthly payroll settlement journal recording base salaries, completed Activity A turns, completed Activity B turns, incentive bonuses, and authorized deductions.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Settlement UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `settlement_number` | `VARCHAR(50)` | NOT NULL | None | Payroll reference (`PAY-2026-04-001`) |
| `crew_member_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver / helper paid |
| `period_start_date` | `DATE` | NOT NULL | None | Pay cycle start date |
| `period_end_date` | `DATE` | NOT NULL | None | Pay cycle end date |
| `base_salary_earned_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Earned fixed base salary |
| `customer_turns_count` | `INTEGER` | NOT NULL | `0` | Total Activity A customer turns |
| `customer_turn_earnings_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Total Activity A earnings |
| `stock_transfer_turns_count`| `INTEGER` | NOT NULL | `0` | Total Activity B stock transfer turns |
| `stock_transfer_earnings_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Total Activity B earnings |
| `additional_allowances_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Special bonuses & food allowances |
| `deductions_lkr` | `NUMERIC(10, 2)`| NOT NULL | `0.00` | Salary advances & deductions |
| `net_payable_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | Total cash payout |
| `settlement_status` | `VARCHAR(20)` | NOT NULL, CHECK (`settlement_status IN ('draft', 'approved', 'paid', 'cancelled')`) | `'draft'` | Payment lifecycle |
| `payment_date` | `DATE` | NULL | None | Date cash / transfer issued |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash', 'bank_transfer', 'cheque')`) | `'cash'` | Settlement channel |
| `approved_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Authorizing manager |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, settlement_number)`

---

#### 2.42 Table: `staff_leave_requests`
- **Purpose**: Operational roster management capturing driver and helper leave requests to prevent dispatching unavailable personnel to active bookings.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Leave request UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `staff_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Employee requesting leave |
| `leave_type` | `VARCHAR(30)` | NOT NULL, CHECK (`leave_type IN ('annual', 'casual', 'medical', 'emergency', 'unpaid')`) | `'casual'` | Leave classification |
| `start_date` | `DATE` | NOT NULL | None | First day of leave |
| `end_date` | `DATE` | NOT NULL | None | Last day of leave |
| `total_days` | `NUMERIC(4, 1)` | NOT NULL, CHECK (`total_days > 0`) | None | Total days requested |
| `reason` | `TEXT` | NOT NULL | None | Explanation |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('pending', 'approved', 'rejected', 'cancelled')`) | `'pending'` | Approval status |
| `reviewed_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Reviewing manager |
| `reviewed_at` | `TIMESTAMPTZ` | NULL | None | Review timestamp |
| `rejection_reason` | `TEXT` | NULL | None | Notes if rejected |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.43 Table: `broadcast_messages`
- **Purpose**: Company operational noticeboard enabling tenant administrators to broadcast urgent operational notices, safety alerts, and depot instructions to crew mobile apps.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Broadcast UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `sender_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Admin user issuing notice |
| `title` | `VARCHAR(200)` | NOT NULL | None | Notice headline |
| `message_body` | `TEXT` | NOT NULL | None | Full announcement content |
| `target_audience` | `VARCHAR(30)` | NOT NULL, CHECK (`target_audience IN ('all_crew', 'drivers_only', 'helpers_only', 'specific_staff')`) | `'all_crew'` | Target audience |
| `priority` | `VARCHAR(20)` | NOT NULL, CHECK (`priority IN ('normal', 'urgent', 'safety_alert')`) | `'normal'` | Urgency tier |
| `expires_at` | `TIMESTAMPTZ` | NULL | None | Notice expiration |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.44 Table: `message_read_receipts`
- **Purpose**: Audit verification tracking whether drivers and helpers have acknowledged broadcast notices on their mobile application.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Receipt UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `message_id` | `UUID` | NOT NULL, FK -> `broadcast_messages(id)` ON DELETE CASCADE | None | Linked notice |
| `user_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | None | Crew member who viewed |
| `read_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Acknowledgment timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, message_id, user_id)`

---

#### 2.45 Table: `audit_logs`
- **Purpose**: Immutable security audit trail recording all inserts, modifications, cancellations, and status reversals across every business record in the tenant's workspace.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Audit log UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `table_name` | `VARCHAR(100)` | NOT NULL | None | Target database table |
| `record_id` | `UUID` | NOT NULL | None | Primary key of affected record |
| `action` | `VARCHAR(20)` | NOT NULL, CHECK (`action IN ('INSERT', 'UPDATE', 'SOFT_DELETE', 'CANCEL', 'REVERSE', 'STATUS_CHANGE')`) | None | Executed operation |
| `old_data_json` | `JSONB` | NULL | None | State prior to modification |
| `new_data_json` | `JSONB` | NULL | None | State after modification |
| `performed_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Actor UUID |
| `ip_address` | `VARCHAR(45)` | NULL | None | Client IP address |
| `user_agent` | `TEXT` | NULL | None | Client browser / device agent |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Immutable timestamp |

- **Security Constraint**: **Append-Only**. `UPDATE` and `DELETE` are strictly forbidden via database triggers and RLS.

---

### Module 12: Global Multi-Tenant SaaS Platform & Governance Ledger

#### 2.46 Table: `tenants` (Tenant Organizations / Subscribing Companies)
- **Purpose**: Top-level directory of all subscribing gully-bowser companies. Controls subscription lifecycle states, trial dates, grace periods, and read-only mode transitions.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique tenant UUID |
| `slug` | `VARCHAR(100)` | UNIQUE, NOT NULL | None | URL identifier (`dw-transport`, `abc-gully`) |
| `business_name` | `VARCHAR(200)` | NOT NULL | None | Legal trading entity name |
| `entity_type` | `VARCHAR(50)` | NOT NULL, CHECK (`entity_type IN ('sole_proprietorship', 'partnership', 'private_limited')`) | `'sole_proprietorship'` | Legal registration type |
| `business_registration_number`| `VARCHAR(50)`| NULL | None | BR number from Registrar of Companies |
| `tin_number` | `VARCHAR(30)` | NULL | None | Taxpayer Identification Number |
| `primary_phone` | `VARCHAR(20)` | NOT NULL | None | Main corporate hotline |
| `primary_email` | `VARCHAR(100)` | NOT NULL | None | Corporate billing email |
| `registered_depot_address`| `TEXT` | NOT NULL | None | Yard / depot physical address |
| `logo_url` | `TEXT` | NULL | None | Brand logo URL for tenant invoices/PDFs |
| `is_pilot_tenant` | `BOOLEAN` | NOT NULL | `FALSE` | **TRUE for DW Transport (Founding Tenant)** |
| `status` | `VARCHAR(30)` | NOT NULL, CHECK (`status IN ('onboarding', 'trial', 'active', 'renewal_due', 'grace_period', 'read_only', 'suspended', 'cancelled', 'terminated')`) | `'onboarding'` | 10-stage lifecycle status |
| `current_plan_tier` | `VARCHAR(30)` | NOT NULL, CHECK (`current_plan_tier IN ('silver', 'gold', 'premium')`) | `'silver'` | Active plan code |
| `trial_ends_at` | `TIMESTAMPTZ` | NULL | None | End of free evaluation period |
| `grace_period_ends_at`| `TIMESTAMPTZ` | NULL | None | Expiration of approved grace period |
| `read_only_effective_at`| `TIMESTAMPTZ`| NULL | None | Timestamp when read-only mode locked write access |
| `data_retention_deadline`| `TIMESTAMPTZ`| NULL | None | Minimum 365-day archive deadline |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Registration timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record update timestamp |

---

#### 2.47 Table: `tenant_memberships` (User-Tenant Authorization Bridge)
- **Purpose**: Maps authenticated user profiles to specific tenant companies, assigning their role, permissions, and branch affiliation.
- **Ownership Scope**: **Global Platform / Authorization Bridge Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Membership record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE CASCADE | None | Tenant company UUID |
| `user_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | None | Authenticated user UUID |
| `tenant_role` | `VARCHAR(30)` | NOT NULL, CHECK (`tenant_role IN ('tenant_admin', 'tenant_manager', 'tenant_accountant', 'tenant_driver', 'tenant_helper')`) | `'tenant_driver'` | Role within this specific company |
| `branch_name` | `VARCHAR(100)` | NOT NULL | `'Head Office'` | Associated operational branch |
| `membership_status`| `VARCHAR(20)` | NOT NULL, CHECK (`membership_status IN ('active', 'suspended', 'invited', 'deactivated')`) | `'active'` | Status of access |
| `invited_at` | `TIMESTAMPTZ` | NULL | None | Invitation timestamp |
| `joined_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Onboarding completion timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, user_id)`

---

#### 2.48 Table: `subscription_plans` (SaaS Tier Catalog & Operational Quotas)
- **Purpose**: Global catalog of available SaaS tiers (Silver, Gold, Premium) defining non-hardcoded pricing in LKR, user quotas, vehicle limits, and storage allocations.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Plan UUID |
| `plan_code` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Unique key (`silver`, `gold`, `premium`) |
| `plan_name` | `VARCHAR(100)` | NOT NULL | None | Display title (`Silver Tier`) |
| `description` | `TEXT` | NOT NULL | None | Plan description and marketing summary |
| `monthly_price_lkr` | `NUMERIC(10, 2)` | NOT NULL, CHECK (`monthly_price_lkr >= 0`) | None | Starting monthly price (**Silver: 5,000; Gold: 8,500; Premium: 10,500**) |
| `annual_price_lkr` | `NUMERIC(10, 2)` | NULL, CHECK (`annual_price_lkr >= 0`) | None | Discounted 12-month advance price |
| `one_time_license_price_lkr`| `NUMERIC(12, 2)`| NULL | None | Commercial one-time perpetual license price |
| `currency` | `VARCHAR(5)` | NOT NULL | `'LKR'` | Billing currency |
| `max_vehicles` | `INTEGER` | NOT NULL, CHECK (`max_vehicles > 0`) | `2` | Fleet vehicle quota (**Silver: 2; Gold: 5; Premium: 20**) |
| `max_users` | `INTEGER` | NOT NULL, CHECK (`max_users > 0`) | `5` | User accounts quota (**Silver: 5; Gold: 15; Premium: 50**) |
| `max_branches` | `INTEGER` | NOT NULL, CHECK (`max_branches > 0`) | `1` | Allowed branches (**Silver: 1; Gold: 3; Premium: 10**) |
| `max_storage_mb` | `INTEGER` | NOT NULL, CHECK (`max_storage_mb > 0`) | `5120` | Storage quota in Megabytes (**Silver: 5GB; Gold: 20GB; Premium: 100GB**) |
| `trial_period_days` | `INTEGER` | NOT NULL | `14` | Free evaluation days allowed |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Offered for new registrations |
| `display_order` | `INTEGER` | NOT NULL | `1` | UI sorting position |
| `effective_from_date`| `DATE` | NOT NULL | `CURRENT_DATE` | Price effective date |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.49 Table: `subscription_plan_features` (Dynamic Feature Entitlements)
- **Purpose**: Dynamic feature flag mapping linking specific application capabilities and modules to subscription plans without hardcoding entitlements in application code.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Feature mapping UUID |
| `plan_id` | `UUID` | NOT NULL, FK -> `subscription_plans(id)` ON DELETE CASCADE | None | Linked subscription plan |
| `feature_key` | `VARCHAR(100)` | NOT NULL | None | Unique feature key (`stock_tanks`, `custom_reports`) |
| `feature_name` | `VARCHAR(150)` | NOT NULL | None | Human readable name |
| `is_included` | `BOOLEAN` | NOT NULL | `TRUE` | Whether tier unlocks feature |
| `monthly_limit_count`| `INTEGER` | NULL | None | Numerical quota (e.g. 50 custom reports/mo) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (plan_id, feature_key)`

---

#### 2.50 Table: `tenant_subscriptions` (Tenant Active Subscription Contracts)
- **Purpose**: Contract instance binding a tenant company to a specific subscription plan, tracking start and end dates, renewal obligations, and current lifecycle state.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Subscription contract UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Subscribing company |
| `plan_id` | `UUID` | NOT NULL, FK -> `subscription_plans(id)` ON DELETE RESTRICT | None | Contracted plan tier |
| `billing_cycle` | `VARCHAR(20)` | NOT NULL, CHECK (`billing_cycle IN ('monthly', 'annual', 'one_time_license')`) | `'monthly'` | Billing cadence |
| `agreed_price_lkr` | `NUMERIC(10, 2)` | NOT NULL | None | Agreed billing amount per cycle |
| `current_period_start`| `DATE` | NOT NULL | None | Current billing period start date |
| `current_period_end` | `DATE` | NOT NULL | None | Current billing period end date |
| `next_billing_date` | `DATE` | NOT NULL | None | Next scheduled payment date |
| `subscription_status`| `VARCHAR(30)` | NOT NULL, CHECK (`subscription_status IN ('trial', 'active', 'renewal_due', 'grace_period', 'read_only', 'suspended', 'cancelled', 'expired')`) | `'trial'` | Contract state |
| `auto_renew` | `BOOLEAN` | NOT NULL | `TRUE` | Automatic renewal flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Contract inception timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, current_period_start)`

---

#### 2.51 Table: `subscription_invoices` (Platform Billing Invoices to Tenants)
- **Purpose**: Formal SaaS billing invoices issued by the SaaS platform owner to subscribing tenant companies for monthly platform access fees.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Invoice UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Billed tenant company |
| `subscription_id` | `UUID` | NOT NULL, FK -> `tenant_subscriptions(id)` ON DELETE RESTRICT | None | Underlying subscription contract |
| `invoice_number` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | Formal SaaS invoice number (`SAAS-INV-2026-0001`) |
| `billing_period_start`| `DATE` | NOT NULL | None | Covered service start |
| `billing_period_end` | `DATE` | NOT NULL | None | Covered service end |
| `subtotal_lkr` | `NUMERIC(10, 2)` | NOT NULL | None | Platform fee before tax |
| `tax_lkr` | `NUMERIC(10, 2)` | NOT NULL | `0.00` | Platform VAT/SSCL (if applicable) |
| `total_due_lkr` | `NUMERIC(10, 2)` | NOT NULL | None | Total payable in LKR |
| `issue_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Invoice date |
| `due_date` | `DATE` | NOT NULL | None | Payment due date |
| `payment_status` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_status IN ('unpaid', 'partially_paid', 'paid', 'overdue', 'void')`) | `'unpaid'` | Settlement state |
| `pdf_url` | `TEXT` | NULL | None | Generated PDF storage URL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.52 Table: `subscription_payments` (SaaS Revenue Receipts from Tenants)
- **Purpose**: Records actual subscription fee payments collected by the SaaS platform owner from tenant companies.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Payment receipt UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Paying tenant company |
| `invoice_id` | `UUID` | NOT NULL, FK -> `subscription_invoices(id)` ON DELETE RESTRICT | None | Billed SaaS invoice |
| `receipt_number` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | SaaS receipt code (`SAAS-REC-2026-0001`) |
| `payment_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date payment received |
| `amount_paid_lkr` | `NUMERIC(10, 2)` | NOT NULL, CHECK (`amount_paid_lkr > 0`) | None | Amount settled in LKR |
| `payment_method` | `VARCHAR(30)` | NOT NULL, CHECK (`payment_method IN ('bank_transfer', 'direct_deposit', 'credit_card', 'gateway_online', 'cheque')`) | `'bank_transfer'` | Payment channel |
| `payment_reference` | `VARCHAR(100)` | NOT NULL | None | Bank deposit reference or transaction hash |
| `payment_proof_slip_url`| `TEXT` | NULL | None | Scanned bank deposit slip |
| `verification_status`| `VARCHAR(20)` | NOT NULL, CHECK (`verification_status IN ('pending_verification', 'verified', 'rejected')`) | `'pending_verification'` | Super Admin audit state |
| `verified_by_super_admin_id`| `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Super Admin who approved payment |
| `verified_at` | `TIMESTAMPTZ` | NULL | None | Approval timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record timestamp |

---

#### 2.53 Table: `subscription_lifecycle_logs` (State Transitions & Super Admin Auditing)
- **Purpose**: Immutable state audit ledger capturing every lifecycle state change (e.g. Active ➔ Grace Period ➔ Read-Only ➔ Suspended ➔ Renewed) with trigger origin.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Log UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE CASCADE | None | Target tenant organization |
| `subscription_id` | `UUID` | NULL, FK -> `tenant_subscriptions(id)` ON DELETE SET NULL | None | Underlying subscription |
| `previous_status` | `VARCHAR(30)` | NOT NULL | None | State prior to transition |
| `new_status` | `VARCHAR(30)` | NOT NULL | None | Resulting lifecycle state |
| `transition_reason` | `TEXT` | NOT NULL | None | Explanation for transition |
| `trigger_source` | `VARCHAR(30)` | NOT NULL, CHECK (`trigger_source IN ('automated_cron', 'super_admin_manual', 'payment_verified', 'tenant_requested')`) | `'automated_cron'` | Origin of transition |
| `initiated_by_user_id`| `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Actor UUID |
| `metadata_json` | `JSONB` | NULL | None | Supplementary contextual payload |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.54 Table: `platform_subscription_configs` (Super Admin Configurable Policies)
- **Purpose**: Global platform-level configuration parameters governing grace periods, read-only retention durations, support thresholds, and billing alerts.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Config UUID |
| `config_key` | `VARCHAR(100)` | UNIQUE, NOT NULL | None | Parameter identifier |
| `config_value` | `VARCHAR(255)` | NOT NULL | None | Active parameter value |
| `data_type` | `VARCHAR(20)` | NOT NULL, CHECK (`data_type IN ('integer', 'string', 'boolean', 'numeric', 'json')`) | `'integer'` | Value type |
| `description` | `TEXT` | NOT NULL | None | Policy explanation |
| `is_public` | `BOOLEAN` | NOT NULL | `FALSE` | Visible to tenant apps |
| `updated_by_super_admin_id`| `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Super Admin who updated |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Modification timestamp |

- **Initial Seed Parameters**:
  - `default_grace_period_days` = `7`
  - `max_grace_period_days` = `14`
  - `post_grace_read_only_mode` = `true`
  - `read_only_data_retention_days` = `365`
  - `allow_one_time_licenses` = `true`

---

#### 2.55 Table: `platform_announcements` (Super Admin System Notices)
- **Purpose**: Global communication channel allowing Super Admin to broadcast scheduled platform maintenance, new features, and critical updates to tenant administrators.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Announcement UUID |
| `title` | `VARCHAR(200)` | NOT NULL | None | Headline |
| `content_markdown` | `TEXT` | NOT NULL | None | Rich announcement content |
| `target_audience` | `VARCHAR(30)` | NOT NULL, CHECK (`target_audience IN ('all_tenants', 'specific_plans', 'trial_tenants', 'active_tenants')`) | `'all_tenants'` | Recipient segment |
| `target_plan_tier` | `VARCHAR(30)` | NULL, CHECK (`target_plan_tier IN ('silver', 'gold', 'premium')`) | None | Specific tier filter |
| `priority` | `VARCHAR(20)` | NOT NULL, CHECK (`priority IN ('info', 'warning', 'critical_maintenance')`) | `'info'` | Urgency tier |
| `published_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Broadcast timestamp |
| `expires_at` | `TIMESTAMPTZ` | NULL | None | Notice expiration |
| `created_by_super_admin_id`| `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Super Admin UUID |

---

#### 2.56 Table: `platform_audit_logs` (Super Admin Platform Operations Audit)
- **Purpose**: Dedicated, tamper-proof security log recording all administrative actions executed by Super Admin personnel across the SaaS platform.
- **Ownership Scope**: **Global Platform Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Audit log UUID |
| `super_admin_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Super Admin actor UUID |
| `action_type` | `VARCHAR(50)` | NOT NULL | None | Operation code (`REGISTER_TENANT`, `SUSPEND_TENANT`, `CHANGE_PLAN_PRICE`) |
| `target_tenant_id` | `UUID` | NULL, FK -> `tenants(id)` ON DELETE SET NULL | None | Affected tenant company |
| `description` | `TEXT` | NOT NULL | None | Narration of administrative action |
| `payload_json` | `JSONB` | NULL | None | Before/after state snapshot |
| `ip_address` | `VARCHAR(45)` | NULL | None | Client IP address |
| `user_agent` | `TEXT` | NULL | None | Client browser / device |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Immutable timestamp |

- **Security Constraint**: **Append-Only**. `UPDATE` and `DELETE` are strictly forbidden.

---

#### 2.57 Table: `support_access_grants` (Audited Emergency Tenant Support Access)
- **Purpose**: Enforces strict governance when a Super Admin requires temporary, emergency diagnostic access to a tenant's private business workspace.
- **Ownership Scope**: **Global Platform / Security Governance Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Access grant UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE CASCADE | None | Tenant workspace accessed |
| `super_admin_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Super Admin granted access |
| `reason_for_access` | `TEXT` | NOT NULL | None | Mandatory business justification / ticket reference |
| `authorized_by_tenant_admin_id`| `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Tenant Admin who approved (if tenant-approved) |
| `granted_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Start of session |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | None | Mandatory session expiration (Max: 2 hours) |
| `is_revoked` | `BOOLEAN` | NOT NULL | `FALSE` | Early termination flag |
| `revoked_at` | `TIMESTAMPTZ` | NULL | None | Revocation timestamp |
| `actions_performed_summary`| `TEXT` | NULL | None | Summary report filed upon exit |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record timestamp |

---

---

## 8. Advanced Payment Management & Allocation Engine

### 8.1 Mode 1: Individual Job Payments & Partial Settlements
- A customer job results in an invoice with `invoices.total_amount_lkr`.
- Customers may settle in installments (e.g. LKR 15,000 cash on site, and LKR 15,000 via bank transfer 3 days later).
- Each payment receipt is recorded in `payments`.
- Each receipt generates a `payment_allocations` record linking `payment_id` to `invoice_id` and `job_id`.
- The job's scheduled date (`jobs.scheduled_date`), the invoice date (`invoices.issued_at`), and each partial payment received date (`payments.payment_date`) remain completely distinct in the database.

### 8.2 Mode 2: One Payment Allocated Across Multiple Jobs
- A corporate client issues a single payment (e.g. LKR 100,000 cheque) settling 4 outstanding jobs.
- The administrator logs the payment **once** in `payments`:
  - `total_amount_lkr = 100000.00`
  - `payment_method = 'cheque'`
  - `cheque_number = 'CHQ-89214'`
- In the Web Admin interface, the administrator allocates amounts across the open invoices:
  - Allocation 1: LKR 25,000 -> Invoice 201
  - Allocation 2: LKR 25,000 -> Invoice 202
  - Allocation 3: LKR 30,000 -> Invoice 203
  - Allocation 4: LKR 20,000 -> Invoice 204
- `payments.allocated_amount_lkr` sums to LKR 100,000; `unallocated_amount_lkr` automatically resolves to `0.00`.

### 8.3 Cheque Management & Accounting Invariants
1. **Cheque Lifecycle State Machine**:
   `received` ➔ `deposited` ➔ `cleared` OR `bounced`
2. **Recognition Rules**:
   - A cheque in `received` or `deposited` status is **NOT** recognized as cleared money. It is tracked as `accounting_status = 'funds_pending'`.
   - Invoices maintain two distinct payment fields:
     - `cleared_paid_amount_lkr`: Bank-cleared funds (cash, transfer, cleared cheques).
     - `pending_cheque_amount_lkr`: Funds tied to uncleared cheques.
   - The invoice balance due remains open until the cheque is confirmed `cleared`.
3. **Cheque Bounce Mechanics**:
   - If a cheque bounces (`cheque_status = 'bounced'`), database triggers immediately transition all associated `payment_allocations` to `status = 'reversed'`.
   - The invoice's `pending_cheque_amount_lkr` is reset to `0.00`, and its `balance_due_lkr` is automatically restored without any manual calculation.
4. **Immutable Financial History**:
   - `ON DELETE RESTRICT` is enforced on `payments` and `payment_allocations`.
   - Historical records are never deleted. Any corrections require an auditable reversal allocation (`status = 'reversed'`) and a compensating entry.

### 8.4 Driver Company Cash Settlement & Cumulative Payable Engine
Driver daily cash management and company payables enforce strict mathematical and legal boundaries:

1. **Reconciliation Formula**:
   $$\text{Net Company Payable} = \text{Total Cash Collected from Jobs} - \text{Approved On-Road Cash Expenses} + \text{Previous Unpaid Payable Balance}$$
   $$\text{Closing Unpaid Balance Carried Forward} = \text{Net Company Payable} - \text{Actual Cash Handed Over to Manager}$$

2. **Strict Component Isolation Invariants**:
   - **Cash Collected**: Sum of `payments` where `payment_method = 'cash'`, `collected_by_id = driver_id`, and `payment_date = handover_date`. Credit jobs (`invoices.payment_status = 'unpaid'`) and online bank transfers **never** count as driver cash collected.
   - **Approved Driver Expenses**: Only expenses logged in `expenses` where `payment_method = 'cash'`, `recorded_by_id = driver_id`, and `status = 'approved'` are deducted. Unapproved or pending claims cannot reduce payable cash.
   - **Isolation of Driver Salary & Loans**: Driver salary payments, trip allowances, and company loans/advances to drivers are handled strictly through `crew_settlements` and are **strictly forbidden from commingling with company cash collections** (`is_salary_or_loan_isolated = TRUE`). Drivers cannot arbitrarily deduct salary from customer cash.
   - **Online Transfer Verification**: Customer bank transfers logged by drivers on site remain in `accounting_status = 'funds_pending'` until an administrator reviews and verifies the transaction slip in Web/Mobile Admin.
   - **Cheque Processing Life Cycle**: Cheques follow the four-state machine (`received` -> `deposited` -> `cleared` / `bounced`). Cheques never count as cleared cash until the clearance date is confirmed by the bank.

---

### 8.5 Company-Specific Previous Pending Cash Collection Engine (Driver Blind Intake & Admin Allocation)
A critical operational capability for DW Transport is enabling drivers to collect cash for previously completed jobs when on site for a current job at a corporate client (e.g. factory, commercial kitchen, hotel), while maintaining absolute financial confidentiality:

1. **Separation of Cash Receipts**:
   - When a driver completes a current job for Company A, the payment screen offers two distinct, decoupled input sections:
     - **Field 1 (Current Job Payment)**: Cash received specifically for today's service trip.
     - **Field 2 (Previous Pending Cash Collection)**: Optional numeric input for additional cash handed over by the customer for previously completed jobs.
   - The system generates **two distinct, unentangled payment records** in `payments`:
     - Receipt 1 (`collection_type = 'current_job'`): Automatically linked to today's job and settled against today's invoice via `payment_allocations`.
     - Receipt 2 (`collection_type = 'previous_pending_collection'`): Stored as an **unallocated cash receipt** (`unallocated_amount_lkr = total_amount_lkr`), awaiting Admin review and manual allocation.

2. **Complete Driver Information Blindness**:
   - Drivers are **strictly barred** from viewing:
     - Previous job numbers or service dates.
     - Past invoice numbers or billed amounts.
     - Customer outstanding debt balances or credit limits.
     - Customer payment history or company financial statements.
   - The driver interface presents only a clean numeric input: `"Previous Pending Cash Received (LKR)"`. The driver merely enters the physical currency amount received from the customer's cashier or accountant.

3. **5-Point Contextual Audit Linking**:
   Every previous-pending cash collection is immutably linked in `payments` to:
   - **Customer**: `payments.customer_id` (automatically populated from the current job's `jobs.customer_id`).
   - **Originating Job**: `payments.originating_job_id` (the current job visit during which cash changed hands).
   - **Driver**: `payments.collected_by_id` (authenticated driver UUID).
   - **Vehicle**: `payments.vehicle_id` (bowser assigned to the current job).
   - **Timestamp**: `payments.collected_at` (precise date and time of physical cash collection).

4. **Cash-in-Hand & Company Cash Collection Accounting**:
   - Both Receipt 1 and Receipt 2 enter the driver's daily cash handover ledger (`cash_handovers.total_cash_collected_lkr`).
   - The cash increases driver cash-in-hand and company cash collections **exactly once**.
   - Admin allocations **never create duplicate payments, duplicate ledger entries, or phantom cash collections**.

5. **Admin Web & Admin Mobile Allocation Engine**:
   - Unallocated previous-job collections trigger an actionable review badge in Admin Web and Admin Mobile.
   - **Admin alone** has authority to execute allocations.
   - Admin opens the customer's aging ledger, selects one or multiple outstanding past invoices, and portion-allocates the payment:
     - Allocation 1: e.g. LKR 18,000 -> Past Invoice #142 (cleared).
     - Allocation 2: e.g. LKR 12,000 -> Past Invoice #168 (partially settled).
   - **Partial allocations are fully supported**: Any unallocated remainder (`unallocated_amount_lkr > 0`) remains clearly displayed as open customer credit until future invoices are selected.

6. **Row-Level Security (RLS) & Server-Side Data Protection**:
   - `invoices`: Driver `SELECT` policy permits viewing only invoices where `job_id IN (SELECT id FROM jobs WHERE driver_id = auth.uid())`. Past company invoices are completely invisible to the driver.
   - `payments`: Driver `SELECT` policy permits viewing only receipts where `collected_by_id = auth.uid()`. Company-wide payments and other drivers' receipts are completely invisible.
   - `payment_allocations`: Drivers have `NO ACCESS` (`SELECT`, `INSERT`, `UPDATE` denied). Only `admin` and `manager` roles can allocate funds.

### 8.5 Failed Job Transport Charge Workflow & Cash Integration
When a driver arrives at a customer location but is unable to complete the suction service (e.g., access lane blocked, septic pit blocked/solidified, customer unreachable, or customer cancels on arrival), the system executes a disciplined **Failed Job Transport Charge Workflow**:

1. **Driver Field Actions ("Cannot Complete")**:
   - Driver marks trip status as `failed` with a structured `failure_reason` (`road_blocked_too_narrow`, `hose_length_insufficient`, `customer_unreachable`, `customer_cancelled_on_arrival`, `solidified_sludge_unpumpable`, `unsafe_pit_condition`, `wrong_address`).
   - Driver uploads mandatory/recommended photographic evidence (`failure_evidence_photos`) documenting the obstruction or site obstacle.
   - The driver mobile app queries the active tariff in `transport_charge_rules` matching the vehicle class, service zone, and failure reason.
   - The app presents the Admin-authorized rate bounds: `min_charge_lkr`, `default_charge_lkr`, and `max_charge_lkr`.
   - Driver is strictly barred from entering any amount outside `[min_charge_lkr, max_charge_lkr]` unless an authorized zero-waiver is granted (`allow_zero_waiver = TRUE`).
   - The historical tariff rate is immediately snapshotted in `jobs.transport_charge_rate_snapshot_lkr`, preserving audit integrity even if Admin subsequently revises rates.

2. **On-Site Settlement & Cash Handover Reconciliation**:
   - **Cash Collected on Site**: If the customer pays the callout fee in cash, the driver records `transport_charge_payment_method = 'cash'` and `transport_charge_collected_lkr = amount`.
     - An automatic payment receipt is generated in `payments` with `collection_type = 'failed_job_transport_charge'`, `originating_job_id = job.id`, `collected_by_id = driver.id`, and `vehicle_id = job.vehicle_id`.
     - **Exact Handover Integration**: This cash enters the driver's daily cash handover ledger (`cash_handovers.total_cash_collected_lkr`) **exactly once**, perfectly balancing physical cash-in-hand against the system count.
   - **Bank Transfer / Cheque**: If remitted electronically or via cheque, the receipt is logged as `funds_pending` awaiting Admin verification.
   - **Unpaid Callout Fee (Receivable)**: If the customer does not pay on the spot, `transport_charge_payment_method = 'unpaid'`, `transport_charge_collected_lkr = 0.00`, and `transport_charge_status = 'unpaid'`. An invoice is generated for the customer debtor ledger (`invoices.balance_due_lkr = transport_charge_invoiced_lkr`), remaining an open receivable.

3. **Admin Controls & Audited Adjustments**:
   - Admin Web and Mobile provide real-time notification of all failed trips and transport charges.
   - Admin has full authority to:
     - **Approve**: Confirm the driver-assessed charge.
     - **Correct**: Adjust the fee up or down with mandatory `transport_charge_correction_reason` and automatic logging in `audit_logs`.
     - **Waive**: Zero out the callout charge for customer goodwill (`transport_charge_status = 'waived'`, `transport_charge_waiver_reason`).
     - **Reverse**: Cancel or reverse disputed charges with complete audit tracking.

### 8.6 Other Business Income Ledger & Revenue Reconciliation
To preserve the operational purity of the gully bowser fleet while ensuring complete financial transparency, non-bowser commercial revenue is isolated in Table 2.18 `other_business_incomes`:

1. **Domain Boundary**:
   - Covers: Labour service contracts, industrial/commercial cleaning, general transport/freight, vehicle rental to third parties, and equipment/pump rentals.
   - These activities generate **ZERO waste volume, ZERO bowser turns, and ZERO disposal site movements**.
2. **Payment & Receipt Tracking**:
   - Supports cash, bank transfers, cheques, and trade credit terms.
   - Approved receipts feed the company's master cash flow and management Profit and Loss statements.
   - For statutory tax filing, approved records are tagged under `tax_classification = 'business_trading_income'` and indexed by `tax_year_id` under the Sri Lankan Inland Revenue Act.
3. **Admin Management & Verification**:
   - Both Admin Web and Admin Mobile support full lifecycle management (Create, Edit, Approve, Reject, Reverse, Archive) with attachment proofs and audit logging.

---

## 9. Waste Movement Ledger & Stock Tank Integrity Engine

### 9.1 Strict Separation: Physical Waste Volume vs. Business Revenue
A fundamental financial and operational principle of the DW Transport Management System is the **absolute separation of physical sludge volume from business revenue**:

1. **Physical Volume is Not Revenue**:
   - `jobs.actual_waste_liters` and `waste_movements.volume_liters` represent **strictly physical waste volume** measured in litres.
   - Under no circumstances is physical waste volume multiplied by a flat multiplier to fabricate or report business turnover.
   - Internal waste movements (`waste_movements`) and stock adjustments (`stock_adjustments`) represent physical mass transfers and **generate ZERO business revenue and ZERO invoices**.

2. **Source of Business Revenue**:
   - Commercial business revenue is derived **exclusively** from approved customer invoices (`invoices.total_amount_lkr`) and itemized service charges (`invoice_items.total_lkr`).
   - Line items capture contracted billing components:
     - `base_suction_fee`: Base fee agreed for the bowser service tier.
     - `distance_surcharge`: Surcharge for travel beyond the standard zone radius.
     - `extra_hose_charge`: Surcharge for deploying hose extensions beyond the standard length.
     - `emergency_surcharge`: Fee for urgent same-day or night overflows.
     - `municipal_dump_fee`: Contractual gate pass fee pass-through (if billed to client).
   - Commercial discounts (`invoices.discount_lkr`) are explicitly subtracted from gross subtotal.

3. **Field & Report Separation Matrix**:
   The database maintains distinct, unentangled fields across separate tables:

| Reporting Dimension | Database Field / Source | Business Meaning |
|---|---|---|
| **Actual Waste Volume** | `jobs.actual_waste_liters`, `waste_movements.volume_liters` | Physical sludge pumped & dumped (Litres) |
| **Job Service Charge** | `jobs.final_agreed_price_lkr`, `invoice_items (base_suction_fee)` | Base contracted service price (LKR) |
| **Additional Charges** | `invoice_items (distance, extra hose, emergency, gate fee)` | Surcharges incurred during trip (LKR) |
| **Discounts** | `invoices.discount_lkr` | Authorized managerial price concessions (LKR) |
| **Invoice Total (Turnover)**| `invoices.total_amount_lkr` | Statutory and operational gross revenue (LKR) |
| **Actual Payments Received**| `invoices.cleared_paid_amount_lkr`, `payments.total_amount_lkr`| Cash and cleared bank collections (LKR) |
| **Outstanding Customer Balance**| `invoices.balance_due_lkr` | Open accounts receivable balance (LKR) |

---

### 9.2 Comprehensive Admin Stock Tank Controls (Admin Web & Admin Mobile)
To ensure full operational flexibility at the Ekala/Nugegoda yards, both **Admin Web** and **Admin Mobile** provide full management capabilities over internal stock tanks:

1. **Adding Stock Tanks**: Administrators can register new holding tanks dynamically (`tank_code`, `tank_name`, `yard_location`, `max_capacity_liters`, `warning_threshold_pct`). Capacities are never hardcoded.
2. **Editing Tank Details**: Updating tank names, depot locations, alarm thresholds (e.g. 85%), operational statuses (`active`, `maintenance`, `decommissioned`), and technical notes.
3. **Increasing Maximum Tank Capacity**: When a tank is expanded or retrofitted, admins can increase `max_capacity_liters`.
4. **Decreasing Maximum Tank Capacity**: When a tank is derated or inspected, admins can decrease `max_capacity_liters`. Database triggers enforce a **Capacity Downsizing Guard**: `NEW.max_capacity_liters >= OLD.current_stock_liters`. If the current stock exceeds the proposed lower capacity, the update is blocked until decanting occurs.
5. **Increasing Current Stock via Audited Adjustments**: Manual inventory increases logged in `stock_adjustments` (`adjustment_type = 'increase'`) with mandatory justification and supporting photo proof.
6. **Decreasing Current Stock via Audited Adjustments**: Manual inventory decreases logged in `stock_adjustments` (`adjustment_type = 'decrease'`) with mandatory justification.
7. **Viewing Stock Movement History**: Chronological, searchable feed of all sludge transfers entering or leaving each tank.
8. **Viewing Stock Adjustment History**: Audit log of all manual adjustments showing previous balance, change magnitude, reason, and authorizing admin.
9. **Viewing Capacity Change History**: Complete timeline of tank capacity changes tracked via `stock_tanks.previous_max_capacity_liters`, `capacity_last_changed_at`, and immutable `audit_logs` entries (`action = 'CAPACITY_UPDATE'`).

---

### 9.3 Invariant Stock Balance Calculation & Anti-Double-Counting Architecture
The system enforces a strict mathematical invariant for stock tank inventory:

$$\begin{aligned}
\text{Current Stock Balance} = &\ \text{Opening Stock} \\
&+ \text{Stock Inflows from Jobs}\ (\text{bowser\_to\_stock\_tank}) \\
&- \text{Waste Dispatched to Disposal Sites}\ (\text{stock\_tank\_to\_external\_site}) \\
&+ \text{Stock Increases from Adjustments}\ (\text{stock\_adjustments increase}) \\
&- \text{Stock Decreases from Adjustments}\ (\text{stock\_adjustments decrease})
\end{aligned}$$

#### Anti-Double-Counting Architecture:
To prevent double-counting of physical waste volume between customer job suction and secondary transfers:
1. **Direct Customer Job to Disposal Plant** (`bowser_to_external_site`):
   - Sludge is hauled straight from customer septic tank to municipal plant (e.g. Water Board Ekala).
   - `jobs.actual_waste_liters` records the customer service volume (counted **once** in customer volume reports).
   - This waste **never enters** `stock_tanks` and does not affect yard stock balances.
2. **Customer Job to Yard Stock Tank** (`bowser_to_stock_tank`):
   - Sludge is offloaded at depot yard buffer tanks.
   - `jobs.actual_waste_liters` records the customer service volume (counted **once** in customer volume reports).
   - `stock_tanks.current_stock_liters` increases by the delivered volume.
3. **Yard Stock Tank to External Disposal Plant** (`stock_tank_to_external_site`):
   - Sludge accumulated in holding tanks is subsequently pumped into a bulk hauler and transported to a municipal plant.
   - In `waste_movements`, this movement is flagged as an **internal bulk disposal transfer** (`job_id = NULL`).
   - It decrements `stock_tanks.current_stock_liters`.
   - It **does NOT** create a customer job, does not increment customer service volume, and generates **ZERO revenue**.
4. **Yard Tank to Yard Tank Transfer** (`stock_tank_to_stock_tank`):
   - Transfer between primary reception tank and secondary settling tank.
   - Decrements source tank, increments destination tank; net depot stock change is zero. Generates **ZERO revenue**.
5. **Audited Stock Adjustments** (`stock_adjustments`):
   - Recorded strictly for calibration (dipstick checks, sludge settling, water drainage).
   - **Never create artificial jobs, bookings, customer invoices, or revenue**.

---

### 9.4 Waste Movement Reconciliation & Multi-Unloading Scenarios
Table `waste_movements` natively accommodates complex real-world field logistics:

1. **Multi-Unloading Across Multiple Disposal Destinations**:
   - A single job suction (e.g. 6,000L from a factory in Katunayake) can be split across multiple disposal sites:
     - Movement 1 (`movement_type = 'bowser_to_external_site'`): 3,000L discharged at Water Board Ekala Plant.
     - Movement 2 (`movement_type = 'bowser_to_external_site'`): 3,000L discharged at Udugampola Garden.
   - Both records link to the same `job_id`. The sum of movement volumes equals `jobs.actual_waste_liters`.
2. **Partial Unloading to External Site and Partial to Stock Tank**:
   - A bowser discharges part of its load at a municipal facility and decants the remainder into a yard buffer tank:
     - Movement 1 (`bowser_to_external_site`): 3,500L discharged at Water Board Raddolugama Plant.
     - Movement 2 (`bowser_to_stock_tank`): 2,500L discharged into Yard Stock Tank #1.
   - Both records link to the same `job_id`. Tank #1 inventory increases by 2,500L.
3. **Stock Tank Unloading to External Sites**:
   - Yard holding tanks are emptied during scheduled bulk discharge runs:
     - Movement (`stock_tank_to_external_site`): 12,000L transferred from Stock Tank #1 to Madampitiya Pumping Station.
     - `job_id` is `NULL`, `source_type = 'stock_tank'`, `source_stock_tank_id = STK-01`, `destination_type = 'disposal_site'`, `destination_disposal_site_id = DSP-MAD-03`.
4. **Mandatory 8-Point Movement Tracking Metadata**:
   Every record in `waste_movements` captures:
   - **Unique Movement ID**: `waste_movements.id` (UUID) & formatted sequence `movement_number` (e.g. `WST-MOV-2026-00142`).
   - **Linked Job ID**: `job_id` (UUID NULL, foreign key to `jobs(id)`).
   - **Source Type & ID**: `source_type` (`'vehicle'` or `'stock_tank'`) with `vehicle_id` or `source_stock_tank_id`.
   - **Destination Type & ID**: `destination_type` (`'disposal_site'` or `'stock_tank'`) with `destination_disposal_site_id` or `destination_stock_tank_id`.
   - **Vehicle ID**: `vehicle_id` (foreign key to `vehicles(id)`).
   - **Driver ID**: `driver_id` (foreign key to `profiles(id)`).
   - **Actual Volume in Litres**: `volume_liters` (positive integer).
   - **Timestamp**: `movement_timestamp` (timestamptz with time zone).
   - **Photographic Verification Proof**: `gate_ticket_photo_url` (physical gate pass / weighbridge ticket) and `disposal_meter_photo_url` (flow meter / sight tube photo).

---

### 9.5 Driver Mobile & Admin Real-Time Operational Workflows

```mermaid
sequenceDiagram
    autonumber
    actor Driver as Bowser Driver (Android App)
    participant Edge as Supabase Edge / PostgreSQL
    actor Admin as Administrator (Web & Mobile)

    Note over Driver,Admin: Scenario: Job Completion & Split Discharge
    Driver->>Edge: Record Discharge 1 (3,000L @ Ekala Plant + Gate Ticket Photo)
    Edge->>Edge: Insert waste_movements (bowser_to_external_site)
    Edge-->>Admin: Realtime Event: Bowser Unloaded at Ekala Plant
    
    Driver->>Edge: Record Discharge 2 (3,000L @ Stock Tank #1 + Meter Photo)
    Edge->>Edge: Insert waste_movements (bowser_to_stock_tank)
    Edge->>Edge: Update stock_tanks: current_stock += 3,000L
    Edge-->>Admin: Realtime Broadcast: Stock Tank #1 Balance Updated

    Note over Admin: Admin Live Monitoring & Controls
    Admin->>Edge: View Real-Time Stock Dashboard (Current Litres, Headroom, % Fill)
    Admin->>Edge: Update Tank #1 Max Capacity (e.g. 20,000L -> 25,000L)
    Edge->>Edge: Audit Log: CAPACITY_UPDATE logged
    Admin->>Edge: Execute Audited Stock Adjustment (-200L Dipstick calibration)
    Edge->>Edge: Insert stock_adjustments & update current_stock
```

1. **Driver Android Mobile App Workflow**:
   - **Discharge Location Selector**: Upon suction completion, the driver opens the Unloading Screen and selects the destination from active options:
     - Registered Municipal / Garden Disposal Sites (Water Board Raddolugama, Ekala, Madampitiya, Udugampola, Ja-Ela).
     - Depot Stock Tanks (Stock Tank #1, Stock Tank #2).
   - **Volume Input**: Driver taps fractional volume buttons (`1/4`, `1/2`, `3/4`, `Full`) or inputs precise custom litres (e.g. 4,500 L).
   - **Sequential Multi-Unloading**: If splitting a load, the app allows logging multiple sequential movements until the entire hauled volume is accounted for.
   - **Camera Proof Ingestion**: App enforces camera capture of the printed disposal gate slip or flow meter display, compressed and uploaded directly to Supabase Storage bucket `waste-movement-proofs`.
   - **Offline Resilience**: If the driver is in a low-connectivity disposal zone, discharge records and photos are staged locally in the app's SQLite database and automatically synced to Supabase when connectivity is re-established.

2. **Admin Web & Admin Mobile Workflow**:
   - **Live Stock Dashboard**: Real-time visual gauge widgets displaying `current_stock_liters`, `max_capacity_liters`, `available_space_liters`, and `percentage_filled` across all yard tanks.
   - **Automated High-Level Alarms**: Visual banner and push notifications triggered when any tank crosses `warning_threshold_pct` (default 85%).
   - **Real-Time Movement Feed**: Powered by Supabase Realtime WebSocket subscriptions on `waste_movements`. As soon as a driver unloads, the admin dashboard updates instantaneously.
   - **Full Management Controls**:
     - One-click dialogs to edit tank parameters or update maximum capacity.
     - Dedicated adjustment modal to log audited increases or decreases with mandatory reason entry.
     - Filterable audit history tabs displaying movement histories, adjustment logs, and capacity update timelines.

---

### 9.6 Prepaid Disposal Credit Engine & Consumption Rules
1. **Prepaid Facility Accounts**: Municipal wastewater plants (Water Board Ekala and Raddolugama) and pumping stations often require advance deposits (e.g. LKR 50,000). Table `disposal_sites` tracks `prepaid_credit_balance_lkr` and `credit_low_threshold_lkr`.
2. **Deposit / Top-Up Audit**: Management deposits funds via bank transfer or cheque, recorded in `disposal_site_credits` (`transaction_type = 'credit_topup'`).
3. **Confirmed Unloading Deduction**: Prepaid disposal credits are deducted **strictly and only after confirmed unloading** occurs in `waste_movements`. The database trigger deducts `disposal_sites.standard_gate_fee_lkr` and logs a matching `unloading_deduction` in `disposal_site_credits` referencing `waste_movement_id`.
4. **Low Balance Alerting**: When `prepaid_credit_balance_lkr` drops below `credit_low_threshold_lkr`, automated push alerts notify Admin Web and Mobile to replenish credits before bowsers are turned away at the plant gates.

---

### 9.7 Multi-Model Driver Compensation & Turn-Based Payroll Engine
The system supports flexible, configurable driver compensation models while maintaining complete financial auditability:

1. **Independent Turn-Based Salary Activities**:
   - **Activity A: Customer Collection Turn** (`compensation_rules.rate_per_customer_turn_lkr`):
     - Paid for each completed customer-service visit/trip (`jobs.status = 'job_completed'`).
     - Represents a separate service visit to a customer premises.
     - **It does NOT mean a full tank or fixed litres.** A 1/4 load or 3/4 load at a customer premises counts as 1 customer turn.
     - Baseline example rate: **LKR 1,000 per turn**.
   - **Activity B: Stock Tank to Ja-Ela Garden Unloading Turn** (`compensation_rules.rate_per_stock_transfer_turn_lkr`):
     - Paid for each completed bulk decanting trip from depot yard stock tanks to an external facility (`waste_movements.movement_type = 'stock_tank_to_external_site'` where destination is Ja-Ela Garden or configured site).
     - Baseline example rate: **LKR 500 per turn**.
   - **Strict Activity Demarcation**: The system distinguishes customer-service visits (`jobs`) from yard stock transfers (`waste_movements`). One activity is **never** counted or miscalculated as the other.

2. **Vehicle-Specific & Driver-Specific Configuration**:
   - Rates can be configured per vehicle (`compensation_rules.vehicle_id`, e.g. higher rate for operating a heavy 10,000L bowser vs 4,000L compact).
   - Rates can be tailored for specific drivers (`compensation_rules.staff_id`) or established as default role benchmarks.
   - Fully editable from both **Admin Web** and **Admin Mobile**.

3. **Multiple Salary Models Supported**:
   - **Per-Turn Payment**: Strictly turns completed (Customer turns * Rate A + Stock transfers * Rate B).
   - **Percentage Commission**: Commission % based on invoiced job revenue (`commission_percentage`).
   - **Basic Salary Plus Commission**: Guaranteed base salary (`monthly_base_salary_lkr`) plus revenue commission.
   - **Basic Salary Plus Allowances**: Guaranteed base salary plus per-turn trip allowances and night/Poya bonuses.
   - **Vehicle-Capacity-Based Rates**: Differentiated rates based on bowser capacity tier.
   - **Custom Combinations**: Multi-component salary packages tailored per driver.

4. **Frozen Rate Snapshots & Historical Immutability**:
   - When a settlement is drafted and approved in `crew_settlements`, the active rates are captured in frozen snapshot fields:
     - `customer_turn_rate_snapshot_lkr`
     - `stock_transfer_rate_snapshot_lkr`
     - `commission_rate_snapshot_pct`
   - **Changing rates in `compensation_rules` NEVER retroactively alters or recalculates finalized past settlements.**

5. **Anti-Duplicate Calculation Architecture**:
   - Each settlement record tracks arrays of settled IDs: `settled_job_ids UUID[]` and `settled_waste_movement_ids UUID[]`.
   - Database integrity triggers ensure that no job or waste movement can ever be included in more than one payroll settlement.
   - Constraint `UNIQUE (staff_id, period_start_date, period_end_date)` prevents duplicate settlement periods for any employee.

---

## 10. Sole Proprietorship Tax Management & Inland Revenue Statutory Framework

### 10.1 VAT Registration Status: Strict "NOT REGISTERED" Policy
- `business_profile.is_vat_registered` is explicitly initialized as **`FALSE`**.
- In accordance with Sri Lankan law, DW Transport cannot charge or collect VAT while unregistered.
- Database triggers on `invoices` enforce that `is_tax_applicable = FALSE`, `tax_rate_percent = 0.00`, and `tax_amount_lkr = 0.00` for all invoices issued while `is_vat_registered = FALSE`.
- VAT invoicing can only be activated by an authorized administrator updating `business_profile` with an official VAT registration number and effective date.

### 10.2 Dynamic Capital Allowances (No Blanket 20% Assumption)
- In the Inland Revenue Act No. 24 of 2017, capital allowances differ by asset class:
  - Commercial Motor Vehicles: 5 years (20% p.a.).
  - Data processing equipment and computer software: 4 years (25% p.a.).
  - Plant, machinery, and tools: 5 years (20% p.a.).
  - Buildings and structures: 10–20 years (5%–10% p.a.).
- Table `capital_assets` stores `capital_allowance_rate_pct` and `capital_allowance_recovery_years` dynamically per asset. The schedule is reviewed and verified by a qualified accountant rather than applying an automated blanket assumption.

### 10.3 Strict Separation: Business Income vs. Personal Drawings
- Personal drawings of the sole proprietor are recorded in `proprietor_drawings` (`tax_classification = 'equity_drawing_strictly_non_deductible'`).
- Drawings reduce owner's equity on the balance sheet but are **strictly barred** from entering the profit and loss deduction stream, eliminating tax audit penalties.

### 10.4 Strict Separation: Loan Principal vs. Tax-Deductible Interest
- Table `loan_repayments` enforces that every monthly installment is split into:
  - `principal_portion_lkr`: Balance sheet liability reduction (strictly non-deductible).
  - `interest_portion_lkr`: Finance expense incurred in producing income (legitimately deductible under Section 12).
- Supported by attached bank advices and verified by an accountant.

---

---

## 11. Approved SAFE DELETE Policy & Operational Lifecycle Rules

To prevent accidental data loss, comply with Sri Lankan legal accounting standards, and maintain complete audit defensibility, the platform enforces the following strict deletion and archival policies across all applications (Admin Web, Admin Mobile, Driver Mobile, and Platform Admin):

```mermaid
flowchart TD
    Req["User Requests Delete Action"] --> CheckScope{"Is Record Financial, Operational, or Master Data?"}
    
    CheckScope -->|"Financial Record
(Invoice, Payment, Expense, Tax)"| FinDeny["HARD DELETE STRICTLY FORBIDDEN
System forces Status Reversal / Cancellation
Mandatory Reason & Audit Log Entry"]
    
    CheckScope -->|"Operational Record
(Job, Booking, Stock Adjustment, Waste Move)"| OpDeny["HARD DELETE FORBIDDEN
Allowed: Status Change to 'cancelled' or 'archived'
Maintains Forensic Operational History"]
    
    CheckScope -->|"Ordinary Master Data
(Customer, Vehicle, Tank, Zone, Category)"| DepCheck{"Are There Existing Foreign Key Dependencies?
(Historical Jobs, Invoices, Movements)"}
    
    DepCheck -->|"YES (Dependencies Exist)"| BlockHard["HARD DELETE BLOCKED BY DATABASE
System offers Safe Deactivation: is_active = FALSE
Record preserved for historical reports"]
    DepCheck -->|"NO (Zero Dependencies / Mistake)"| AllowHard["HARD DELETE PERMITTED
Super Admin / Tenant Admin can permanently remove
Action logged in audit_logs"]
    
    CheckScope -->|"Audit Logs & Saved Snapshots"| ImmDeny["APPEND-ONLY IMMUTABILITY
Hard delete & Updates permanently disabled by database triggers"]
```

### 14.1 Ordinary Master Data (Customers, Vehicles, Tanks, Categories, Zones)
1. **Zero-Dependency Hard Delete Permitted**: If an administrator accidentally creates an erroneous customer, vehicle, pricing zone, or expense category and **no jobs, invoices, fuel logs, or financial transactions have ever referenced it**, the administrator is permitted to delete the record permanently.
2. **Dependency-Preserving Soft Deactivation**: If the master record has even one historical transaction linked to it (e.g. a bowser vehicle that completed 50 jobs last year), a database `RESTRICT` foreign key constraint automatically blocks hard deletion. The application UI presents a safe **"Deactivate / Archive"** action setting `is_active = FALSE`. Deactivated records are excluded from dispatch dropdowns but remain fully visible in historical reports and tax filings.

### 14.2 Financial Records (Invoices, Payments, Expenses, Loans, Taxes)
1. **Absolute Prohibition of Hard Deletion**: Hard deletion of invoices, payment receipts, allocations, expense vouchers, loan repayments, or tax computations is **permanently blocked at the database engine level**.
2. **Audited Reversals & Cancellations**: Erroneous financial entries must be corrected via formal accounting cancellations or reversal credit notes:
   - Invoices are marked `payment_status = 'void'` with a mandatory cancellation explanation.
   - Payments are reversed with `is_cancelled = TRUE` and recorded in `audit_logs`.
   - Expenses are marked `status = 'cancelled'` requiring senior administrator approval.
   - Tax computations remain preserved in versioned snapshots.

### 14.3 Operational Records (Bookings, Jobs, Stock Movements, Fuel Logs)
1. **Integrity Preservation**: Field service trips, completed suction turns, waste movement entries, and diesel logs represent physical historical events that cannot be un-happened.
2. **Archival & Cancellation Workflow**:
   - Cancelled customer bookings transition to `booking_status = 'cancelled'`.
   - Failed or aborted customer trips transition to `job_status = 'failed'` triggering callout transport charges.
   - Erroneous stock tank readings are never erased; they are corrected via offsetting `stock_adjustments` entries with documented physical dip-tape readings.

### 14.4 Audit Logs & Frozen Financial Snapshots
1. **Append-Only Immutability**: Tables `audit_logs`, `platform_audit_logs`, `subscription_lifecycle_logs`, and `custom_financial_reports.frozen_report_data` are append-only.
2. **Database Engine Triggers**: PostgreSQL triggers reject any incoming `UPDATE` or `DELETE` SQL statements against these tables, even if initiated by a Tenant Admin or Super Admin.

---

## 12. Security, Row-Level Security (RLS) & Database Validation Rules

### 15.1 Row-Level Security (RLS) Policy Matrix (57 Tables)

All tables in the database enforce PostgreSQL Row-Level Security. Logical tenant data isolation is enforced through server-validated JWT session claims, guaranteeing that no tenant can ever read, write, update, or delete another company's records.

| # | Table Name | Scope | Super Admin Platform Access | Tenant Admin Access | Tenant Accountant Access | Tenant Manager Access | Tenant Driver & Helper Access |
|---|---|---|---|---|---|---|---|
| **Tier 1: Global Platform & SaaS Governance (11 Tables)** |
| 1 | `tenants` | Global | Full Access (CRUD) | Read Own Tenant Profile | Read Own Tenant Profile | Read Own Tenant Profile | Read Own Tenant Name/ID |
| 2 | `subscription_plans` | Global | Full Access (CRUD) | Read Active Plans | Read Active Plans | Read Active Plans | No Access |
| 3 | `subscription_plan_features`| Global | Full Access (CRUD) | Read Own Plan Features | Read Own Plan Features | Read Own Plan Features | No Access |
| 4 | `tenant_subscriptions` | Global | Full Access (CRUD) | Read Own Subscription | Read Own Subscription | Read Own Subscription | No Access |
| 5 | `subscription_invoices` | Global | Full Access (CRUD) | Read Own Platform Invoices | Read Own Platform Invoices | Read Own Platform Invoices | No Access |
| 6 | `subscription_payments` | Global | Full Access (Verify) | Create Payment Proof, Read Own | Create Payment Proof, Read Own | Read Own Payment History | No Access |
| 7 | `subscription_lifecycle_logs`| Global | Read All (Insert via System) | Read Own Transitions | Read Own Transitions | Read Own Transitions | No Access |
| 8 | `platform_subscription_configs`| Global | Full Access (CRUD) | Read Public Policies | Read Public Policies | Read Public Policies | No Access |
| 9 | `platform_announcements` | Global | Full Access (CRUD) | Read Targeted Notices | Read Targeted Notices | Read Targeted Notices | Read Targeted Notices |
| 10 | `platform_audit_logs` | Global | Append-Only (Super Admin Audit) | No Access | No Access | No Access | No Access |
| 11 | `support_access_grants` | Global / Security | Full Access (Request & Audit) | Approve / Revoke For Own Tenant | Read Active Grants | Read Active Grants | No Access |
| **Tier 2: Tenant-User Membership Bridge (1 Table)** |
| 12 | `tenant_memberships` | Global Bridge | Full Access (CRUD) | Full Manage Own Memberships | Read Own Memberships | Read Own Memberships | Read Own Membership |
| **Tier 3: Core Operational & Financial Tenant Tables (43 Tables)** |
| 13 | `business_profile` | Tenant-Owned | Emergency Support Only | Full Manage (Update Profile) | Read Profile | Read Profile | Read Profile |
| 14 | `profiles` | Tenant-Owned | Emergency Support Only | Full Manage Own Staff | Read Staff Credentials | Read Staff Profiles | Read/Update Own Profile Photo |
| 15 | `customers` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Read Assigned Job Customers |
| 16 | `vehicles` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Read Assigned Vehicles |
| 17 | `disposal_sites` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Read Active Sites |
| 18 | `stock_tanks` | Tenant-Owned | Emergency Support Only | Full Manage (Edit Capacity) | Read Levels | Full Manage (Edit Details) | Read Tank Levels |
| 19 | `stock_adjustments` | Tenant-Owned | Emergency Support Only | Full Manage (Audited Adjust) | Read All | Insert Adjustment | No Access |
| 20 | `waste_movements` | Tenant-Owned | Emergency Support Only | Full Manage (Audit/Verify) | Read All | Full Manage (Audit/Verify) | Insert Own Trip Movements |
| 21 | `disposal_site_credits`| Tenant-Owned | Emergency Support Only | Full Manage (Top-Up/Audit) | Read & Reconcile | Full Manage (Top-Up) | Read Balance |
| 22 | `service_zones` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Read Zones |
| 23 | `pricing_rules` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | No Access |
| 24 | `transport_charge_rules`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | No Access |
| 25 | `bookings` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Read Assigned Trips |
| 26 | `jobs` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Update Assigned Job & Status |
| 27 | `job_stages` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Insert Stage Telemetry & Photos |
| 28 | `invoices` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit/Tax) | Full Manage (Issue Invoices) | No Access (Blind) |
| 29 | `invoice_items` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit/Tax) | Full Manage (Items) | No Access (Blind) |
| 30 | `other_business_incomes`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit/Tax) | Create / Read | No Access |
| 31 | `payments` | Tenant-Owned | Emergency Support Only | Full Manage (Verify/Allocate) | Full Manage (Reconcile) | Verify / Allocate Payments | Insert Collected Cash Only |
| 32 | `payment_allocations` | Tenant-Owned | Emergency Support Only | Full Manage (Allocate Debt) | Full Manage (Audit Debt) | Allocate Debt | No Access (Blind) |
| 33 | `cash_handovers` | Tenant-Owned | Emergency Support Only | Full Manage (Verify Handover) | Read All | Verify Handover | Insert Driver Handover |
| 34 | `fuel_logs` | Tenant-Owned | Emergency Support Only | Full Manage (Verify Logs) | Read All | Full Manage (Verify Logs) | Insert Own Fuel Log & Photos |
| 35 | `expense_categories` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Tax Config) | Read Categories | Read On-Road Categories |
| 36 | `expenses` | Tenant-Owned | Emergency Support Only | Full Manage (Approve/Reject) | Full Manage (Audit) | Approve / Reject Expenses | Insert On-Road Expense & Slips |
| 37 | `company_expenses` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit/Tax) | Read / Insert Overheads | No Access |
| 38 | `expense_documents` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit Docs) | Full Manage (Docs) | Upload Own Expense Slips |
| 39 | `business_loans` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Schedule) | Read Loans | No Access |
| 40 | `loan_repayments` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Reconcile) | Read Repayments | No Access |
| 41 | `proprietor_drawings` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit) | No Access | No Access |
| 42 | `proprietor_other_incomes`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit) | No Access | No Access |
| 43 | `tax_year_configs` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Configure) | Read Current Tax Year | No Access |
| 44 | `capital_assets` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Register) | Read Assets | No Access |
| 45 | `capital_allowance_schedules`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Compute) | Read Schedules | No Access |
| 46 | `tax_adjustments` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Certify) | Read Adjustments | No Access |
| 47 | `annual_tax_computations`| Tenant-Owned | Emergency Support Only | Full Manage (Approve/Sign) | Full Manage (Certify) | Read Computations | No Access |
| 48 | `tax_computation_line_items`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Worksheet) | Read Worksheets | No Access |
| 49 | `accountant_reviews` | Tenant-Owned | Emergency Support Only | Full Manage (View/Sign) | Full Manage (Certify Sign-off)| Read Reviews | No Access |
| 50 | `compensation_rules` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read Payroll Rules | Read Payroll Rules | No Access |
| 51 | `crew_settlements` | Tenant-Owned | Emergency Support Only | Full Manage (Approve/Pay) | Full Manage (Audit/Tax) | Read Settlements | Read Own Payroll Settlement |
| 52 | `staff_leave_requests`| Tenant-Owned | Emergency Support Only | Full Manage (Approve/Reject) | Read Roster | Full Manage (Approve) | Insert Own Request, Read Own |
| 53 | `broadcast_messages` | Tenant-Owned | Emergency Support Only | Full Manage (Broadcast) | Read Notices | Full Manage (Broadcast) | Read Targeted Notices |
| 54 | `message_read_receipts`| Tenant-Owned | Emergency Support Only | Read All Receipts | Read Receipts | Read All Receipts | Insert Own Read Receipt |
| 55 | `audit_logs` | Tenant-Owned | Emergency Support Only | Read Own Logs (Append Only) | Read Own Logs | Read Own Logs | No Access |
| **Tier 4: Custom Financial Report Generator Tables (2 Tables)** |
| 56 | `custom_financial_reports`| Tenant-Owned | Emergency Support Only | Full Manage (Generate/Save/PDF)| Read & Audit Frozen Reports | Read Saved Reports | No Access |
| 57 | `custom_report_items` | Tenant-Owned | Emergency Support Only | Full Manage (Select Items) | Read Linked Items | Read Linked Items | No Access |

---

### 15.2 Exact Supabase PostgreSQL RLS Policy Implementation

#### 1. Trusted JWT Tenant Context Extraction
```sql
-- Function to extract current tenant ID from trusted JWT claims
CREATE OR REPLACE FUNCTION auth.current_tenant_id()
RETURNS UUID AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'tenant_id', '')::UUID;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Function to check if user is a platform Super Admin
CREATE OR REPLACE FUNCTION auth.is_super_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE((current_setting('request.jwt.claims', true)::jsonb ->> 'is_super_admin')::BOOLEAN, FALSE);
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Function to check if active emergency support access grant exists
CREATE OR REPLACE FUNCTION auth.has_active_support_grant(target_tenant_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.support_access_grants
    WHERE tenant_id = target_tenant_id
      AND super_admin_id = auth.uid()
      AND is_revoked = FALSE
      AND NOW() BETWEEN granted_at AND expires_at
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;
```

#### 2. Tenant-Level Data Isolation Policy (Applied to all 43 Core + 2 Report Tables)
```sql
-- Example applied to table: jobs
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

-- Tenant users can only access records matching their tenant_id
CREATE POLICY tenant_isolation_jobs ON public.jobs
  FOR ALL
  USING (
    tenant_id = auth.current_tenant_id()
    OR (auth.is_super_admin() AND auth.has_active_support_grant(tenant_id))
  )
  WITH CHECK (
    tenant_id = auth.current_tenant_id()
  );
```

#### 3. Driver Financial Blindness Policy
```sql
-- Drivers can NEVER read invoices, invoice items, or debt allocations
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY driver_invoice_blindness ON public.invoices
  FOR SELECT
  USING (
    tenant_id = auth.current_tenant_id()
    AND (
      current_setting('request.jwt.claims', true)::jsonb ->> 'user_role' IN ('admin', 'manager', 'accountant')
      OR (auth.is_super_admin() AND auth.has_active_support_grant(tenant_id))
    )
  );
```

---

## 13. Multi-Tenant Technical Architecture & Monorepo Structure

The platform preserves the approved **npm workspaces monorepo** architecture, expanded to cleanly host the new Super Admin Platform Portal alongside tenant web and mobile clients:

```
dw-transport-saas/
├── apps/
│   ├── platform-admin/             # [NEW] Next.js 14 Super Admin SaaS Control Portal
│   │   ├── app/(dashboard)/        # Tenant directory, subscription plans, MRR analytics
│   │   └── lib/                    # Super Admin telemetry & support access controllers
│   ├── admin-web/                  # Next.js 14 Tenant Admin & Accountant Web Application
│   │   ├── app/(dispatch)/         # Live booking dispatch, bowser telemetry, fleet roster
│   │   ├── app/(financials)/       # Invoices, multi-job allocations, company expenses
│   │   ├── app/(reports)/          # Custom Final Financial Report Generator (Manual Picker)
│   │   ├── app/(tax)/              # Sole proprietorship tax computation & accountant portal
│   │   └── app/(settings)/         # Vehicles, drivers, stock tanks, pricing tariffs
│   ├── admin-mobile/               # Expo React Native App for Tenant Business Owner / Admin
│   │   ├── src/screens/jobs/       # Job approvals, cash collection allocation
│   │   ├── src/screens/tanks/      # Non-hardcoded stock tank capacity & volume management
│   │   └── src/screens/reports/    # Saved report preview & native WhatsApp PDF sharing
│   └── driver-mobile/              # Expo React Native App for Drivers & Helpers (Rugged)
│       ├── src/screens/dispatch/   # Assigned trip details, Google Maps navigation
│       ├── src/screens/intake/     # Blind Previous Pending Cash Collection entry
│       ├── src/screens/fuel/       # 4-angle photo diesel log & odometer capture
│       └── src/screens/waste/      # Sludge movement logging (Bowser -> Site / Yard Tank)
├── packages/
│   ├── shared-types/               # TypeScript interfaces for all 57 database tables
│   ├── business-logic/             # Pure math algorithms:
│   │   ├── src/pricing/            # Dual-pricing, callout fees, access lane surcharges
│   │   ├── src/tax/                # Sri Lankan IRA No. 24 progressive brackets & wear-and-tear
│   │   ├── src/payroll/            # Turn-based driver salary (Activity A: 1000, Activity B: 500)
│   │   └── src/reports/            # 12 Anti-Double-Counting Calculation Rules Engine
│   └── database/                   # Supabase client, query repositories, RLS helpers
├── supabase/
│   ├── migrations/                 # Versioned SQL migrations (Phase 3 implementation)
│   └── seed/                       # Pilot tenant (DW Transport) seed data
└── documentation/                  # Comprehensive engineering & architectural blueprints
```

---

## 14. Scalability, Cost & Disaster Recovery

### 14.1 Commercial Readiness & Multi-Tenant Scalability
1. **Tenant-Aware Query Indexing**: Every query against the central database filters primarily on `tenant_id`. High-volume tables (`jobs`, `waste_movements`, `fuel_logs`, `expenses`, `payments`) feature composite indexes: `CREATE INDEX ON table_name(tenant_id, created_at DESC)`.
2. **Connection Pooling**: Supabase PgBouncer / Supavisor connection pooling is leveraged to handle concurrent connections across hundreds of mobile drivers and web administrators.
3. **Storage Isolation**: Multi-tenant document storage partitions files into structured storage buckets: `tenants/{tenant_id}/expenses/{year}/{file_name}`, `tenants/{tenant_id}/fuel/{vehicle_id}/{file_name}`. Cross-tenant file access is blocked by Supabase Storage RLS policies.

### 14.2 Infrastructure Cost Control
1. **Non-Unlimited Quotas**: The system avoids unviable promises of "unlimited storage" or "unlimited vehicles". Storage and fleet quotas are strictly bounded by subscription tier (Silver: 5GB; Gold: 20GB; Premium: 100GB).
2. **Storage Optimization**: Mobile uploads automatically compress high-resolution photos client-side to < 1.5MB before uploading to Supabase Storage, preventing runaway cloud egress and storage costs.

### 14.3 Configurable Backup & Disaster Recovery
1. **Continuous Point-in-Time Recovery (PITR)**: Supabase PostgreSQL continuous WAL archiving allows restoring the entire platform database to any specific second within the preceding 7 to 30 days.
2. **Daily Logical Offline Backups**: Automated nightly pg_dump snapshots stored in encrypted, geographically segregated cloud storage (AWS S3 / Cloudflare R2).
3. **Disaster Recovery Objectives**:
   - **Recovery Point Objective (RPO)**: < 5 minutes (minimal potential data loss).
   - **Recovery Time Objective (RTO)**: < 1 hour (rapid service restoration).

---

## 15. Assumptions & Confirmed Business Settings

### 15.1 Confirmed Business Settings & Final Logic Validations
1. **DW Transport as Founding Pilot Tenant**: DW Transport is initialized as Tenant 1 with full operational data, two bowsers, and yard stock tanks.
2. **Initial VAT Status**: Initialized as **NOT REGISTERED** for DW Transport. Can be configured per tenant during onboarding.
3. **Physical Sludge vs. Financial Revenue**: `jobs.actual_waste_liters` represents physical sludge volume only. It never represents or inflates financial turnover.
4. **Driver Compensation Independence**:
   - Activity A: Customer Collection Turn (Default: LKR 1,000 per completed trip).
   - Activity B: Stock Tank to Ja-Ela Garden Unloading Turn (Default: LKR 500 per completed trip).
   - Configurable independently per vehicle and per tenant.
5. **Driver Financial Blindness**: Drivers see zero customer balances, zero previous invoice debt, and zero financial turnover reports. Drivers enter blind cash collections only.
6. **Stock Tank Non-Hardcoded Capacities**: Tank capacities are non-hardcoded and editable via Admin Web and Admin Mobile.
7. **Fuel Pilferage Verification**: Diesel logs capture odometer, fuel litres, cost, and 4 verification photos.
8. **Previous Cash Collection Allocation**: Driver blind collection is stored as unallocated cash until Admin reviews and maps it to original invoices.
9. **Failed Job Callout Charges**: Callout transport charges are billed separately from service charges.
10. **Other Business Income**: Non-bowser income is isolated in Table 2.18 `other_business_incomes`.
11. **Sole Proprietorship Tax Compliance**: Inland Revenue Act No. 24 of 2017 compliant; assessment year 01 April to 31 March; personal drawings separated from business expenses; loan principal separated from tax-deductible interest.
12. **Capital Allowances**: Asset-category specific wear-and-tear schedules (no blanket 20% assumption).
13. **Custom Final Financial Report Generator**: Manual transaction picker supporting non-contiguous dates, independent category selection, and strict exclusion of the word "Selected" from the final PDF.
14. **12 Anti-Double-Counting Calculation Rules**: Prevents duplicate counting of invoices and payments, separates accounting profit from cash balance, and displays salaries separately.
15. **Immutable Saved Report Snapshots**: Frozen JSON payload in `custom_financial_reports.frozen_report_data` ensures reports never change even if underlying historical records are modified.
16. **Subscription Tier Starting Prices**: Silver = LKR 5,000/mo, Gold = LKR 8,500/mo, Premium = LKR 10,500/mo. All pricing and quotas are dynamically editable by Super Admin.
17. **Subscription Expiry Policy**: Approved **Grace Period + Read-Only Access**. Subscriptions past due enter a configurable grace period, then transition to `READ_ONLY` mode. Data is never deleted upon expiry; preserved for at least 365 days.
18. **Two Financial Universes**: SaaS platform subscription revenue (MRR) is strictly separated from tenant gully-bowser operating revenue.
19. **Approved Safe Delete Policy**: Hard deletion allowed only for master data with zero dependencies; financial, operational, and audit records use soft deactivation or audited reversals.
20. **Monorepo Technology Stack**: Next.js 14, React Native, Expo, Supabase PostgreSQL 15+, TypeScript, netlify, Expo EAS.

### 15.2 Questions for Business Owner & Qualified Accountant Confirmation
1. **Progressive Personal Tax Brackets**: Verified against Inland Revenue Department Amendment Act No. 45 of 2022 (tax slabs: 6%, 12%, 18%, 24%, 30%, 36%).
2. **Category-Specific Capital Allowance Rates**: Verified (Motor vehicles: 20% over 5 years; Plant & Machinery: 20%; IT hardware: 25% over 4 years; Buildings/tanks: 10% over 10 years).
3. **Emergency Support Access Time Limit**: Confirmed at a strict maximum of 2 hours per session, requiring an explicit recorded justification and tenant admin authorization where feasible.
4. **Offline Mobile Synchronization**: Driver Mobile will store offline job completion and fuel photos in local SQLite storage, auto-syncing with Supabase once network connectivity is re-established.

---

## 16. Complete Summary of Proposed Tables (57 Tables)

| # | Table Name | Module | Ownership Scope | Short Functional Description |
|---|---|---|---|---|
| 1 | `business_profile` | Module 1 | Tenant-Owned | Tenant company identity, BRN, TIN, address, and VAT registration status |
| 2 | `profiles` | Module 1 | Tenant-Owned | User employee credentials, roles, NIC, driving licenses, and avatar |
| 3 | `customers` | Module 2 | Tenant-Owned | Residential, commercial, and municipal customer accounts and credit terms |
| 4 | `vehicles` | Module 3 | Tenant-Owned | Gully bowser fleet assets, tank capacities, and telemetry |
| 5 | `disposal_sites` | Module 3 | Tenant-Owned | Municipal plants, private gardens, and dumping fee structures |
| 6 | `stock_tanks` | Module 3 | Tenant-Owned | Yard holding tanks with editable non-hardcoded capacities |
| 7 | `stock_adjustments`| Module 3 | Tenant-Owned | Audited manual stock level modifications and dip-tape reconciliations |
| 8 | `waste_movements` | Module 3 | Tenant-Owned | Sludge movement audit tracking all physical sludge transfers |
| 9 | `disposal_site_credits`| Module 3 | Tenant-Owned | Prepaid credit ledger for municipal dumping facilities |
| 10 | `service_zones` | Module 4 | Tenant-Owned | Geographical service districts and base distance allowances |
| 11 | `pricing_rules` | Module 4 | Tenant-Owned | Tariffs, dual residential/commercial pricing, and hose extension rates |
| 12 | `transport_charge_rules`| Module 4 | Tenant-Owned | Callout rates and transport charges for failed suction attempts |
| 13 | `bookings` | Module 5 | Tenant-Owned | Customer service orders and scheduled dispatch appointments |
| 14 | `jobs` | Module 5 | Tenant-Owned | Executed bowser service operations and physical sludge volume |
| 15 | `job_stages` | Module 5 | Tenant-Owned | Real-time GPS and milestone telemetry (Dispatched -> Pumping -> Dumped) |
| 16 | `invoices` | Module 6 | Tenant-Owned | Customer commercial invoices, callout fees, discounts, and payment states |
| 17 | `invoice_items` | Module 6 | Tenant-Owned | Itemized charges forming the customer invoice |
| 18 | `other_business_incomes`| Module 6 | Tenant-Owned | Non-bowser commercial revenue (equipment rental, compost, consultation) |
| 19 | `payments` | Module 6 | Tenant-Owned | Actual payment receipts (cash, cheques, bank deposits) |
| 20 | `payment_allocations`| Module 6 | Tenant-Owned | Relational bridge allocating single payments across multiple jobs |
| 21 | `cash_handovers` | Module 6 | Tenant-Owned | Physical cash transfers from field drivers to depot management |
| 22 | `custom_financial_reports`| Module 6 | Tenant-Owned | Saved custom reports, non-contiguous date filters, and immutable JSON |
| 23 | `custom_report_items`| Module 6 | Tenant-Owned | Relational links mapping custom reports to selected transaction IDs |
| 24 | `fuel_logs` | Module 7 | Tenant-Owned | Diesel refuelling ledger with 4 pump photo attachments and pilferage checks |
| 25 | `expense_categories`| Module 7 | Tenant-Owned | Configurable Chart of Accounts for fleet and company expenses |
| 26 | `expenses` | Module 7 | Tenant-Owned | Bowser maintenance, spare parts, and driver on-road operational costs |
| 27 | `company_expenses`| Module 7 | Tenant-Owned | Corporate administrative expenses, yard rent, utilities, and professional fees |
| 28 | `expense_documents`| Module 7 | Tenant-Owned | Scanned receipts, bills, and payment vouchers attached to expenses |
| 29 | `business_loans` | Module 8 | Tenant-Owned | Commercial loans, leasing facilities, and bank borrowing accounts |
| 30 | `loan_repayments` | Module 8 | Tenant-Owned | Repayments strictly split into principal vs. tax-deductible interest |
| 31 | `proprietor_drawings`| Module 9 | Tenant-Owned | Business owner cash withdrawals (strictly non-deductible equity draws) |
| 32 | `proprietor_other_incomes`| Module 9 | Tenant-Owned | Proprietor global incomes (employment, rental, interest) for individual tax |
| 33 | `tax_year_configs` | Module 10 | Tenant-Owned | Inland Revenue assessment years (01 April - 31 March) and tax slabs |
| 34 | `capital_assets` | Module 10 | Tenant-Owned | Capital asset register for bowsers and machinery |
| 35 | `capital_allowance_schedules`| Module 10 | Tenant-Owned | Annual wear-and-tear deductions computed under IRA No. 24 of 2017 |
| 36 | `tax_adjustments` | Module 10 | Tenant-Owned | Certified tax add-backs (fines, depreciation) and allowable deductions |
| 37 | `annual_tax_computations`| Module 10 | Tenant-Owned | Comprehensive sole proprietorship income tax computation worksheet |
| 38 | `tax_computation_line_items`| Module 10 | Tenant-Owned | Itemized lines backing the annual tax computation worksheet |
| 39 | `accountant_reviews`| Module 10 | Tenant-Owned | Certified tax accountant reviews, audit opinions, and professional sign-offs |
| 40 | `compensation_rules`| Module 11 | Tenant-Owned | Payroll tariffs: Activity A customer turn & Activity B stock transfer turn |
| 41 | `crew_settlements` | Module 11 | Tenant-Owned | Monthly crew payroll journals, turn-based bonuses, and net payouts |
| 42 | `staff_leave_requests`| Module 11 | Tenant-Owned | Crew leave applications, approvals, and dispatch availability blocking |
| 43 | `broadcast_messages`| Module 11 | Tenant-Owned | Depot broadcast notices and safety bulletins sent to crew mobile devices |
| 44 | `message_read_receipts`| Module 11 | Tenant-Owned | Verification acknowledgments that crew members read broadcast notices |
| 45 | `audit_logs` | Module 11 | Tenant-Owned | Immutable security audit trail recording all changes in tenant workspace |
| 46 | `tenants` | Module 12 | Global Platform | Top-level directory of all subscribing gully-bowser companies |
| 47 | `tenant_memberships`| Module 12 | Global Bridge | Maps authenticated users to specific tenant companies with roles and branches |
| 48 | `subscription_plans`| Module 12 | Global Platform | SaaS tier catalog (Silver, Gold, Premium) and operational quotas |
| 49 | `subscription_plan_features`| Module 12 | Global Platform | Dynamic feature entitlements linking modules and capabilities to plans |
| 50 | `tenant_subscriptions`| Module 12 | Global Platform | Active tenant subscription contracts, billing cycles, and renewal status |
| 51 | `subscription_invoices`| Module 12 | Global Platform | Platform billing invoices issued by SaaS platform owner to tenant companies |
| 52 | `subscription_payments`| Module 12 | Global Platform | Subscription payment receipts collected from tenants with audit states |
| 53 | `subscription_lifecycle_logs`| Module 12 | Global Platform | Immutable state audit trail tracking all subscription lifecycle changes |
| 54 | `platform_subscription_configs`| Module 12 | Global Platform | Global policies: grace periods, read-only retention days, and alerts |
| 55 | `platform_announcements`| Module 12 | Global Platform | Super Admin system notices broadcast to tenant company administrators |
| 56 | `platform_audit_logs`| Module 12 | Global Platform | Dedicated audit log tracking Super Admin operations across the platform |
| 57 | `support_access_grants`| Module 12 | Global / Security | Audited, time-limited emergency diagnostic access to tenant workspaces |

---
