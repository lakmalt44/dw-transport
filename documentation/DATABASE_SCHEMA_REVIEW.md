# DW Transport Management System — Cloud Database Design Review (Phase 2)
## Enterprise Architecture, Payment Allocations, Sole Proprietorship Tax Management & Statutory Reporting

---

## 1. Executive Summary & Legal Compliance Framework

This document presents the comprehensive, production-grade cloud database schema design for the **DW Transport Management System (Gully Bowser Services)** using **Supabase PostgreSQL**.

Following a detailed gap review against the statutory operating requirements for a **Sri Lankan Sole Proprietorship** under the **Inland Revenue Act No. 24 of 2017 (as amended)**, this schema incorporates dedicated subsystems for:
1. Operational dispatching, bowser fleet management, and real-time trip execution.
2. Advanced payment receipting, multi-job bulk allocations, partial payments, and cheque clearing pipelines.
3. Separation of legitimate business income from personal proprietor drawings.
4. Separation of business loan principal (balance sheet liability) from deductible interest expenses.
5. Multi-source proprietor income aggregation (business, employment, investment, rental, other).
6. Statutory capital asset registers and 5-year capital allowance schedules.
7. Step-by-step annual individual tax computation worksheets with accountant review and sign-off.

---

### 1.1 The Statutory Zero-Omission Principle

> [!IMPORTANT]
> **Strict Legal and Statutory Mandate**:
> The DW Transport Management System must maintain **complete, immutable, and 100% accurate records** of all actual business jobs, customer invoices, and received payments.
> 
> Under no circumstances does the system permit users or administrators to hide, delete, omit, or falsify completed jobs, revenue, or collected payments to reduce reported taxable income.
> 
> The objective of the Tax Management module is to calculate **legitimate business profit** and prepare **defensible, accurate tax filings** for the Department of Inland Revenue (Sri Lanka) by properly tracking legally allowable deductions, capital allowances, and verified business expenses.

---

### 1.2 Two Distinct Reporting Paradigms

```mermaid
flowchart TD
    RawData["100% Unaltered Operational Ledger\n(Jobs, Invoices, Payments, Fuel, Expenses, Payroll, Loans)"]
    
    subgraph MgmtReports["A. Business Management Reports (Operating Reality)"]
        M1["Completed Jobs & Operating Gross Revenue"]
        M2["Customer Invoicing & Receivables Ledger"]
        M3["Cash Collections by Payment Method"]
        M4["All Actual Operating & Fleet Expenses"]
        M5["Monthly & Annual Operational Profit & Loss"]
    end
    
    subgraph TaxReports["B. Statutory Tax Preparation Reports (Sri Lankan Inland Revenue Act)"]
        T1["Gross Business Assessable Income"]
        T2["Legally Allowable Business Expenses"]
        T3["Non-Deductible Add-Backs (Fines, Drawings)"]
        T4["Loan Interest Deduction vs. Principal Separation"]
        T5["Capital Asset Register & Capital Allowance Schedule"]
        T6["Proprietor Global Incomes (Employment, Rental, Interest)"]
        T7["Annual Individual Tax Computation Worksheet"]
        T8["Formal Accountant Review & Approval Sign-Off"]
    end
    
    RawData --> MgmtReports
    RawData --> TaxReports
```

---

## 2. Complete Relational Database Schema Specification (31 Tables)

The database schema is organized into 10 cohesive operational and financial domains:

```mermaid
erDiagram
    PROFILES ||--o{ BOOKINGS : "manages"
    PROFILES ||--o{ JOBS : "driver_or_helper"
    PROFILES ||--o{ CASH_HANDOVERS : "driver_or_manager"
    PROFILES ||--o{ CREW_SETTLEMENTS : "earns"
    PROFILES ||--o{ PAYMENTS : "collects_or_verifies"
    PROFILES ||--o{ PAYMENT_ALLOCATIONS : "allocates"
    PROFILES ||--o{ PROPRIETOR_DRAWINGS : "proprietor_draws"
    PROFILES ||--o{ PROPRIETOR_OTHER_INCOMES : "proprietor_earns"
    PROFILES ||--o{ ANNUAL_TAX_COMPUTATIONS : "proprietor_files"
    PROFILES ||--o{ ACCOUNTANT_REVIEWS : "accountant_audits"
    CUSTOMERS ||--o{ BOOKINGS : "places"
    CUSTOMERS ||--o{ INVOICES : "billed_to"
    CUSTOMERS ||--o{ PAYMENTS : "remits"
    SERVICE_ZONES ||--o{ PRICING_RULES : "governs"
    PRICING_RULES ||--o{ JOBS : "applies_to"
    VEHICLES ||--o{ JOBS : "assigned_to"
    VEHICLES ||--o{ FUEL_LOGS : "consumes"
    VEHICLES ||--o{ EXPENSES : "incurs"
    VEHICLES ||--o| CAPITAL_ASSETS : "capitalized_as"
    VEHICLES ||--o{ BUSINESS_LOANS : "financed_by"
    DISPOSAL_SITES ||--o{ JOBS : "sludge_dumped_at"
    BOOKINGS ||--o| JOBS : "converts_to"
    JOBS ||--o{ JOB_STAGES : "tracks_milestones"
    JOBS ||--o| INVOICES : "generates"
    INVOICES ||--o{ INVOICE_ITEMS : "contains"
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : "settled_by"
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : "distributes_funds_to"
    EXPENSE_CATEGORIES ||--o{ EXPENSES : "classifies"
    BUSINESS_LOANS ||--o{ LOAN_REPAYMENTS : "services"
    TAX_YEAR_CONFIGS ||--o{ EXPENSES : "indexes_period"
    TAX_YEAR_CONFIGS ||--o{ CAPITAL_ALLOWANCE_SCHEDULES : "governs_year"
    TAX_YEAR_CONFIGS ||--o{ TAX_ADJUSTMENTS : "reconciles"
    TAX_YEAR_CONFIGS ||--o{ PROPRIETOR_OTHER_INCOMES : "aggregates"
    TAX_YEAR_CONFIGS ||--o{ ANNUAL_TAX_COMPUTATIONS : "computes_year"
    TAX_YEAR_CONFIGS ||--o{ LOAN_REPAYMENTS : "allocates_tax_year"
    CAPITAL_ASSETS ||--o{ CAPITAL_ALLOWANCE_SCHEDULES : "depreciates"
    ANNUAL_TAX_COMPUTATIONS ||--o{ TAX_COMPUTATION_LINE_ITEMS : "details"
    COMPENSATION_RULES ||--o{ CREW_SETTLEMENTS : "determines_pay"
    PROFILES ||--o{ AUDIT_LOGS : "performed_by"
```

---

### Module 1: User Identity, Roles & Permissions

#### 2.1 Table: `profiles`
- **Purpose**: Extends Supabase `auth.users` with company-specific employee information, roles, and professional credentials.
- **Roles**: `admin` (Proprietor / Super Admin), `manager` (Operations Manager), `accountant` (External / Internal Tax Professional), `driver` (Bowser Operator), `helper` (Crew Member).

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK, FK -> `auth.users(id)` ON DELETE CASCADE | None | User UUID matching Supabase Auth |
| `role` | `VARCHAR(20)` | NOT NULL, CHECK (`role IN ('admin', 'manager', 'accountant', 'driver', 'helper')`) | `'driver'` | System role |
| `full_name` | `VARCHAR(150)` | NOT NULL | None | Full legal name |
| `display_name` | `VARCHAR(100)` | NULL | None | Familiar dispatch name |
| `phone_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan mobile number (`+947X...`) |
| `emergency_contact_phone` | `VARCHAR(20)` | NULL | None | Emergency family contact |
| `nic_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan National Identity Card number |
| `driving_license_number` | `VARCHAR(30)` | UNIQUE, NULL | None | Required for drivers; Heavy vehicle endorsement |
| `driving_license_expiry` | `DATE` | NULL | None | Required for drivers |
| `professional_membership_no`| `VARCHAR(50)` | NULL | None | CA Sri Lanka / CIMA / AAT number for Accountants |
| `preferred_language` | `VARCHAR(5)` | NOT NULL, CHECK (`preferred_language IN ('si', 'en')`) | `'si'` | Preferred UI language (`si`=Sinhala, `en`=English) |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active employment switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Profile creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Profile update timestamp |

---

### Module 2: Customer Relationship Management

#### 2.2 Table: `customers`
- **Purpose**: Master directory of residential households, commercial businesses, factories, and governmental bodies.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique customer ID |
| `customer_code` | `VARCHAR(25)` | UNIQUE, NOT NULL | None | Formatted code (e.g. `CUST-00245`) |
| `customer_type` | `VARCHAR(20)` | NOT NULL, CHECK (`customer_type IN ('household', 'company', 'government')`) | `'household'` | Customer classification |
| `full_name` | `VARCHAR(200)` | NOT NULL | None | Individual or Business name |
| `tin_number` | `VARCHAR(30)` | NULL | None | Taxpayer Identification Number (TIN) |
| `vat_registration_number`| `VARCHAR(30)` | NULL | None | VAT registration number (for VAT invoices) |
| `contact_person_name` | `VARCHAR(150)` | NULL | None | Primary contact person for corporate accounts |
| `contact_person_designation` | `VARCHAR(100)` | NULL | None | e.g. Factory Manager, Maintenance Officer |
| `phone_primary` | `VARCHAR(20)` | NOT NULL | None | Primary contact phone |
| `phone_secondary` | `VARCHAR(20)` | NULL | None | Alternative phone |
| `email` | `VARCHAR(120)` | NULL | None | Email for invoice dispatch |
| `address_line1` | `VARCHAR(255)` | NOT NULL | None | Street number and name |
| `address_line2` | `VARCHAR(255)` | NULL | None | Suburb / estate / lane |
| `city` | `VARCHAR(100)` | NOT NULL | None | City / town (e.g. Maharagama, Wattala) |
| `district` | `VARCHAR(50)` | NOT NULL | `'Colombo'` | Sri Lankan Administrative District |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | GPS longitude |
| `landmark_notes` | `TEXT` | NULL | None | Landmark guidance (Sinhala / English) |
| `road_access_notes` | `TEXT` | NULL | None | Access road width notes |
| `credit_limit_lkr` | `NUMERIC(12, 2)`| NOT NULL | `0.00` | Max authorized credit in LKR |
| `payment_terms_days` | `INTEGER` | NOT NULL | `0` | `0` = Cash on delivery; `30` = Net 30 days |
| `is_blacklisted` | `BOOLEAN` | NOT NULL | `FALSE` | Blacklist flag for defaulting accounts |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 3: Fleet Assets & Municipal Disposal Sites

#### 2.3 Table: `vehicles`
- **Purpose**: Gully bowser fleet assets, capacity ratings, suction hose configurations, and legal document compliance.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique vehicle identifier |
| `registration_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan plate (e.g. `WP NA-4521`) |
| `vehicle_make_model` | `VARCHAR(100)` | NOT NULL | None | Make and model (e.g. Isuzu Forward, Tata 1613) |
| `chassis_number` | `VARCHAR(50)` | UNIQUE, NULL | None | Vehicle chassis identifier |
| `tank_capacity_liters` | `INTEGER` | NOT NULL, CHECK (`tank_capacity_liters > 0`) | None | Sludge tank capacity (e.g. 4000, 6000, 10000) |
| `carried_hose_length_meters`| `INTEGER` | NOT NULL, CHECK (`carried_hose_length_meters >= 10`) | `30` | Standard hose permanently on truck |
| `max_hose_extension_meters` | `INTEGER` | NOT NULL, CHECK (`max_hose_extension_meters >= carried_hose_length_meters`) | `60` | Max extension hose capability |
| `lane_access_class` | `VARCHAR(30)` | NOT NULL, CHECK (`lane_access_class IN ('compact_narrow_lane', 'standard_lane', 'heavy_arterial_only')`) | `'standard_lane'` | Size class for street width |
| `pump_model` | `VARCHAR(100)` | NOT NULL | None | Vacuum pump make and model |
| `fuel_type` | `VARCHAR(20)` | NOT NULL | `'diesel'` | Primary fuel type |
| `current_odometer` | `INTEGER` | NOT NULL, CHECK (`current_odometer >= 0`) | `0` | Latest verified odometer in KM |
| `operational_status` | `VARCHAR(25)` | NOT NULL, CHECK (`operational_status IN ('available', 'assigned', 'maintenance', 'breakdown', 'decommissioned')`) | `'available'` | Fleet availability status |
| `insurance_expiry_date` | `DATE` | NOT NULL | None | Commercial vehicle insurance renewal date |
| `revenue_license_expiry_date`| `DATE`| NOT NULL | None | Annual revenue license expiry date |
| `fitness_certificate_expiry` | `DATE`| NULL | None | Annual vehicle fitness test expiry date |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.4 Table: `disposal_sites`
- **Purpose**: Authorized municipal wastewater treatment plants, pumping stations, and sludge dumping beds.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique disposal facility ID |
| `name` | `VARCHAR(150)` | NOT NULL | None | Facility name (e.g. Wellawatta Pumping Station) |
| `governing_authority` | `VARCHAR(150)` | NOT NULL | None | Authority (e.g. Colombo Municipal Council) |
| `standard_gate_fee_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`standard_gate_fee_lkr >= 0`) | `0.00` | Mandatory municipal gate charge per load |
| `requires_physical_ticket`| `BOOLEAN`| NOT NULL | `TRUE` | Whether disposal requires driver paper slip upload |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | GPS longitude |
| `operating_hours` | `VARCHAR(100)` | NULL | None | Operating hours |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Operational availability |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 4: Pricing, Service Zones & Tariffs

#### 2.5 Table: `service_zones`
- **Purpose**: Geographical operational areas in Sri Lanka governing localized base tariffs.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique zone ID |
| `zone_name` | `VARCHAR(100)` | UNIQUE, NOT NULL | None | e.g. "Colombo Metro Area", "Gampaha Suburban" |
| `district` | `VARCHAR(50)` | NOT NULL | `'Colombo'` | Administrative district |
| `base_dispatch_yard_name`| `VARCHAR(100)`| NOT NULL | `'Main Depot - Nugegoda'`| Reference dispatch yard |
| `description` | `TEXT` | NULL | None | Boundary notes |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active zone indicator |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.6 Table: `pricing_rules`
- **Purpose**: Configurable tariff engine removing hardcoded prices from the codebase.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique pricing rule ID |
| `rule_code` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | e.g. `PR-COL-5000L-2026` |
| `service_zone_id` | `UUID` | FK -> `service_zones(id)` ON DELETE RESTRICT | None | Applicable geographical zone |
| `capacity_tier_liters` | `INTEGER` | NOT NULL, CHECK (`capacity_tier_liters > 0`) | None | e.g. 4000, 6000, 10000 |
| `customer_type` | `VARCHAR(20)` | NOT NULL, CHECK (`customer_type IN ('household', 'company', 'all')`) | `'all'` | Targeted segment |
| `base_fare_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`base_fare_lkr >= 0`) | None | Base service fee |
| `included_distance_km` | `NUMERIC(6, 2)` | NOT NULL, CHECK (`included_distance_km >= 0`) | `10.00` | Roundtrip KM covered by base fare |
| `extra_per_km_rate_lkr` | `NUMERIC(8, 2)` | NOT NULL, CHECK (`extra_per_km_rate_lkr >= 0`) | `180.00` | Per-KM surcharge beyond included distance |
| `standard_included_hose_meters`| `INTEGER` | NOT NULL | `30` | Hose length included in base charge |
| `extra_hose_per_meter_lkr` | `NUMERIC(8, 2)`| NOT NULL | `150.00` | Surcharge per meter of additional hose deployed |
| `emergency_surcharge_lkr` | `NUMERIC(10, 2)`| NOT NULL | `2500.00` | Surcharge for urgent same-day septic overflows |
| `night_surcharge_lkr` | `NUMERIC(10, 2)`| NOT NULL | `3000.00` | Surcharge for operations between 8:00 PM and 6:00 AM |
| `effective_from` | `DATE` | NOT NULL | None | Activation date |
| `effective_to` | `DATE` | NULL | None | Deactivation date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Current active rule switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 5: Bookings, Jobs & Live Trip Tracking

#### 2.7 Table: `bookings`
- **Purpose**: Inbound customer requests initiated via office phone, Web Admin, or AI Telephone Voice Agent.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique booking ID |
| `booking_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `BK-2026-00452`) |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Associated customer |
| `source` | `VARCHAR(25)` | NOT NULL, CHECK (`source IN ('phone_call', 'web_admin', 'ai_voice_call', 'whatsapp', 'walk_in')`) | `'phone_call'` | Inbound intake source |
| `requested_service_date`| `DATE` | NOT NULL | None | Target execution date |
| `requested_time_slot` | `VARCHAR(30)` | NOT NULL, CHECK (`requested_time_slot IN ('morning_8_12', 'afternoon_12_4', 'evening_4_8', 'night_emergency')`) | `'morning_8_12'` | Time window |
| `estimated_waste_liters`| `INTEGER` | NULL | `5000` | Estimated volume in liters |
| `estimated_hose_length_meters`| `INTEGER` | NULL | `30` | Estimated distance to septic tank |
| `access_lane_notes` | `TEXT` | NULL | None | Road width notes |
| `urgency` | `VARCHAR(20)` | NOT NULL, CHECK (`urgency IN ('normal', 'urgent', 'emergency_overflow')`) | `'normal'` | Priority |
| `site_address` | `TEXT` | NOT NULL | None | Service destination address |
| `site_latitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded latitude |
| `site_longitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded longitude |
| `quoted_price_lkr` | `NUMERIC(10, 2)`| NULL | None | Price estimate quoted to customer |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('pending_review', 'confirmed', 'assigned_to_job', 'cancelled')`) | `'pending_review'` | Lifecycle status |
| `ai_call_session_id` | `VARCHAR(100)` | NULL | None | Unique telephony/SIP call session ID |
| `ai_caller_phone` | `VARCHAR(25)` | NULL | None | Inbound caller caller-ID |
| `ai_detected_language` | `VARCHAR(10)` | NULL | None | Language identified by AI (`si` or `en`) |
| `ai_call_recording_url`| `TEXT` | NULL | None | Telephony audio recording URL |
| `ai_transcript` | `TEXT` | NULL | None | Speech-to-text transcript |
| `ai_confidence_score` | `NUMERIC(4, 3)` | NULL | None | AI extraction confidence (0.000 to 1.000) |
| `cancellation_reason` | `TEXT` | NULL | None | If cancelled prior to dispatch |
| `notes` | `TEXT` | NULL | None | Dispatcher remarks |
| `created_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Dispatcher who logged booking (NULL for AI) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.8 Table: `jobs`
- **Purpose**: Central operational trip execution entity. Retains job date, vehicle compatibility, driver assignment/acceptance, trip execution, failure tracking, and dual price retention.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique job ID |
| `job_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `JOB-2026-00318`) |
| `booking_id` | `UUID` | UNIQUE, NOT NULL, FK -> `bookings(id)` ON DELETE RESTRICT | None | Originating customer booking |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Billed customer |
| `vehicle_id` | `UUID` | NOT NULL, FK -> `vehicles(id)` ON DELETE RESTRICT | None | Assigned gully bowser |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Assigned bowser driver |
| `helper_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Assigned helper / crew member |
| `disposal_site_id` | `UUID` | NOT NULL, FK -> `disposal_sites(id)` ON DELETE RESTRICT | None | Target municipal discharge facility |
| `pricing_rule_id` | `UUID` | NOT NULL, FK -> `pricing_rules(id)` ON DELETE RESTRICT | None | Active pricing rule applied |
| `scheduled_date` | `DATE` | NOT NULL | None | Operational Job Date (accrual revenue date) |
| `scheduled_time_slot` | `VARCHAR(30)` | NOT NULL | None | Time window |
| `original_quoted_price_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`original_quoted_price_lkr >= 0`) | None | Quoted price at booking creation |
| `final_agreed_price_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`final_agreed_price_lkr >= 0`) | None | Final price billed |
| `price_adjustment_reason`| `TEXT` | NULL | None | Required if `final_agreed_price_lkr != original_quoted_price_lkr` |
| `driver_acceptance_status`| `VARCHAR(20)`| NOT NULL, CHECK (`driver_acceptance_status IN ('assigned', 'accepted', 'rejected')`) | `'assigned'` | Driver dispatch acknowledgement |
| `driver_rejection_reason`| `TEXT` | NULL | None | Reason logged if driver rejects trip |
| `status` | `VARCHAR(30)` | NOT NULL, CHECK (`status IN ('scheduled', 'driver_accepted', 'en_route_pickup', 'arrived_at_site', 'suction_in_progress', 'suction_completed', 'en_route_disposal', 'disposal_in_progress', 'job_completed', 'failed', 'cancelled')`) | `'scheduled'` | Real-time execution status |
| `failure_reason` | `VARCHAR(50)` | NULL, CHECK (`failure_reason IN ('road_blocked_too_narrow', 'hose_length_insufficient', 'customer_unreachable', 'customer_cancelled_on_arrival', 'solidified_sludge_unpumpable', 'vehicle_breakdown', 'disposal_site_closed', 'other')`) | NULL | Structured failure code |
| `failure_notes` | `TEXT` | NULL | None | Detailed description of failure |
| `cancellation_fee_lkr` | `NUMERIC(10, 2)`| NOT NULL | `0.00` | Callout fee charged if customer cancels on arrival |
| `start_odometer` | `INTEGER` | NULL, CHECK (`start_odometer >= 0`) | None | Odometer upon leaving yard |
| `end_odometer` | `INTEGER` | NULL, CHECK (`end_odometer >= start_odometer`) | None | Odometer upon returning to yard |
| `total_km_travelled` | `INTEGER` | GENERATED ALWAYS AS (`end_odometer - start_odometer`) STORED | NULL | Computed total distance in KM |
| `actual_waste_liters` | `INTEGER` | NULL, CHECK (`actual_waste_liters > 0`) | None | Actual volume sucked into tank |
| `actual_hose_deployed_meters`| `INTEGER`| NULL | `30` | Actual hose length deployed on site |
| `driver_notes` | `TEXT` | NULL | None | Driver field remarks |
| `customer_feedback_rating`| `SMALLINT`| NULL, CHECK (`customer_feedback_rating BETWEEN 1 AND 5`) | NULL | Customer satisfaction rating |
| `customer_signature_url`| `TEXT` | NULL | None | Customer digital signature image/SVG URL |
| `started_at` | `TIMESTAMPTZ` | NULL | None | Time driver embarked on trip |
| `completed_at` | `TIMESTAMPTZ` | NULL | None | Time job reached completion or failure |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record created |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record updated |

#### 2.9 Table: `job_stages`
- **Purpose**: High-resolution GPS and photographic milestone log during trip execution.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique stage entry ID |
| `job_id` | `UUID` | NOT NULL, FK -> `jobs(id)` ON DELETE CASCADE | None | Linked operational job |
| `stage_name` | `VARCHAR(30)` | NOT NULL, CHECK (`stage_name IN ('dispatched', 'arrived_at_site', 'suction_started', 'suction_completed', 'arrived_at_dump', 'dump_completed', 'returned_to_yard')`) | None | Operational stage milestone |
| `recorded_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Precise timestamp |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | Device GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | Device GPS longitude |
| `photo_urls` | `TEXT[]` | NOT NULL | `ARRAY[]::TEXT[]` | Array of photo URLs uploaded to Supabase Storage |
| `notes` | `TEXT` | NULL | None | Stage remarks |

---

### Module 6: Billing, Invoicing & Multi-Job Payment Allocations

#### 2.10 Table: `invoices`
- **Purpose**: Formal billing records in Sri Lankan Rupees (LKR) with tax flexibility, tracking cleared collections, pending uncleared cheques, and outstanding balances.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique invoice ID |
| `invoice_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `INV-2026-00215`) |
| `job_id` | `UUID` | UNIQUE, NOT NULL, FK -> `jobs(id)` ON DELETE RESTRICT | None | Operational job billed |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Customer debtor |
| `subtotal_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`subtotal_lkr >= 0`) | None | Sum of all line items before tax |
| `discount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`discount_lkr >= 0`) | `0.00` | Authorized manager discount |
| `is_tax_applicable` | `BOOLEAN` | NOT NULL | `FALSE` | Toggle for VAT/SSCL on corporate invoices |
| `tax_rate_percent` | `NUMERIC(5, 2)` | NOT NULL, CHECK (`tax_rate_percent >= 0`) | `0.00` | Applicable tax % (e.g. 18.00% VAT, 2.5% SSCL) |
| `tax_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`tax_amount_lkr >= 0`) | `0.00` | Calculated tax in LKR |
| `total_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_amount_lkr >= 0`) | None | Net payable amount in LKR |
| `cleared_paid_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`cleared_paid_amount_lkr >= 0`) | `0.00` | Bank-cleared funds received (cash, transfer, cleared cheque) |
| `pending_cheque_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`pending_cheque_amount_lkr >= 0`)| `0.00` | Active allocations from cheques in `received`/`deposited` status |
| `balance_due_lkr` | `NUMERIC(12, 2)`| NOT NULL | None | Outstanding unpaid balance (`total_amount_lkr - cleared_paid_amount_lkr`) |
| `payment_status` | `VARCHAR(30)` | NOT NULL, CHECK (`payment_status IN ('unpaid', 'partially_paid', 'pending_cheque_clearance', 'paid', 'overdue', 'written_off')`) | `'unpaid'` | Calculated collection status |
| `due_date` | `DATE` | NOT NULL | None | Due date based on customer credit terms |
| `issued_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Invoice issuance timestamp |
| `customer_signature_url`| `TEXT` | NULL | None | Signed proof of invoice acceptance |
| `manager_signature_url` | `TEXT` | NULL | None | Authorized company signatory |
| `notes` | `TEXT` | NULL | None | Payment instructions / bank details |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.11 Table: `invoice_items`
- **Purpose**: Itemized billing breakdown supporting flexible calculations (base suction, extra hose lengths, distance surcharges, municipal dumping gate fee pass-through).

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Item ID |
| `invoice_id` | `UUID` | NOT NULL, FK -> `invoices(id)` ON DELETE CASCADE | None | Associated invoice |
| `item_description` | `VARCHAR(200)` | NOT NULL | None | Item name in Sinhala / English |
| `item_type` | `VARCHAR(30)` | NOT NULL, CHECK (`item_type IN ('base_suction_fee', 'distance_surcharge', 'extra_hose_charge', 'municipal_dump_fee', 'emergency_surcharge', 'cancellation_fee', 'other')`) | `'base_suction_fee'` | Item classification |
| `quantity` | `NUMERIC(8, 2)` | NOT NULL, CHECK (`quantity > 0`) | `1.00` | Units (e.g. loads, meters, KM) |
| `unit_price_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`unit_price_lkr >= 0`) | None | Rate per unit in LKR |
| `total_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_lkr >= 0`) | None | Line total (`quantity * unit_price_lkr`) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.12 Table: `payments` (Actual Payment Receipts)
- **Purpose**: Master ledger of physical and electronic monetary receipts (money received from a customer via cash, bank transfer, or cheque).

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique payment receipt ID |
| `receipt_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `REC-2026-00412`) |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Customer remitting payment |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash', 'bank_transfer', 'cheque')`) | `'cash'` | Remittance method |
| `total_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_amount_lkr > 0`) | None | Total gross payment received in LKR |
| `allocated_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`allocated_amount_lkr >= 0 AND allocated_amount_lkr <= total_amount_lkr`) | `0.00` | Sum of all active allocations to jobs |
| `unallocated_amount_lkr`| `NUMERIC(12, 2)`| GENERATED ALWAYS AS (`total_amount_lkr - allocated_amount_lkr`) STORED | NULL | Remaining unapplied customer credit balance |
| `payment_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Actual date funds or cheque handed over |
| `collected_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver or Manager who accepted payment |
| `bank_name` | `VARCHAR(100)` | NULL | None | Payer or receiving bank |
| `transaction_reference`| `VARCHAR(100)` | NULL | None | Bank transfer transaction slip reference code |
| `cheque_number` | `VARCHAR(50)` | NULL | None | Physical cheque number (mandatory for cheques) |
| `cheque_received_date` | `DATE` | NULL | None | Date cheque was physically received |
| `cheque_bank` | `VARCHAR(100)` | NULL | None | Issuing bank branch printed on cheque |
| `cheque_amount` | `NUMERIC(12, 2)`| NULL, CHECK (`cheque_amount > 0`) | None | Face value written on cheque |
| `cheque_deposit_date` | `DATE` | NULL | None | Date cheque deposited into bank account |
| `cheque_clearance_date`| `DATE` | NULL | None | Date cheque funds were cleared and credited |
| `cheque_status` | `VARCHAR(25)` | NULL, CHECK (`cheque_status IN ('received', 'deposited', 'cleared', 'bounced')`) | NULL | Cheque processing state machine |
| `cheque_bounce_reason`| `TEXT` | NULL | None | Reason code if bounced |
| `cheque_bounce_date` | `DATE` | NULL | None | Date notification of dishonor was received |
| `accounting_status` | `VARCHAR(25)` | NOT NULL, CHECK (`accounting_status IN ('funds_pending', 'funds_cleared', 'funds_reversed', 'voided')`) | `'funds_cleared'` | Funds availability (`funds_pending` for uncleared cheques) |
| `proof_document_url` | `TEXT` | NULL | None | Photo of cash voucher, bank slip, or physical cheque |
| `is_verified_by_manager`| `BOOLEAN`| NOT NULL | `FALSE` | Management audit verification |
| `verified_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Manager auditor |
| `verified_at` | `TIMESTAMPTZ` | NULL | None | Verification timestamp |
| `notes` | `TEXT` | NULL | None | Payment remarks / special instructions |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.13 Table: `payment_allocations` (Bridge Between Payments & Jobs)
- **Purpose**: Handles both **Individual Job Payments** (many allocations to one job) and **Multi-Job Bulk Payments** (one payment allocated across several jobs of the same customer).

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique allocation ID |
| `allocation_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence code (e.g. `ALC-2026-00912`) |
| `payment_id` | `UUID` | NOT NULL, FK -> `payments(id)` ON DELETE RESTRICT | None | Source payment receipt |
| `job_id` | `UUID` | NOT NULL, FK -> `jobs(id)` ON DELETE RESTRICT | None | Operational job receiving credit |
| `invoice_id` | `UUID` | NOT NULL, FK -> `invoices(id)` ON DELETE RESTRICT | None | Billed invoice receiving settlement |
| `allocated_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`allocated_amount_lkr > 0`) | None | Portioned amount in LKR applied to this job |
| `allocation_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date allocation was applied |
| `allocated_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Manager who performed allocation |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('active', 'reversed')`) | `'active'` | Allocation status (`reversed` if cheque bounces) |
| `is_cross_customer_override`| `BOOLEAN`| NOT NULL | `FALSE` | Explicit flag if paying for a sister/subsidiary company |
| `override_authorization_notes`| `TEXT`| NULL | None | Required explanation if cross-customer allocation |
| `override_approved_by_id`| `UUID` | NULL, FK -> `profiles(id)` | None | Admin who authorized cross-customer payment |
| `reversal_reason` | `TEXT` | NULL | None | Logged if allocation is reversed (e.g. cheque bounce) |
| `reversed_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Staff who executed reversal |
| `reversed_at` | `TIMESTAMPTZ` | NULL | None | Reversal timestamp |
| `notes` | `TEXT` | NULL | None | General remarks |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.14 Table: `cash_handovers`
- **Purpose**: Manages end-of-day driver cash settlement. Reconciles cash collected by drivers from household clients against physical cash handed over to the yard manager.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique handover ID |
| `handover_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence code (e.g. `HND-2026-00084`) |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver handing over cash |
| `manager_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Manager receiving and auditing cash |
| `handover_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date of settlement |
| `total_cash_collected_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_cash_collected_lkr >= 0`) | None | System-tallied cash from driver's trips |
| `cash_handed_over_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`cash_handed_over_lkr >= 0`) | None | Physical currency counted by manager |
| `discrepancy_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | `cash_handed_over_lkr - total_cash_collected_lkr` |
| `discrepancy_reason` | `TEXT` | NULL | None | Explanation if cash is short or over |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('pending_manager_count', 'verified_match', 'verified_with_shortage', 'disputed')`) | `'pending_manager_count'` | Reconciliation status |
| `driver_signed_at` | `TIMESTAMPTZ` | NULL | None | Driver digital acknowledgement |
| `manager_signed_at` | `TIMESTAMPTZ` | NULL | None | Manager physical count confirmation |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 7: Fuel Monitoring & Configurable Operating Expenses

#### 2.15 Table: `fuel_logs`
- **Purpose**: Multi-point photographic evidence monitoring bowser diesel consumption, pump meters, odometer readings, and fuel economy.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique fuel log ID |
| `vehicle_id` | `UUID` | NOT NULL, FK -> `vehicles(id)` ON DELETE RESTRICT | None | Bowser refueled |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver pumping diesel |
| `fill_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Refueling date |
| `odometer_reading` | `INTEGER` | NOT NULL, CHECK (`odometer_reading >= 0`) | None | Bowser odometer reading at pump |
| `liters_filled` | `NUMERIC(6, 2)` | NOT NULL, CHECK (`liters_filled > 0`) | None | Liters of Auto Diesel pumped |
| `cost_per_liter_lkr` | `NUMERIC(6, 2)` | NOT NULL, CHECK (`cost_per_liter_lkr > 0`) | None | Price per liter in LKR |
| `total_cost_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`total_cost_lkr > 0`) | None | Total fuel bill in LKR |
| `fuel_station_name` | `VARCHAR(150)` | NOT NULL | None | Station (CEYPETCO, Lanka IOC, Sinopec) |
| `fuel_gauge_before_photo_url`| `TEXT`| NOT NULL | None | Photo of dashboard needle before fill |
| `fuel_gauge_after_photo_url` | `TEXT`| NOT NULL | None | Photo of dashboard needle after fill |
| `pump_meter_photo_url` | `TEXT` | NOT NULL | None | Photo of dispenser screen |
| `odometer_photo_url` | `TEXT` | NOT NULL | None | Photo of instrument cluster odometer |
| `receipt_slip_photo_url`| `TEXT` | NOT NULL | None | Photo of printed POS receipt |
| `is_full_tank` | `BOOLEAN` | NOT NULL | `TRUE` | Whether tank was topped to full |
| `calculated_km_per_liter`| `NUMERIC(5, 2)`| NULL | None | Calculated fuel economy |
| `is_verified` | `BOOLEAN` | NOT NULL | `FALSE` | Management verification |
| `verified_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Manager auditor |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.16 Table: `expense_categories` (Configurable Chart of Accounts)
- **Purpose**: Configurable taxonomy of business expense types governing accounting classification and baseline tax deductibility.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique category ID |
| `category_code` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | e.g. `DIESEL_FUEL`, `DRIVER_SALARY`, `ENGINE_OVERHAUL`, `PUNCTURE_REPAIR` |
| `name_en` | `VARCHAR(150)` | NOT NULL | None | Category name in English |
| `name_si` | `VARCHAR(150)` | NOT NULL | None | Category name in Sinhala (සිංහල) |
| `default_tax_treatment`| `VARCHAR(40)` | NOT NULL, CHECK (`default_tax_treatment IN ('potentially_deductible', 'non_deductible', 'capital_expenditure', 'capital_allowance_eligible', 'requires_accountant_review')`) | `'requires_accountant_review'` | Baseline statutory tax classification |
| `requires_vehicle_link`| `BOOLEAN` | NOT NULL | `FALSE` | Enforces vehicle reference for fleet repairs |
| `description` | `TEXT` | NULL | None | Detailed guidance for bookkeepers and managers |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active category toggle |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.17 Table: `expenses`
- **Purpose**: Operational and capital expenditure records supporting supplier details, proof images, tax treatment tags, and accountant sign-off.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique expense ID |
| `expense_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `EXP-2026-00412`) |
| `category_id` | `UUID` | NOT NULL, FK -> `expense_categories(id)` ON DELETE RESTRICT | None | Configurable expense category |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Sri Lankan tax year (1 Apr - 31 Mar) |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Associated vehicle (mandatory for repairs) |
| `job_id` | `UUID` | NULL, FK -> `jobs(id)` ON DELETE SET NULL | None | Associated job (e.g. dump gate fee) |
| `expense_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Actual transaction date |
| `amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`amount_lkr > 0`) | None | Expense amount in Sri Lankan Rupees |
| `supplier_name` | `VARCHAR(150)` | NOT NULL | None | Vendor / Workshop / Fuel Station name |
| `supplier_tin` | `VARCHAR(30)` | NULL | None | Supplier Taxpayer Identification Number |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash', 'bank_transfer', 'cheque', 'company_card')`) | `'cash'` | Settlement method |
| `description` | `TEXT` | NOT NULL | None | Detailed reason in Sinhala or English |
| `receipt_document_url` | `TEXT` | NOT NULL | None | Photo/scan of printed invoice, bill, or ticket |
| `recorded_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Staff who recorded the transaction |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('pending_approval', 'approved', 'rejected', 'reimbursed')`) | `'pending_approval'` | Management operational approval |
| `approved_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Manager/Admin who approved payment |
| `approved_at` | `TIMESTAMPTZ` | NULL | None | Approval timestamp |
| `tax_treatment_status`| `VARCHAR(40)` | NOT NULL, CHECK (`tax_treatment_status IN ('potentially_deductible', 'non_deductible', 'capital_expenditure', 'capital_allowance_eligible', 'requires_accountant_review')`) | `'requires_accountant_review'` | Current statutory tax status |
| `accountant_notes` | `TEXT` | NULL | None | Notes from qualified accountant |
| `is_accountant_approved`| `BOOLEAN`| NOT NULL | `FALSE` | Accountant audit sign-off |
| `accountant_reviewed_by_id`| `UUID`| NULL, FK -> `profiles(id)` | None | Accountant who verified tax treatment |
| `accountant_reviewed_at`| `TIMESTAMPTZ`| NULL | None | Review timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 8: Commercial Financing & Business Loans

#### 2.18 Table: `business_loans`
- **Purpose**: Tracks commercial bowser vehicle financing, leases, and bank loans, establishing separation between principal and interest.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique loan ID |
| `loan_reference_no` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | e.g. `LOAN-BOC-BOW-01` |
| `financial_institution`| `VARCHAR(150)`| NOT NULL | None | Lending bank (e.g. Bank of Ceylon, Commercial Leasing) |
| `loan_purpose` | `VARCHAR(150)` | NOT NULL | None | e.g. "Acquisition of 6,000L Gully Bowser WP NA-4521" |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Linked commercial bowser vehicle |
| `principal_amount_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`principal_amount_lkr > 0`) | None | Total loan principal borrowed in LKR |
| `annual_interest_rate_pct`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`annual_interest_rate_pct >= 0`)| None | Nominal annual interest rate |
| `loan_start_date` | `DATE` | NOT NULL | None | Date loan facility commenced |
| `loan_end_date` | `DATE` | NOT NULL | None | Scheduled maturity date |
| `monthly_installment_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`monthly_installment_lkr > 0`)| None | Contractual monthly installment |
| `current_principal_balance_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`current_principal_balance_lkr >= 0`)| None | Outstanding principal balance |
| `loan_agreement_doc_url`| `TEXT` | NOT NULL | None | Scan of signed bank loan agreement |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('active', 'fully_settled', 'restructured')`) | `'active'` | Facility state |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.19 Table: `loan_repayments`
- **Purpose**: Records individual monthly loan installments with mandatory separation between non-deductible principal repayment and tax-deductible interest.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique repayment ID |
| `repayment_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `LRP-2026-00023`) |
| `loan_id` | `UUID` | NOT NULL, FK -> `business_loans(id)` ON DELETE RESTRICT | None | Associated loan facility |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Sri Lankan tax year (1 Apr - 31 Mar) |
| `payment_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date installment was debited |
| `total_installment_paid_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_installment_paid_lkr > 0`)| None | Total bank debit in LKR |
| `principal_portion_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`principal_portion_lkr >= 0`) | None | Balance sheet reduction (Non-deductible for tax) |
| `interest_portion_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`interest_portion_lkr >= 0`) | None | Legitimate tax-deductible finance cost (Section 12) |
| `bank_charges_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`bank_charges_lkr >= 0`) | `0.00` | Processing / direct debit charges |
| `bank_statement_slip_url`| `TEXT` | NOT NULL | None | Bank advice / statement proof |
| `recorded_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Staff who recorded entry |
| `is_verified_by_accountant`| `BOOLEAN`| NOT NULL | `FALSE` | Accountant audit sign-off |
| `accountant_verified_by_id`| `UUID`| NULL, FK -> `profiles(id)` | None | Accountant auditor |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**:
  - `CHECK (total_installment_paid_lkr = principal_portion_lkr + interest_portion_lkr + bank_charges_lkr)`

---

### Module 9: Proprietor Personal Drawings & Multi-Source Global Incomes

#### 2.20 Table: `proprietor_drawings`
- **Purpose**: Strictly isolates personal drawings and living expenses of the sole proprietor from deductible business operating expenses.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique drawing ID |
| `drawing_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `DRW-2026-00045`) |
| `proprietor_profile_id`| `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Sole proprietor profile |
| `drawing_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date funds withdrawn |
| `amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`amount_lkr > 0`) | None | Withdrawn amount in LKR |
| `disbursement_method` | `VARCHAR(25)` | NOT NULL, CHECK (`disbursement_method IN ('cash_draw', 'bank_transfer_to_personal', 'personal_expense_paid_by_business')`) | `'bank_transfer_to_personal'` | Method of drawing |
| `business_bank_account`| `VARCHAR(100)`| NOT NULL | None | DW Transport bank account debited |
| `description` | `TEXT` | NOT NULL | None | Description (e.g. "Personal living expenses", "Private tuition") |
| `tax_classification` | `VARCHAR(40)` | NOT NULL | `'equity_drawing_strictly_non_deductible'` | Invariable tax tag |
| `voucher_doc_url` | `TEXT` | NULL | None | Cheque counterfoil or bank transfer slip |
| `recorded_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Manager / Proprietor logging draw |
| `is_reconciled` | `BOOLEAN` | NOT NULL | `FALSE` | Accountant reconciliation flag |
| `reconciled_by_accountant_id`| `UUID`| NULL, FK -> `profiles(id)` | None | Accountant reviewer |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.21 Table: `proprietor_other_incomes`
- **Purpose**: Aggregates external, non-business income streams of the sole proprietor (employment, investments, rentals, other) required for individual tax computation under the Inland Revenue Act.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique income record ID |
| `proprietor_profile_id`| `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Sole proprietor profile |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Sri Lankan tax year (1 Apr - 31 Mar) |
| `income_source_type` | `VARCHAR(30)` | NOT NULL, CHECK (`income_source_type IN ('employment', 'investment_interest', 'investment_dividends', 'rental_property', 'other_income')`) | None | Statutory income classification |
| `gross_amount_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`gross_amount_lkr > 0`) | None | Total gross income received |
| `wht_ait_deducted_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`wht_ait_deducted_lkr >= 0`) | `0.00` | Advance Income Tax / WHT deducted at source |
| `allowable_expenses_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`allowable_expenses_lkr >= 0`) | `0.00` | Deductions directly incurred (e.g. 25% rates on rental) |
| `net_assessable_income_lkr`| `NUMERIC(14, 2)`| GENERATED ALWAYS AS (`gross_amount_lkr - allowable_expenses_lkr`) STORED | NULL | Net assessable amount |
| `source_description` | `TEXT` | NOT NULL | None | e.g. "BOC Fixed Deposit Interest Certificate 2025/26" |
| `document_proof_url` | `TEXT` | NOT NULL | None | Bank certificate, dividend counterfoil, rental agreement |
| `is_reviewed_by_accountant`| `BOOLEAN`| NOT NULL | `FALSE` | Accountant audit sign-off |
| `accountant_notes` | `TEXT` | NULL | None | Accountant commentary |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 10: Tax Years, Capital Allowances, Adjustments & Computations

#### 2.22 Table: `tax_year_configs`
- **Purpose**: Defines statutory Sri Lankan tax years (1 April to 31 March) with configurable personal relief, corporate tax rates, and progressive individual brackets under the Inland Revenue Act.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique tax year ID |
| `year_of_assessment` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | e.g. `2024/2025`, `2025/2026`, `2026/2027` |
| `start_date` | `DATE` | NOT NULL | None | Statutory start date (Always `01 April`) |
| `end_date` | `DATE` | NOT NULL | None | Statutory end date (Always `31 March` next year) |
| `corporate_tax_rate_percent`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`corporate_tax_rate_percent >= 0`) | `30.00` | Standard corporate tax rate % |
| `personal_relief_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`personal_relief_lkr >= 0`) | `1200000.00` | Standard statutory annual relief (LKR 1.2M) |
| `individual_tax_brackets` | `JSONB` | NOT NULL | None | Progressive tax brackets table (JSON array) |
| `is_closed` | `BOOLEAN` | NOT NULL | `FALSE` | Tax year locked after final return filing |
| `locked_at` | `TIMESTAMPTZ` | NULL | None | Lock timestamp |
| `locked_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Accountant / Admin who locked tax year |
| `notes` | `TEXT` | NULL | None | Inland Revenue circular notes and gazette references |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**:
  - `CHECK (end_date > start_date)`

#### 2.23 Table: `capital_assets` (Asset Register)
- **Purpose**: Formal fixed asset register tracking gully bowser trucks, high-vacuum pumps, plant, and equipment for statutory capital allowances.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique asset ID |
| `asset_code` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | Asset tag (e.g. `AST-BOW-001`, `AST-PUMP-004`) |
| `asset_name` | `VARCHAR(150)` | NOT NULL | None | Description (e.g. "Isuzu 6,000L Gully Bowser Truck") |
| `asset_class` | `VARCHAR(50)` | NOT NULL, CHECK (`asset_class IN ('commercial_vehicle', 'plant_and_machinery', 'tools_and_equipment', 'office_equipment_computers', 'buildings_structures')`) | `'commercial_vehicle'` | Statutory asset classification |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Linked vehicle if asset is a gully bowser |
| `purchase_date` | `DATE` | NOT NULL | None | Date acquired and brought into operational use |
| `acquisition_cost_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`acquisition_cost_lkr > 0`) | None | Total capital acquisition cost in LKR |
| `salvage_value_lkr` | `NUMERIC(12, 2)`| NOT NULL | `0.00` | Estimated residual scrap value |
| `capital_allowance_rate_pct`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`capital_allowance_rate_pct > 0`) | `20.00` | Statutory rate (20% p.a. for commercial vehicles = 5 yrs) |
| `accounting_depreciation_rate_pct`| `NUMERIC(5, 2)`| NOT NULL | `20.00` | Financial accounting depreciation rate |
| `supplier_name` | `VARCHAR(150)` | NOT NULL | None | Vendor / Importer / Dealership |
| `invoice_proof_url` | `TEXT` | NOT NULL | None | Official purchase invoice / customs bill of entry |
| `disposal_date` | `DATE` | NULL | None | Date sold, decommissioned, or scrapped |
| `disposal_proceeds_lkr`| `NUMERIC(14, 2)`| NULL | None | Realized selling price upon disposal |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('in_service', 'fully_depreciated', 'disposed', 'scrapped')`) | `'in_service'` | Asset lifecycle state |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.24 Table: `capital_allowance_schedules`
- **Purpose**: Annual statutory capital allowance depreciation schedule per asset per Sri Lankan tax year (Inland Revenue Act No. 24 of 2017).

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique schedule ID |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Year of Assessment |
| `asset_id` | `UUID` | NOT NULL, FK -> `capital_assets(id)` ON DELETE RESTRICT | None | Scheduled asset |
| `tax_wdv_start_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`tax_wdv_start_lkr >= 0`) | None | Tax Written Down Value at 01 April |
| `additions_during_year_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`additions_during_year_lkr >= 0`)| `0.00` | New capital additions in this tax year |
| `disposals_during_year_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`disposals_during_year_lkr >= 0`)| `0.00` | Tax WDV of assets disposed |
| `capital_allowance_claimed_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`capital_allowance_claimed_lkr >= 0`)| None | Legally deductible capital allowance for the year |
| `balancing_charge_allowance_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Balancing adjustment on disposal (+ charge / - allowance) |
| `tax_wdv_end_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`tax_wdv_end_lkr >= 0`) | None | Tax Written Down Value carried forward at 31 March |
| `is_reviewed_by_accountant`| `BOOLEAN`| NOT NULL | `FALSE` | Accountant audit sign-off |
| `accountant_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Qualified accountant |
| `notes` | `TEXT` | NULL | None | Specific computation notes |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**:
  - `UNIQUE (tax_year_id, asset_id)`

#### 2.25 Table: `tax_adjustments`
- **Purpose**: Formal ledger of professional tax adjustments reconciling financial accounting profit to statutory taxable business income.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique adjustment ID |
| `adjustment_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | e.g. `ADJ-2026-00015` |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Applicable tax year |
| `adjustment_type` | `VARCHAR(40)` | NOT NULL, CHECK (`adjustment_type IN ('add_back_non_deductible', 'add_back_accounting_depreciation', 'deduct_statutory_capital_allowance', 'deduct_exempt_income', 'timing_difference_adjustment', 'other_statutory_adjustment')`) | None | Nature of tax reconciliation item |
| `amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`amount_lkr > 0`) | None | Adjustment amount in LKR |
| `description` | `TEXT` | NOT NULL | None | Detailed statutory basis (e.g. "Add back traffic spot fines under Section 10") |
| `inland_revenue_act_section`| `VARCHAR(50)` | NULL | None | Relevant section of Inland Revenue Act No. 24 of 2017 |
| `supporting_document_url`| `TEXT` | NULL | None | Uploaded schedule, receipt, or accountant memo |
| `approval_status` | `VARCHAR(20)` | NOT NULL, CHECK (`approval_status IN ('draft', 'approved_by_accountant', 'rejected')`) | `'draft'` | Review state |
| `reviewed_by_accountant_id`| `UUID`| NULL, FK -> `profiles(id)` | None | Accountant who approved adjustment |
| `reviewed_at` | `TIMESTAMPTZ` | NULL | None | Date and time approved |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.26 Table: `annual_tax_computations`
- **Purpose**: Master statutory annual tax return computation sheet aggregating business net profit, statutory adjustments, capital allowances, and external proprietor incomes into total taxable income and final tax liability.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique computation ID |
| `computation_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `TC-2025/26-001`) |
| `proprietor_profile_id`| `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Sole proprietor |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Year of Assessment |
| `business_gross_revenue_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`business_gross_revenue_lkr >= 0`)| None | 100% of real invoiced job revenue |
| `business_allowable_expenses_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`business_allowable_expenses_lkr >= 0`)| None | Verified deductible operating costs |
| `business_loan_interest_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`business_loan_interest_lkr >= 0`)| `0.00` | Deductible business loan interest (Section 12) |
| `tax_adjustments_net_lkr`| `NUMERIC(14, 2)`| NOT NULL | `0.00` | Net statutory add-backs minus allowances |
| `net_business_taxable_income_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | Adjusted net profit from DW Transport |
| `employment_income_lkr` | `NUMERIC(14, 2)`| NOT NULL | `0.00` | External employment income |
| `investment_income_lkr` | `NUMERIC(14, 2)`| NOT NULL | `0.00` | External interest & dividend income |
| `rental_income_lkr` | `NUMERIC(14, 2)`| NOT NULL | `0.00` | External net rental income |
| `other_income_lkr` | `NUMERIC(14, 2)`| NOT NULL | `0.00` | Miscellaneous assessable income |
| `total_assessable_income_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | Sum of business + external incomes |
| `statutory_personal_relief_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`statutory_personal_relief_lkr >= 0`)| `1200000.00` | Standard annual relief |
| `statutory_qualifying_payments_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Approved donations & pension contributions |
| `taxable_income_lkr` | `NUMERIC(14, 2)`| NOT NULL, CHECK (`taxable_income_lkr >= 0`) | None | Net assessable minus reliefs |
| `gross_income_tax_payable_lkr`| `NUMERIC(14, 2)`| NOT NULL, CHECK (`gross_income_tax_payable_lkr >= 0`)| None | Computed tax under progressive brackets |
| `advance_income_tax_paid_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | WHT / AIT withheld at source |
| `quarterly_installments_paid_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Self-assessment tax installments paid |
| `final_tax_balance_due_lkr`| `NUMERIC(14, 2)`| NOT NULL | None | Remaining liability (+ due / - refund) |
| `computation_status` | `VARCHAR(25)` | NOT NULL, CHECK (`computation_status IN ('draft', 'accountant_reviewed', 'approved_by_proprietor', 'filed_with_ird')`) | `'draft'` | Review & filing state |
| `filing_date` | `DATE` | NULL | None | Official date lodged with Inland Revenue |
| `ird_acknowledgement_receipt_no`| `VARCHAR(50)`| NULL | None | Inland Revenue RAMIS e-filing reference |
| `prepared_by_accountant_id`| `UUID`| NULL, FK -> `profiles(id)` | None | Accountant preparer |
| `accountant_signed_at` | `TIMESTAMPTZ` | NULL | None | Accountant digital sign-off |
| `proprietor_signed_at` | `TIMESTAMPTZ` | NULL | None | Proprietor sign-off |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**:
  - `UNIQUE (proprietor_profile_id, tax_year_id)`

#### 2.27 Table: `tax_computation_line_items`
- **Purpose**: Step-by-step granular line items detailing the computation worksheet (schedules of income, add-backs, capital allowance deductions, and progressive rate bands).

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique line ID |
| `computation_id` | `UUID` | NOT NULL, FK -> `annual_tax_computations(id)` ON DELETE CASCADE | None | Linked annual computation |
| `line_sequence` | `INTEGER` | NOT NULL, CHECK (`line_sequence > 0`) | None | Ordering on official worksheet |
| `section_code` | `VARCHAR(40)` | NOT NULL, CHECK (`section_code IN ('business_income', 'disallowed_expenses_add_back', 'capital_allowances_deducted', 'other_income_sources', 'qualifying_payments', 'tax_bracket_tier', 'tax_credits_wht')`) | None | Schedule category |
| `line_description` | `VARCHAR(255)` | NOT NULL | None | Item label in Sinhala / English |
| `statutory_reference` | `VARCHAR(100)` | NULL | None | Inland Revenue Act reference (e.g. "Third Schedule") |
| `amount_lkr` | `NUMERIC(14, 2)`| NOT NULL | None | Itemized amount |
| `notes` | `TEXT` | NULL | None | Working notes |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `INDEX idx_comp_lines_comp (computation_id, line_sequence)`

#### 2.28 Table: `accountant_reviews`
- **Purpose**: Formal audit trail tracking independent review, verification, and professional sign-offs by certified accountants across expenses, assets, and tax returns.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique review entry ID |
| `review_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `REV-2026-00089`) |
| `tax_year_id` | `UUID` | NOT NULL, FK -> `tax_year_configs(id)` ON DELETE RESTRICT | None | Year of Assessment |
| `review_scope` | `VARCHAR(40)` | NOT NULL, CHECK (`review_scope IN ('expense_classification_audit', 'capital_allowance_verification', 'loan_interest_verification', 'annual_tax_computation_signoff', 'quarterly_advance_review')`) | None | Audit scope |
| `target_entity_type` | `VARCHAR(40)` | NOT NULL | None | e.g. `expenses`, `annual_tax_computations`, `capital_assets` |
| `target_entity_id` | `UUID` | NOT NULL | None | Primary key of audited record |
| `accountant_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Qualified accountant |
| `review_status` | `VARCHAR(20)` | NOT NULL, CHECK (`review_status IN ('approved', 'approved_with_adjustments', 'requires_documentation', 'rejected')`) | `'approved'` | Formal audit status |
| `professional_opinion`| `TEXT` | NOT NULL | None | Detailed audit findings and legal basis |
| `qualifications_and_membership_no`| `VARCHAR(100)`| NOT NULL | None | Certified membership details (CA Sri Lanka / CIMA / AAT) |
| `supporting_memo_url` | `TEXT` | NULL | None | PDF attachment of accountant working memo |
| `reviewed_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp of sign-off |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `INDEX idx_accountant_reviews_target (target_entity_type, target_entity_id)`

#### 2.29 Table: `compensation_rules`
- **Purpose**: Configurable, administrator-maintained salary and trip allowance compensation rules for drivers and helpers. Eliminates hardcoded payroll formulas.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique rule ID |
| `rule_name` | `VARCHAR(100)` | NOT NULL | None | e.g. "Standard Driver 2026 Package" |
| `target_role` | `VARCHAR(20)` | NOT NULL, CHECK (`target_role IN ('driver', 'helper')`) | `'driver'` | Target role |
| `monthly_base_salary_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`monthly_base_salary_lkr >= 0`) | `35000.00` | Fixed monthly base salary in LKR |
| `allowance_per_completed_load_lkr`| `NUMERIC(8, 2)`| NOT NULL, CHECK (`allowance_per_completed_load_lkr >= 0`) | `1200.00` | Allowance paid per successful bowser trip |
| `distance_bonus_per_km_lkr`| `NUMERIC(6, 2)`| NOT NULL | `15.00` | Per-KM incentive beyond standard radius |
| `night_trip_bonus_lkr` | `NUMERIC(8, 2)`| NOT NULL | `1000.00` | Extra allowance for late night emergencies |
| `sunday_poya_holiday_bonus_lkr`| `NUMERIC(8, 2)`| NOT NULL | `1500.00` | Extra incentive for working on Poya / holidays |
| `effective_start_date` | `DATE` | NOT NULL | None | Activation date |
| `effective_end_date` | `DATE` | NULL | None | Expiration date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active rule indicator |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.30 Table: `crew_settlements`
- **Purpose**: Monthly or fortnightly crew payroll statements aggregating base pay, completed load allowances, bonuses, and cash advance deductions.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Settlement ID |
| `settlement_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | e.g. `PAY-2026-05-DRV01` |
| `staff_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver or Helper employee |
| `compensation_rule_id` | `UUID` | NOT NULL, FK -> `compensation_rules(id)` ON DELETE RESTRICT | None | Calculation rule applied |
| `period_start_date` | `DATE` | NOT NULL | None | Payroll cycle start |
| `period_end_date` | `DATE` | NOT NULL | None | Payroll cycle end |
| `total_loads_completed`| `INTEGER` | NOT NULL, CHECK (`total_loads_completed >= 0`) | `0` | Number of verified loads |
| `base_salary_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`base_salary_amount_lkr >= 0`) | None | Base component |
| `trip_allowances_total_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`trip_allowances_total_lkr >= 0`)| None | Sum of per-trip allowances |
| `special_bonuses_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`special_bonuses_lkr >= 0`) | `0.00` | Night trips, Poya days, distance bonuses |
| `deductions_cash_advances_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`deductions_cash_advances_lkr >= 0`)| `0.00` | Cash advances taken by employee |
| `deductions_penalties_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`deductions_penalties_lkr >= 0`)| `0.00` | Cash collection shortages or damages |
| `net_payable_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | Final net payout |
| `payout_status` | `VARCHAR(20)` | NOT NULL, CHECK (`payout_status IN ('draft', 'approved_by_admin', 'disbursed')`) | `'draft'` | Payroll lifecycle status |
| `disbursed_payment_method`| `VARCHAR(20)`| NULL, CHECK (`disbursed_payment_method IN ('bank_transfer', 'cash', 'cheque')`) | NULL | Payout method |
| `disbursed_at` | `TIMESTAMPTZ` | NULL | None | Date and time funds transferred |
| `notes` | `TEXT` | NULL | None | Payroll breakdown notes |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.31 Table: `audit_logs`
- **Purpose**: Immutable governance and security audit trail tracking every operational mutation, tax adjustment, payment creation, loan repayment change, cheque bounce, and role override.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique log ID |
| `performed_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | User executing action |
| `action` | `VARCHAR(50)` | NOT NULL | None | `CREATE`, `UPDATE`, `TAX_COMPUTATION_SIGN`, `LOAN_REPAYMENT`, `PRICE_OVERRIDE` |
| `entity_table` | `VARCHAR(50)` | NOT NULL | None | Modified table name |
| `entity_id` | `UUID` | NOT NULL | None | Primary key of affected record |
| `old_data` | `JSONB` | NULL | None | Record snapshot before mutation |
| `new_data` | `JSONB` | NULL | None | Record snapshot after mutation |
| `ip_address` | `INET` | NULL | None | Originating IP |
| `user_agent` | `TEXT` | NULL | None | Client browser/mobile app identifier |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Immutable timestamp |

---

## 3. Advanced Payment Management & Accounting Invariants

### 3.1 Mode 1: Individual Job Payments & Partial Payments
- A customer job results in an invoice with `invoices.total_amount_lkr`.
- Customers may pay in installments (e.g. LKR 15,000 cash on site, and remaining LKR 15,000 via bank transfer 3 days later).
- Each payment receipt is recorded in `payments`.
- Each receipt generates a `payment_allocations` record linking `payment_id` to `invoice_id` and `job_id`.
- The job's scheduled date (`jobs.scheduled_date`), the invoice date (`invoices.issued_at`), and each partial payment received date (`payments.payment_date`) remain completely distinct in the database.

### 3.2 Mode 2: One Payment Allocated Across Multiple Jobs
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

### 3.3 Cheque Management & Accounting Invariants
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

---

## 4. Sole Proprietorship Tax Management & Inland Revenue Statutory Framework

### 4.1 Strict Separation: Business Income vs. Personal Drawings
- In a Sole Proprietorship in Sri Lanka, the business owner often takes money out for personal living expenses (Drawings / පුද්ගලික පරිභෝජනය).
- Under the Inland Revenue Act:
  - Personal drawings are an **equity reduction**, NOT an operational business expense.
  - Drawings are recorded strictly in `proprietor_drawings` (`tax_classification = 'equity_drawing_strictly_non_deductible'`).
  - Drawings are **strictly barred** from entering the profit and loss deduction stream, eliminating tax audit penalties.

### 4.2 Strict Separation: Loan Principal vs. Tax-Deductible Interest
- Commercial gully bowser trucks in Sri Lanka are typically financed via bank loans or leasing facilities (e.g. Bank of Ceylon, Commercial Leasing).
- Under Inland Revenue Act Section 12:
  - **Loan Principal Repayment** reduces a bank liability on the balance sheet and is **strictly non-deductible**.
  - **Loan Interest Paid** is legitimately deductible against business profits as a finance cost incurred in producing income.
  - Table `loan_repayments` enforces that every monthly installment is split into `principal_portion_lkr` and `interest_portion_lkr`, with supporting bank slips attached.

### 4.3 Capital Allowance Mechanics (Inland Revenue Act No. 24 of 2017)
- Commercial gully bowser trucks qualify as **Commercial Motor Vehicles / Plant & Machinery** under the Third Schedule of the Act.
- Standard capital allowance rate: **20% per annum** (5-year straight-line depreciation).
- The system automatically compiles the `capital_allowance_schedules` per asset:
  $$\text{Tax WDV End} = \text{Tax WDV Start} + \text{Additions} - \text{Disposals} - \text{Capital Allowance Claimed}$$
- Upon disposal of a bowser truck, a **Balancing Adjustment** is calculated:
  - If $\text{Proceeds} > \text{Tax WDV}$, a **Balancing Charge** is added to taxable income.
  - If $\text{Proceeds} < \text{Tax WDV}$, a **Balancing Allowance** is deducted from taxable income.

### 4.4 Global Proprietor Assessable Income Aggregation
Under Sri Lankan individual income tax law, a sole proprietor is taxed on their global assessable income. Table `annual_tax_computations` aggregates:
$$\begin{aligned}
\text{Total Assessable Income} =\;& \text{Net Adjusted Business Profit (DW Transport)} \\
&+\; \text{External Employment Income} \\
&+\; \text{Investment Income (Interest \& Dividends)} \\
&+\; \text{Net Rental Income from Properties} \\
&+\; \text{Other Assessable Incomes}
\end{aligned}$$
From this total, statutory personal relief (e.g. LKR 1,200,000) and qualifying payments are deducted to establish **Taxable Income**, which is then evaluated against the progressive marginal tax brackets configured for that Year of Assessment.

---

## 5. Comprehensive Financial & Tax Reporting Suite

The schema natively generates two complete suites of reports:

### 5.1 Suite A: Business Management Reports (Operating Reality)
1. **Completed Jobs & Operating Gross Revenue Report**: Aggregates all completed bowser trips (`jobs.status = 'job_completed'`), total liters pumped, and gross invoiced revenue by date, vehicle, and driver.
2. **Customer Invoices & Receivables Ledger**: Master debtor aging (Current 0–30, 31–60, 61–90, 90+ days).
3. **Actual Payment Collections Report (Cash Basis)**: Daily cash, bank transfer, and cleared cheque reconciliation.
4. **Comprehensive Operating Expenses Report**: Itemized breakdown across all expense categories.
5. **Monthly & Annual Management Profit and Loss Statement**: Unadjusted operational commercial profit.

### 5.2 Suite B: Statutory Tax Preparation Reports (Inland Revenue Compliance)
1. **Tax Computation Working Paper**: Detailed statutory reconciliation bridging accounting net profit to taxable income with statutory add-backs, loan interest deductions, and capital allowances.
2. **Expense Summary by Category & Deductibility Report**: Deductible vs. non-deductible vs. capitalized items with direct receipt links.
3. **Vehicle-Wise Expense & Maintenance Report**: Per-bowser fuel and maintenance cost audits.
4. **Capital Asset Register**: Full fixed asset inventory with acquisition documentation.
5. **Capital Allowance Schedule**: Annual tax depreciation matrix compliant with Sri Lankan rules.
6. **Annual Tax-Year Summary**: Consolidated gross business income, allowable deductions, personal relief, and estimated tax liability.
7. **Accountant Review & Sign-Off Report**: Formal audit log of all accountant verifications and adjustments.
8. **Export Engine**: One-click export to **PDF** (formal signed filing copies) and **Excel / CSV** (working papers for audit review).

---

## 6. Security, Row-Level Security (RLS) & Database Validation Rules

### 6.1 Row-Level Security (RLS) Policy Matrix (31 Tables)

| Table | `admin` (Owner) | `accountant` (Tax/Audit) | `manager` (Operations) | `driver` | `helper` |
|---|---|---|---|---|---|
| `profiles` | ALL | SELECT all; UPDATE self | SELECT all; UPDATE self | SELECT all; UPDATE self | SELECT self |
| `customers` | ALL | SELECT all | ALL | SELECT all | SELECT assigned |
| `vehicles` | ALL | SELECT all | ALL | SELECT all | SELECT assigned |
| `disposal_sites`| ALL | SELECT all | ALL | SELECT all | SELECT all |
| `service_zones` | ALL | SELECT all | ALL | SELECT active | SELECT active |
| `pricing_rules` | ALL | SELECT all | ALL | SELECT active | No access |
| `bookings` | ALL | SELECT all | ALL | SELECT assigned | No access |
| `jobs` | ALL | SELECT all | ALL | SELECT & UPDATE assigned | SELECT assigned |
| `job_stages` | ALL | SELECT all | ALL | SELECT & INSERT assigned | SELECT assigned |
| `invoices` | ALL | SELECT all | ALL | SELECT assigned | No access |
| `invoice_items` | ALL | SELECT all | ALL | SELECT assigned | No access |
| `payments` | ALL | SELECT all | ALL & VERIFY | INSERT cash on assigned job | No access |
| `payment_allocations`| ALL | SELECT all | ALL | SELECT assigned | No access |
| `cash_handovers`| ALL | SELECT all | ALL & VERIFY | SELECT & INSERT own | No access |
| `fuel_logs` | ALL | SELECT all | ALL & VERIFY | SELECT & INSERT own | No access |
| `expense_categories` | ALL | ALL | SELECT active | No access | No access |
| `expenses` | ALL | ALL & TAX APPROVE | INSERT & OPERATIONAL APPROVE | SELECT & INSERT own | No access |
| `business_loans`| ALL | ALL | SELECT only | No access | No access |
| `loan_repayments`| ALL | ALL & VERIFY | INSERT & VIEW | No access | No access |
| `proprietor_drawings`| ALL | ALL & RECONCILE | No access | No access | No access |
| `proprietor_other_incomes`| ALL | ALL | No access | No access | No access |
| `tax_year_configs`| ALL | ALL & LOCK | SELECT active | No access | No access |
| `capital_assets` | ALL | ALL | SELECT all | No access | No access |
| `capital_allowance_schedules`| ALL | ALL | SELECT all | No access | No access |
| `tax_adjustments`| ALL | ALL | SELECT only | No access | No access |
| `annual_tax_computations`| ALL | ALL | No access | No access | No access |
| `tax_computation_line_items`| ALL | ALL | No access | No access | No access |
| `accountant_reviews`| ALL | ALL | No access | No access | No access |
| `compensation_rules`| ALL | SELECT active | No access | No access | No access |
| `crew_settlements`| ALL | SELECT all | SELECT all | SELECT own | SELECT own |
| `audit_logs` | SELECT all | SELECT all | SELECT all | No access | No access |

---

## 7. Assumptions & Open Architectural Questions

### 7.1 Documented Assumptions
1. **Tax Year Alignment**: Adheres to the statutory Sri Lankan Year of Assessment (01 April to 31 March).
2. **Proprietor Status**: Configured for an individual sole proprietor taxed on global income, while remaining adaptable should DW Transport incorporate as a Private Limited Company (`Pvt Ltd`).
3. **Depreciation Rules**: Straight-line 20% annual capital allowance applied to commercial bowser vehicles pursuant to the Third Schedule of the Inland Revenue Act No. 24 of 2017.

### 7.2 Questions for Business Owner & Qualified Accountant Confirmation
1. **VAT & SSCL Thresholds**: Is DW Transport currently registered for VAT (18%) and Social Security Contribution Levy (2.5%), or is turnover currently below the statutory registration thresholds?
2. **Personal Asset Usage**: Are any personal vehicles or home offices partially used for DW Transport dispatching, where an agreed percentage of expenses can be apportioned?
3. **Advance Income Tax (AIT) Offsets**: Does DW Transport have withholding certificates for interest on bank deposits or contractor retentions to credit against quarterly self-assessment installments?

---

## 8. Complete Summary of Proposed Tables (31 Tables)

| # | Table Name | Purpose | Key Relationships |
|---|---|---|---|
| **1** | `profiles` | Staff accounts, roles & professional licenses | Extends `auth.users`; linked across all modules |
| **2** | `customers` | Household & corporate client directory (TIN, VAT) | 1:N with `bookings`, `invoices`, `payments` |
| **3** | `vehicles` | Bowser fleet, capacities, hose reach, access class | 1:N with `jobs`, `fuel_logs`, `expenses`, `capital_assets`, `business_loans` |
| **4** | `disposal_sites` | Municipal wastewater treatment & dump plants | 1:N with `jobs` |
| **5** | `service_zones` | Sri Lankan geographic service zones | 1:N with `pricing_rules` |
| **6** | `pricing_rules` | Configurable tariffs by zone, capacity & hose | 1:N with `jobs` |
| **7** | `bookings` | Inbound manual & AI voice requests | N:1 with `customers`, 1:1 with `jobs` |
| **8** | `jobs` | Core trip orders, driver dispatch & execution | Central operational pivot |
| **9** | `job_stages` | Timestamped GPS & photo milestone log | N:1 with `jobs` |
| **10** | `invoices` | Billing records, taxes, and balance tracking | 1:1 with `jobs`, 1:N with `invoice_items`, `payment_allocations` |
| **11** | `invoice_items` | Itemized charges (base, hose, KM, dump fee) | N:1 with `invoices` |
| **12** | `payments` | Actual payment receipts (cash, transfer, cheque) | N:1 with `customers`, 1:N with `payment_allocations` |
| **13** | `payment_allocations`| Portioned allocations linking payments to jobs/invoices| N:1 with `payments`, `jobs`, `invoices` |
| **14** | `cash_handovers` | Daily driver-to-manager cash reconciliation | N:1 with `profiles` (driver & manager) |
| **15** | `fuel_logs` | Diesel fill records with multi-angle photo proof | N:1 with `vehicles`, N:1 with `profiles` (driver) |
| **16** | `expense_categories` | Configurable chart of expense accounts & tax tags | 1:N with `expenses` |
| **17** | `expenses` | All operational & fleet costs with supplier proof | N:1 with `expense_categories`, `vehicles`, `tax_year_configs` |
| **18** | `business_loans` | Commercial financing facilities for bowser trucks | 1:N with `loan_repayments`, N:1 with `vehicles` |
| **19** | `loan_repayments` | Monthly loan installments (Principal vs Interest) | N:1 with `business_loans`, N:1 with `tax_year_configs` |
| **20** | `proprietor_drawings`| Personal drawings separated from business expenses| N:1 with `profiles` (proprietor) |
| **21** | `proprietor_other_incomes`| External income streams (employment, rent, interest)| N:1 with `profiles` (proprietor), N:1 with `tax_year_configs` |
| **22** | `tax_year_configs` | Sri Lankan tax year (1 Apr - 31 Mar) & tax rules | 1:N with `expenses`, `capital_allowance_schedules`, `tax_adjustments`, `annual_tax_computations` |
| **23** | `capital_assets` | Fixed asset register for bowsers & vacuum pumps | N:1 with `vehicles`, 1:N with `capital_allowance_schedules` |
| **24** | `capital_allowance_schedules`| Annual statutory capital allowance depreciation | N:1 with `tax_year_configs`, `capital_assets` |
| **25** | `tax_adjustments` | Statutory add-backs and tax reconciliations | N:1 with `tax_year_configs`, N:1 with `profiles` (accountant) |
| **26** | `annual_tax_computations`| Master annual individual tax return computation | N:1 with `profiles` (proprietor), N:1 with `tax_year_configs`, 1:N with line items |
| **27** | `tax_computation_line_items`| Detailed computation lines & statutory references| N:1 with `annual_tax_computations` |
| **28** | `accountant_reviews`| Formal certified accountant review sign-off log | N:1 with `profiles` (accountant), N:1 with `tax_year_configs` |
| **29** | `compensation_rules`| Configurable salary & per-load trip allowances | 1:N with `crew_settlements` |
| **30** | `crew_settlements` | Monthly payroll, trip bonuses & deductions | N:1 with `profiles` (staff), N:1 with `compensation_rules` |
| **31** | `audit_logs` | Immutable security and financial audit trail | N:1 with `profiles` (actor) |
