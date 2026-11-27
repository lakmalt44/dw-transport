# Gully Bowser & Wastewater Management System — Commercial Multi-Tenant SaaS Platform Master Database Design Review (Phase 2)
## Enterprise Multi-Company Architecture, Tenant Isolation, Subscription Plans, Granular RBAC, Comprehensive Payroll, Employee Loans & Advances, Statutory EPF/ETF Compliance, VAT Accounting, Business Document Engine, Employee Lifecycle & Account Security & 97-Table Relational Schema

---

## 1. Executive Summary & SaaS Business Model Architecture

### 1.1 Commercial Multi-Company SaaS Transformation
The **Gully Bowser & Wastewater Management System** is architected not merely as a single-company utility, but as a **commercial, cloud-based, multi-company Software-as-a-Service (SaaS) platform** engineered specifically for the gully-bowser (cesspool emptying, wastewater extraction, and industrial sludge transport) logistics industry in Sri Lanka.

- **DW Transport as Pilot Tenant**: **DW Transport** is established as the founding/first subscribing tenant (**Tenant 1**) of the platform.
- **Independent Subscribing Companies**: External commercial operators and regional competitors (e.g. *ABC Gully Bowser Service*, *XYZ Environmental Services*, and future regional licensees) register, subscribe, pay monthly platform fees, and operate their businesses in **100% complete logical data isolation**.
- **Unified Codebase & Central Infrastructure**: The platform utilizes a single, centrally maintained software repository (npm workspaces monorepo) and a shared **Supabase PostgreSQL** cloud database engine. No separate codebases or fragmented database instances are created per company.
- **Strict Multi-Tenant Isolation**: One tenant can **NEVER** view, search, edit, delete, export, or access another tenant's private business data, customer lists, fleet telemetry, pricing tariffs, bank accounts, employee salaries, loans, EPF/ETF returns, VAT records, or financial summaries.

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
        TB6["Staff Payroll, Employee Loans & Salary Advances"]
        TB7["Statutory EPF (8%/12%) & ETF (3%) Remittances"]
        TB8["Value Added Tax (Output VAT minus Eligible Input VAT)"]
        TB9["Sole Proprietorship Tax Computations (IRA No. 24 of 2017)"]
    end

    SaaSPlatformFinances -.->|"STRICT BOUNDARY: Platform fees NEVER enter tenant P&L"| TenantBusinessFinances
    TenantBusinessFinances -.->|"STRICT BOUNDARY: Customer cash NEVER enters SaaS MRR"| SaaSPlatformFinances
```

1. **Platform Revenue**: Monthly and annual subscription payments made by tenant companies (e.g. LKR 5,000, LKR 8,500, LKR 10,500) are recorded in the global SaaS billing ledger (`subscription_invoices`, `subscription_payments`). They constitute **SaaS platform revenue** and **never appear as gully-bowser income in any tenant's P&L**.
2. **Tenant Business Revenue**: Gully bowser customer billings, callout fees, and payments received from residential or industrial clients are strictly tenant-owned (`invoices`, `payments`). They **never appear in SaaS platform income or another tenant's accounts**.

---

### 1.3 Architectural Classification of the 97 Database Tables

The master schema comprises **97 tables** categorized into 8 architectural tiers:

```mermaid
graph TD
    subgraph T1["Tier 1: Global Platform & SaaS Governance (12 Tables)"]
        G1["tenants\nsubscription_plans\nsubscription_plan_features\ntenant_subscriptions\nsubscription_invoices\nsubscription_payments\nsubscription_lifecycle_logs\nplatform_subscription_configs\nplatform_announcements\nplatform_audit_logs\nsupport_access_grants\npermission_definitions"]
    end

    subgraph T2["Tier 2: Tenant-User Membership & Granular RBAC (5 Tables)"]
        M1["tenant_memberships\ntenant_roles\nrole_permissions\nuser_permission_overrides\nuser_activity_logs"]
    end

    subgraph T3["Tier 3: Core Operational, Fleet & Commercial Finance (43 Tables)"]
        C1["business_profile, profiles, customers, vehicles, disposal_sites, stock_tanks, stock_adjustments, waste_movements, disposal_site_credits, service_zones, pricing_rules, transport_charge_rules, bookings, jobs, job_stages, invoices, invoice_items, other_business_incomes, payments, payment_allocations, cash_handovers, fuel_logs, expense_categories, expenses, company_expenses, expense_documents, business_loans, loan_repayments, proprietor_drawings, proprietor_other_incomes, tax_year_configs, capital_assets, capital_allowance_schedules, tax_adjustments, annual_tax_computations, tax_computation_line_items, accountant_reviews, compensation_rules, crew_settlements, staff_leave_requests, broadcast_messages, message_read_receipts, audit_logs"]
    end

    subgraph T4["Tier 4: Custom Financial Report Generator (2 Tables)"]
        R1["custom_financial_reports\ncustom_report_items"]
    end

    subgraph T5["Tier 5: Enterprise Employee Registry, Payroll & Employee Finance (11 Tables)"]
        E1["employees\nemployee_salary_profiles\nsalary_periods\npayroll_runs\npayroll_items\npayroll_deductions\nemployee_loans\nemployee_loan_schedules\nemployee_loan_repayments\nsalary_advances\nsalary_advance_repayments"]
    end

    subgraph T6["Tier 6: Statutory EPF, ETF & VAT Tax Compliance (13 Tables)"]
        S1["statutory_contribution_rules\nemployee_epf_profiles\nemployee_etf_profiles\nepf_contribution_records\netf_contribution_records\nstatutory_payment_records\ntenant_tax_registrations\nvat_rate_rules\nvat_tax_categories\ninvoice_tax_lines\npurchase_tax_lines\nvat_periods\nvat_return_summaries\nvat_adjustments"]
    end

    subgraph T7["Tier 7: Business Document, Letter & Quotation Management (8 Tables)"]
        D1["tenant_letterheads\ndocument_templates\ndocuments\ndocument_versions\ndocument_sections\ndocument_tables\ndocument_attachments\ndocument_approval_history"]
    end

    subgraph T8["Tier 8: Employee Lifecycle, Offboarding & Account Security (3 Tables)"]
        O1["employee_employment_periods\nemployee_offboarding_checklists\nemployee_account_security_events"]
    end

    T1 --> T2
    T2 --> T3
    T3 --> T4
    T3 --> T5
    T5 --> T6
    T3 --> T7
    T5 --> T8
```

1. **Global Platform & SaaS Governance (12 Tables)**: Managed exclusively by the Super Admin platform operator. Governs company registrations, subscription tiers, platform invoices, lifecycle transitions, announcements, support grants, and the global catalog of permission definitions.
2. **Tenant-User Membership & Granular RBAC (5 Tables)**: Maps authenticated users to tenant organizations and enforces 15 granular action permissions across 35 business modules with user-specific overrides.
3. **Core Operational, Fleet & Commercial Finance (43 Tables)**: The complete suite of core operational, fleet, logistics, pricing, customer, invoicing, fleet expense, sole proprietorship tax, and crew turn payroll tables. Every table carries a mandatory `tenant_id UUID NOT NULL REFERENCES tenants(id)`.
4. **Custom Financial Report Generator (2 Tables)**: Tenant-owned tables supporting non-contiguous manual transaction selection across dates and storing immutable report snapshots with exact terminology.
5. **Enterprise Employee Registry, Payroll & Employee Finance (11 Tables)**: Manages all employee types (drivers, helpers, office staff, supervisors, accountants, branch managers), multi-frequency payroll (daily, weekly, monthly, per-turn, commission), employee loans, and salary advances.
6. **Statutory EPF, ETF & VAT Tax Compliance (13 Tables)**: Manages effective-dated statutory rules for EPF (8%/12%), ETF (3% employer-only), monthly statutory registers, and comprehensive VAT accounting (18% standard, exclusive/inclusive, input tax recovery, and 15M/60M threshold monitoring).
7. **Business Document, Letter & Quotation Management (8 Tables)**: Word-like document editor, tenant company letterheads, 8 built-in document types, multi-page A4 layout with Sinhala/English Unicode support, dynamic embedded tables, formal approval workflow, immutable PDF snapshots, quotation pricing math, and 1-click duplicate-safe conversion to invoice.
8. **Employee Lifecycle, Offboarding & Account Security (3 Tables)**: Multi-period employment histories for re-employment, formal offboarding confirmation with strict Three-Account balance separation, asset return tracking, immediate account blocking, and session revocation audit logging.

---

## 2. Tenant Isolation, Database Security & Supabase RLS Architecture

### 2.1 Tenant Identity & Trusted Session Context
1. **Logical Multi-Tenancy**: All subscribing companies share a single, unified **Supabase PostgreSQL 15+** database. Physical database fragmentation is avoided in favor of strict, engine-level logical data partitioning via `tenant_id`.
2. **Trusted Server-Side Context**: The tenant context is extracted exclusively from trusted, cryptographically signed Supabase Auth JWT claims:
   ```sql
   CREATE OR REPLACE FUNCTION auth.current_tenant_id()
   RETURNS UUID AS $$
     SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'tenant_id', '')::UUID;
   $$ LANGUAGE SQL STABLE SECURITY DEFINER;
   ```
3. **Client Parameter Rejection**: Under no circumstances does the backend rely on client-supplied URL parameters or request body IDs to determine tenancy.

### 2.2 Strict Database-Level RLS Enforcement Matrix
- Every single tenant-owned table enables PostgreSQL Row-Level Security: `ALTER TABLE table_name ENABLE ROW LEVEL SECURITY;`.
- All `SELECT`, `INSERT`, `UPDATE`, and `DELETE` queries are evaluated against:
  ```sql
  WHERE tenant_id = auth.current_tenant_id()
  ```
- Cross-tenant data leakage is structurally impossible at the SQL query execution level.

### 2.3 Prevention of Insecure Direct Object References (IDOR) & Data Leakage
- If an authorized user from *Company A* attempts to query or mutate a record belonging to *Company B* (e.g. `GET /api/employees/EMP-8889`), PostgreSQL evaluates `tenant_id = auth.current_tenant_id()` and returns an empty dataset or `404 Not Found`.
- Direct database connection strings, Supabase Storage buckets, and Realtime WebSocket channels are strictly partitioned by `tenant_id`.

### 2.4 Tenant Data Ownership, Backup, Restore & Retention Policy
- **Absolute Tenant Ownership**: Each subscribing company owns its operational, employee, payroll, and tax records.
- **Export Guarantee**: Tenants have the right to export their complete historical data in JSON, CSV, and PDF formats at any time.
- **Data Preservation Guarantee**: When a tenant's subscription expires, data is **never deleted**. The account transitions to `READ_ONLY` mode and records are preserved for a **minimum of 365 days**.

---

## 3. Super Admin Platform Dashboard Architecture

### 3.1 23 Super Admin Platform Dashboard Capabilities
Super Admin manages the platform via a dedicated administrative portal (`apps/platform-admin`):
1. **Global Tenant Directory**: View all registered companies, trading names, and business registration numbers.
2. **Company Registration**: Onboard new companies manually or via assisted registration.
3. **Registration Approval**: Review and verify business registration documents (BRN, TIN).
4. **Company Profile Telemetry**: Inspect depot addresses, fleet sizes, and active user counts.
5. **Subscription Tier Catalog**: View active, archived, and draft subscription plans.
6. **Plan Assignment**: Upgrade, downgrade, or migrate a tenant's subscription tier.
7. **Lifecycle State Management**: Monitor subscription start dates, renewal dates, and expiry deadlines.
8. **Billing Status Telemetry**: View paid, unpaid, overdue, and grace-period accounts.
9. **Pending Payment Verification**: Audit bank deposit slips uploaded by tenants for manual subscription renewal.
10. **Lifecycle Filtering**: Segment companies by active, trial, grace period, read-only, suspended, and cancelled states.
11. **State Overrides**: Manually extend grace periods or suspend accounts according to approved platform policy.
12. **Platform Revenue Analytics**: Track gross subscription revenue in LKR across all tiers.
13. **Monthly Recurring Revenue (MRR)**: Monitor MRR expansion, contraction, and churn.
14. **Registration Analytics**: Track weekly and monthly onboarding conversion rates.
15. **Renewal Analytics**: Forecast upcoming renewals and track on-time payment ratios.
16. **Delinquency Management**: View overdue subscription invoices and trigger automated reminder notices.
17. **Dynamic Price Configuration**: Update starting prices for Silver, Gold, and Premium plans without code deployments.
18. **Quota Management**: Adjust vehicle limits, active user quotas, and cloud storage allocations per tier.
19. **Trial Period Controls**: Configure default free evaluation durations (e.g. 14 days).
20. **Platform Announcements**: Broadcast system-wide maintenance notices and updates to tenant admins.
21. **Support Ticket Oversight**: Review platform-level infrastructure and billing support tickets.
22. **Platform Audit Trail**: Inspect tamper-proof logs of all Super Admin administrative actions.
23. **Global Compliance Configuration**: Maintain platform-wide default tax and statutory contribution templates.

### 3.2 Audited Emergency Support Access Protocol (`support_access_grants`)
- **Zero Casual Data Access**: Super Admin is strictly blocked from browsing tenant customer records, job billings, staff payroll, or bank accounts.
- **Audited Emergency Protocol**: If a tenant requests urgent diagnostic support:
  1. Super Admin submits a formal request specifying a ticket reference and detailed technical reason.
  2. The system generates a record in Table 2.57 `support_access_grants`.
  3. The grant is time-limited to a **strict maximum of 2 hours** and can be revoked instantly by the Tenant Admin.
  4. Every query executed during the support session is logged in Table 2.56 `platform_audit_logs`.

---

## 4. Company Registration & Onboarding Lifecycle

### 4.1 14-Step Onboarding Workflow
1. **Visit SaaS Portal**: Prospective operator visits the registration landing page.
2. **Company Registration**: Submits legal company name, trading name, and business registration number.
3. **Business Details**: Enters depot address, hotline, billing email, and operational district.
4. **Plan Selection**: Selects Silver, Gold, or Premium subscription tier.
5. **Initial Tenant Admin Account**: Creates the first Company Admin credentials (email, mobile, password).
6. **Contact Verification**: Completes mobile SMS OTP and email verification.
7. **Payment / Trial Activation**: Submits bank transfer slip or activates an authorized 14-day free trial.
8. **Workspace Provisioning**: System provisions isolated tenant schema, default roles, and configuration templates.
9. **Branch Configuration**: Sets up Head Office depot and any regional dispatch yards.
10. **Vehicle Fleet Registry**: Registers gully bowsers, license plates, and non-hardcoded tank capacities.
11. **Staff & Crew Onboarding**: Adds drivers, helpers, office staff, and supervisors.
12. **Service Zones & Tariffs**: Configures local operational zones, base rates, and excess suction hose fees.
13. **Disposal Sites & Stock Tanks**: Configures municipal plants, garden sites, and yard stock tanks.
14. **Live Dispatch Ready**: Operator begins processing live customer bookings.

### 4.2 Comprehensive Company Profile Schema
- `business_name`, `trading_name`, `entity_type` (sole proprietorship, partnership, private limited).
- `business_registration_number`, `tin_number`.
- `primary_phone`, `primary_email`, `registered_depot_address`, `logo_url`.
- `preferred_language` (`si` for Sinhala, `en` for English).
- `currency` (`LKR`), `timezone` (`Asia/Colombo`).
- `vat_registration_status`, `epf_employer_number`, `etf_identification_number`.

### 4.3 Support for Diverse Company Sizes & Branch Architecture
- **Single-Bowser Micro-Operators**: 1 vehicle, 2 crew members, 1 yard tank, flat per-turn payroll.
- **Mid-Sized Fleets**: 3–5 bowsers, multiple drivers/helpers, office coordinator, municipal prepaid accounts.
- **Multi-Branch Regional Enterprises**: 10+ bowsers across multiple provincial depots, dedicated accounting staff, comprehensive EPF/ETF statutory compliance, and full VAT accounting.

---

## 5. Subscription Plans, Pricing & Commercial Models

### 5.1 Three Starting Plans: Feature Matrix
| Capability | Silver Tier (LKR 5,000 / mo) | Gold Tier (LKR 8,500 / mo) | Premium Tier (LKR 10,500 / mo) |
|---|---|---|---|
| **Target Operator** | Small / Single-Bowser Businesses | Growing Regional Fleets | Multi-Branch Enterprise Fleets |
| **Fleet Vehicle Quota** | Up to 2 Bowsers | Up to 5 Bowsers | Up to 20 Bowsers |
| **Active User Quota** | Up to 5 Users | Up to 15 Users | Up to 50 Users |
| **Branch Depots** | 1 Branch | Up to 3 Branches | Up to 10 Branches |
| **Cloud Document Storage**| 5 GB | 20 GB | 100 GB |
| **Dispatch & Bookings** | Basic Dispatch & Invoicing | Advanced Schedule & Live Map | Multi-Branch Real-Time Dispatch |
| **Stock Tank Management** | Basic Yard Tank Tracking | Multi-Tank & Dip-Tape Audits | Advanced Tank Movements & Decanting |
| **Fuel & Expense Auditing**| Basic Fuel Log | 4-Angle Photo Verification | Automated Fuel Pilferage Analysis |
| **Staff Payroll** | Basic Monthly / Turn Payroll | Turn Payroll (Activities A & B) | Enterprise Multi-Frequency Payroll |
| **Employee Loans & Advances**| Manual Tracking | Full Loans & Advance Ledger | Automated Payroll Deductions |
| **Statutory EPF & ETF** | Configurable Default | Automated EPF & ETF Registers | Full Statutory Filing Data & Warnings |
| **VAT Accounting** | Not Registered / Basic | VAT Threshold Monitoring | Full Tax Invoices, Input VAT & Returns |
| **Custom Financial Report**| Standard Operational P&L | Advanced Filtering | Manual Transaction Picker & Frozen JSON |
| **Support SLA** | Community / Standard Web | Priority Email & Mobile | Dedicated SLA & Telephone Support |

### 5.2 Dynamic Super Admin Pricing & Quota Management (Non-Hardcoded)
- **Zero Hardcoded Prices**: Starting prices (LKR 5,000, LKR 8,500, LKR 10,500) are stored in Table 2.48 `subscription_plans`.
- **Dynamic Feature Entitlements**: Table 2.49 `subscription_plan_features` allows Super Admin to toggle module access per plan without modifying application code.

### 5.3 Commercial Models: Monthly SaaS, Annual SaaS & One-Time Licenses
1. **Monthly Hosted SaaS**: Recurring monthly subscription fee covering hosting, updates, and maintenance.
2. **Annual Hosted SaaS**: Advance 12-month contract offering a configurable discount (e.g. 2 months free).
3. **One-Time Software License**: Separately configurable perpetual license fee (`one_time_license_price_lkr`) with decoupled terms for cloud infrastructure and maintenance.

### 5.4 The 10-Stage Subscription Lifecycle State Machine
```
onboarding ➔ trial ➔ active ➔ renewal_due ➔ grace_period ➔ read_only ➔ suspended ➔ cancelled ➔ expired ➔ terminated
```

### 5.5 Approved Grace Period + Read-Only Policy Technical Execution
1. **Payment Due**: 7 days before subscription end date, renewal reminders are sent to the Tenant Admin.
2. **Grace Period Activation**: If payment is not verified on the renewal date, the subscription transitions to `grace_period` (default: 7 days, configurable up to 14 days). The system remains fully operational.
3. **Transition to READ_ONLY**: When the grace period expires without verified renewal:
   - System updates `tenants.status = 'read_only'` and logs the transition in Table 2.53 `subscription_lifecycle_logs`.
   - All `INSERT`, `UPDATE`, and `DELETE` operations on tenant business tables are rejected by RLS.
   - Authorized users can continue to log in, search, view historical records, and export reports.
   - Driver Mobile App is blocked from submitting new trips, fuel logs, or cash collections.
   - Queued offline sync requests are rejected with a clear subscription renewal notice.
4. **Renewal & Full Restoration**: Upon Super Admin verification of the renewal payment receipt, the subscription immediately restores to `active`, unblocking all write operations without data loss.

---

## 6. Custom Final Financial Report Generator & Full Itemized PDF

### 6.1 Multi-Date Non-Contiguous Transaction Selection Workflow
- **Manual Transaction Picker**: Administrators can manually pick individual transactions across non-contiguous dates (e.g. Day 1: pick 2 of 5 jobs; Day 2: pick 4 of 5 jobs; Day 3: pick all 10 jobs = exactly 16 jobs).
- **Independent Category Selection**: Independent multi-select filters for Bowser Jobs, Other Business Income, Fleet/Overhead Expenses, Staff Salaries, EPF/ETF Remittances, and VAT Adjustments.
- **Selection State Persistence**: Selection counts and running LKR subtotals persist across pagination and category tabs during report composition.

### 6.2 Full Itemized Report Structure
A summary-only report is strictly rejected. The final export itemizes every single included transaction:
1. **Job Details**: Date, Job #, Customer Name, Contact, Service Location, Bowser Registration, Driver/Helper Crew, Completed Turns, Sludge Volume (L), Base Charge, Surcharges, Discounts, Final Job Amount, Payment Method, Collected Cash, and Balance Due.
2. **Income Details**: Date, Reference #, Category, Payer, Narration, Related Job #, Payment Method, and Amount.
3. **Expense Details**: Date, Reference #, Category, Narration, Payee/Supplier, Vehicle, Payment Method, and Amount.
4. **Salary Details**: Employee Name, Role, Settlement #, Pay Period, Calculation Method, Base Salary, Completed Turns, Allowances, Deductions, and Net Paid.
5. **EPF Details**: Pay Period, Total Eligible Earnings, Employee Deduction (8%), Employer Contribution (12%), and Total EPF Remitted.
6. **ETF Details**: Pay Period, Total Eligible Earnings, Employer Contribution (3%), and Remittance Reference.
7. **VAT Details**: Tax Period, Total Taxable Supplies, Output VAT Collected, Eligible Input VAT Claimed, and Net VAT Payable/Refund.

### 6.3 Final Report Terminology Strict Enforcement (ZERO "Selected")
> [!IMPORTANT]
> **Strict Prohibition of the Word "Selected"**:
> The word "Selected" is strictly prohibited in final PDF, Excel, and saved report outputs. It is permitted only inside the internal Admin report composition interface.
> 
> The final PDF must strictly use these exact professional labels:
> - **Total Income**
> - **Total Expenses**
> - **Total Salaries**
> - **Employer EPF Contributions**
> - **Employer ETF Contributions**
> - **VAT Payable / Credit Position**
> - **Net Profit / Net Balance**
> - **Job Details**, **Income Details**, **Expense Details**, **Salary Details**, **EPF Details**, **ETF Details**, **VAT Details**

### 6.4 Comprehensive Anti-Double-Counting Calculation Rules
1. Only explicitly checked transaction IDs contribute to the report totals.
2. Customer invoices and their payment receipts are never counted simultaneously.
3. Earned revenue is strictly separated from collected cash.
4. Historical debt collections from previous jobs are recorded as debt recovery, never as new operating revenue.
5. Reversed, cancelled, or voided transactions are excluded by default.
6. Internal stock transfers (Bowser ➔ Yard Tank) never generate business revenue or expense.
7. Staff salaries are displayed in a dedicated section and subtracted exactly once.
8. **Employee EPF Deduction (8%) is NOT an additional employer expense**—it is a deduction from gross salary.
9. **Employer EPF (12%) and Employer ETF (3%) are employer costs** and are reported separately.
10. **VAT collected from customers is NOT ordinary turnover**—it represents a statutory tax liability.
11. **Eligible Input VAT is recovered against Output VAT** and is not treated as a standard operating expense.
12. Accounting profit is clearly distinguished from available cash flow.

### 6.5 Multi-Platform Export & Sharing Engine
- **Admin Web**: In-browser printable layout with repeated table headers, page numbers, and direct PDF/CSV/Excel download.
- **Admin Mobile**: Mobile preview, native OS share sheet, and direct **WhatsApp PDF sharing**.

### 6.6 Saved Report Snapshots & Immutable JSON State
- When an administrator saves a report, a master record is created in Table 2.22 `custom_financial_reports` and item links are recorded in Table 2.23 `custom_report_items`.
- An exact, unalterable snapshot of all computed line items and totals is frozen into `custom_financial_reports.frozen_report_data (JSONB)`.
- **Historical Immutability**: If underlying jobs, fuel costs, or customer details are modified later, the historical report remains **100% frozen and unaltered** for tax and accounting audits.

---

---

## 7. Complete 97-Table Relational Database Schema Specification

The master database schema is organized into 20 cohesive operational, logistics, financial, payroll, compliance, document management, and employee lifecycle modules:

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

### Module 13: Tenant User Management, Granular RBAC & Access Overrides

#### 2.58 Table: `permission_definitions` (Global Platform Permission Catalog)
- **Purpose**: System-wide master catalog defining all 35 securable business modules and 15 granular action primitives across the platform.
- **Ownership Scope**: **Global Platform Reference Table**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Permission definition UUID |
| `module_key` | `VARCHAR(50)` | NOT NULL | None | Module identifier (e.g. `jobs`, `company_expenses`, `vat`) |
| `module_name` | `VARCHAR(100)` | NOT NULL | None | User-friendly module title |
| `action_key` | `VARCHAR(30)` | NOT NULL | None | Action primitive (`view`, `create`, `edit`, `delete`, `approve`, `reverse`, `export`, etc.) |
| `action_name` | `VARCHAR(50)` | NOT NULL | None | Action display label |
| `description` | `TEXT` | NOT NULL | None | Granular security explanation |
| `is_high_risk` | `BOOLEAN` | NOT NULL | `FALSE` | High-risk action flag (e.g. payment reversal, permission grant) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (module_key, action_key)`

---

#### 2.59 Table: `tenant_roles` (Tenant Configurable Roles & Templates)
- **Purpose**: Role repository per tenant, supporting safe system defaults (`tenant_owner`, `admin`, `office_manager`, `accountant`, `supervisor`, `driver`, `helper`) and unlimited custom tenant roles.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Role UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `role_code` | `VARCHAR(50)` | NOT NULL | None | Unique role slug (e.g. `office_assistant`, `custom_dispatcher`) |
| `role_name` | `VARCHAR(100)` | NOT NULL | None | Human readable role title |
| `role_type` | `VARCHAR(30)` | NOT NULL, CHECK (`role_type IN ('system_default', 'custom')`) | `'custom'` | Template origin |
| `description` | `TEXT` | NULL | None | Role responsibilities narration |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active flag |
| `created_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Admin who created role |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Update timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, role_code)`

---

#### 2.60 Table: `role_permissions` (Granular Role-to-Action Mapping)
- **Purpose**: Relational bridge mapping tenant roles to specific module and action permissions.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Mapping UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `role_id` | `UUID` | NOT NULL, FK -> `tenant_roles(id)` ON DELETE CASCADE | None | Linked role |
| `module_key` | `VARCHAR(50)` | NOT NULL | None | Target business module |
| `action_key` | `VARCHAR(30)` | NOT NULL | None | Granted action primitive |
| `is_allowed` | `BOOLEAN` | NOT NULL | `TRUE` | Permission grant state |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record timestamp |

- **Integrity Constraint**: `UNIQUE (role_id, module_key, action_key)`

---

#### 2.61 Table: `user_permission_overrides` (User-Specific Granular Exceptions)
- **Purpose**: User-specific permission adjustments enabling tenant administrators to grant or deny individual action permissions without creating redundant custom roles.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Override UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `user_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | None | Target user receiving override |
| `module_key` | `VARCHAR(50)` | NOT NULL | None | Target business module |
| `action_key` | `VARCHAR(30)` | NOT NULL | None | Specific action primitive |
| `override_type` | `VARCHAR(10)` | NOT NULL, CHECK (`override_type IN ('grant', 'deny')`) | `'grant'` | Explicit grant or deny |
| `reason` | `TEXT` | NOT NULL | None | Mandatory business justification |
| `granted_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Authorizing administrator |
| `granted_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `expires_at` | `TIMESTAMPTZ` | NULL | None | Optional temporary override expiry |

- **Integrity Constraint**: `UNIQUE (user_id, module_key, action_key)`

---

#### 2.62 Table: `user_activity_logs` (User Activity, Login & Permission Audit)
- **Purpose**: Immutable audit log recording all user login sessions, password recovery events, role assignments, and permission changes.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Activity log UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `user_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Acting user UUID |
| `activity_type` | `VARCHAR(50)` | NOT NULL, CHECK (`activity_type IN ('login', 'logout', 'password_reset_initiated', 'role_assigned', 'permission_overridden', 'high_risk_action', 'export_executed', 'failed_unauthorized_attempt')`) | None | Type of security event |
| `target_entity_type`| `VARCHAR(50)` | NULL | None | Affected entity type (e.g. `user`, `role`) |
| `target_entity_id` | `UUID` | NULL | None | Affected entity UUID |
| `details_json` | `JSONB` | NULL | None | Supplementary event payload |
| `ip_address` | `VARCHAR(45)` | NULL | None | Client IP address |
| `user_agent` | `TEXT` | NULL | None | Client browser / device agent |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Immutable timestamp |

- **Security Constraint**: **Append-Only**. `UPDATE` and `DELETE` are strictly disabled.

---

### Module 14: Employee Registry & Employment Profiles

#### 2.63 Table: `employees` (Master Employee Record)
- **Purpose**: Decoupled HR employment entity supporting every employee type (drivers, helpers, office staff, supervisors, accountants). Employees exist as permanent human beings in the business ledger independently of mobile/web login credentials (`user_id`). Disabling, blocking, or deleting an authentication user account NEVER deletes or invalidates this master record or historical financial transactions.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Employee record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `employee_number` | `VARCHAR(50)` | NOT NULL | None | Unique employee identifier (`EMP-001`) |
| `user_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Optional linked login account (decoupled) |
| `full_name` | `VARCHAR(150)` | NOT NULL | None | Full legal employee name |
| `calling_name` | `VARCHAR(100)` | NOT NULL | None | Common workplace name |
| `employee_type` | `VARCHAR(30)` | NOT NULL, CHECK (`employee_type IN ('driver', 'helper', 'office_assistant', 'office_staff', 'supervisor', 'accountant', 'branch_manager', 'other')`) | `'driver'` | Employment classification |
| `nic_number` | `VARCHAR(20)` | NOT NULL | None | Sri Lankan National Identity Card number |
| `contact_phone` | `VARCHAR(20)` | NOT NULL | None | Personal contact phone |
| `emergency_contact_phone`| `VARCHAR(20)` | NULL | None | Next of kin phone |
| `residential_address`| `TEXT` | NULL | None | Physical home address |
| `branch_id` | `UUID` | NULL | None | Assigned company branch depot |
| `assigned_vehicle_id`| `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Default bowser vehicle (if driver) |
| `employment_status` | `VARCHAR(30)` | NOT NULL, CHECK (`employment_status IN ('active', 'resigned', 'absent_without_notice', 'terminated', 'suspended', 'on_leave', 'inactive')`) | `'active'` | Employment lifecycle status |
| `account_status` | `VARCHAR(20)` | NOT NULL, CHECK (`account_status IN ('no_account', 'active', 'suspended', 'blocked', 'deleted')`) | `'no_account'` | Current login authentication state |
| `employment_start_date`| `DATE` | NOT NULL | `CURRENT_DATE` | Date joined company (current tenure) |
| `last_working_date` | `DATE` | NULL | None | Final physical working date |
| `employment_end_date` | `DATE` | NULL | None | Official contract termination date |
| `reason_for_leaving`| `TEXT` | NULL | None | Documented reason for departure / termination |
| `notice_received` | `BOOLEAN` | NOT NULL | `FALSE` | Indicates whether formal notice was submitted |
| `notice_date` | `DATE` | NULL | None | Date resignation notice was tendered |
| `effective_termination_date`| `DATE`| NULL | None | Legal date of termination / resignation |
| `admin_notes` | `TEXT` | NULL | None | Confidential HR and administrative remarks |
| `supporting_document_url`| `TEXT`| NULL | None | Storage bucket link to resignation letter or inquiry |
| `blocked_at` | `TIMESTAMPTZ` | NULL | None | Timestamp of login account block |
| `blocked_by` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Admin user executing emergency account block |
| `block_reason` | `TEXT` | NULL | None | Mandatory audit rationale for blocking access |
| `created_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Creator user ID |
| `updated_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Last editing user ID |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Update timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, employee_number)`

---

#### 2.64 Table: `employee_salary_profiles` (Salary Frequency & Calculation Engine)
- **Purpose**: Defines independent salary payment frequency (daily, weekly, monthly, custom) and salary calculation method (daily rate, weekly, monthly fixed, per-turn, commission, base+commission).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Salary profile UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Target employee |
| `salary_payment_frequency`| `VARCHAR(20)` | NOT NULL, CHECK (`salary_payment_frequency IN ('daily', 'weekly', 'monthly', 'custom')`) | `'monthly'` | Payment cadence |
| `salary_calculation_method`| `VARCHAR(30)` | NOT NULL, CHECK (`salary_calculation_method IN ('daily_rate', 'weekly_rate', 'monthly_fixed', 'per_turn', 'per_job', 'commission_only', 'base_plus_commission', 'base_plus_allowances', 'vehicle_capacity_based', 'custom_combination')`) | `'monthly_fixed'` | Remuneration algorithm |
| `base_rate_lkr` | `NUMERIC(10, 2)` | NOT NULL | `0.00` | Fixed base salary in LKR |
| `daily_rate_lkr` | `NUMERIC(8, 2)` | NOT NULL | `0.00` | Rate per working day |
| `commission_rate_pct`| `NUMERIC(5, 2)` | NOT NULL | `0.00` | Percentage commission |
| `customer_turn_rate_lkr`| `NUMERIC(8, 2)`| NOT NULL | `1000.00` | Activity A: Customer turn rate (LKR 1,000) |
| `stock_transfer_turn_rate_lkr`| `NUMERIC(8, 2)`| NOT NULL | `500.00` | Activity B: Stock transfer turn rate (LKR 500) |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash', 'bank_transfer', 'cheque')`) | `'cash'` | Disbursal channel |
| `bank_name` | `VARCHAR(100)` | NULL | None | Disbursal bank |
| `bank_branch` | `VARCHAR(100)` | NULL | None | Bank branch |
| `bank_account_number`| `VARCHAR(50)` | NULL | None | Bank account number |
| `bank_account_holder_name`| `VARCHAR(150)`| NULL | None | Account name |
| `effective_from_date`| `DATE` | NOT NULL | `CURRENT_DATE` | Profile effective start |
| `effective_to_date` | `DATE` | NULL | None | Profile expiry date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, employee_id, effective_from_date)`

---

### Module 15: Enterprise Multi-Frequency Payroll Engine

#### 2.65 Table: `salary_periods` (Payroll Schedule & Cut-Off Ledger)
- **Purpose**: Defines payroll periods for daily, weekly (with week-ending day), monthly, and custom schedules with distinct cut-off and payment due dates.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Period UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `period_code` | `VARCHAR(50)` | NOT NULL | None | Period code (e.g. `M-2026-05`, `W-2026-WK21`) |
| `frequency` | `VARCHAR(20)` | NOT NULL, CHECK (`frequency IN ('daily', 'weekly', 'monthly', 'custom')`) | `'monthly'` | Frequency type |
| `start_date` | `DATE` | NOT NULL | None | Cycle start date |
| `end_date` | `DATE` | NOT NULL | None | Cycle end date |
| `cut_off_date` | `DATE` | NOT NULL | None | Transaction inclusion cut-off |
| `payment_due_date` | `DATE` | NOT NULL | None | Payout disbursement date |
| `week_ending_day` | `VARCHAR(10)` | NULL, CHECK (`week_ending_day IN ('Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday')`) | None | Week-ending day for weekly payroll |
| `is_closed` | `BOOLEAN` | NOT NULL | `FALSE` | Closed / locked flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, period_code)`

---

#### 2.66 Table: `payroll_runs` (Batch Payroll Run Headers)
- **Purpose**: Header record for a finalized batch payroll execution computing total gross earnings, allowances, statutory deductions, net payable, and total employer cost.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Payroll run UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `run_number` | `VARCHAR(50)` | NOT NULL | None | Reference code (`PR-2026-05-001`) |
| `salary_period_id` | `UUID` | NOT NULL, FK -> `salary_periods(id)` ON DELETE RESTRICT | None | Linked salary period |
| `run_type` | `VARCHAR(20)` | NOT NULL, CHECK (`run_type IN ('daily', 'weekly', 'monthly', 'ad_hoc')`) | `'monthly'` | Run schedule |
| `total_gross_salary_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Sum of gross salaries |
| `total_allowances_lkr` | `NUMERIC(12, 2)`| NOT NULL | `0.00` | Sum of approved allowances |
| `total_overtime_lkr` | `NUMERIC(12, 2)`| NOT NULL | `0.00` | Sum of overtime pay |
| `total_employee_epf_deductions_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Sum of employee 8% EPF deductions |
| `total_employer_epf_contributions_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Sum of employer 12% EPF cost |
| `total_employer_etf_contributions_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Sum of employer 3% ETF cost |
| `total_loan_deductions_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Sum of employee loan deductions |
| `total_advance_deductions_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Sum of salary advance recoveries |
| `total_other_deductions_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Sum of other authorized deductions |
| `total_net_salary_payable_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Final net payout to employees |
| `total_employer_payroll_cost_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Gross + Employer EPF (12%) + ETF (3%) |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('draft', 'under_review', 'approved', 'paid', 'cancelled')`) | `'draft'` | Lifecycle state |
| `approved_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Authorizing admin |
| `approved_at` | `TIMESTAMPTZ` | NULL | None | Approval timestamp |
| `paid_at` | `TIMESTAMPTZ` | NULL | None | Disbursal timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, run_number)`

---

#### 2.67 Table: `payroll_items` (Individual Employee Payslip Journal)
- **Purpose**: Individual employee payroll line items detailing turn activity earnings, commissions, overtime, statutory deductions, net payable, and frozen salary profiles.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Item UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `payroll_run_id` | `UUID` | NOT NULL, FK -> `payroll_runs(id)` ON DELETE CASCADE | None | Parent payroll run |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Paid employee |
| `salary_profile_snapshot_json`| `JSONB` | NOT NULL | None | Frozen rate snapshot |
| `activity_a_turns_count`| `INTEGER` | NOT NULL | `0` | Activity A customer turns |
| `activity_b_turns_count`| `INTEGER` | NOT NULL | `0` | Activity B stock transfer turns |
| `days_worked` | `NUMERIC(4, 1)` | NOT NULL | `0.0` | Working days logged |
| `base_salary_earned_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Base salary earned |
| `turns_earnings_lkr` | `NUMERIC(10, 2)`| NOT NULL | `0.00` | Total turn allowances |
| `commissions_earned_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Total commission earned |
| `allowances_earned_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Food/travel allowances |
| `overtime_earnings_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Overtime pay |
| `gross_salary_lkr` | `NUMERIC(12, 2)`| NOT NULL | None | Total gross earnings |
| `epf_eligible_earnings_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Base for EPF (excludes OT/bonus) |
| `employee_epf_deduction_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Employee 8% EPF deduction |
| `employer_epf_contribution_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Employer 12% EPF cost |
| `etf_eligible_earnings_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Base for ETF |
| `employer_etf_contribution_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Employer 3% ETF cost |
| `loan_installment_deduction_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Deductions for employee loans |
| `salary_advance_recovery_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Deductions for salary advances |
| `other_deductions_lkr` | `NUMERIC(10, 2)`| NOT NULL | `0.00` | Other authorized deductions |
| `net_salary_payable_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Net cash payable to employee |
| `employer_total_cost_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Gross + Employer EPF + ETF |
| `payment_status` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_status IN ('unpaid', 'paid', 'hold')`) | `'unpaid'` | Disbursal status |
| `payslip_pdf_url` | `TEXT` | NULL | None | Stored PDF payslip URL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (payroll_run_id, employee_id)`

---

#### 2.68 Table: `payroll_deductions` (Itemized Deduction Records)
- **Purpose**: Itemized deduction breakdown linked to each payroll item, updating loan and advance balances exactly once.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Deduction record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `payroll_item_id` | `UUID` | NOT NULL, FK -> `payroll_items(id)` ON DELETE CASCADE | None | Linked payroll item |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Deducted employee |
| `deduction_type` | `VARCHAR(30)` | NOT NULL, CHECK (`deduction_type IN ('employee_epf', 'loan_installment', 'salary_advance_recovery', 'union_due', 'damage_penalty', 'statutory_tax', 'other_authorized')`) | None | Deduction category |
| `reference_entity_type`| `VARCHAR(50)` | NULL | None | Linked table (`employee_loans`, `salary_advances`) |
| `reference_entity_id` | `UUID` | NULL | None | Target loan or advance UUID |
| `amount_lkr` | `NUMERIC(10, 2)` | NOT NULL, CHECK (`amount_lkr > 0`) | None | Deducted amount in LKR |
| `narration` | `TEXT` | NOT NULL | None | Explanation |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 16: Employee Loans & Salary Advances

#### 2.69 Table: `employee_loans` (Staff Commercial Borrowing Ledger)
- **Purpose**: Governs company loans issued to any employee (driver, helper, office staff), supporting optional interest, repayment frequency, and balance tracking.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Loan UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `loan_number` | `VARCHAR(50)` | NOT NULL | None | Formatted loan code (`EMP-LN-2026-001`) |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Borrowing employee |
| `principal_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`principal_amount_lkr > 0`) | None | Original borrowed sum |
| `annual_interest_rate_pct`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`annual_interest_rate_pct >= 0`) | `0.00` | Optional interest rate (%) |
| `repayment_method` | `VARCHAR(30)` | NOT NULL, CHECK (`repayment_method IN ('salary_deduction', 'cash_direct', 'bank_deposit', 'custom_schedule')`) | `'salary_deduction'` | Method of recovery |
| `repayment_frequency` | `VARCHAR(20)` | NOT NULL, CHECK (`repayment_frequency IN ('monthly', 'weekly', 'daily', 'custom')`) | `'monthly'` | Repayment frequency |
| `total_installments_count`| `INTEGER` | NOT NULL, CHECK (`total_installments_count > 0`) | None | Number of scheduled payments |
| `installment_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`installment_amount_lkr > 0`) | None | Scheduled amount per cycle |
| `start_date` | `DATE` | NOT NULL | None | First repayment due date |
| `expected_completion_date`| `DATE` | NOT NULL | None | Final scheduled installment date |
| `disbursement_date` | `DATE` | NULL | None | Cash/transfer payout date |
| `disbursement_method` | `VARCHAR(20)` | NOT NULL, CHECK (`disbursement_method IN ('cash', 'bank_transfer', 'cheque')`) | `'cash'` | Disbursal channel |
| `disbursement_reference`| `VARCHAR(100)` | NULL | None | Bank / cheque transaction reference |
| `purpose` | `TEXT` | NOT NULL | None | Loan justification |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('applied', 'approved', 'active', 'fully_repaid', 'written_off', 'cancelled')`) | `'applied'` | Loan lifecycle status |
| `approved_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Authorizing admin |
| `total_principal_repaid_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Cumulative principal repaid |
| `total_interest_paid_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Cumulative interest paid |
| `current_outstanding_balance_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Remaining principal debt |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, loan_number)`

---

#### 2.70 Table: `employee_loan_schedules` (Installment Amortization Matrix)
- **Purpose**: Granular schedule detailing due dates, principal, and interest per scheduled installment.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Schedule item UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `loan_id` | `UUID` | NOT NULL, FK -> `employee_loans(id)` ON DELETE CASCADE | None | Linked employee loan |
| `installment_number` | `INTEGER` | NOT NULL | None | Sequential installment number |
| `due_date` | `DATE` | NOT NULL | None | Scheduled payment date |
| `principal_due_lkr` | `NUMERIC(10, 2)` | NOT NULL | None | Principal installment |
| `interest_due_lkr` | `NUMERIC(10, 2)` | NOT NULL | `0.00` | Interest portion |
| `total_installment_due_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | Total installment payable |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('pending', 'partially_paid', 'paid', 'deferred')`) | `'pending'` | Settlement status |
| `paid_date` | `DATE` | NULL | None | Actual settlement date |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (loan_id, installment_number)`

---

#### 2.71 Table: `employee_loan_repayments` (Loan Repayment Transactions)
- **Purpose**: Records every repayment made against an employee loan, distinguishing principal from interest and linking to payroll deductions.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Repayment UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `loan_id` | `UUID` | NOT NULL, FK -> `employee_loans(id)` ON DELETE RESTRICT | None | Linked loan facility |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Repaying employee |
| `payroll_deduction_id`| `UUID` | NULL, FK -> `payroll_deductions(id)` ON DELETE SET NULL | None | Linked payroll deduction |
| `repayment_source` | `VARCHAR(20)` | NOT NULL, CHECK (`repayment_source IN ('payroll_deduction', 'cash_payment', 'bank_transfer', 'early_settlement')`) | `'payroll_deduction'` | Settlement source |
| `repayment_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date repaid |
| `principal_repaid_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`principal_repaid_lkr >= 0`) | None | Principal reduction |
| `interest_paid_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`interest_paid_lkr >= 0`) | `0.00` | Interest collected |
| `total_amount_paid_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`total_amount_paid_lkr > 0`) | None | Total cash received |
| `receipt_reference` | `VARCHAR(100)` | NULL | None | Receipt reference |
| `notes` | `TEXT` | NULL | None | Notes |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.72 Table: `salary_advances` (Short-Term Salary Advance Ledger)
- **Purpose**: Manages short-term wage advances completely separately from employee loans, supporting single or multi-period recovery without duplicate deductions.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Advance UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `advance_number` | `VARCHAR(50)` | NOT NULL | None | Advance code (`ADV-2026-001`) |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Recipient employee |
| `advance_amount_lkr` | `NUMERIC(10, 2)` | NOT NULL, CHECK (`advance_amount_lkr > 0`) | None | Total advance cash paid |
| `request_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Application date |
| `reason` | `TEXT` | NOT NULL | None | Reason for salary advance |
| `recovery_mode` | `VARCHAR(30)` | NOT NULL, CHECK (`recovery_mode IN ('single_next_salary', 'multi_period_fixed', 'manual_cash_repayment')`) | `'single_next_salary'` | Deduction schedule |
| `number_of_recovery_periods`| `INTEGER` | NOT NULL, CHECK (`number_of_recovery_periods > 0`) | `1` | Recovery cycle count |
| `period_recovery_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | Amount deducted per salary |
| `disbursement_date` | `DATE` | NULL | None | Cash disbursal date |
| `disbursement_method` | `VARCHAR(20)` | NOT NULL, CHECK (`disbursement_method IN ('cash', 'bank_transfer')`) | `'cash'` | Disbursal channel |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('pending', 'approved', 'disbursed', 'fully_recovered', 'cancelled')`) | `'pending'` | Lifecycle state |
| `approved_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Authorizing admin |
| `total_recovered_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Sum recovered to date |
| `current_outstanding_balance_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | Remaining advance balance |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, advance_number)`

---

#### 2.73 Table: `salary_advance_repayments` (Advance Recovery Records)
- **Purpose**: Records each recovery deduction or manual settlement against a salary advance, updating outstanding advance balances exactly once.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Recovery record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `advance_id` | `UUID` | NOT NULL, FK -> `salary_advances(id)` ON DELETE RESTRICT | None | Linked salary advance |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Target employee |
| `payroll_deduction_id`| `UUID` | NULL, FK -> `payroll_deductions(id)` ON DELETE SET NULL | None | Linked payroll deduction |
| `repayment_type` | `VARCHAR(20)` | NOT NULL, CHECK (`repayment_type IN ('salary_deduction', 'direct_cash', 'direct_bank')`) | `'salary_deduction'` | Recovery source |
| `recovery_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date recovered |
| `amount_recovered_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`amount_recovered_lkr > 0`) | None | Recovered amount |
| `notes` | `TEXT` | NULL | None | Notes |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 17: Statutory EPF & ETF Compliance Engine

#### 2.74 Table: `statutory_contribution_rules` (Effective-Dated EPF & ETF Rules)
- **Purpose**: Versioned compliance rule engine defining statutory rates for EPF (8% employee, 12% employer) and ETF (3% employer-only) with included and excluded earnings components.
- **Ownership Scope**: **Tenant-Owned / Seeded from Platform Defaults**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Rule UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `rule_type` | `VARCHAR(20)` | NOT NULL, CHECK (`rule_type IN ('epf', 'etf')`) | `'epf'` | Statutory fund |
| `employee_rate_pct` | `NUMERIC(5, 2)` | NOT NULL | `8.00` | Employee rate (**EPF: 8.00%; ETF: 0.00%**) |
| `employer_rate_pct` | `NUMERIC(5, 2)` | NOT NULL | `12.00` | Employer rate (**EPF: 12.00%; ETF: 3.00%**) |
| `included_earnings_components_json`| `JSONB` | NOT NULL | None | Included components (basic, COL, allowances, food) |
| `excluded_earnings_components_json`| `JSONB` | NOT NULL | None | Excluded components (overtime, travel reimbursements) |
| `remittance_due_day_of_next_month`| `INTEGER` | NOT NULL | `30` | Due day (last working day of following month) |
| `statutory_reference` | `VARCHAR(150)` | NOT NULL | None | Legal Act / Gazette citation |
| `effective_from_date` | `DATE` | NOT NULL | None | Effective start date |
| `effective_to_date` | `DATE` | NULL | None | Effective end date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, rule_type, effective_from_date)`

---

#### 2.75 Table: `employee_epf_profiles` (Employee EPF Enrollment)
- **Purpose**: Stores employee-specific EPF membership status, membership number, and approved statutory contribution rates.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Profile UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Linked employee |
| `is_epf_applicable` | `BOOLEAN` | NOT NULL | `TRUE` | EPF coverage flag |
| `epf_membership_number`| `VARCHAR(50)` | NULL | None | Official employee EPF membership number |
| `enrolled_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Enrollment date |
| `custom_employee_rate_pct`| `NUMERIC(5, 2)`| NULL | None | Voluntary higher rate |
| `custom_employer_rate_pct`| `NUMERIC(5, 2)`| NULL | None | Voluntary higher employer rate |
| `is_exempt` | `BOOLEAN` | NOT NULL | `FALSE` | Statutory exemption flag |
| `exemption_reason` | `TEXT` | NULL | None | Legal basis if exempt |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, employee_id)`

---

#### 2.76 Table: `employee_etf_profiles` (Employee ETF Enrollment)
- **Purpose**: Stores employee ETF coverage and employer 3% contribution settings.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Profile UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Linked employee |
| `is_etf_applicable` | `BOOLEAN` | NOT NULL | `TRUE` | ETF coverage flag |
| `enrolled_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Enrollment date |
| `custom_employer_rate_pct`| `NUMERIC(5, 2)`| NULL | None | Custom employer rate (Default 3%) |
| `is_exempt` | `BOOLEAN` | NOT NULL | `FALSE` | Exemption flag |
| `exemption_reason` | `TEXT` | NULL | None | Legal basis if exempt |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, employee_id)`

---

#### 2.77 Table: `epf_contribution_records` (Monthly EPF Contribution Register)
- **Purpose**: Monthly statutory EPF ledger calculating 8% employee deduction and 12% employer contribution with manual adjustment audit and compliance warnings.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `payroll_run_id` | `UUID` | NOT NULL, FK -> `payroll_runs(id)` ON DELETE CASCADE | None | Source payroll run |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Linked employee |
| `contribution_month` | `DATE` | NOT NULL | None | Contribution month (e.g. `2026-05-01`) |
| `epf_eligible_earnings_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Total statutory eligible wages |
| `employee_contribution_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | 8% deducted from employee salary |
| `employer_contribution_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | 12% paid by employer |
| `total_epf_contribution_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | 20% total remitted to Central Bank |
| `is_manual_override` | `BOOLEAN` | NOT NULL | `FALSE` | Manual adjustment flag |
| `manual_override_reason`| `TEXT` | NULL | None | Explanation for manual adjustment |
| `compliance_warning` | `TEXT` | NULL | None | Warning if manual amount deviates from 8%/12% |
| `remittance_status` | `VARCHAR(20)` | NOT NULL, CHECK (`remittance_status IN ('calculated', 'approved', 'remitted')`) | `'calculated'` | Status of contribution |
| `statutory_payment_id`| `UUID` | NULL | None | Linked payment reference |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (payroll_run_id, employee_id)`

---

#### 2.78 Table: `etf_contribution_records` (Monthly ETF Contribution Register)
- **Purpose**: Monthly statutory ETF ledger computing 3% employer contribution. Enforces the strict rule that ETF is NEVER deducted from employee salary.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `payroll_run_id` | `UUID` | NOT NULL, FK -> `payroll_runs(id)` ON DELETE CASCADE | None | Source payroll run |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Linked employee |
| `contribution_month` | `DATE` | NOT NULL | None | Contribution month |
| `etf_eligible_earnings_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Eligible wage base |
| `employer_contribution_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | 3% paid by employer |
| `employee_contribution_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | **STRICT INVARIANT: MUST BE 0.00! ETF IS NEVER DEDUCTED FROM SALARY!** |
| `is_manual_override` | `BOOLEAN` | NOT NULL | `FALSE` | Manual adjustment flag |
| `manual_override_reason`| `TEXT` | NULL | None | Explanation for manual adjustment |
| `compliance_warning` | `TEXT` | NULL | None | Warning if manual amount deviates from 3% |
| `remittance_status` | `VARCHAR(20)` | NOT NULL, CHECK (`remittance_status IN ('calculated', 'approved', 'remitted')`) | `'calculated'` | Remittance status |
| `statutory_payment_id`| `UUID` | NULL | None | Linked payment reference |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Invariant Validation**: `CHECK (employee_contribution_lkr = 0.00)`
- **Integrity Constraint**: `UNIQUE (payroll_run_id, employee_id)`

---

#### 2.79 Table: `statutory_payment_records` (EPF & ETF Remittance Ledger)
- **Purpose**: Bank remittance ledger recording monthly statutory payments made to the Central Bank EPF Department and ETF Board with attached proof slips.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Remittance record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `payment_reference_code`| `VARCHAR(50)` | NOT NULL | None | Payment reference (`EPF-PAY-2026-05`) |
| `contribution_type` | `VARCHAR(20)` | NOT NULL, CHECK (`contribution_type IN ('epf', 'etf', 'combined')`) | `'epf'` | Fund type |
| `contribution_period_month`| `DATE` | NOT NULL | None | Period covered |
| `total_amount_remitted_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`total_amount_remitted_lkr > 0`) | None | Total cash paid |
| `remittance_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date paid to bank |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('direct_bank_transfer', 'cheque', 'epf_online_portal')`) | `'direct_bank_transfer'` | Payment method |
| `bank_transaction_reference`| `VARCHAR(100)`| NOT NULL | None | Bank reference number |
| `official_receipt_url`| `TEXT` | NULL | None | Scanned bank receipt slip |
| `verified_by_accountant_id`| `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Auditing accountant |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, payment_reference_code)`

---

### Module 18: Value Added Tax (VAT) Accounting & Threshold Engine

#### 2.80 Table: `tenant_tax_registrations` (Tenant VAT Registration Status)
- **Purpose**: Tracks tenant-specific VAT registration status, TIN, VAT numbers, and effective dates. Enforces that DW Transport is initialized as **NOT REGISTERED** while allowing other companies to configure their status.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Registration UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `tax_type` | `VARCHAR(20)` | NOT NULL, CHECK (`tax_type IN ('vat', 'sscl', 'svat')`) | `'vat'` | Tax regime |
| `registration_status` | `VARCHAR(30)` | NOT NULL, CHECK (`registration_status IN ('not_registered', 'pending_registration', 'registered', 'suspended', 'cancelled', 'deregistered')`) | `'not_registered'` | **Initial Status for DW Transport: NOT REGISTERED** |
| `tax_registration_number`| `VARCHAR(50)`| NULL | None | Official VAT Registration Number |
| `tin_number` | `VARCHAR(30)` | NOT NULL | None | Taxpayer Identification Number |
| `effective_from_date` | `DATE` | NULL | None | Date registration takes effect |
| `effective_to_date` | `DATE` | NULL | None | Expiry / deregistration date |
| `accounting_basis` | `VARCHAR(20)` | NOT NULL, CHECK (`accounting_basis IN ('invoice_basis', 'cash_basis')`) | `'invoice_basis'` | Tax accounting method |
| `filing_frequency` | `VARCHAR(20)` | NOT NULL, CHECK (`filing_frequency IN ('quarterly', 'monthly')`) | `'quarterly'` | Return submission frequency |
| `is_voluntary_registration`| `BOOLEAN` | NOT NULL | `FALSE` | Voluntary registration flag |
| `registration_certificate_url`| `TEXT` | NULL | None | Scanned VAT certificate |
| `accountant_approved` | `BOOLEAN` | NOT NULL | `FALSE` | Certified by tax accountant |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, tax_type)`

---

#### 2.81 Table: `vat_rate_rules` (Effective-Dated VAT Rates)
- **Purpose**: Versioned tax rate engine managing effective-dated VAT rates (18% standard, zero-rated, exempt, outside scope) without hardcoding percentages in code.
- **Ownership Scope**: **Tenant-Owned / Seeded from Platform Defaults**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Rate rule UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `rate_code` | `VARCHAR(30)` | NOT NULL | None | Code (`VAT_18`, `VAT_ZERO`, `VAT_EXEMPT`) |
| `rate_name` | `VARCHAR(100)` | NOT NULL | None | Display title |
| `rate_percentage` | `NUMERIC(5, 2)` | NOT NULL | `18.00` | Standard default rate: **18.00%** |
| `tax_treatment` | `VARCHAR(30)` | NOT NULL, CHECK (`tax_treatment IN ('standard_rated', 'zero_rated', 'exempt', 'outside_scope')`) | `'standard_rated'` | Statutory classification |
| `statutory_gazette_reference`| `VARCHAR(150)`| NULL | None | Gazette extraordinary citation |
| `effective_from_date` | `DATE` | NOT NULL | None | Effective start date |
| `effective_to_date` | `DATE` | NULL | None | Expiry date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, rate_code, effective_from_date)`

---

#### 2.82 Table: `vat_tax_categories` (Service & Expense Tax Classification)
- **Purpose**: Maps gully bowser service tariffs and expense categories to specific VAT treatments.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Category UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `category_code` | `VARCHAR(50)` | NOT NULL | None | Category code |
| `category_name` | `VARCHAR(100)` | NOT NULL | None | Display name |
| `scope` | `VARCHAR(20)` | NOT NULL, CHECK (`scope IN ('output_supply', 'input_purchase')`) | `'output_supply'` | Output vs Input classification |
| `default_rate_rule_id`| `UUID` | NOT NULL, FK -> `vat_rate_rules(id)` ON DELETE RESTRICT | None | Linked tax rate |
| `description` | `TEXT` | NULL | None | Narration |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, category_code)`

---

#### 2.83 Table: `invoice_tax_lines` (Output VAT Invoicing Ledger)
- **Purpose**: Stores calculated Output VAT per invoice item, supporting both VAT-exclusive and VAT-inclusive calculations.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Tax line UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `invoice_id` | `UUID` | NOT NULL, FK -> `invoices(id)` ON DELETE CASCADE | None | Linked customer invoice |
| `invoice_item_id` | `UUID` | NULL, FK -> `invoice_items(id)` ON DELETE CASCADE | None | Optional itemized line |
| `rate_rule_id` | `UUID` | NOT NULL, FK -> `vat_rate_rules(id)` ON DELETE RESTRICT | None | Applied tax rate |
| `pricing_mode` | `VARCHAR(20)` | NOT NULL, CHECK (`pricing_mode IN ('vat_exclusive', 'vat_inclusive')`) | `'vat_exclusive'` | Calculation mode |
| `taxable_amount_lkr` | `NUMERIC(12, 2)` | NOT NULL | None | Net taxable amount before VAT |
| `vat_rate_pct` | `NUMERIC(5, 2)` | NOT NULL | None | Applied rate (e.g. 18.00%) |
| `vat_amount_lkr` | `NUMERIC(10, 2)` | NOT NULL | None | Output VAT charged |
| `total_amount_lkr` | `NUMERIC(12, 2)` | NOT NULL | None | Taxable amount + VAT |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.84 Table: `purchase_tax_lines` (Input VAT on Vendor Expenses)
- **Purpose**: Records input VAT on supplier purchase invoices and workshop repairs, classifying expenses into eligible, ineligible, or partially eligible for input tax recovery.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Purchase tax UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `expense_id` | `UUID` | NULL, FK -> `expenses(id)` ON DELETE SET NULL | None | Linked fleet expense |
| `company_expense_id` | `UUID` | NULL, FK -> `company_expenses(id)` ON DELETE SET NULL | None | Linked overhead expense |
| `vendor_name` | `VARCHAR(150)` | NOT NULL | None | Supplier / workshop name |
| `vendor_tin` | `VARCHAR(30)` | NULL | None | Supplier TIN |
| `vendor_vat_number` | `VARCHAR(50)` | NULL | None | Supplier VAT Registration Number |
| `vendor_tax_invoice_number`| `VARCHAR(50)`| NOT NULL | None | Supplier printed tax invoice # |
| `invoice_date` | `DATE` | NOT NULL | None | Date on supplier bill |
| `taxable_amount_lkr` | `NUMERIC(12, 2)` | NOT NULL | None | Net purchase cost |
| `vat_rate_pct` | `NUMERIC(5, 2)` | NOT NULL | `18.00` | VAT rate paid to supplier |
| `vat_amount_lkr` | `NUMERIC(10, 2)` | NOT NULL | None | Input VAT amount paid |
| `total_invoice_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Total cash paid to supplier |
| `input_tax_eligibility`| `VARCHAR(30)` | NOT NULL, CHECK (`input_tax_eligibility IN ('eligible_full', 'ineligible_blocked', 'partially_eligible', 'pending_accountant_review')`) | `'pending_accountant_review'` | Input tax recovery classification |
| `eligible_input_vat_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Amount claimable against Output VAT |
| `accountant_notes` | `TEXT` | NULL | None | Tax justification |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

#### 2.85 Table: `vat_periods` (VAT Periods & Threshold Monitoring)
- **Purpose**: Defines quarterly and monthly VAT assessment cycles and monitors the rolling 12-month turnover threshold (LKR 60M) and quarterly threshold (LKR 15M).
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | VAT period UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `period_code` | `VARCHAR(50)` | NOT NULL | None | Period code (`VAT-2026-Q1`) |
| `frequency` | `VARCHAR(20)` | NOT NULL, CHECK (`frequency IN ('quarterly', 'monthly')`) | `'quarterly'` | Cycle type |
| `start_date` | `DATE` | NOT NULL | None | Cycle start |
| `end_date` | `DATE` | NOT NULL | None | Cycle end |
| `filing_due_date` | `DATE` | NOT NULL | None | Statutory filing deadline |
| `payment_due_date` | `DATE` | NOT NULL | None | Tax remittance deadline |
| `total_taxable_supplies_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Total turnover in quarter |
| `rolling_12_month_supplies_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Cumulative 12-month turnover |
| `threshold_warning_triggered`| `BOOLEAN` | NOT NULL | `FALSE` | **Warning: Approaching LKR 15M / 60M Threshold** |
| `is_closed` | `BOOLEAN` | NOT NULL | `FALSE` | Closed flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, period_code)`

---

#### 2.86 Table: `vat_return_summaries` (Provisional VAT Return Worksheet)
- **Purpose**: Computes net VAT position (Output VAT minus eligible Input VAT) for accountant review prior to official IRD tax return submission.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Return summary UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `vat_period_id` | `UUID` | NOT NULL, FK -> `vat_periods(id)` ON DELETE RESTRICT | None | Linked VAT period |
| `return_reference` | `VARCHAR(50)` | NOT NULL | None | Reference code (`VAT-RET-2026-Q1-01`) |
| `total_output_vat_lkr` | `NUMERIC(14, 2)` | NOT NULL | None | Total VAT collected from customers |
| `total_eligible_input_vat_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | Total allowable input VAT credits |
| `net_vat_payable_lkr` | `NUMERIC(14, 2)` | NOT NULL | None | Balance due to Inland Revenue |
| `vat_refund_claimed_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Refund / credit carried forward |
| `provisional_calculation_disclaimer`| `TEXT` | NOT NULL | None | Formal disclaimer requiring CPA sign-off |
| `accountant_review_status`| `VARCHAR(30)` | NOT NULL, CHECK (`accountant_review_status IN ('draft', 'under_review', 'certified_ready_for_filing')`) | `'draft'` | Review lifecycle |
| `certified_by_accountant_id`| `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Certified accountant |
| `certified_at` | `TIMESTAMPTZ` | NULL | None | Certification timestamp |
| `payment_reference` | `VARCHAR(100)` | NULL | None | Bank tax payment reference |
| `paid_at` | `TIMESTAMPTZ` | NULL | None | Tax settlement timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, vat_period_id)`

---

### Module 19: Business Document, Letter & Quotation Management Engine

#### 2.87 Table: `tenant_letterheads` (Company Letterhead & A4 Layout Profiles)
- **Purpose**: Stores tenant company letterhead assets, header/footer configuration, vector/raster logos, contact details, business registration numbers, tax identifiers, bank account summaries, and exact A4 printable margin clearances (in millimeters) to ensure zero overlap between company header/footer and dynamic document body text. Supports versioning and active status toggling.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Letterhead profile UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `letterhead_name` | `VARCHAR(100)` | NOT NULL | None | Descriptive name (`Standard Corporate Letterhead`) |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active availability status |
| `is_default` | `BOOLEAN` | NOT NULL | `FALSE` | Default letterhead for new documents |
| `version` | `INTEGER` | NOT NULL | `1` | Incremental letterhead revision number |
| `logo_storage_path` | `TEXT` | NULL | None | Storage bucket path to company logo image |
| `company_name` | `VARCHAR(255)` | NOT NULL | None | Formal legal company name |
| `tagline` | `VARCHAR(255)` | NULL | None | Marketing slogan or service description |
| `address_line1` | `VARCHAR(255)` | NOT NULL | None | Physical operating / registered address |
| `address_line2` | `VARCHAR(255)` | NULL | None | Address line 2 |
| `city` | `VARCHAR(100)` | NOT NULL | None | City / Municipality |
| `contact_numbers` | `TEXT[]` | NOT NULL | `'{}'` | Array of telephone and hotline numbers |
| `email` | `VARCHAR(150)` | NULL | None | Official company communication email |
| `web_url` | `VARCHAR(255)` | NULL | None | Company corporate website |
| `business_registration_number`| `VARCHAR(100)`| NULL | None | BRN / Company Registration Number |
| `tax_identification_number`| `VARCHAR(50)` | NULL | None | Inland Revenue Tax Identification Number (TIN) |
| `vat_registration_number` | `VARCHAR(50)` | NULL | None | Value Added Tax registration number |
| `bank_details` | `TEXT` | NULL | None | Bank account, branch, and swift instructions |
| `footer_disclaimer` | `TEXT` | NULL | None | Standard corporate disclaimer or registration text |
| `header_height_mm` | `NUMERIC(6, 2)`| NOT NULL | `40.00` | Header clearance height in millimeters |
| `footer_height_mm` | `NUMERIC(6, 2)`| NOT NULL | `25.00` | Footer clearance height in millimeters |
| `margin_top_mm` | `NUMERIC(6, 2)`| NOT NULL | `45.00` | Dynamic top printable margin (header + safety) |
| `margin_bottom_mm` | `NUMERIC(6, 2)`| NOT NULL | `30.00` | Dynamic bottom printable margin (footer + safety) |
| `margin_left_mm` | `NUMERIC(6, 2)`| NOT NULL | `20.00` | Left printable margin |
| `margin_right_mm` | `NUMERIC(6, 2)`| NOT NULL | `20.00` | Right printable margin |
| `background_watermark_url`| `TEXT` | NULL | None | Optional light opacity watermark image |
| `created_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Creator user ID |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Last modification timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, letterhead_name, version)`

---

#### 2.88 Table: `document_templates` (Standardized Document & Quotation Templates)
- **Purpose**: Defines standardized, reusable document templates across the 8 built-in document types and tenant-defined custom formats. Supports default language selection (Sinhala, English, Bilingual), default letterhead linkage, pre-filled paragraphs, reusable tables, auto-numbering prefixes, and payment term definitions.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Template UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `template_name` | `VARCHAR(150)` | NOT NULL | None | Template title (`Commercial Gully Bowser Quotation`) |
| `document_type` | `VARCHAR(50)` | NOT NULL, CHECK (`document_type IN ('quotation', 'official_letter', 'service_proposal', 'payment_reminder', 'payment_confirmation', 'service_agreement', 'customer_statement', 'custom')`) | None | Target document classification |
| `description` | `TEXT` | NULL | None | Guidance notes on when to use this template |
| `default_language` | `VARCHAR(10)` | NOT NULL, CHECK (`default_language IN ('en', 'si', 'bilingual')`) | `'en'` | Default authoring language |
| `default_letterhead_id` | `UUID` | NULL, FK -> `tenant_letterheads(id)` ON DELETE SET NULL | None | Pre-linked corporate letterhead |
| `numbering_prefix` | `VARCHAR(20)` | NOT NULL | `'DOC'` | Auto-numbering prefix (`QUO`, `LTR`, `AGR`, `REM`) |
| `is_quotation_template` | `BOOLEAN` | NOT NULL | `FALSE` | Enables quotation calculation grid |
| `default_validity_days` | `INTEGER` | NOT NULL | `30` | Default expiration period in calendar days |
| `default_payment_terms_days`| `INTEGER` | NOT NULL | `14` | Default payment due window in days |
| `default_sections_json` | `JSONB` | NOT NULL | `'[]'::jsonb` | Ordered array of default section AST blocks |
| `default_table_structure_json`| `JSONB` | NULL | None | Reusable table schema definitions |
| `terms_and_conditions` | `TEXT` | NULL | None | Default legal terms and operational clauses |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Template availability toggle |
| `is_system_template` | `BOOLEAN` | NOT NULL | `FALSE` | Built-in platform template indicator |
| `created_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Creator user ID |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Last modification timestamp |

- **Integrity Constraint**: `UNIQUE (tenant_id, template_name)`

---

#### 2.89 Table: `documents` (Master Business Documents, Letters & Quotations)
- **Purpose**: Master table for all official letters, quotations, proposals, payment letters, service agreements, customer statements, and custom documents created within the system. Tracks document lifecycle (`draft`, `pending_approval`, `approved`, `sent`, `accepted`, `rejected`, `expired`, `cancelled`, `archived`), customer associations, quotation pricing totals, converted invoice linkage, and safe deletion states.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Master document UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `document_number` | `VARCHAR(50)` | NOT NULL | None | Unique sequential reference (`QUO-2026-0042`) |
| `document_type` | `VARCHAR(50)` | NOT NULL, CHECK (`document_type IN ('quotation', 'official_letter', 'service_proposal', 'payment_reminder', 'payment_confirmation', 'service_agreement', 'customer_statement', 'custom')`) | None | Document category |
| `template_id` | `UUID` | NULL, FK -> `document_templates(id)` ON DELETE SET NULL | None | Source template if generated from template |
| `letterhead_id` | `UUID` | NULL, FK -> `tenant_letterheads(id)` ON DELETE SET NULL | None | Selected letterhead (frozen upon approval) |
| `customer_id` | `UUID` | NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Linked customer CRM account |
| `title` | `VARCHAR(255)` | NOT NULL | None | Internal document title |
| `subject` | `VARCHAR(255)` | NULL | None | Formal letter subject line |
| `recipient_name` | `VARCHAR(150)` | NOT NULL | None | Recipient contact person / designation |
| `recipient_organization`| `VARCHAR(200)`| NULL | None | Recipient company or department |
| `recipient_address` | `TEXT` | NULL | None | Recipient postal delivery address |
| `recipient_contact_number`| `VARCHAR(50)` | NULL | None | Recipient phone / mobile number |
| `recipient_email` | `VARCHAR(150)` | NULL | None | Recipient email address |
| `primary_language` | `VARCHAR(10)` | NOT NULL, CHECK (`primary_language IN ('en', 'si', 'bilingual')`) | `'en'` | Primary document authoring language |
| `status` | `VARCHAR(30)` | NOT NULL, CHECK (`status IN ('draft', 'pending_approval', 'approved', 'sent', 'accepted', 'rejected', 'expired', 'cancelled', 'archived')`) | `'draft'` | Lifecycle state |
| `issue_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Official issue date |
| `expiry_date` | `DATE` | NULL | None | Expiration date for quotations / proposals |
| `current_version` | `INTEGER` | NOT NULL | `1` | Active working version number |
| `is_quotation` | `BOOLEAN` | NOT NULL | `FALSE` | Special quotation mode flag |
| `quotation_total_loads` | `INTEGER` | NULL | `0` | Sum of bowser loads quoted |
| `quotation_total_liters`| `NUMERIC(12, 2)`| NULL | `0.00` | Sum of estimated physical sludge liters |
| `quotation_subtotal_lkr`| `NUMERIC(14, 2)`| NULL | `0.00` | Gross subtotal before overall discount & taxes |
| `quotation_discount_lkr`| `NUMERIC(14, 2)`| NULL | `0.00` | Total discount amount |
| `quotation_tax_lkr` | `NUMERIC(14, 2)`| NULL | `0.00` | Total calculated VAT amount |
| `quotation_total_amount_lkr`| `NUMERIC(14, 2)`| NULL | `0.00` | Grand total payable in LKR |
| `is_converted_to_invoice`| `BOOLEAN` | NOT NULL | `FALSE` | Conversion flag preventing duplicates |
| `converted_invoice_id` | `UUID` | NULL, FK -> `invoices(id)` ON DELETE SET NULL | None | Resulting commercial invoice UUID |
| `converted_at` | `TIMESTAMPTZ` | NULL | None | Timestamp of conversion to invoice |
| `converted_by` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | User executing the invoice conversion |
| `sent_at` | `TIMESTAMPTZ` | NULL | None | Timestamp document sent to customer |
| `sent_via` | `VARCHAR(50)` | NULL, CHECK (`sent_via IS NULL OR sent_via IN ('whatsapp', 'email', 'print_handover', 'manual')`) | None | Customer delivery channel |
| `approved_by` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Authorizing administrator UUID |
| `approved_at` | `TIMESTAMPTZ` | NULL | None | Approval timestamp |
| `rejected_reason` | `TEXT` | NULL | None | Audit reason for rejection |
| `cancelled_reason` | `TEXT` | NULL | None | Audit reason for cancellation |
| `created_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Author user ID |
| `updated_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Last editing user ID |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Modification timestamp |
| `deleted_at` | `TIMESTAMPTZ` | NULL | None | Soft delete timestamp (safe deletion policy) |

- **Integrity Constraint**: `UNIQUE (tenant_id, document_number)`

---

#### 2.90 Table: `document_versions` (Immutable Version Snapshots & Audit Trails)
- **Purpose**: Stores historical versions of documents. When a document is approved, finalized, sent, or revised, an immutable snapshot of its complete JSON Abstract Syntax Tree (AST), compiled HTML, rendered PDF storage path, and cryptographic SHA-256 hash is permanently recorded.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Version record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `document_id` | `UUID` | NOT NULL, FK -> `documents(id)` ON DELETE CASCADE | None | Linked master document |
| `version_number` | `INTEGER` | NOT NULL | None | Version sequence number (1, 2, 3...) |
| `letterhead_snapshot_json`| `JSONB` | NOT NULL | None | Frozen letterhead metadata at compilation |
| `sections_snapshot_json` | `JSONB` | NOT NULL | None | Complete content sections AST |
| `tables_snapshot_json` | `JSONB` | NOT NULL | None | Complete table grids, cells, and values |
| `compiled_html` | `TEXT` | NOT NULL | None | Fully assembled standalone HTML document |
| `pdf_storage_path` | `TEXT` | NULL | None | Supabase Storage path to generated PDF |
| `sha256_hash` | `VARCHAR(64)` | NOT NULL | None | SHA-256 integrity checksum of compiled output |
| `change_summary` | `TEXT` | NULL | None | Notes summarizing changes in this version |
| `created_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | User compiling this version |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Compilation timestamp |

- **Integrity Constraint**: `UNIQUE (document_id, version_number)`

---

#### 2.91 Table: `document_sections` (Modular Content Sections, Paragraphs & Flow Blocks)
- **Purpose**: Represents the ordered blocks making up the document canvas in the Word-like editor. Sections can be paragraphs, headings, bullet lists, numbered lists, page breaks, horizontal dividers, image/signature boxes, or quotation financial line-item containers.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Section UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `document_id` | `UUID` | NOT NULL, FK -> `documents(id)` ON DELETE CASCADE | None | Linked master document |
| `section_order` | `INTEGER` | NOT NULL | None | Vertical ordering sequence index (1, 2, 3...) |
| `section_type` | `VARCHAR(50)` | NOT NULL, CHECK (`section_type IN ('heading_1', 'heading_2', 'heading_3', 'paragraph', 'bullet_list', 'numbered_list', 'table', 'quotation_items', 'signature_block', 'image', 'page_break', 'horizontal_rule')`) | None | Section element type |
| `language` | `VARCHAR(10)` | NOT NULL, CHECK (`language IN ('en', 'si', 'bilingual')`) | `'en'` | Section language code |
| `rich_content_json` | `JSONB` | NOT NULL | `'{}'::jsonb` | Rich-text formatting AST delta |
| `plain_text` | `TEXT` | NULL | None | Full-text searchable Unicode plain text |
| `alignment` | `VARCHAR(20)` | NOT NULL, CHECK (`alignment IN ('left', 'center', 'right', 'justify')`) | `'left'` | Paragraph alignment |
| `font_size_pt` | `NUMERIC(4, 1)`| NULL | `11.0` | Font point size |
| `is_bold` | `BOOLEAN` | NOT NULL | `FALSE` | Bold styling flag |
| `is_italic` | `BOOLEAN` | NOT NULL | `FALSE` | Italic styling flag |
| `is_underline` | `BOOLEAN` | NOT NULL | `FALSE` | Underline styling flag |
| `page_break_before` | `BOOLEAN` | NOT NULL | `FALSE` | Forces page break before this section |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Modification timestamp |

- **Integrity Constraint**: `UNIQUE (document_id, section_order)`

---

#### 2.92 Table: `document_tables` (Word-Like Dynamic Embedded Tables)
- **Purpose**: Defines structured data tables inserted anywhere inside the document body. Tracks headers, dynamic columns, row data, column widths (percentages), border styling, cell alignment, and summary rows.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Table structure UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `document_id` | `UUID` | NOT NULL, FK -> `documents(id)` ON DELETE CASCADE | None | Linked master document |
| `section_id` | `UUID` | NOT NULL, FK -> `document_sections(id)` ON DELETE CASCADE | None | Linked section container |
| `table_order` | `INTEGER` | NOT NULL | `1` | Sequence order within section |
| `table_title` | `VARCHAR(150)` | NULL | None | Optional table caption / header title |
| `column_definitions` | `JSONB` | NOT NULL | None | Array of columns with widths, titles, alignments |
| `rows_data` | `JSONB` | NOT NULL | None | Two-dimensional matrix of cell objects |
| `border_style` | `VARCHAR(30)` | NOT NULL, CHECK (`border_style IN ('none', 'single', 'double', 'striped', 'grid')`) | `'single'` | Table border styling rule |
| `has_header_row` | `BOOLEAN` | NOT NULL | `TRUE` | Formats first row as bold table header |
| `repeat_header_on_page_break`| `BOOLEAN` | NOT NULL | `TRUE` | Repeats header on subsequent pages in PDF |
| `has_summary_row` | `BOOLEAN` | NOT NULL | `FALSE` | Enables calculation summary bottom row |
| `summary_calculations`| `JSONB` | NULL | None | Formula / column sum configuration |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Modification timestamp |

---

#### 2.93 Table: `document_attachments` (Scanned Proofs, Signed Copies & Supporting Files)
- **Purpose**: Stores file attachments linked to business documents, such as customer-signed physically printed quotation acceptance slips, municipal disposal permits, site layout blueprints, and scanned bank deposit receipts.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Attachment UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `document_id` | `UUID` | NOT NULL, FK -> `documents(id)` ON DELETE CASCADE | None | Linked master document |
| `file_name` | `VARCHAR(255)` | NOT NULL | None | Original uploaded filename |
| `file_type` | `VARCHAR(100)` | NOT NULL | None | MIME type (`application/pdf`, `image/jpeg`) |
| `file_size_bytes` | `BIGINT` | NOT NULL | None | File size in bytes (max 10MB per file) |
| `storage_path` | `TEXT` | NOT NULL | None | Supabase Storage isolated tenant path |
| `description` | `TEXT` | NULL | None | Explanatory note for the attachment |
| `uploaded_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Uploader user ID |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Upload timestamp |

---

#### 2.94 Table: `document_approval_history` (Formal Multi-Tier Approval & Verification Ledger)
- **Purpose**: Immutable audit ledger tracking every status change, approval submission, executive approval, rejection with notes, customer acceptance timestamp, and cancellation event across the document lifecycle.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Approval audit entry UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `document_id` | `UUID` | NOT NULL, FK -> `documents(id)` ON DELETE CASCADE | None | Linked master document |
| `action` | `VARCHAR(50)` | NOT NULL, CHECK (`action IN ('draft_created', 'edited', 'submitted_for_approval', 'approved', 'rejected', 'sent_to_customer', 'customer_accepted', 'customer_rejected', 'converted_to_invoice', 'cancelled', 'archived')`) | None | Audit action code |
| `from_status` | `VARCHAR(30)` | NOT NULL | None | State machine initial status |
| `to_status` | `VARCHAR(30)` | NOT NULL | None | State machine resultant status |
| `performed_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Executing user profile UUID |
| `comments` | `TEXT` | NULL | None | Mandatory explanatory remarks for reject/cancel |
| `ip_address` | `INET` | NULL | None | Client IP address for security audit |
| `user_agent` | `TEXT` | NULL | None | Browser / mobile user agent string |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Audit event timestamp |

---

### Module 20: Employee Lifecycle, Offboarding & Account Security Engine

#### 2.95 Table: `employee_employment_periods` (Multi-Period Career & Re-Employment History)
- **Purpose**: Stores chronological career tenures for every employee. Enables staff who resign, take extended absence, or are terminated to be cleanly re-employed under fresh contracts, preserving distinct start dates, end dates, last working dates, leaving reasons, notice compliance, and past job titles without overwriting historical records.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Employment period UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Master employee record |
| `period_number` | `INTEGER` | NOT NULL | `1` | Sequential period index (1, 2, 3...) |
| `start_date` | `DATE` | NOT NULL | None | Official start date of this contract period |
| `end_date` | `DATE` | NULL | None | Formal contract conclusion date |
| `last_working_date` | `DATE` | NULL | None | Final physical working date of this period |
| `status` | `VARCHAR(30)` | NOT NULL, CHECK (`status IN ('active', 'resigned', 'absent_without_notice', 'terminated', 'suspended', 'on_leave', 'inactive')`) | `'active'` | Period employment status |
| `reason_for_leaving`| `TEXT` | NULL | None | Documented rationale for departure |
| `notice_received` | `BOOLEAN` | NOT NULL | `FALSE` | Indicates whether formal notice was tendered |
| `notice_date` | `DATE` | NULL | None | Date notice was tendered |
| `effective_termination_date`| `DATE`| NULL | None | Formal date of exit |
| `assigned_role` | `VARCHAR(50)` | NULL | None | Job designation during this period |
| `assigned_branch_id`| `UUID` | NULL | None | Assigned depot / operating branch |
| `assigned_vehicle_id`| `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Assigned vehicle during this period |
| `admin_notes` | `TEXT` | NULL | None | Confidential administrative remarks |
| `supporting_document_url`| `TEXT`| NULL | None | Attached resignation letter or inquiry document |
| `created_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Admin user recording this period |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Modification timestamp |

- **Integrity Constraint**: `UNIQUE (employee_id, period_number)`

---

#### 2.96 Table: `employee_offboarding_checklists` (Formal Offboarding Verification & Asset Reconciliation)
- **Purpose**: Formal audit record generated when an employee is offboarded. Consolidates final salary calculation with an independent review of the three separated financial accounts (Account A: Company Payable / Handover, Account B: Employee Loans, Account C: Salary Advances), asset returns, operational tasks, and manager sign-off.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Offboarding record UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Subject employee master record |
| `employment_period_id`| `UUID` | NOT NULL, FK -> `employee_employment_periods(id)` ON DELETE RESTRICT | None | Linked employment period |
| `initiated_by` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Admin initiating offboarding |
| `offboarding_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date offboarding was initiated |
| `last_working_date` | `DATE` | NOT NULL | None | Final confirmed working date |
| `departure_reason` | `VARCHAR(50)` | NOT NULL, CHECK (`departure_reason IN ('resigned', 'absent_without_notice', 'terminated', 'end_of_contract', 'retirement', 'other')`) | None | Official exit categorization |
| `departure_notes` | `TEXT` | NULL | None | Narrative explanation of circumstances |
| `notice_given` | `BOOLEAN` | NOT NULL | `FALSE` | Notice compliance flag |
| `notice_date` | `DATE` | NULL | None | Date notice was provided |
| `company_payable_balance_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Account A: Driver cash collections pending handover |
| `employee_loan_balance_lkr` | `NUMERIC(14, 2)`| NOT NULL | `0.00` | Account B: Outstanding commercial loan debt |
| `salary_advance_balance_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Account C: Outstanding salary wage advance |
| `final_salary_settlement_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Prorated net salary earned in final period |
| `financial_settlement_status`| `VARCHAR(30)` | NOT NULL, CHECK (`financial_settlement_status IN ('pending', 'settled', 'disputed', 'waived')`) | `'pending'` | Settlement status |
| `financial_settlement_notes`| `TEXT` | NULL | None | Remarks regarding repayment or recovery plans |
| `vehicle_return_status` | `VARCHAR(30)` | NOT NULL, CHECK (`vehicle_return_status IN ('pending', 'returned_complete', 'returned_damaged', 'lost_deducted', 'not_applicable')`) | `'not_applicable'` | Bowser vehicle return verification |
| `keys_return_status` | `VARCHAR(30)` | NOT NULL, CHECK (`keys_return_status IN ('pending', 'returned_complete', 'lost_deducted', 'not_applicable')`) | `'not_applicable'` | Vehicle / depot keys handover |
| `fuel_card_return_status` | `VARCHAR(30)` | NOT NULL, CHECK (`fuel_card_return_status IN ('pending', 'returned_complete', 'lost_deducted', 'not_applicable')`) | `'not_applicable'` | Commercial diesel fuel card return |
| `uniform_gear_return_status`| `VARCHAR(30)` | NOT NULL, CHECK (`uniform_gear_return_status IN ('pending', 'returned_complete', 'lost_deducted', 'not_applicable')`) | `'not_applicable'` | Boots, overalls, safety gear |
| `company_device_return_status`| `VARCHAR(30)`| NOT NULL, CHECK (`company_device_return_status IN ('pending', 'returned_complete', 'lost_deducted', 'not_applicable')`) | `'not_applicable'` | Company mobile handset return |
| `pending_jobs_count` | `INTEGER` | NOT NULL | `0` | Count of assigned uncompleted trips |
| `unapproved_expenses_count` | `INTEGER` | NOT NULL | `0` | Count of unreviewed on-road expense slips |
| `all_operational_tasks_cleared`| `BOOLEAN`| NOT NULL | `FALSE` | Operational task sign-off |
| `is_completed` | `BOOLEAN` | NOT NULL | `FALSE` | Overall offboarding completion flag |
| `completed_by` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Final authorizing manager / admin |
| `completed_at` | `TIMESTAMPTZ` | NULL | None | Completion timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Update timestamp |

---

#### 2.97 Table: `employee_account_security_events` (Account Blocking, Session Revocation & Security Audit Ledger)
- **Purpose**: Immutable security audit ledger capturing every administrative account block, suspension, reactivation, session revocation, token invalidation, and post-blocking unauthorized API/login attempt across Admin Web, Admin Mobile, and Driver Mobile.
- **Ownership Scope**: **Tenant-Owned**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Security event UUID |
| `tenant_id` | `UUID` | NOT NULL, FK -> `tenants(id)` ON DELETE RESTRICT | None | Owning tenant organization |
| `employee_id` | `UUID` | NOT NULL, FK -> `employees(id)` ON DELETE RESTRICT | None | Subject employee master record |
| `auth_user_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Associated login profile ID (if existed) |
| `event_type` | `VARCHAR(50)` | NOT NULL, CHECK (`event_type IN ('account_suspended', 'account_blocked', 'account_reactivated', 'session_revoked', 'tokens_invalidated', 'post_block_login_rejected', 'post_block_api_rejected', 'offline_sync_rejected', 'account_deleted')`) | None | Security event classification |
| `performed_by` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Admin user or system actor |
| `reason` | `TEXT` | NOT NULL | None | Documented rationale for action |
| `session_revoked_count`| `INTEGER` | NOT NULL | `0` | Number of active JWT/refresh tokens revoked |
| `ip_address` | `INET` | NULL | None | Request IP address |
| `user_agent` | `TEXT` | NULL | None | Browser / mobile user agent |
| `metadata` | `JSONB` | NULL | None | Security telemetry payload |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Security Constraint**: **Append-Only**. `UPDATE` and `DELETE` statements are permanently rejected by database triggers.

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
A fundamental financial and operational principle of the Gully Bowser & Wastewater Management System is the **absolute separation of physical sludge volume from business revenue**:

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

---

## 11. Granular Role-Based Access Control (RBAC), User Management & Financial Privacy Engine

### 11.1 Admin User Management & Account Creation (Admin Web & Admin Mobile)
The platform empowers authorized tenant administrators to manage their entire workforce across both the **Admin Web Application** and the **Admin Mobile Application** with identical operational parity:
1. **Separation of Employee vs. User Account**:
   - An **Employee Record** (Table 2.63 `employees`) represents an individual's HR employment relationship, NIC, phone, employee type, and compensation profile.
   - A **User Login Account** (Table 2.2 `profiles` and Supabase `auth.users`) represents authentication credentials.
   - An employee may exist in the system (e.g. manual yard laborer or office runner) **without requiring a mobile app login account**. Conversely, whenever an employee requires mobile or web access, their login account is linked to their employee record.
2. **Comprehensive Admin Management Actions**:
   - Create new employee records and assign employee types (Driver, Helper, Office Assistant, Office Staff, Supervisor, Accountant, Branch Manager, Other).
   - Provision login accounts, assign branches, link default bowser vehicles, and configure account status (`active`, `suspended`, `probation`, `terminated`).
   - Initiate secure password recovery workflows and inspect real-time user activity logs (Table 2.62 `user_activity_logs`).

---

### 11.2 Default Roles & Custom Tenant Roles
Every subscribing company is provisioned with a suite of safe default role templates, while retaining full authority to create custom roles:

```mermaid
graph TD
    subgraph SystemDefaultRoles["Standard Tenant Role Templates"]
        R1["Tenant Owner / Main Admin\n(Proprietor / Full Unrestricted Access)"]
        R2["Admin\n(Operations Director / General Management)"]
        R3["Branch Admin\n(Regional Depot Head)"]
        R4["Office Manager\n(Dispatch & Daily Operations)"]
        R5["Office Assistant\n(Job Booking & Data Entry)"]
        R6["Accountant\n(Tax, EPF/ETF, Financial Audit)"]
        R7["Supervisor\n(Yard & Stock Tank Maintenance)"]
        R8["Driver\n(Field Bowser Operator)"]
        R9["Helper\n(Crew Member / Suction Assistant)"]
    end
    
    subgraph CustomRoles["Tenant-Defined Custom Roles"]
        CR1["Custom Role Template\n(Tailored Module & Action Permissions)"]
    end

    SystemDefaultRoles --> CustomRoles
```

- **Role Inheritance & Duplication**: Tenant administrators can clone existing role templates and fine-tune individual permissions.
- **Authority Boundary Protection**: A standard administrator or custom role can **never grant permissions higher than the authority they possess**, preventing unauthorized privilege escalation.

---

### 11.3 15 Granular Action Primitives across 35 Business Modules
Permissions are enforced at the intersection of **35 business modules** and **15 independent action primitives**:

| Action Primitive | Functional Scope & Security Governance |
|---|---|
| `view` | Read-only visibility into permitted individual module records. |
| `create` | Authority to draft and submit new operational or financial entries. |
| `edit` | Authority to update existing draft or unverified business records. |
| `delete` | Safe hard deletion permitted **only if zero relational dependencies exist**. |
| `archive` | Authority to archive obsolete master records (`is_active = FALSE`). |
| `deactivate` | Authority to deactivate active employee, vehicle, or customer accounts. |
| `approve` | Authority to authorize sensitive entries (expenses, loans, payroll, leaves). |
| `reject` | Authority to formally reject submitted requests with mandatory reasons. |
| `reverse` | Authority to execute audited credit notes or financial reversals. |
| `cancel` | Authority to cancel scheduled bookings, jobs, or pending advances. |
| `export` | Authority to download CSV, Excel, or structured data extracts. |
| `print` | Authority to render physical print layouts and printable invoices. |
| `assign` | Authority to allocate vehicles, drivers, or jobs to operational crew. |
| `manage` | Broad operational oversight over a specific business module. |
| `configure` | Authority to alter module parameters, pricing tariffs, or tax rates. |

#### The 35 Independently Securable Business Modules
1. `dashboard` | 2. `customers` | 3. `bookings` | 4. `jobs` | 5. `drivers` | 6. `helpers` | 7. `employees` | 8. `vehicles` | 9. `gps_tracking` | 10. `fuel` | 11. `driver_expenses` | 12. `fleet_maintenance` | 13. `company_expenses` | 14. `other_business_income` | 15. `invoices` | 16. `payments` | 17. `cash_handovers` | 18. `payroll` | 19. `employee_loans` | 20. `salary_advances` | 21. `epf` | 22. `etf` | 23. `vat` | 24. `disposal_sites` | 25. `stock_tanks` | 26. `waste_movements` | 27. `prepaid_credits` | 28. `reports` | 29. `tax_management` | 30. `leave_requests` | 31. `announcements` | 32. `user_management` | 33. `role_permissions` | 34. `business_settings` | 35. `subscription_management`.

---

### 11.4 Driver & Helper Operational Restriction Boundaries (Absolute Financial Blindness)
Field crew members (Drivers and Helpers) operate in a strictly partitioned operational sandbox:
- **Authorized Operational Tasks**:
  - Inspect assigned trips, customer premises addresses, and Google Maps directions.
  - Update job milestones (`Dispatched` -> `Arrived` -> `Suction Completed` -> `Disposed`).
  - Submit measured physical sludge volume (litres) and suction photos.
  - Submit diesel pump meter photos, odometer readings, and cash refuel receipts.
  - Record **Blind Previous Pending Cash Collections** received today.
  - Log physical sludge decanting into company stock tanks or municipal disposal plants.
  - View **personal salary vouchers**, individual loan balances, and personal advance recovery status.
- **Strict Financial Blindness Boundaries**:
  - **Zero Access to Customer Debt**: Drivers cannot view total outstanding customer debt, previous invoice totals, or credit terms.
  - **Zero Access to Company Financials**: Drivers are blocked from company-wide income, expenses, profit and loss, bank accounts, or financial reports.
  - **Zero Access to Peer Remuneration**: Drivers cannot inspect other employees' wages, loan balances, or EPF/ETF contributions.

---

### 11.5 Office Staff Profiles & Configurable Separation of Duties
The platform supports flexible segregation of duties among office personnel:
- **Office User A (Dispatch Coordinator)**: Permitted to create bookings, schedule jobs, and register customers; **strictly denied access** to company financial statements, banking ledgers, and user administration.
- **Office User B (Accounts Clerk)**: Permitted to enter supplier bills, record payments, and upload invoices; **denied authority** to approve their own vouchers or view executive net profit dashboards.
- **Office User C (HR & Fleet Assistant)**: Permitted to update vehicle licenses, log crew attendance, and manage leave requests; **denied access** to corporate tax computations or executive payroll approvals.

---

### 11.6 Mandatory Company Financial Privacy Safeguards
> [!IMPORTANT]
> **Strict Financial Confidentiality Policy**:
> The complete financial position of the tenant company is restricted **exclusively to explicitly authorized Tenant Owner / Main Admin roles**.
> 
> The following metrics and registers are permanently hidden from standard users, office staff, drivers, and helpers:
> - Total company gross revenue and turnover.
> - Total company operating expenses and fleet maintenance totals.
> - Consolidated payroll liabilities and company-wide salaries.
> - Total employer EPF (12%) and ETF (3%) statutory liabilities.
> - Company net profit, operating margin, and comprehensive balance sheets.
> - Bank account balances, cash-on-hand summaries, and corporate receivables.
> 
> **Decoupled Permission Architecture**: Permission to *create an expense* does NOT grant permission to view *all company expenses*. Permission to *manage a job* does NOT grant permission to view *company net profit*.

---

### 11.7 Financial Approval Workflows
To maintain internal accounting controls, the platform enforces maker-checker approval workflows:
- **Expense Authorization**: Expenses entered by office staff or drivers remain in `status = 'pending_review'` until verified and approved by an authorized administrator. Self-approval of sensitive expenses is blocked.
- **Payment Reversals & Invoice Voiding**: Reversing a cleared payment or voiding a issued invoice requires explicit administrator authorization with mandatory logged reasons.
- **Payroll, Loan & Advance Approvals**: Batch payroll runs, employee loan disbursements, and salary advances require formal multi-tier approval prior to cash release.

---

### 11.8 Prevention of Privilege Escalation & Secure Server-Side Authorization
1. **Server-Side Authorization**: Every API request and database query verifies permissions server-side using Supabase Auth JWT claims and PostgreSQL functions. Frontend UI visibility toggles are treated solely as convenience features.
2. **Privilege Escalation Defense**: A user cannot modify their own role, assign permissions they do not possess, or provision a user account with higher privileges than their own.
3. **Audit Defense**: All role modifications and user permission overrides are logged in Table 2.62 `user_activity_logs`.

---

## 12. Comprehensive Employee Payroll, Multi-Frequency Schedules & Deduction Engine

### 12.1 Universal Employee Type Coverage
The payroll engine natively accommodates all personnel across subscribing companies:
- **Bowser Drivers**: Heavy vehicle operators compensated via turn-based incentives, base salaries, or trip commissions.
- **Bowser Helpers**: Crew assistants deploying suction hoses and managing tank leveling.
- **Office Assistants & Coordinators**: Administrative staff managing customer calls, dispatching, and invoicing.
- **Supervisors**: Field operations and depot yard managers.
- **Accountants**: Tax professionals managing ledgers, bank reconciliations, and statutory returns.
- **Branch Managers**: Regional operational heads overseeing provincial depots.
- **Other Support Staff**: Mechanics, security, and general maintenance laborers.

---

### 12.2 Separation of Salary Calculation Method vs. Salary Payment Frequency
> [!IMPORTANT]
> **Fundamental Accounting Decoupling**:
> The **Salary Calculation Method** (how earnings are computed) and the **Salary Payment Frequency** (when cash is disbursed) are maintained as two completely independent settings in Table 2.64 `employee_salary_profiles`.
> 
> *Example*: An employee whose salary is computed on a **commission or per-turn basis** may receive disbursements **weekly** or **monthly**. An employee on a **daily rate** may be settled **weekly**.

---

### 12.3 Multi-Frequency Schedules (Daily, Weekly, Monthly, Custom)
Table 2.65 `salary_periods` establishes flexible pay cycles:
1. **Daily Pay Cycles**: For daily-settled temporary crew or contract laborers.
2. **Weekly Pay Cycles**: For weekly wage earners, featuring a configurable **week-ending day** (e.g. Friday, Saturday, or Sunday).
3. **Monthly Pay Cycles**: Standard commercial payroll spanning the 1st to the last day of the calendar month.
4. **Custom Pay Cycles**: Flexible date ranges for seasonal peaks, monsoon surges, or ad-hoc settlements.
5. **Distinct Cut-Off & Payment Dates**: Every cycle defines an operational transaction cut-off date and a distinct payout due date.

---

### 12.4 Diverse Salary Calculation Algorithms
- **Daily Rate**: Earnings = `days_worked * daily_rate_lkr`.
- **Weekly Rate**: Fixed weekly stipend.
- **Monthly Fixed**: Standard base salary (`monthly_base_salary_lkr`).
- **Per-Turn (Activity A & Activity B)**:
  - Activity A: Customer Collection Turns completed * `customer_turn_rate_lkr` (Default: LKR 1,000).
  - Activity B: Stock Tank Unloading Turns completed * `stock_transfer_turn_rate_lkr` (Default: LKR 500).
- **Per-Job**: Fixed payment per dispatched job voucher.
- **Commission Only**: Fixed percentage of collected customer revenue.
- **Base Plus Commission**: Monthly base salary + volume-based revenue commission.
- **Base Plus Allowances**: Base salary + turn allowances + food/overnight allowances.
- **Vehicle-Capacity Based**: Tiered turn allowances scaled by bowser capacity (e.g. 4,000L vs. 7,000L vs. 10,000L).
- **Custom Combinations**: Multi-tier combinations combining base salary, turn counts, and overtime.

---

### 12.5 Comprehensive Payroll Calculation Workflow
During batch payroll processing (Table 2.66 `payroll_runs` and Table 2.67 `payroll_items`), the engine computes each employee's payslip through an invariant 11-step sequence:

```mermaid
flowchart TD
    Step1["1. Base Earnings Calculation\n(Base Salary, Working Days, Completed Turns)"] --> Step2["2. Additional Earnings\n(Commissions, Approved Allowances, Overtime)"]
    Step2 --> Step3["3. Gross Salary = Base + Turns + Commissions + Allowances + Overtime"]
    Step3 --> Step4["4. Statutory EPF Base Determination\n(Gross minus Excluded OT & Travel Bonuses)"]
    Step4 --> Step5["5. Employee EPF Deduction (8%)\n(Deducted from Employee Gross Salary)"]
    Step4 --> Step6["6. Employer EPF (12%) & ETF (3%) Costs\n(Additional Employer Overhead - NOT Deducted from Salary)"]
    Step5 --> Step7["7. Employee Loan Instalment Deductions\n(Linked to Active Loan Schedules)"]
    Step7 --> Step8["8. Salary Advance Deductions\n(Linked to Active Advance Ledgers)"]
    Step8 --> Step9["9. Other Authorized Deductions\n(Union Dues, Penalties, Approved Taxes)"]
    Step9 --> Step10["10. Net Salary Payable =\nGross - EPF(8%) - Loans - Advances - Other Deductions"]
    Step10 --> Step11["11. Total Employer Payroll Cost =\nGross Salary + Employer EPF (12%) + Employer ETF (3%)"]
```

---

### 12.6 Historical Salary Profile & Rate Snapshot Preservation
- When a payroll run is approved, a complete snapshot of the employee's active salary profile, applicable turn rates, and statutory contribution rates is serialized into `payroll_items.salary_profile_snapshot_json`.
- Future alterations to company turn rates or employee base salaries **never alter or recalculate historical payroll vouchers**.

---

## 13. Employee Loans, Salary Advances & Three-Account Separation Engine

### 13.1 Employee Commercial Loan Management
Tenant administrators can issue and service company loans for any employee (Table 2.69 `employee_loans`):
- **Optional & Configurable Interest**: Interest rates are fully optional (`annual_interest_rate_pct >= 0`). The system **never assumes or mandates interest** on staff welfare loans.
- **Amortization Schedules**: Table 2.70 `employee_loan_schedules` maintains installment due dates, principal, and interest portions across monthly, weekly, or daily cycles.
- **Repayment Tracking**: Repayments occur seamlessly via payroll deductions or direct cash/bank settlements, updating `current_outstanding_balance_lkr` in real time.
- **Early Settlement & Restructuring**: Supports lump-sum early settlements, loan write-offs, or schedule adjustments with full audit history.

---

### 13.2 Salary Advance Management
Short-term salary advances are managed completely separately from employee loans (Table 2.72 `salary_advances`):
- **Purpose**: Facilitates mid-month wage advances to assist crew members with emergency living expenses.
- **Flexible Recovery Schedules**: Supports single-cycle deduction from the immediate next salary, or multi-period fixed deductions.
- **Duplicate Deduction Prevention**: Deductions link directly to `payroll_deductions`, guaranteeing that each recovery decreases the advance balance exactly once.

---

### 13.3 Mandatory Three-Account Separation Rule
> [!IMPORTANT]
> **Strict Non-Offsetting Mandate**:
> The platform strictly isolates three independent employee financial accounts and **permanently prohibits automatic offsetting**:
> 
> 1. **Account A: Company Payable / Driver Cash Handover**:
>    Money collected by the employee from customers on behalf of the company. It represents company cash and must be handed over in full to depot management.
> 2. **Account B: Employee Loans**:
>    Formal commercial loans issued by the company to the employee, amortized over agreed repayment schedules.
> 3. **Account C: Salary Advances**:
>    Short-term wage advances recovered via upcoming payroll deductions.
> 
> **CRITICAL ARCHITECTURAL RULE**: Under no circumstances does the system merge or offset these three balances into a single net figure. An outstanding cash handover can **never** be silently offset against unpaid salary or an outstanding loan balance. Each account is maintained and displayed with its own independent transaction ledger.

---

### 13.4 Accounting Invariant: Loan Repayments & Advance Recoveries are NEVER Company Operating Expenses
- **Cash Outflow Accounting**: When a loan or salary advance is disbursed, it represents an asset (receivable from employee) on the company balance sheet—it is **NOT** a business operating expense.
- **Payroll Deduction Accounting**: When a loan installment or advance recovery is deducted during payroll, it reduces the net cash paid to the employee. It **must NEVER be recorded as an additional company operating expense a second time**, preventing catastrophic financial double-counting.

---

## 14. Statutory EPF & ETF Compliance Engine

### 14.1 Statutory Contribution Rates: EPF 8% Employee / 12% Employer; ETF 3% Employer Only
The platform implements Sri Lankan statutory social security compliance using effective-dated rules (Table 2.74 `statutory_contribution_rules`):
- **Employees' Provident Fund (EPF)**:
  - **Employee Contribution**: **8.00%** deducted from employee eligible earnings.
  - **Employer Contribution**: **12.00%** paid entirely by the employer as an overhead cost.
  - **Total EPF Remitted**: **20.00%** remitted to the Central Bank of Sri Lanka EPF Department.
- **Employees' Trust Fund (ETF)**:
  - **Employer Contribution**: **3.00%** paid entirely by the employer.
  - **Employee Contribution**: **0.00%** (**STRICT INVARIANT**).

---

### 14.2 Strict ETF Invariant: ETF is Paid Entirely by Employer and is NEVER Deducted from Employee Salary
> [!IMPORTANT]
> **Statutory Zero-Deduction Invariant**:
> Under the Employees' Trust Fund Act No. 46 of 1980, the 3% ETF contribution is an **exclusive employer liability**.
> 
> Table 2.78 `etf_contribution_records` enforces a database check constraint: `CHECK (employee_contribution_lkr = 0.00)`. Under no circumstances does the application, UI, or database deduct ETF from an employee's salary.

---

### 14.3 Configurable & Versioned Included vs. Excluded Earnings Components
In strict compliance with official Department of Labour and EPF/ETF Board guidelines, eligible earnings components are maintained in versioned JSON configurations:
- **Included in Eligible Earnings**:
  - Basic salary and wages.
  - Cost of living allowances (COLA).
  - Special allowances and hardship allowances.
  - Holiday pay and holiday allowances.
  - Food allowances and cash meal subsidies.
  - Commissions and piece-rate payments.
  - Contract-basis fixed remuneration.
- **Strictly Excluded from Eligible Earnings**:
  - Overtime payments (OT).
  - Reimbursable traveling expenses and vehicle mileage allowances.
  - Annual incentive bonuses and discretionary festival bonuses.

---

### 14.4 Manual Adjustment Modes with Statutory Compliance Warnings
- **Authorized Adjustments**: Tenant administrators and accountants can adjust calculated EPF or ETF figures to handle complex edge cases (Table 2.77 & 2.78).
- **Compliance Warnings**: If a manual override deviates from statutory 8%, 12%, or 3% formulas, the system generates an explicit **Statutory Compliance Warning** requiring a mandatory justification and accountant audit sign-off.

---

### 14.5 Statutory Remittance Calendars & Payment Proof Verification
- **Remittance Deadline**: Monthly EPF and ETF remittances are due by the **last working day of the following month**. The system triggers automated dashboard alerts 7 days and 2 days prior to the statutory deadline.
- **Remittance Ledger**: Table 2.79 `statutory_payment_records` captures bank transaction reference numbers, payment dates, and uploaded bank deposit receipts.
- **Electronic Submission Compliance**: Supports data export formats complying with the ETF Board's electronic submission mandates (including mandatory electronic filing for employers with 15+ employees effective from July 2026).

---

### 14.6 Employer Payroll Cost Reconciliation
The true cost of employment is transparently computed and tracked:
$$\text{Total Employer Cost} = \text{Gross Salary} + \text{Employer EPF (12\%)} + \text{Employer ETF (3\%)}$$
Employee EPF (8%) is recognized as a salary deduction and is **never** added to employer cost.

---

## 15. Value Added Tax (VAT) Accounting, Invoice Calculation & Threshold Monitoring Engine

### 15.1 Tenant-Specific VAT Registration Lifecycle
Because different gully bowser operators maintain different legal formations and turnover levels:
- **DW Transport Status**: Formally initialized as **`not_registered`**. All customer invoices are issued as ordinary commercial bills without VAT.
- **Subscribing Tenant Flexibility**: Each tenant independently manages its status in Table 2.80 `tenant_tax_registrations` (`not_registered`, `pending_registration`, `registered`, `suspended`, `cancelled`, `deregistered`).
- **Effective-Date Gating**: An administrator cannot charge VAT until the certified registration effective date is reached.

---

### 15.2 Effective-Dated VAT Rate Engine
- Starting standard VAT rate is configured as **18.00%** under the Value Added Tax (Amendment) Act No. 32 of 2023.
- Table 2.81 `vat_rate_rules` maintains historical and future tax rates with effective dates, ensuring that future gazette changes do not alter historical tax invoices.
- Supports Standard Rated (18%), Zero Rated (0%), Exempt, and Outside Scope classifications.

---

### 15.3 VAT Exclusive vs. VAT Inclusive Mathematical Formulation & Invoicing Templates
The engine supports both pricing conventions with full mathematical fidelity:

#### A. VAT Exclusive Formulation (Commercial / Industrial Standard)
Given an agreed service charge $S = \text{LKR } 10,000$ and VAT rate $r = 18\%$:
$$\text{Taxable Value} = S = \text{LKR } 10,000.00$$
$$\text{Output VAT} = S \times r = 10,000 \times 0.18 = \text{LKR } 1,800.00$$
$$\text{Total Tax Invoice Amount} = \text{Taxable Value} + \text{Output VAT} = \text{LKR } 11,800.00$$

#### B. VAT Inclusive Formulation (Residential / Retail Standard)
Given an agreed total payment $P = \text{LKR } 11,800$ and VAT rate $r = 18\%$:
$$\text{Taxable Value} = \frac{P}{1 + r} = \frac{11,800}{1.18} = \text{LKR } 10,000.00$$
$$\text{Output VAT} = P - \text{Taxable Value} = 11,800 - 10,000 = \text{LKR } 1,800.00$$

---

### 15.4 Input VAT on Business Purchases & 4-Tier Eligibility Classification
When a tenant pays VAT on diesel, spare parts, vacuum pump overhauls, or workshop repairs, the tax is recorded in Table 2.84 `purchase_tax_lines`:
- **Eligible in Full (`eligible_full`)**: VAT directly incurred on revenue-generating gully bowser operations, deductible against Output VAT.
- **Ineligible / Blocked (`ineligible_blocked`)**: Non-deductible input tax under statutory regulations (e.g. staff entertainment, personal assets).
- **Partially Eligible (`partially_eligible`)**: Overhead expenses requiring apportionment.
- **Pending Review (`pending_accountant_review`)**: Default initial state requiring certified accountant verification.

---

### 15.5 Rolling Statutory VAT Threshold Monitoring (> LKR 15M/Quarter; > LKR 60M/12-Month)
Table 2.85 `vat_periods` continuously tracks each tenant's cumulative taxable supplies:
1. **Quarterly Threshold**: LKR 15,000,000 per calendar quarter.
2. **Annual Threshold**: LKR 60,000,000 over any consecutive 12-month rolling period.
3. **Automated Warning Trigger**: When cumulative turnover reaches 85% of either threshold, the dashboard displays an active **VAT Registration Advisory Warning**, advising the proprietor to consult a certified tax practitioner.

---

### 15.6 Provisional VAT Return Calculation Worksheet & Accountant Certification
At the close of each tax period, Table 2.86 `vat_return_summaries` calculates:
$$\text{Net VAT Position} = \text{Total Output VAT Collected} - \text{Total Eligible Input VAT Claimed}$$
- If positive: Balance VAT payable to the Inland Revenue Department.
- If negative: VAT credit balance carried forward or claimed as refund.
- All worksheets are explicitly tagged with a mandatory disclaimer: *Provisional system calculation prepared for certified accountant review and statutory Inland Revenue Department filing.*

---

### 15.7 VAT Credit Notes, Debit Notes & Audit History
- Previously issued tax invoices are **never silently edited**. Corrections, discounts, or cancellations are executed strictly through formal **VAT Credit Notes** or **Debit Notes** (Table 2.86 `vat_adjustments`) preserving full statutory auditability.

---

## 16. Employee Mobile App: "My Salary & Finance" Experience & Privacy Safeguards

### 16.1 My Salary Dashboard
Authorized employees (drivers, helpers, office staff) access their personal compensation records via the **"My Salary & Finance"** section in the mobile app:
- Current active pay period and salary payment cadence (daily, weekly, monthly).
- Real-time breakdown of base earnings, completed customer turns (Activity A), and stock transfer turns (Activity B).
- Overtime earnings and approved travel/food allowances.
- Itemized deductions: Employee EPF (8%), loan installments, and advance recoveries.
- Net salary payable and downloadable digital PDF payslips.

---

### 16.2 My Employee Loans
- Active loan account details: original principal, start date, installment amount, and repayment cadence.
- Complete historical repayment journal distinguishing principal repaid from interest.
- Remaining loan balance and next scheduled deduction date.

---

### 16.3 My Salary Advances
- Disbursed advance sums, issue dates, and recovery schedules.
- Historical deductions logged per salary cycle and current outstanding balance.

---

### 16.4 My Company Payable
For employees with cash collection duties (Drivers):
- Real-time ledger of cash collected today from customers.
- Approved on-road expenses disbursed from pocket cash.
- Cumulative cash handed over to depot management and remaining cash balance due.

---

### 16.5 Absolute Data Privacy Guardrails
> [!IMPORTANT]
> **Zero Exposure of Peer or Corporate Data**:
> The employee mobile view is strictly isolated:
> - Employees can **NEVER view other staff members' wages, loans, or advances**.
> - Employees can **NEVER view company-wide financial turnover, fleet profit, or bank accounts**.
> - Employees can **NEVER view total employer EPF (12%) or ETF (3%) liabilities across the company**.
> - **ETF is NEVER displayed as a salary deduction**—it is presented purely as an employer-funded social security entitlement.

---

---

## 17. Business Document, Official Letter & Quotation Management Engine Architecture

### 17.1 Executive Overview & Architectural Need
In standard enterprise operations, gully bowser and waste logistics companies must frequently communicate formally with industrial clients, corporate factories, hotels, municipal councils, and residential property owners. Beyond raw transactional invoices, businesses must generate:
1. **Formal Commercial Quotations** detailing bowser capacities, load estimates, suction hose lengths, unit rates, and payment conditions.
2. **Official Business Letters** addressing government authorities, industrial park boards, or corporate facility managers.
3. **Service Proposals & Tender Submissions** for large annual wastewater disposal contracts.
4. **Payment Reminder Letters** for overdue customer balances.
5. **Payment Confirmation Letters & Formal Receipts** acknowledging bulk bank settlements.
6. **Annual Service Agreements** establishing scheduled monthly or quarterly gully cleaning frequencies.
7. **Customer Statement Letters** summarizing multi-job historical balances.
8. **Custom Documents** tailored to bespoke business requests.

Rather than forcing users to rely on external desktop word processors (e.g. Microsoft Word or Google Docs) with disconnected pricing data and fragmented file storage, the Gully Bowser & Wastewater Management System integrates a native, **Word-Like Document & Letter Management Engine** directly into the cloud platform.

```mermaid
flowchart TD
    subgraph DocumentAuthoring["1. Document Authoring Canvas (Word-Like Editor)"]
        W1["Sinhala & English Unicode Editor\n(NFC Normalized, Iskoola Pota / Noto Sans)"]
        W2["Rich Formatting (H1-H3, Bold, Italic, Alignments)"]
        W3["Dynamic Tables Anywhere (Row/Col Insert, Auto-Width)"]
        W4["Image, Signature & Rubber Stamp Placement"]
        W5["A4 Layout & Page Breaks Engine"]
    end

    subgraph LetterheadSystem["2. Letterhead & A4 Geometry Engine"]
        L1["Tenant Letterhead Asset Profiles (Table 2.87)"]
        L2["Header & Footer Clearance Margin Engine (Zero Overlap)"]
        L3["Immutable Version Snapshot on Approval (Table 2.90)"]
    end

    subgraph DocumentLifecycle["3. Document Workflow & Conversion"]
        D1["Draft State (Save & Reopen)"]
        D2["Approval Workflow (Role-Enforced)"]
        D3["Multi-Page A4 PDF Generation Engine"]
        D4["1-Click Conversion to Draft Invoice (Table 2.16)"]
        D5["WhatsApp & Email Direct Dispatch"]
    end

    DocumentAuthoring --> LetterheadSystem
    LetterheadSystem --> DocumentLifecycle
    D4 -.->|"Duplicate-Safe Link"| Inv["invoices / invoice_items"]
```

---

### 17.2 Word-Like Document Editor Specification
The document authoring canvas in Admin Web and Admin Mobile is architected around an extensible structured rich-text Abstract Syntax Tree (AST) supporting:
1. **Bilingual Sinhala & English Unicode Typing**:
   - Native support for Sinhala characters (`\u0D80-\u0DFF`) and standard English text.
   - Automatic Unicode NFC (Canonical Decomposition followed by Canonical Composition) normalization upon keystroke and paste, guaranteeing correct rendering of Sinhala vowel signs (*kombuwa*, *aepilla*, *ispilla*) and compound consonants (*bandi akuru* using Zero-Width Joiner `\u200D`).
   - Unicode-safe string truncation and segmenter integration (`Intl.Segmenter`) preventing glyph corruption.
2. **Typography & Hierarchical Formatting**:
   - Headings (H1, H2, H3) and standard body paragraphs.
   - Text styling: Bold (`**`), Italic (`*`), Underline (`__`), Strikethrough.
   - Alignment options: Left-align, Center, Right-align, and Justified.
   - Font scale selector (8pt, 9pt, 10pt, 11pt default, 12pt, 14pt, 16pt, 20pt, 24pt, 32pt).
   - Bulleted lists and automated decimal numbered lists (`1.`, `2.`, `3.`).
3. **Word-Like Dynamic Embedded Tables (Table 2.92)**:
   - Tables can be inserted at any cursor position inside the document canvas.
   - Add or remove rows and columns with a single click.
   - Column widths configured as normalized percentages summing to 100%, with drag-to-resize support.
   - Configurable border styling: Single line border, Double line, Striped rows, or Clean borderless.
   - Individual cell alignment (left, center, right, numeric right-aligned) and background color highlights.
   - Dynamic numeric column summation formula support (e.g. summing service line subtotals).
   - Automatic table header repetition across multi-page A4 PDF page breaks.
4. **Media, Signatures & Corporate Rubber Stamps**:
   - Embedded image placement with inline or wrapped text flow.
   - Digital signature capture block for depot managers and company directors.
   - Official company rubber stamp overlay with alpha-channel transparency.
5. **Page Layout & Margin Engine**:
   - True A4 page preview (210mm × 297mm).
   - Visual page break dividers and explicit manual page breaks (`page_break` block).
   - Dynamic top and bottom margin clearances determined by the active company letterhead.
6. **Autosave & Draft Reopening**:
   - Continuous autosave to browser local storage and periodic cloud synchronization to Table 2.89 `documents` and Table 2.91 `document_sections`.
   - Users can close drafts and reopen them at any time from Admin Web or Admin Mobile without losing work.

---

### 17.3 Company Letterhead Engine & Zero-Overlap Geometry
To ensure professional presentation across different corporate identities, the platform provides a dedicated **Letterhead Engine** (Table 2.87 `tenant_letterheads`):
1. **Asset Management**:
   - Upload high-resolution corporate header/footer graphics (PDF, PNG, SVG, JPG).
   - Configure structured company identity: Legal company name, tagline, business registration number (BRN), tax identification number (TIN), VAT number, registered address, telephone numbers, official email, website, and bank settlement instructions.
2. **Zero-Overlap Clearance Calculation Engine**:
   - Letterheads vary in physical height. To guarantee that body text, tables, or signatures never overlap the printed company header or footer graphics, the system enforces dynamic margin clearance:
     $$\text{Top Margin (mm)} = \text{Header Height (mm)} + \text{Safety Buffer (5mm)}$$
     $$\text{Bottom Margin (mm)} = \text{Footer Height (mm)} + \text{Safety Buffer (5mm)}$$
   - Printable body height is strictly constrained:
     $$\text{Printable Height (mm)} = 297\text{mm} - \text{Top Margin} - \text{Bottom Margin}$$
   - The document editor enforces visual page break thresholds at exactly this printable height.
3. **Multi-Letterhead Support & Active Versioning**:
   - Tenants can maintain multiple letterheads (e.g. "Primary Bilingual Corporate Header", "Simple Branch Header", "Plain Paper / Pre-Printed Paper Mode").
   - One letterhead is marked `is_default = TRUE`.
4. **Historical Preservation & Version Snapshots (Table 2.90)**:
   - When a document is approved, finalized, or sent to a client, the exact letterhead layout, images, and text content are frozen into `document_versions.letterhead_snapshot_json`.
   - If the company later redesigns its corporate logo, changes its phone numbers, or updates its letterhead, **previously finalized and issued documents remain 100% frozen and historically accurate**.

---

### 17.4 Eight Built-in Document Types & Reusable Templates
The system provides 8 standardized, pre-configured document classifications with specialized workflow capabilities:

| # | Built-in Document Type | Key Specialized Capabilities | Default Numbering Prefix | Linked Entities |
|---|---|---|---|---|
| 1 | **Quotation** | Dual pricing, bowser loads, sludge liters, unit rates, discount tiers, VAT calculation, 1-click invoice conversion | `QUO` | `customers`, `invoices`, `pricing_rules` |
| 2 | **Official Business Letter** | Formal subject line, reference tracking, executive sign-off block, bilingual Sinhala/English body | `LTR` | `customers`, government agencies |
| 3 | **Service Proposal** | Multi-page contract tender, scope of work, technical bowser specs, pricing schedule tables | `PRP` | `customers`, corporate leads |
| 4 | **Payment Reminder Letter** | Automatic insertion of overdue customer invoice numbers, aging buckets, balance due, bank remittance details | `REM` | `customers`, `invoices` |
| 5 | **Payment Confirmation Letter**| Formal acknowledgment of received customer payments, cheque clearance confirmation, remaining balance | `REC` | `customers`, `payments` |
| 6 | **Service Agreement** | Standard operational clauses, scheduled suction frequencies, emergency callout terms, legal liabilities | `AGR` | `customers`, `service_zones` |
| 7 | **Customer Statement Letter** | Comprehensive date-range statement of all jobs, invoices, credits, and payments received | `STM` | `customers`, `invoices`, `payments` |
| 8 | **Custom Document** | Blank free-form canvas for miscellaneous notices, safety certificates, or depot memos | `DOC` | Open |

#### Standardized Document Templates (Table 2.88)
- Administrators can create, duplicate, and modify reusable templates for any document type.
- Templates store default letterhead assignments, default authoring language (Sinhala, English, or Bilingual), boilerplate paragraphs, standard terms & conditions, and pre-formatted tables.
- Creating a new document from a template instantly pre-populates all sections, saving time and guaranteeing corporate consistency.

---

### 17.5 Quotation Engine & 1-Click Invoice Conversion

#### 1. Structured Quotation Pricing Mathematics
In compliance with the platform's core accounting invariants, quotations maintain **absolute separation between physical waste volume and financial turnover**:
- **Loads & Sludge Volume**:
  $$\text{Total Sludge Liters} = \sum (\text{Loads Count} \times \text{Estimated Liters Per Load})$$
  *(Physical waste volume only; never inflates financial turnover).*
- **Line Item Pricing**:
  $$\text{Line Gross} = \text{Loads Count} \times \text{Unit Price (LKR)}$$
  $$\text{Line Total} = \text{Line Gross} - \text{Line Discount (LKR)}$$
- **Subtotals & Overall Discounts**:
  $$\text{Gross Subtotal} = \sum \text{Line Gross}$$
  $$\text{Net Taxable Subtotal} = \max(0, \text{Gross Subtotal} - \text{Total Discounts} + \text{Additional Surcharges})$$
- **Value Added Tax (VAT)**:
  - If tenant is VAT registered:
    - **VAT Exclusive**: $\text{VAT Amount} = \text{Taxable Subtotal} \times \text{VAT Rate}$
    - **VAT Inclusive**: $\text{Taxable Value} = \frac{\text{Taxable Base}}{1 + \text{VAT Rate}}, \quad \text{VAT Amount} = \text{Taxable Base} - \text{Taxable Value}$
- **Grand Total Payable**:
  $$\text{Grand Total (LKR)} = \text{Net Taxable Subtotal} + \text{VAT Amount}$$

#### 2. One-Click Conversion to Commercial Invoice
When a customer accepts a quotation:
1. The user clicks **"Convert to Invoice"** in Admin Web or Admin Mobile.
2. The system executes `convertQuotationToInvoice(quotation)`:
   - Validates that quotation status is `accepted` or `approved`.
   - Generates a new commercial draft invoice in Table 2.16 `invoices` with pre-filled customer ID, issue date, due date (based on template payment terms), and quotation reference note.
   - Generates itemized line items in Table 2.17 `invoice_items` mirroring quotation loads, unit prices, and discounts.
   - Sets `documents.is_converted_to_invoice = TRUE` and records `documents.converted_invoice_id = invoices.id`.
   - Records an immutable audit entry in Table 2.94 `document_approval_history`.
3. **Duplicate Conversion Prevention Invariant**:
   - The database enforces that a quotation can **NEVER be converted more than once**.
   - If a user attempts to convert an already-converted quotation, the system rejects the operation with an explicit error:
     `Duplicate conversion rejected: Quotation QUO-XXXX has already been converted to invoice INV-YYYY.`

---

### 17.6 Multi-Page A4 PDF Generation & Client Dispatch
1. **High-Fidelity PDF Compilation**:
   - Renders HTML/CSS canvas using exact A4 print stylesheets (`@page { size: A4 portrait; margin: 0; }`).
   - Embedded Unicode webfonts (*Noto Sans Sinhala* and *Iskoola Pota*) guarantee flawless rendering on any mobile or desktop device without font substitution.
   - Automated multi-page header/footer stamping with dynamic page numbers (`Page X of Y`).
2. **Instant Multi-Channel Dispatch**:
   - **Direct WhatsApp Sharing**: Generates a pre-formatted WhatsApp link with document summary and secure cloud download URL.
   - **Direct Email Dispatch**: Sends an official email with PDF attachment directly to the client's registered email address.
   - **Browser Printing**: One-click print dialog for physical printing at the depot.
   - **PDF Download**: Direct local download for archival or offline signing.

---

### 17.7 Granular RBAC Permissions for Document Management
Document and letter operations are governed by 11 granular permissions in Table 2.57 `permission_definitions`:

| Permission Code | Display Name | Applicable Roles | Functional Scope |
|---|---|---|---|
| `documents.view` | View Business Documents | Super Admin, Owner, Admin, Manager, Accountant, Staff | Read access to documents in tenant workspace |
| `documents.create` | Create Draft Documents | Owner, Admin, Manager, Staff | Author new drafts from blank canvas or templates |
| `documents.edit_draft` | Edit Draft Documents | Owner, Admin, Manager, Staff | Modify sections, text, and tables of unapproved drafts |
| `documents.delete_draft` | Delete Draft Documents | Owner, Admin, Manager | Safely hard-delete unreferenced drafts |
| `documents.approve` | Approve Business Documents | Owner, Admin | Formal management sign-off on quotations and letters |
| `documents.finalize` | Finalize & Lock Version | Owner, Admin, Manager | Compile immutable PDF snapshot and lock version |
| `documents.send` | Send to Customer | Owner, Admin, Manager, Staff | Dispatch via WhatsApp, Email, or Handover |
| `documents.archive` | Archive / Cancel Documents | Owner, Admin | Move finalized/cancelled documents to historical archive |
| `documents.convert_to_invoice` | Convert Quotation to Invoice | Owner, Admin, Accountant | 1-click generation of draft commercial invoice |
| `document_templates.manage`| Manage Templates | Owner, Admin, Manager | Create, edit, and deactivate standardized templates |
| `tenant_letterheads.manage`| Manage Letterheads | Owner, Admin | Upload letterhead graphics, set clearances and margins |

---

## 18. Employee Lifecycle, Offboarding & Account Security Engine Architecture

### 18.1 Executive Architectural Overview: Decoupled Human Master vs. Authentication Identity
A fundamental design flaw in traditional business software is equating an employee with a user login account. In the gully bowser and waste logistics industry in Sri Lanka:
1. **Diverse Workforce Capabilities**: Many field crew members (e.g. casual yard helpers or junior bowser assistants) do not carry company-managed smart devices and therefore do not possess mobile login credentials. However, they must be registered in the system to receive trip turn allowances, draw salary advances, repay loans, and participate in statutory EPF (8%/12%) and ETF (3%) contributions.
2. **Permanent Decoupling of Identity**: The platform strictly decouples the **Master Employee Entity** (Table 2.63 `employees`) from the **Authentication User Identity** (Table 2.2 `profiles` / Supabase `auth.users`):
   - All operational transactions (`jobs.driver_id`, `fuel_logs.driver_id`, `cash_handovers.driver_id`, `waste_movements.driver_id`) reference `employees.id`.
   - All financial and payroll records (`payroll_items.employee_id`, `employee_loans.employee_id`, `salary_advances.employee_id`, `epf_contribution_records.employee_id`) reference `employees.id`.
   - The login identity (`employees.user_id`) is merely an optional foreign key reference to `profiles(id)` configured `ON DELETE SET NULL`.
3. **Audit Preservation Invariant**: When an employee leaves, resigns, or is terminated, **their historical operational and financial ledger records are NEVER deleted or orphaned**, even if an administrator permanently disables, blocks, or deletes their authentication login account.

```mermaid
flowchart TD
    subgraph PermanentBusinessEntity["1. Permanent Business Entity (Never Deleted)"]
        EMP["employees (Table 2.63)\n(ID, Full Name, NIC, License, Status, Balances)"]
        PER["employee_employment_periods (Table 2.95)\n(Period 1, Period 2 Re-hire Tenures)"]
        OFF["employee_offboarding_checklists (Table 2.96)\n(Final Dues, 3-Account Balances, Asset Handover)"]
    end

    subgraph AuthenticationAccount["2. Ephemeral Authentication Identity (Managed/Revocable)"]
        AUTH["Supabase auth.users & profiles (Table 2.2)\n(JWT Claims, Password, Phone, Refresh Tokens)"]
        SEC["employee_account_security_events (Table 2.97)\n(Block / Suspend / Session Revocation Logs)"]
    end

    subgraph PermanentHistoricalRecords["3. Permanent Historical Records (Foreign Key -> employees.id)"]
        PAY["payroll_items (Payslips)"]
        LOAN["employee_loans & repayments"]
        ADV["salary_advances & repayments"]
        EPF["epf_contribution_records (8%/12%)"]
        ETF["etf_contribution_records (3%)"]
        JOB["jobs (Suction Trips Completed)"]
        CASH["cash_handovers (Handover Slips)"]
        FUEL["fuel_logs (Diesel Verifications)"]
    end

    EMP ---|"Optional FK: ON DELETE SET NULL"| AUTH
    EMP --> PER
    EMP --> OFF
    AUTH --> SEC
    EMP --> PermanentHistoricalRecords
```

---

### 18.2 Complete Employment Status Lifecycle
The system enforces a formal state machine governing 7 discrete employment statuses:

```mermaid
stateDiagram-v2
    [*] --> Active: Recruitment / Onboarding
    Active --> OnLeave: Approved Staff Leave
    OnLeave --> Active: Return to Duty
    Active --> Suspended: Administrative Disciplinary Inquiry
    Suspended --> Active: Inquiry Reinstatement
    Active --> Resigned: Voluntary Resignation (with/without notice)
    Active --> AbsentWithoutNotice: AWOL (Unreachable / Abandoned Job)
    Active --> Terminated: Formal Discharge / Redundancy
    Active --> Inactive: Archival / Extended Departure
    Suspended --> Terminated: Discharge after Inquiry
    AbsentWithoutNotice --> Terminated: Formal Dismissal
    Resigned --> Inactive: Archived
    Terminated --> Inactive: Archived
    Inactive --> Active: Formal Re-Employment (New Period)
```

1. **Active**: Standard operating state. Employee can be dispatched, assigned vehicles, log operational stages, and receive scheduled salary.
2. **On Leave**: Temporarily exempt from fleet dispatch rosters; maintains active employment and payroll accrual.
3. **Suspended**: Temporarily blocked from dispatch and operations pending formal administrative or legal inquiry. Login account is automatically suspended.
4. **Resigned**: Voluntary departure tendered by the employee (recording notice date, last working date, and reason for leaving).
5. **Absent Without Notice (AWOL)**: Field worker stops attending shifts and is unreachable.
   > [!IMPORTANT]
   > **System Invariant**: An automated system script can **NEVER** automatically mark an employee as resigned simply because they missed logins or shifts. An authorized Admin must investigate, determine, and explicitly record the status.
6. **Terminated**: Involuntary exit enacted by company management (for cause, disciplinary breach, or operational redundancy).
7. **Inactive / Archived**: Former employee whose offboarding is complete and whose profile is moved to historical archives. Accessible through historical reports and eligible for future re-employment.

---

### 18.3 Dedicated Employee Offboarding Confirmation Workflow
When an authorized Administrator initiates offboarding (`Terminate / Offboard Employee`), the platform presents a unified audit screen consolidating all operational, financial, and hardware dependencies:

```mermaid
flowchart LR
    subgraph Step1["Step 1: Identity & Circumstances"]
        I1["Employee Number & Calling Name"]
        I2["Departure Reason & Notice Verification"]
        I3["Confirmed Last Working Date"]
    end

    subgraph Step2["Step 2: Strict Three-Account Audit"]
        A1["Account A: Company Payable (Handover Cash)"]
        A2["Account B: Employee Loan Balance"]
        A3["Account C: Salary Advance Balance"]
        A4["Final Prorated Salary Settlement"]
    end

    subgraph Step3["Step 3: Asset & Hardware Handover"]
        H1["Bowser Vehicle & Ignition Keys"]
        H2["Commercial Diesel Fuel Cards"]
        H3["Boots, Overalls & Safety Gear"]
        H4["Company Mobile Device (if issued)"]
    end

    subgraph Step4["Step 4: Operational Clearing & Lock"]
        O1["Reassign Pending Customer Trips"]
        O2["Approve/Reject Open Expense Slips"]
        O3["Immediate Login Account Revocation"]
    end

    Step1 --> Step2 --> Step3 --> Step4
```

#### Strict Three-Account Separation Invariant
> [!CAUTION]
> In strict adherence to platform accounting rules, the offboarding engine **PERMANENTLY PROHIBITS automatic cross-offsetting or netting out** between:
> 1. **Account A (Company Cash Payable)**: Money collected by the driver on-site from customers on behalf of the company.
> 2. **Account B (Employee Loan)**: Long-term commercial borrowing amortized over an agreed loan schedule.
> 3. **Account C (Salary Advance)**: Short-term payroll advance disbursed against upcoming wages.
>
> Each balance must be verified, settled, or scheduled independently. Auto-netting hides cash shortages and violates Sri Lankan labor and accounting regulations.

---

### 18.4 Immediate Account Blocking & Multi-Device Session Revocation
In urgent security incidents (e.g. driver AWOL with vehicle, financial misappropriation, or immediate dismissal), the platform provides an immediate **"Block Account Now"** action:

1. **Immediate Remote Revocation**:
   - The backend server calls Supabase Auth Admin API:
     `supabase.auth.admin.signOut(userId, 'global')`
     and sets `auth.users.banned_until = '2999-12-31'`.
   - All active JWT access tokens, refresh tokens, and registered device sessions are immediately invalidated at the authentication boundary.
   - Physical possession of the mobile phone is **NOT required** to revoke access.
2. **Server-Enforced Request Interception**:
   - Every API request checks `employees.account_status`.
   - If `account_status = 'blocked'`, the server immediately rejects the request with HTTP 403:
     `"Your company account has been deactivated. Please contact your administrator."`
   - Re-validated on application launch, network reconnect, and prior to querying sensitive data.
3. **Offline Queue Replay Protection**:
   - When a blocked device attempts to synchronize queued offline operations, the server intercepts the payload, rejects all queued actions, and responds with a mandatory **Client Cache Purge Directive**.
   - The mobile application immediately clears local SQLite tables, encrypted SecureStore tokens, and cached customer contacts.
4. **Honest Security Caveat (Personal Device Limitations)**:
   > [!WARNING]
   > Remote account revocation terminates session tokens and wipes application storage, but **cannot guarantee deletion of information that has already been screenshotted, photographed, physically copied, or exported** prior to revocation.
   > The system mitigates this risk by minimizing local data retention, blocking drivers from financial turnover, and blinding field workers from customer debt ledgers.

---

### 18.5 Five Distinct Administrative Lifecycle Actions

| Admin Action | Employment Status | Account Status | Data Access | Reversible? | Primary Use Case |
|---|---|---|---|---|---|
| **Suspend Account** | Preserved (Active/Suspended) | `suspended` | Blocked immediately | Yes (1-Click Reactivate) | Disciplinary inquiry, temporary vehicle grounding |
| **Block Account** | Preserved | `blocked` | Blocked permanently | Yes (Admin Override) | AWOL driver, security incident, immediate risk |
| **Offboard Employee**| `resigned` / `terminated` | `blocked` | Blocked permanently | No (Requires Re-Hire) | Formal employment exit, end-of-contract |
| **Archive Employee** | `inactive` | `blocked` / `deleted` | Excluded from dispatch | No (Requires Re-Hire) | Historical record preservation, past employees |
| **Delete Login Account**| Preserved | `deleted` (`user_id = NULL`) | Identity deleted | No (Permanent Auth Delete)| Removing unused auth identity; master employee stays intact |

---

### 18.6 Re-Employment & Multi-Period Career Architecture
In the Sri Lankan logistics industry, drivers and helpers frequently resign for seasonal agricultural work or personal travel and later return to seek re-employment. The platform supports seamless re-employment:
1. **Preservation of Past Career History (Table 2.95)**:
   - The master employee record (`EMP-042`) remains permanent.
   - Re-employment creates **Period 2** in Table 2.95 `employee_employment_periods` with a new `start_date`, assigned branch, and bowser vehicle.
   - Historical payroll runs, past loan repayments, and EPF/ETF contributions from Period 1 remain fully intact and searchable.
2. **Fresh Authentication Credentials**:
   - An administrator creates or links a fresh authentication login.
   - Old device sessions and expired tokens are **NEVER restored**.
   - Fresh roles and granular permissions are assigned from scratch.

---

### 18.7 Granular RBAC Permissions for Employee Lifecycle Management

| Permission Code | Display Name | Applicable Roles | Functional Scope |
|---|---|---|---|
| `employees.view` | View Employee Profiles | Super Admin, Owner, Admin, Manager, Accountant | Read employee HR and employment records |
| `employees.create` | Register New Employee | Owner, Admin, Manager | Add new driver, helper, or office staff member |
| `employees.edit` | Edit Employee Details | Owner, Admin, Manager | Update phone, address, emergency contact, vehicle |
| `employees.suspend` | Suspend Account | Owner, Admin | Temporarily block login and freeze dispatch |
| `employees.block` | Emergency Account Block | Owner, Admin | Immediately revoke tokens and ban user |
| `employees.offboard` | Formal Offboarding | Owner, Admin | Execute 4-step offboarding and 3-account review |
| `employees.archive` | Archive Employee | Owner, Admin | Move departed employee to historical records |
| `employees.rehire` | Re-Employ Former Staff | Owner, Admin | Reactivate employee and create new career period |
| `employees.delete_auth_account` | Delete Login Identity | Owner, Admin (High-Level) | Delete Supabase auth user while preserving master |

---

## 19. Approved SAFE DELETE Policy & Operational Lifecycle Rules

To prevent catastrophic data loss, comply with Sri Lankan legal accounting standards, and maintain complete audit defensibility, the platform enforces strict deletion and archival policies across all applications (Admin Web, Admin Mobile, Driver Mobile, and Platform Admin):

```mermaid
flowchart TD
    Req["User Requests Delete Action"] --> CheckScope{"Is Record Financial, Statutory, Payroll, Operational, or Master Data?"}
    
    CheckScope -->|"Financial, Statutory or Payroll Record\n(Invoice, Payment, EPF, ETF, VAT, Loan, Salary)"| FinDeny["HARD DELETE STRICTLY FORBIDDEN\nSystem forces Status Reversal / Cancellation\nMandatory Reason & Audit Log Entry"]
    
    CheckScope -->|"Operational Record\n(Job, Booking, Stock Adjustment, Waste Move)"| OpDeny["HARD DELETE FORBIDDEN\nAllowed: Status Change to 'cancelled' or 'archived'\nMaintains Forensic Operational History"]
    
    CheckScope -->|"Ordinary Master Data\n(Customer, Vehicle, Tank, Zone, Category)"| DepCheck{"Are There Existing Foreign Key Dependencies?\n(Historical Jobs, Invoices, Movements)"}
    
    DepCheck -->|"YES (Dependencies Exist)"| BlockHard["HARD DELETE BLOCKED BY DATABASE\nSystem offers Safe Deactivation: is_active = FALSE\nRecord preserved for historical reports"]
    DepCheck -->|"NO (Zero Dependencies / Mistake)"| AllowHard["HARD DELETE PERMITTED\nSuper Admin / Tenant Admin can permanently remove\nAction logged in user_activity_logs"]
    
    CheckScope -->|"Audit Logs & Saved Snapshots"| ImmDeny["APPEND-ONLY IMMUTABILITY\nHard delete & Updates permanently disabled by database triggers"]
```

### 19.1 Ordinary Master Data (Customers, Vehicles, Tanks, Categories, Zones, Roles)
1. **Zero-Dependency Hard Delete Permitted**: If an administrator accidentally creates an erroneous customer, vehicle, pricing zone, role, or category and **no jobs, invoices, fuel logs, payroll items, or financial transactions have ever referenced it**, the administrator is permitted to delete the record permanently.
2. **Dependency-Preserving Soft Deactivation**: If the master record has even one historical transaction linked to it (e.g. a vehicle that completed 50 jobs last year, or a role assigned to past users), a database `RESTRICT` foreign key constraint automatically blocks hard deletion. The application UI presents a safe **"Deactivate / Archive"** action setting `is_active = FALSE`. Deactivated records are excluded from dispatch dropdowns but remain fully visible in historical reports and tax filings.

### 19.2 Financial, Statutory & Payroll Records (Invoices, Payments, EPF, ETF, VAT, Loans, Salaries)
1. **Absolute Prohibition of Hard Deletion**: Hard deletion of invoices, payment receipts, payroll runs, EPF/ETF contribution records, VAT lines, employee loans, or salary advances is **permanently blocked at the database engine level**.
2. **Audited Reversals & Cancellations**: Erroneous financial entries must be corrected via formal accounting cancellations or reversal credit notes:
   - Invoices are marked `payment_status = 'void'` with a mandatory cancellation explanation.
   - Payments are reversed with `is_cancelled = TRUE` and recorded in `audit_logs`.
   - Payroll runs are marked `status = 'cancelled'` prior to payout disbursal.
   - VAT invoices are corrected strictly via formal **VAT Credit Notes** or **Debit Notes**.

### 19.3 Operational Records (Bookings, Jobs, Stock Movements, Fuel Logs)
1. **Integrity Preservation**: Field service trips, completed suction turns, waste movement entries, and diesel logs represent physical historical events that cannot be un-happened.
2. **Archival & Cancellation Workflow**:
   - Cancelled customer bookings transition to `booking_status = 'cancelled'`.
   - Failed or aborted customer trips transition to `job_status = 'failed'` triggering callout transport charges.
   - Erroneous stock tank readings are never erased; they are corrected via offsetting `stock_adjustments` entries with documented physical dip-tape readings.

### 19.4 Audit Logs & Frozen Financial Snapshots
1. **Append-Only Immutability**: Tables `audit_logs`, `platform_audit_logs`, `subscription_lifecycle_logs`, `user_activity_logs`, `employee_account_security_events`, and `custom_financial_reports.frozen_report_data` are append-only.
2. **Database Engine Triggers**: PostgreSQL triggers reject any incoming `UPDATE` or `DELETE` SQL statements against these tables, even if initiated by a Tenant Admin or Super Admin.

### 19.5 Business Documents, Letters & Quotations (Safe Deletion Rules)
1. **Unreferenced Drafts (Safe Delete Allowed)**: Unapproved draft documents (`status = 'draft'`) that have never been converted to an invoice and have no linked customer-signed attachments may be permanently deleted by Tenant Admin or the author.
2. **Finalized & Issued Documents (Hard Delete Strictly Prohibited)**: Once a document is in `approved`, `sent`, `accepted`, `rejected`, or `expired` status, hard deletion is permanently blocked by database constraints. Such documents may only be cancelled (`status = 'cancelled'`) or archived (`status = 'archived'`) with mandatory explanatory comments recorded in Table 2.94 `document_approval_history`.
3. **Converted Quotations (Permanent Retention)**: Quotations converted to commercial invoices (`is_converted_to_invoice = TRUE`) are permanently linked to `invoices.source_quotation_id` with `ON DELETE RESTRICT`. They can never be deleted while the invoice exists.
4. **Letterhead Deactivation**: Letterheads referenced by historical documents cannot be deleted; they may only be deactivated (`is_active = FALSE`).

### 19.6 Employee Master Record Preservation vs. Authentication Account Deletion
1. **Permanent HR & Financial Anchor**: The `employees` table (Table 2.63) represents the living human employee. All historical payslips, loan repayments, salary advance deductions, EPF/ETF contributions, fuel verifications, cash handovers, and completed suction trips reference `employees.id`.
2. **Absolute Prohibition of Hard Deleting Active/Past Workers**: A database `RESTRICT` foreign key constraint permanently blocks hard deletion of any employee record that has even a single historical transaction.
3. **Safe Deletion of Ephemeral Authentication Accounts**: High-level Tenant Administrators are permitted to delete an employee's mobile/web login account (`auth.users` / `profiles`) when the employee departs. A foreign key constraint `ON DELETE SET NULL` on `employees.user_id` cleanly unlinks the login identity, sets `employees.account_status = 'deleted'`, and leaves the master employee profile, all employment periods (Table 2.95), offboarding records (Table 2.96), and historical financial ledgers **100% intact and fully auditable**.

---

## 20. Security, Row-Level Security (RLS) Policy Matrix (97 Tables) & Database Validation Rules

### 20.1 Row-Level Security (RLS) Policy Matrix (97 Tables)

All 97 tables in the database enforce PostgreSQL Row-Level Security. Logical tenant data isolation is enforced through server-validated JWT session claims, guaranteeing that no tenant can ever read, write, update, or delete another company's records.

| # | Table Name | Scope | Super Admin Platform Access | Tenant Owner / Admin Access | Tenant Accountant Access | Tenant Manager Access | Office Staff Access | Driver & Helper Access |
|---|---|---|---|---|---|---|---|---|
| **Tier 1: Global Platform & SaaS Governance (12 Tables)** |
| 1 | `tenants` | Global | Full Access (CRUD) | Read Own Tenant Profile | Read Own Tenant Profile | Read Own Tenant Profile | Read Profile | Read Own Tenant Name/ID |
| 2 | `subscription_plans` | Global | Full Access (CRUD) | Read Active Plans | Read Active Plans | Read Active Plans | No Access | No Access |
| 3 | `subscription_plan_features`| Global | Full Access (CRUD) | Read Own Plan Features | Read Own Plan Features | Read Own Plan Features | No Access | No Access |
| 4 | `tenant_subscriptions` | Global | Full Access (CRUD) | Read Own Subscription | Read Own Subscription | Read Own Subscription | No Access | No Access |
| 5 | `subscription_invoices` | Global | Full Access (CRUD) | Read Own Platform Invoices | Read Own Platform Invoices | Read Own Platform Invoices | No Access | No Access |
| 6 | `subscription_payments` | Global | Full Access (Verify) | Create Payment Proof, Read Own | Create Payment Proof, Read Own | Read Own Payment History | No Access | No Access |
| 7 | `subscription_lifecycle_logs`| Global | Read All (Insert via System) | Read Own Transitions | Read Own Transitions | Read Own Transitions | No Access | No Access |
| 8 | `platform_subscription_configs`| Global | Full Access (CRUD) | Read Public Policies | Read Public Policies | Read Public Policies | No Access | No Access |
| 9 | `platform_announcements` | Global | Full Access (CRUD) | Read Targeted Notices | Read Targeted Notices | Read Targeted Notices | Read Targeted Notices | Read Targeted Notices |
| 10 | `platform_audit_logs` | Global | Append-Only (Super Admin Audit) | No Access | No Access | No Access | No Access | No Access |
| 11 | `support_access_grants` | Global / Security | Full Access (Request & Audit) | Approve / Revoke For Own Tenant | Read Active Grants | Read Active Grants | No Access | No Access |
| 12 | `permission_definitions`| Global Reference | Full Access (CRUD) | Read Permission Catalog | Read Permission Catalog | Read Permission Catalog | Read Permission Catalog | No Access |
| **Tier 2: Tenant-User Membership & Granular RBAC (5 Tables)** |
| 13 | `tenant_memberships` | Global Bridge | Full Access (CRUD) | Full Manage Own Memberships | Read Own Memberships | Read Own Memberships | Read Own Membership | Read Own Membership |
| 14 | `tenant_roles` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read Roles | Read Roles | Read Assigned Role | Read Assigned Role |
| 15 | `role_permissions` | Tenant-Owned | Emergency Support Only | Full Manage (Configure) | Read Permissions | Read Permissions | No Access | No Access |
| 16 | `user_permission_overrides`| Tenant-Owned | Emergency Support Only | Full Manage (Grant/Deny) | Read Overrides | Read Overrides | No Access | No Access |
| 17 | `user_activity_logs` | Tenant-Owned | Emergency Support Only | Read Own Logs (Append Only) | Read Own Logs | Read Own Logs | Read Own Logs | No Access |
| **Tier 3: Core Operational & Financial Tenant Tables (43 Tables)** |
| 18 | `business_profile` | Tenant-Owned | Emergency Support Only | Full Manage (Update Profile) | Read Profile | Read Profile | Read Profile | Read Profile |
| 19 | `profiles` | Tenant-Owned | Emergency Support Only | Full Manage Own Staff Users | Read Staff Credentials | Read Staff Profiles | Read Own Profile | Read/Update Own Profile Photo |
| 20 | `customers` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | Read Assigned Job Customers |
| 21 | `vehicles` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | Read Assigned Vehicles |
| 22 | `disposal_sites` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | Read Active Sites |
| 23 | `stock_tanks` | Tenant-Owned | Emergency Support Only | Full Manage (Edit Capacity) | Read Levels | Full Manage (Edit Details) | Per Granular RBAC | Read Tank Levels |
| 24 | `stock_adjustments` | Tenant-Owned | Emergency Support Only | Full Manage (Audited Adjust) | Read All | Insert Adjustment | Per Granular RBAC | No Access |
| 25 | `waste_movements` | Tenant-Owned | Emergency Support Only | Full Manage (Audit/Verify) | Read All | Full Manage (Audit/Verify) | Per Granular RBAC | Insert Own Trip Movements |
| 26 | `disposal_site_credits`| Tenant-Owned | Emergency Support Only | Full Manage (Top-Up/Audit) | Read & Reconcile | Full Manage (Top-Up) | Per Granular RBAC | Read Balance |
| 27 | `service_zones` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | Read Zones |
| 28 | `pricing_rules` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | No Access |
| 29 | `transport_charge_rules`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | No Access |
| 30 | `bookings` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | Read Assigned Trips |
| 31 | `jobs` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | Update Assigned Job & Status |
| 32 | `job_stages` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read All | Full Manage (CRUD) | Per Granular RBAC | Insert Stage Telemetry & Photos |
| 33 | `invoices` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit/Tax) | Full Manage (Issue Invoices) | Per Granular RBAC | No Access (Blind) |
| 34 | `invoice_items` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit/Tax) | Full Manage (Items) | Per Granular RBAC | No Access (Blind) |
| 35 | `other_business_incomes`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit/Tax) | Create / Read | Per Granular RBAC | No Access |
| 36 | `payments` | Tenant-Owned | Emergency Support Only | Full Manage (Verify/Allocate) | Full Manage (Reconcile) | Verify / Allocate Payments | Per Granular RBAC | Insert Collected Cash Only |
| 37 | `payment_allocations` | Tenant-Owned | Emergency Support Only | Full Manage (Allocate Debt) | Full Manage (Audit Debt) | Allocate Debt | Per Granular RBAC | No Access (Blind) |
| 38 | `cash_handovers` | Tenant-Owned | Emergency Support Only | Full Manage (Verify Handover) | Read All | Verify Handover | Per Granular RBAC | Insert Driver Handover |
| 39 | `fuel_logs` | Tenant-Owned | Emergency Support Only | Full Manage (Verify Logs) | Read All | Full Manage (Verify Logs) | Per Granular RBAC | Insert Own Fuel Log & Photos |
| 40 | `expense_categories` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Tax Config) | Read Categories | Per Granular RBAC | Read On-Road Categories |
| 41 | `expenses` | Tenant-Owned | Emergency Support Only | Full Manage (Approve/Reject) | Full Manage (Audit) | Approve / Reject Expenses | Per Granular RBAC | Insert On-Road Expense & Slips |
| 42 | `company_expenses` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit/Tax) | Read / Insert Overheads | Per Granular RBAC | No Access |
| 43 | `expense_documents` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit Docs) | Full Manage (Docs) | Per Granular RBAC | Upload Own Expense Slips |
| 44 | `business_loans` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Schedule) | Read Loans | No Access | No Access |
| 45 | `loan_repayments` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Reconcile) | Read Repayments | No Access | No Access |
| 46 | `proprietor_drawings` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit) | No Access | No Access | No Access |
| 47 | `proprietor_other_incomes`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Audit) | No Access | No Access | No Access |
| 48 | `tax_year_configs` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Configure) | Read Current Tax Year | No Access | No Access |
| 49 | `capital_assets` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Register) | Read Assets | No Access | No Access |
| 50 | `capital_allowance_schedules`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Compute) | Read Schedules | No Access | No Access |
| 51 | `tax_adjustments` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Certify) | Read Adjustments | No Access | No Access |
| 52 | `annual_tax_computations`| Tenant-Owned | Emergency Support Only | Full Manage (Approve/Sign) | Full Manage (Certify) | Read Computations | No Access | No Access |
| 53 | `tax_computation_line_items`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Worksheet) | Read Worksheets | No Access | No Access |
| 54 | `accountant_reviews` | Tenant-Owned | Emergency Support Only | Full Manage (View/Sign) | Full Manage (Certify Sign-off)| Read Reviews | No Access | No Access |
| 55 | `compensation_rules` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read Payroll Rules | Read Payroll Rules | No Access | No Access |
| 56 | `crew_settlements` | Tenant-Owned | Emergency Support Only | Full Manage (Approve/Pay) | Full Manage (Audit/Tax) | Read Settlements | No Access | Read Own Payroll Settlement |
| 57 | `staff_leave_requests`| Tenant-Owned | Emergency Support Only | Full Manage (Approve/Reject) | Read Roster | Full Manage (Approve) | Per Granular RBAC | Insert Own Request, Read Own |
| 58 | `broadcast_messages` | Tenant-Owned | Emergency Support Only | Full Manage (Broadcast) | Read Notices | Full Manage (Broadcast) | Per Granular RBAC | Read Targeted Notices |
| 59 | `message_read_receipts`| Tenant-Owned | Emergency Support Only | Read All Receipts | Read Receipts | Read All Receipts | Per Granular RBAC | Insert Own Read Receipt |
| 60 | `audit_logs` | Tenant-Owned | Emergency Support Only | Read Own Logs (Append Only) | Read Own Logs | Read Own Logs | No Access | No Access |
| **Tier 4: Custom Financial Report Generator (2 Tables)** |
| 61 | `custom_financial_reports`| Tenant-Owned | Emergency Support Only | Full Manage (Generate/Save/PDF)| Read & Audit Frozen Reports | Read Saved Reports | No Access | No Access |
| 62 | `custom_report_items` | Tenant-Owned | Emergency Support Only | Full Manage (Select Items) | Read Linked Items | Read Linked Items | No Access | No Access |
| **Tier 5: Enterprise Employee Registry, Payroll & Employee Finance (11 Tables)** |
| 63 | `employees` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read Employees | Full Manage (CRUD) | Per Granular RBAC | Read Own Employee Profile |
| 64 | `employee_salary_profiles`| Tenant-Owned | Emergency Support Only | Full Manage (Configure) | Read Salary Profiles | No Access | No Access | Read Own Profile Snapshot |
| 65 | `salary_periods` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read Periods | Read Periods | No Access | Read Active Period |
| 66 | `payroll_runs` | Tenant-Owned | Emergency Support Only | Full Manage (Approve/Pay) | Audit Payroll Runs | No Access | No Access | No Access |
| 67 | `payroll_items` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Audit Payroll Vouchers | No Access | No Access | Read Own Payslip Only |
| 68 | `payroll_deductions` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Audit Deductions | No Access | No Access | Read Own Deductions Only |
| 69 | `employee_loans` | Tenant-Owned | Emergency Support Only | Full Manage (Approve/Disburse)| Audit Loans | Read Approved Loans | No Access | Read Own Loan Balance Only |
| 70 | `employee_loan_schedules`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Audit Schedules | Read Schedules | No Access | Read Own Schedule Only |
| 71 | `employee_loan_repayments`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Audit Repayments | Read Repayments | No Access | Read Own Repayments Only |
| 72 | `salary_advances` | Tenant-Owned | Emergency Support Only | Full Manage (Approve/Disburse)| Audit Advances | Read Approved Advances | No Access | Read Own Advance Balance Only |
| 73 | `salary_advance_repayments`| Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Audit Recoveries | Read Recoveries | No Access | Read Own Deductions Only |
| **Tier 6: Statutory EPF, ETF & VAT Tax Compliance (13 Tables)** |
| 74 | `statutory_contribution_rules`| Tenant-Owned | Emergency Support Only | Full Manage (Configure) | Full Manage (Audit Rules) | Read Rules | No Access | No Access |
| 75 | `employee_epf_profiles`| Tenant-Owned | Emergency Support Only | Full Manage (Enroll) | Full Manage (Verify) | Read Profiles | No Access | Read Own EPF Membership |
| 76 | `employee_etf_profiles`| Tenant-Owned | Emergency Support Only | Full Manage (Enroll) | Full Manage (Verify) | Read Profiles | No Access | Read Own ETF Enrollment |
| 77 | `epf_contribution_records`| Tenant-Owned | Emergency Support Only | Full Manage (Review/Remit) | Full Manage (Audit/Certify) | No Access | No Access | Read Own 8% Deduction Only |
| 78 | `etf_contribution_records`| Tenant-Owned | Emergency Support Only | Full Manage (Review/Remit) | Full Manage (Audit/Certify) | No Access | No Access | Read Own 3% Entitlement |
| 79 | `statutory_payment_records`| Tenant-Owned | Emergency Support Only | Full Manage (Remit) | Full Manage (Verify Slips)| No Access | No Access | No Access |
| 80 | `tenant_tax_registrations`| Tenant-Owned | Emergency Support Only | Full Manage (Configure) | Full Manage (Tax Filing) | Read Registration | No Access | No Access |
| 81 | `vat_rate_rules` | Tenant-Owned | Emergency Support Only | Full Manage (Configure) | Full Manage (Tax Rates) | Read Rates | No Access | No Access |
| 82 | `vat_tax_categories` | Tenant-Owned | Emergency Support Only | Full Manage (Configure) | Full Manage (Categories) | Read Categories | No Access | No Access |
| 83 | `invoice_tax_lines` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Tax Audit) | Read Invoices | Per Granular RBAC | No Access (Blind) |
| 84 | `purchase_tax_lines` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Full Manage (Input Tax) | Read Expenses | Per Granular RBAC | No Access |
| 85 | `vat_periods` | Tenant-Owned | Emergency Support Only | Full Manage (Threshold Alert) | Full Manage (Filing) | Read Periods | No Access | No Access |
| 86 | `vat_return_summaries` | Tenant-Owned | Emergency Support Only | Full Manage (Review/Approve) | Full Manage (CPA Certify)| No Access | No Access | No Access |
| **Tier 7: Business Document, Letter & Quotation Management (8 Tables)** |
| 87 | `tenant_letterheads` | Tenant-Owned | Emergency Support Only | Full Manage (Upload/Edit) | Read Active Letterheads | Read Letterheads | Read Letterheads | No Access |
| 88 | `document_templates` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read Templates | Manage Templates | Read Templates | No Access |
| 89 | `documents` | Tenant-Owned | Emergency Support Only | Full Manage (Approve/Convert/Void) | Read/Audit Documents | Create/Edit/Send | Draft/Edit Unsent | No Access |
| 90 | `document_versions` | Tenant-Owned | Emergency Support Only | Read Snapshots | Read Snapshots | Read Snapshots | Read Snapshots | No Access |
| 91 | `document_sections` | Tenant-Owned | Emergency Support Only | Full Manage (Canvas Edit) | Read Sections | Full Canvas Edit | Draft Edit | No Access |
| 92 | `document_tables` | Tenant-Owned | Emergency Support Only | Full Manage (Table Edit) | Read Tables | Full Table Edit | Draft Edit | No Access |
| 93 | `document_attachments` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read Attachments | Upload/View Attachments | Upload/View | No Access |
| 94 | `document_approval_history`| Tenant-Owned | Emergency Support Only | Read / Write (Append Only) | Read Audit Trail | Read Audit Trail | Read Audit Trail | No Access |
| **Tier 8: Employee Lifecycle, Offboarding & Account Security (3 Tables)** |
| 95 | `employee_employment_periods` | Tenant-Owned | Emergency Support Only | Full Manage (CRUD) | Read Periods | Read Periods | No Access | Read Own Periods Only |
| 96 | `employee_offboarding_checklists` | Tenant-Owned | Emergency Support Only | Full Manage (Sign-off) | Audit Dues & Balances | Execute Checklist | No Access | Read Own Exit Summary |
| 97 | `employee_account_security_events` | Tenant-Owned | Emergency Support Only | Read / Write (Append Only) | Read Audit Logs | Read Audit Logs | No Access | No Access |

---

### 20.2 Exact Supabase PostgreSQL RLS Policy Implementation

#### 1. Core Tenant Context & Support Grant Evaluation
```sql
-- Trusted JWT tenant context
CREATE OR REPLACE FUNCTION auth.current_tenant_id()
RETURNS UUID AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'tenant_id', '')::UUID;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Super Admin platform status
CREATE OR REPLACE FUNCTION auth.is_super_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE((current_setting('request.jwt.claims', true)::jsonb ->> 'is_super_admin')::BOOLEAN, FALSE);
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Audited Emergency Support Access Verification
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

#### 2. Granular Module & Action Permission Check Function
```sql
CREATE OR REPLACE FUNCTION auth.has_permission(p_module VARCHAR, p_action VARCHAR)
RETURNS BOOLEAN AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_tenant_id UUID := auth.current_tenant_id();
  v_override VARCHAR;
  v_role_allowed BOOLEAN;
BEGIN
  -- 1. Check for user-specific explicit override
  SELECT override_type INTO v_override
  FROM public.user_permission_overrides
  WHERE tenant_id = v_tenant_id
    AND user_id = v_user_id
    AND module_key = p_module
    AND action_key = p_action
    AND (expires_at IS NULL OR expires_at > NOW());

  IF v_override = 'deny' THEN
    RETURN FALSE;
  ELSIF v_override = 'grant' THEN
    RETURN TRUE;
  END IF;

  -- 2. Check role permissions
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_memberships tm
    JOIN public.tenant_roles tr ON tr.tenant_id = tm.tenant_id AND tr.role_code = tm.tenant_role
    JOIN public.role_permissions rp ON rp.role_id = tr.id
    WHERE tm.tenant_id = v_tenant_id
      AND tm.user_id = v_user_id
      AND tm.membership_status = 'active'
      AND rp.module_key = p_module
      AND rp.action_key = p_action
      AND rp.is_allowed = TRUE
  ) INTO v_role_allowed;

  RETURN v_role_allowed;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
```

#### 3. Employee Self-Record Isolation Policy (Applied to `payroll_items`, `employee_loans`, `salary_advances`)
```sql
-- Employees can view ONLY their own payroll item vouchers
ALTER TABLE public.payroll_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY employee_self_payroll_view ON public.payroll_items
  FOR SELECT
  USING (
    tenant_id = auth.current_tenant_id()
    AND (
      auth.has_permission('payroll', 'view')
      OR employee_id IN (
        SELECT id FROM public.employees WHERE user_id = auth.uid()
      )
    )
  );
```

---

## 21. Multi-Tenant Technical Architecture & Monorepo Structure

The platform preserves the approved **npm workspaces monorepo** architecture, hosting four client applications and shared domain packages:

```
gully-bowser-management-system/
├── apps/
│   ├── platform-admin/             # Super Admin SaaS Platform Management Portal (Next.js 14)
│   ├── admin-web/                  # Tenant Admin, Manager & Accountant Web Portal (Next.js 14)
│   │   ├── app/(dispatch)/         # Live booking dispatch, bowser telemetry, fleet roster
│   │   ├── app/(documents)/        # Word-Like Document Editor, Letterhead Studio, Quotations
│   │   ├── app/(employees)/        # Employee Lifecycle, Offboarding, Emergency Account Blocking
│   │   ├── app/(payroll)/          # Enterprise Payroll, Employee Loans & Salary Advances
│   │   ├── app/(compliance)/       # Statutory EPF (8%/12%), ETF (3%), and VAT (18%) Ledgers
│   │   ├── app/(reports)/          # Custom Final Financial Report Generator (Manual Picker)
│   │   └── app/(tax)/              # Sole proprietorship tax computation & accountant portal
│   ├── admin-mobile/               # Expo React Native App for Tenant Business Owner / Admin
│   │   ├── src/screens/jobs/       # Job approvals, cash collection allocation
│   │   ├── src/screens/documents/  # Document & Quotation view, approve, send, convert to invoice
│   │   ├── src/screens/employees/  # Offboarding confirmation, emergency account blocking
│   │   ├── src/screens/payroll/    # Loan/advance approvals, payroll run reviews
│   │   ├── src/screens/tanks/      # Non-hardcoded stock tank capacity & volume management
│   │   └── src/screens/reports/    # Saved report preview & native WhatsApp PDF sharing
│   └── driver-mobile/              # Expo React Native App for Drivers & Helpers (Rugged)
│       ├── src/screens/dispatch/   # Assigned trip details, Google Maps navigation
│       ├── src/screens/intake/     # Blind Previous Pending Cash Collection entry
│       ├── src/screens/finance/    # "My Salary & Finance" Personal Dashboard
│       ├── src/screens/fuel/       # 4-angle photo diesel log & odometer capture
│       └── src/screens/waste/      # Sludge movement logging (Bowser -> Site / Yard Tank)
├── packages/
│   ├── shared-types/               # TypeScript interfaces & DTOs for all 97 database tables
│   ├── business-logic/             # Pure math algorithms:
│   │   ├── src/pricing/            # Dual-pricing, callout fees, access lane surcharges
│   │   ├── src/documents/          # Word-like table engine, quotation math, letterheads, Unicode (Sinhala)
│   │   ├── src/employees/          # Employee lifecycle validator, offboarding engine, account security
│   │   ├── src/payroll/            # Multi-frequency payroll, turn allowances, deduction priorities
│   │   ├── src/compliance/         # EPF (8%/12%), ETF (3%), VAT (18% inclusive/exclusive)
│   │   ├── src/tax/                # Sri Lankan IRA No. 24 progressive brackets & wear-and-tear
│   │   └── src/reports/            # Comprehensive Anti-Double-Counting Calculation Rules Engine
│   └── database/                   # Supabase client, query repositories, RLS helpers
├── supabase/
│   ├── migrations/                 # Versioned SQL migrations (Phase 3 implementation)
│   └── seed/                       # Pilot tenant (DW Transport) seed data
└── documentation/                  # Comprehensive engineering & architectural blueprints
```

---

## 22. Scalability, Cost & Disaster Recovery

### 22.1 Commercial Readiness & Multi-Tenant Scalability
1. **Tenant-Aware Query Indexing**: Every query against the central database filters primarily on `tenant_id`. High-volume tables (`jobs`, `waste_movements`, `fuel_logs`, `expenses`, `payroll_items`, `epf_contribution_records`, `invoice_tax_lines`, `documents`) feature composite indexes: `CREATE INDEX ON table_name(tenant_id, created_at DESC)`.
2. **Connection Pooling**: Supabase PgBouncer / Supavisor connection pooling handles concurrent connections across hundreds of mobile drivers and web administrators.
3. **Storage Partitioning**: Multi-tenant document storage partitions files into structured storage buckets: `tenants/{tenant_id}/expenses/`, `tenants/{tenant_id}/payslips/`, `tenants/{tenant_id}/documents/`, `tenants/{tenant_id}/tax/`. Cross-tenant file access is blocked by Supabase Storage RLS policies.

### 22.2 Infrastructure Cost Control
1. **Tiered Storage Quotas**: Storage and vehicle limits are strictly bounded by subscription tier (Silver: 5GB; Gold: 20GB; Premium: 100GB).
2. **Client-Side Compression**: Mobile uploads automatically compress high-resolution photos client-side to < 1.5MB before uploading to Supabase Storage, preventing runaway cloud egress and storage costs.

### 22.3 Configurable Backup & Disaster Recovery
1. **Continuous Point-in-Time Recovery (PITR)**: Supabase PostgreSQL continuous WAL archiving allows restoring the entire platform database to any specific second within the preceding 7 to 30 days.
2. **Daily Logical Offline Backups**: Automated nightly pg_dump snapshots stored in encrypted, geographically segregated cloud storage (AWS S3 / Cloudflare R2).
3. **Disaster Recovery Objectives**:
   - **Recovery Point Objective (RPO)**: < 5 minutes (minimal potential data loss).
   - **Recovery Time Objective (RTO)**: < 1 hour (rapid service restoration).

---

## 23. Assumptions & Confirmed Business Settings (Incorporating Qualified Accountant & Tax Advisor Confirmation)

### 23.1 Confirmed Business Settings & Final Logic Validations
1. **DW Transport as Founding Pilot Tenant**: DW Transport is initialized as Tenant 1 with full operational data, two bowsers, and yard stock tanks.
2. **Initial VAT Status**: Initialized as **`not_registered`** for DW Transport. Other tenants configure their status independently.
3. **Physical Sludge vs. Financial Revenue**: `jobs.actual_waste_liters` represents physical sludge volume only. It never represents or inflates financial turnover.
4. **Driver Compensation Independence**:
   - Activity A: Customer Collection Turn (Default: LKR 1,000 per completed trip).
   - Activity B: Stock Tank to Ja-Ela Garden Unloading Turn (Default: LKR 500 per completed trip).
   - Configurable independently per vehicle, per employee, and per tenant.
5. **Driver Financial Blindness**: Drivers see zero customer balances, zero previous invoice debt, and zero financial turnover reports. Drivers enter blind cash collections only.
6. **Stock Tank Non-Hardcoded Capacities**: Tank capacities are non-hardcoded and editable via Admin Web and Admin Mobile.
7. **Fuel Pilferage Verification**: Diesel logs capture odometer, fuel litres, cost, and 4 verification photos.
8. **Previous Cash Collection Allocation**: Driver blind collection is stored as unallocated cash until Admin reviews and maps it to original invoices.
9. **Failed Job Callout Charges**: Callout transport charges are billed separately from service charges.
10. **Three-Account Separation**: Company Payable, Employee Loans, and Salary Advances are strictly isolated; automatic cross-offsetting is permanently prohibited.
11. **Employee Loan Interest**: Interest is optional and configurable per loan; zero interest is supported.
12. **Salary Advance Duplicate Prevention**: Advances link directly to payroll deductions and are never counted as operating expenses twice.
13. **Statutory EPF Rates**: 8% employee deduction from salary; 12% employer overhead cost.
14. **Statutory ETF Invariant**: 3% employer-only overhead cost; 0% employee deduction strictly enforced.
15. **VAT Standard Rate**: 18.00% default configurable rate; supports exclusive and inclusive calculations.
16. **VAT Threshold Monitoring**: Rolling 12-month LKR 60M and quarterly LKR 15M thresholds with automated dashboard warnings.
17. **12 Anti-Double-Counting Rules**: Prevents duplicate counting of invoices and payments, separates accounting profit from cash balance, and displays salaries separately.
18. **Custom Financial Report Terminology**: Strict exclusion of the word "Selected" from all final PDF and Excel outputs.
19. **Immutable Saved Report Snapshots**: Frozen JSON payload in `custom_financial_reports.frozen_report_data` ensures reports never change even if underlying historical records are modified.
20. **Subscription Expiry Policy**: Approved **Grace Period + Read-Only Access**. Subscriptions past due enter a configurable grace period, then transition to `READ_ONLY` mode. Data is never deleted upon expiry; preserved for at least 365 days.
21. **Approved Safe Delete Policy**: Hard deletion allowed only for master data with zero dependencies; financial, operational, and audit records use soft deactivation or audited reversals. Unreferenced draft documents may be deleted; finalized documents can only be cancelled or archived.
22. **Word-Like Document Engine & Letterheads**: Dynamic Sinhala/English Unicode document authoring, company letterhead clearance margins, 8 built-in document types, and duplicate-safe quotation to invoice conversion.
23. **Employee Lifecycle & Decoupled Authentication**: Permanent separation of employee master records from authentication accounts, multi-period employment tenures for re-hire, strict three-account balance audit during offboarding, immediate multi-device session revocation, and offline sync queue protection.

### 23.2 Assumptions Requiring Formal Sign-Off by Qualified Sri Lankan Professionals
> [!NOTE]
> In compliance with strict engineering governance, the following assumptions are documented for review by a qualified Sri Lankan Chartered Accountant, Tax Consultant, and Labour Law Specialist prior to Phase 3 database implementation:
> 1. **EPF/ETF Earnings Inclusions & Exclusions**: Confirmation of specific allowances (e.g. food allowances, attendance incentives, turn allowances) qualifying for the statutory EPF/ETF earnings base under the Employees' Provident Fund Act No. 15 of 1958 and ETF Act No. 46 of 1980.
> 2. **Electronic ETF Submission Thresholds**: Confirmation of ETF Board electronic submission mandates (mandatory e-remittance for 15+ employees from July 2026).
> 3. **VAT Registration Threshold Applicability**: Formal verification of taxable supply definitions, exempt supplies, and voluntary registration rules under the Value Added Tax Act No. 14 of 2002 (as amended).
> 4. **Progressive Personal Income Tax Slabs**: Review of progressive individual tax slabs (6% to 36%) and personal tax-free allowances under Inland Revenue (Amendment) Act No. 45 of 2022.

---

## 24. Complete Summary of Proposed Tables (97 Tables)

| # | Table Name | Module | Ownership Scope | Short Functional Description |
|---|---|---|---|---|
| 1 | `tenants` | Module 12 | Global Platform | Top-level directory of all subscribing gully-bowser companies |
| 2 | `subscription_plans` | Module 12 | Global Platform | SaaS tier catalog (Silver, Gold, Premium) and operational quotas |
| 3 | `subscription_plan_features`| Module 12 | Global Platform | Dynamic feature entitlements linking modules and capabilities to plans |
| 4 | `tenant_subscriptions` | Module 12 | Global Platform | Active tenant subscription contracts, billing cycles, and renewal status |
| 5 | `subscription_invoices` | Module 12 | Global Platform | Platform billing invoices issued by SaaS platform owner to tenant companies |
| 6 | `subscription_payments` | Module 12 | Global Platform | Subscription payment receipts collected from tenants with audit states |
| 7 | `subscription_lifecycle_logs`| Module 12 | Global Platform | Immutable state audit trail tracking all subscription lifecycle changes |
| 8 | `platform_subscription_configs`| Module 12 | Global Platform | Global policies: grace periods, read-only retention days, and alerts |
| 9 | `platform_announcements` | Module 12 | Global Platform | Super Admin system notices broadcast to tenant company administrators |
| 10 | `platform_audit_logs` | Module 12 | Global Platform | Dedicated audit log tracking Super Admin operations across the platform |
| 11 | `support_access_grants` | Module 12 | Global / Security | Audited, time-limited emergency diagnostic access to tenant workspaces |
| 12 | `permission_definitions`| Module 13 | Global Reference | Master catalog of 35 business modules and 15 granular action primitives |
| 13 | `tenant_memberships` | Module 12 | Global Bridge | Maps authenticated users to specific tenant companies with roles and branches |
| 14 | `tenant_roles` | Module 13 | Tenant-Owned | Tenant-configurable custom roles and safe default role templates |
| 15 | `role_permissions` | Module 13 | Tenant-Owned | Relational bridge mapping roles to specific module and action permissions |
| 16 | `user_permission_overrides`| Module 13 | Tenant-Owned | User-specific permission overrides (explicit grant/deny exceptions) |
| 17 | `user_activity_logs` | Module 13 | Tenant-Owned | Immutable log tracking user logins, role assignments, and permission changes |
| 18 | `business_profile` | Module 1 | Tenant-Owned | Tenant company identity, BRN, TIN, address, and VAT registration status |
| 19 | `profiles` | Module 1 | Tenant-Owned | User employee credentials, roles, NIC, driving licenses, and avatar |
| 20 | `customers` | Module 2 | Tenant-Owned | Residential, commercial, and municipal customer accounts and credit terms |
| 21 | `vehicles` | Module 3 | Tenant-Owned | Gully bowser fleet assets, tank capacities, and telemetry |
| 22 | `disposal_sites` | Module 3 | Tenant-Owned | Municipal plants, private gardens, and dumping fee structures |
| 23 | `stock_tanks` | Module 3 | Tenant-Owned | Yard holding tanks with editable non-hardcoded capacities |
| 24 | `stock_adjustments` | Module 3 | Tenant-Owned | Audited manual stock level modifications and dip-tape reconciliations |
| 25 | `waste_movements` | Module 3 | Tenant-Owned | Sludge movement audit tracking all physical sludge transfers |
| 26 | `disposal_site_credits` | Module 3 | Tenant-Owned | Prepaid credit ledger for municipal dumping facilities |
| 27 | `service_zones` | Module 4 | Tenant-Owned | Geographical service districts and base distance allowances |
| 28 | `pricing_rules` | Module 4 | Tenant-Owned | Tariffs, dual residential/commercial pricing, and hose extension rates |
| 29 | `transport_charge_rules`| Module 4 | Tenant-Owned | Callout rates and transport charges for failed suction attempts |
| 30 | `bookings` | Module 5 | Tenant-Owned | Customer service orders and scheduled dispatch appointments |
| 31 | `jobs` | Module 5 | Tenant-Owned | Executed bowser service operations and physical sludge volume |
| 32 | `job_stages` | Module 5 | Tenant-Owned | Real-time GPS and milestone telemetry (Dispatched -> Pumping -> Dumped) |
| 33 | `invoices` | Module 6 | Tenant-Owned | Customer commercial invoices, callout fees, discounts, and payment states |
| 34 | `invoice_items` | Module 6 | Tenant-Owned | Itemized charges forming the customer invoice |
| 35 | `other_business_incomes`| Module 6 | Tenant-Owned | Non-bowser commercial revenue (equipment rental, compost, consultation) |
| 36 | `payments` | Module 6 | Tenant-Owned | Actual payment receipts (cash, cheques, bank deposits) |
| 37 | `payment_allocations` | Module 6 | Tenant-Owned | Relational bridge allocating single payments across multiple jobs |
| 38 | `cash_handovers` | Module 6 | Tenant-Owned | Physical cash transfers from field drivers to depot management |
| 39 | `custom_financial_reports`| Module 6 | Tenant-Owned | Saved custom reports, non-contiguous date filters, and immutable JSON |
| 40 | `custom_report_items` | Module 6 | Tenant-Owned | Relational links mapping custom reports to selected transaction IDs |
| 41 | `fuel_logs` | Module 7 | Tenant-Owned | Diesel refuelling ledger with 4 pump photo attachments and pilferage checks |
| 42 | `expense_categories` | Module 7 | Tenant-Owned | Configurable Chart of Accounts for fleet and company expenses |
| 43 | `expenses` | Module 7 | Tenant-Owned | Bowser maintenance, spare parts, and driver on-road operational costs |
| 44 | `company_expenses` | Module 7 | Tenant-Owned | Corporate administrative expenses, yard rent, utilities, and professional fees |
| 45 | `expense_documents` | Module 7 | Tenant-Owned | Scanned receipts, bills, and payment vouchers attached to expenses |
| 46 | `business_loans` | Module 8 | Tenant-Owned | Commercial fleet financing and bank borrowing facilities |
| 47 | `loan_repayments` | Module 8 | Tenant-Owned | Commercial loan repayments split into principal vs. tax-deductible interest |
| 48 | `proprietor_drawings` | Module 9 | Tenant-Owned | Business owner cash withdrawals (strictly non-deductible equity draws) |
| 49 | `proprietor_other_incomes`| Module 9 | Tenant-Owned | Proprietor global incomes (employment, rental, interest) for individual tax |
| 50 | `tax_year_configs` | Module 10 | Tenant-Owned | Inland Revenue assessment years (01 April - 31 March) and tax slabs |
| 51 | `capital_assets` | Module 10 | Tenant-Owned | Capital asset register for bowsers and machinery |
| 52 | `capital_allowance_schedules`| Module 10 | Tenant-Owned | Annual wear-and-tear deductions computed under IRA No. 24 of 2017 |
| 53 | `tax_adjustments` | Module 10 | Tenant-Owned | Certified tax add-backs (fines, depreciation) and allowable deductions |
| 54 | `annual_tax_computations`| Module 10 | Tenant-Owned | Comprehensive sole proprietorship income tax computation worksheet |
| 55 | `tax_computation_line_items`| Module 10 | Tenant-Owned | Itemized lines backing the annual tax computation worksheet |
| 56 | `accountant_reviews` | Module 10 | Tenant-Owned | Certified tax accountant reviews, audit opinions, and professional sign-offs |
| 57 | `compensation_rules` | Module 11 | Tenant-Owned | Legacy crew turn rates (Activity A: LKR 1,000 & Activity B: LKR 500) |
| 58 | `crew_settlements` | Module 11 | Tenant-Owned | Legacy bowser crew turn settlements and bonuses |
| 59 | `staff_leave_requests` | Module 11 | Tenant-Owned | Crew leave applications, approvals, and dispatch availability blocking |
| 60 | `broadcast_messages` | Module 11 | Tenant-Owned | Depot broadcast notices and safety bulletins sent to crew mobile devices |
| 61 | `message_read_receipts`| Module 11 | Tenant-Owned | Verification acknowledgments that crew members read broadcast notices |
| 62 | `audit_logs` | Module 11 | Tenant-Owned | Immutable security audit trail recording all changes in tenant workspace |
| 63 | `employees` | Module 14 | Tenant-Owned | Universal employee registry covering drivers, helpers, office staff, and managers |
| 64 | `employee_salary_profiles`| Module 14 | Tenant-Owned | Decoupled salary frequency (daily/weekly/monthly) and calculation methods |
| 65 | `salary_periods` | Module 15 | Tenant-Owned | Payroll period schedules, week-ending days, and cut-off deadlines |
| 66 | `payroll_runs` | Module 15 | Tenant-Owned | Batch payroll execution headers, gross, statutory deductions, and net payouts |
| 67 | `payroll_items` | Module 15 | Tenant-Owned | Individual employee payslip vouchers with frozen salary profile snapshots |
| 68 | `payroll_deductions` | Module 15 | Tenant-Owned | Itemized deduction lines linking to loans, advances, or other deductions |
| 69 | `employee_loans` | Module 16 | Tenant-Owned | Staff loans with optional interest, repayment frequencies, and balances |
| 70 | `employee_loan_schedules`| Module 16 | Tenant-Owned | Granular installment amortization schedules with due dates |
| 71 | `employee_loan_repayments`| Module 16 | Tenant-Owned | Repayment transactions via payroll deductions or manual settlement |
| 72 | `salary_advances` | Module 16 | Tenant-Owned | Short-term wage advances, recovery modes, and outstanding balances |
| 73 | `salary_advance_repayments`| Module 16 | Tenant-Owned | Advance recovery transactions updating balances exactly once |
| 74 | `statutory_contribution_rules`| Module 17 | Tenant-Owned | Versioned statutory rules for EPF (8%/12%), ETF (3%), and included earnings |
| 75 | `employee_epf_profiles`| Module 17 | Tenant-Owned | Employee EPF enrollment, membership numbers, and statutory applicability |
| 76 | `employee_etf_profiles`| Module 17 | Tenant-Owned | Employee ETF enrollment enforcing zero employee deduction |
| 77 | `epf_contribution_records`| Module 17 | Tenant-Owned | Monthly statutory EPF ledger calculating 8% employee deduction & 12% employer cost |
| 78 | `etf_contribution_records`| Module 17 | Tenant-Owned | Monthly statutory ETF ledger computing 3% employer-only contribution |
| 79 | `statutory_payment_records`| Module 17 | Tenant-Owned | Central Bank EPF & ETF Board remittance records with bank proof slips |
| 80 | `tenant_tax_registrations`| Module 18 | Tenant-Owned | Tenant VAT registration status, TIN, VAT numbers, and effective dates |
| 81 | `vat_rate_rules` | Module 18 | Tenant-Owned | Effective-dated VAT rate table (18% standard, zero-rated, exempt) |
| 82 | `vat_tax_categories` | Module 18 | Tenant-Owned | Mapping service tariffs and expense categories to VAT treatments |
| 83 | `invoice_tax_lines` | Module 18 | Tenant-Owned | Calculated Output VAT per invoice item (VAT exclusive & inclusive modes) |
| 84 | `purchase_tax_lines` | Module 18 | Tenant-Owned | Input VAT on vendor expenses with 4-tier recovery eligibility classification |
| 85 | `vat_periods` | Module 18 | Tenant-Owned | Quarterly and monthly VAT periods with rolling 15M / 60M threshold tracking |
| 86 | `vat_return_summaries` | Module 18 | Tenant-Owned | Provisional VAT return calculation worksheet (Output VAT minus eligible Input VAT) |
| 87 | `tenant_letterheads` | Module 19 | Tenant-Owned | Company letterhead profiles, logos, and A4 margin clearances |
| 88 | `document_templates` | Module 19 | Tenant-Owned | Reusable document & quotation templates with language/table defaults |
| 89 | `documents` | Module 19 | Tenant-Owned | Master business documents, letters, proposals, and quotations |
| 90 | `document_versions` | Module 19 | Tenant-Owned | Immutable version snapshots, compiled HTML, and SHA-256 hashes |
| 91 | `document_sections` | Module 19 | Tenant-Owned | Content flow blocks, headings, paragraphs, and rich-text AST |
| 92 | `document_tables` | Module 19 | Tenant-Owned | Dynamic embedded tables with column widths, borders, and formulas |
| 93 | `document_attachments` | Module 19 | Tenant-Owned | File attachments, customer-signed acceptance slips, and permits |
| 94 | `document_approval_history`| Module 19 | Tenant-Owned | Multi-tier approval audit ledger tracking all document status transitions |
| 95 | `employee_employment_periods`| Module 20| Tenant-Owned | Multi-period career tenures, start/end dates, leaving reasons, and re-hire records |
| 96 | `employee_offboarding_checklists`| Module 20| Tenant-Owned | Formal offboarding audit, separate 3-account balances, and asset returns |
| 97 | `employee_account_security_events`| Module 20| Tenant-Owned | Security audit log for account blocks, suspensions, and session revocations |

---
