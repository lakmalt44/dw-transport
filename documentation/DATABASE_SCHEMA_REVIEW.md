# DW Transport Management System — Cloud Database Design Review (Phase 2)
## Enterprise Multi-Platform Architecture, Payment Engine, Waste Movement Ledger, Stock Tanks, Sole Proprietorship Tax Management & Statutory Reporting

---

## 1. Executive Summary & Legal Compliance Framework

This document presents the finalized, production-grade cloud database schema design for the **DW Transport Management System (Gully Bowser Services)** using **Supabase PostgreSQL**.

Following direct stakeholder instructions and operational clarifications from the business owner, this consolidated specification integrates:
1. **Operational Dispatch & Logistics**: Bowser fleet telemetry, access lane constraints, and suction hose extension management.
2. **Waste Disposal Destinations**: Configurable municipal and private garden disposal sites (Water Board Raddolugama & Ekala, Madampitiya Pumping Station, Udugampola & Ja-Ela Gardens).
3. **Internal Yard Stock Tanks & Stock Adjustments**: Multi-tank inventory management with non-hardcoded, editable capacities, strict capacity headroom validation, and an audited adjustment ledger.
4. **Waste Movement Ledger**: Comprehensive tracking of all sludge flows (Bowser ➔ Site, Bowser ➔ Stock Tank, Stock Tank ➔ Site, Tank ➔ Tank), load splitting, and double-counting prevention.
5. **Fractional & Measured Load Ingestion**: Quarter, half, three-quarter, full, and precision custom-litre measurements.
6. **Advanced Payment Engine**: Individual partial job settlements and bulk multi-job payment allocations with complete cheque clearance lifecycle tracking.
7. **Multi-Document Expense Auditing**: Support for multiple receipts/invoices per expense, explicit logging of missing documents without fabrication, and historical preservation.
8. **Sole Proprietorship Tax Management**: Sri Lankan Year of Assessment (01 April to 31 March), separation of personal drawings from business expenses, loan principal vs. interest separation, category-specific capital allowances (no blanket 20% assumption), and certified accountant sign-offs.
9. **VAT Registration Status**: Formally initialized as **NOT REGISTERED**. All VAT invoicing remains strictly disabled until an authorized administrator updates the registration status.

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
    RawData["100% Unaltered Operational Ledger\n(Jobs, Invoices, Payments, Fuel, Expenses, Stock Tanks, Waste Movements, Loans)"]
    
    subgraph MgmtReports["A. Business Management Reports (Operating Reality)"]
        M1["Completed Jobs & Operating Gross Revenue"]
        M2["Customer Invoicing & Receivables Ledger"]
        M3["Cash Collections by Payment Method"]
        M4["All Actual Operating & Fleet Expenses"]
        M5["Stock Tank Levels & Waste Movement Audits"]
        M6["Monthly & Annual Operational Profit & Loss"]
    end
    
    subgraph TaxReports["B. Statutory Tax Preparation Reports (Inland Revenue Act No. 24 of 2017)"]
        T1["Gross Business Assessable Income (100% Real Revenue)"]
        T2["Legally Allowable Business Expenses"]
        T3["Non-Deductible Add-Backs (Fines, Private Drawings)"]
        T4["Loan Interest Deduction vs. Principal Separation"]
        T5["Capital Asset Register & Category-Specific Capital Allowances"]
        T6["Proprietor Global Incomes (Employment, Rental, Interest)"]
        T7["Annual Individual Tax Computation Worksheet"]
        T8["Formal Accountant Review & Approval Sign-Off"]
    end
    
    RawData --> MgmtReports
    RawData --> TaxReports
```

---

## 2. Complete Relational Database Schema Specification (40 Tables)

The database schema is organized into 11 cohesive operational, logistics, and financial modules:

```mermaid
erDiagram
    BUSINESS_PROFILE ||--o{ PROFILES : "governs"
    PROFILES ||--o{ BOOKINGS : "manages"
    PROFILES ||--o{ JOBS : "driver_or_helper"
    PROFILES ||--o{ CASH_HANDOVERS : "driver_or_manager"
    PROFILES ||--o{ CREW_SETTLEMENTS : "earns"
    PROFILES ||--o{ STAFF_LEAVE_REQUESTS : "requests_leave"
    PROFILES ||--o{ BROADCAST_MESSAGES : "sends_or_receives"
    PROFILES ||--o{ MESSAGE_READ_RECEIPTS : "reads"
    PROFILES ||--o{ PAYMENTS : "collects_or_verifies"
    PROFILES ||--o{ PAYMENT_ALLOCATIONS : "allocates"
    PROFILES ||--o{ STOCK_ADJUSTMENTS : "adjusts_stock"
    PROFILES ||--o{ WASTE_MOVEMENTS : "records_movement"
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
    VEHICLES ||--o{ WASTE_MOVEMENTS : "transports"
    VEHICLES ||--o{ COMPENSATION_RULES : "vehicle_rates"
    DISPOSAL_SITES ||--o{ JOBS : "dumped_at"
    DISPOSAL_SITES ||--o{ WASTE_MOVEMENTS : "receives_waste"
    DISPOSAL_SITES ||--o{ DISPOSAL_SITE_CREDITS : "holds_prepaid_credit"
    DISPOSAL_SITES ||--o{ COMPENSATION_RULES : "transfer_destination_rate"
    STOCK_TANKS ||--o{ STOCK_ADJUSTMENTS : "adjusted_by"
    STOCK_TANKS ||--o{ WASTE_MOVEMENTS : "stores_or_dispatches"
    BOOKINGS ||--o| JOBS : "converts_to"
    JOBS ||--o{ JOB_STAGES : "tracks_milestones"
    JOBS ||--o| INVOICES : "generates"
    JOBS ||--o{ WASTE_MOVEMENTS : "generates_movement"
    WASTE_MOVEMENTS ||--o| DISPOSAL_SITE_CREDITS : "triggers_gate_deduction"
    INVOICES ||--o{ INVOICE_ITEMS : "contains"
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : "settled_by"
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : "distributes_funds_to"
    EXPENSE_CATEGORIES ||--o{ EXPENSES : "classifies"
    EXPENSES ||--o{ EXPENSE_DOCUMENTS : "supported_by"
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
    BROADCAST_MESSAGES ||--o{ MESSAGE_READ_RECEIPTS : "tracks_read_status"
    PROFILES ||--o{ AUDIT_LOGS : "performed_by"
```

---

### Module 1: Business Entity & Identity Management

#### 2.1 Table: `business_profile`
- **Purpose**: Singleton company configuration anchoring DW Transport's legal identity, registration numbers, and tax status. Enforces that VAT is currently **NOT REGISTERED**.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique entity ID |
| `business_name` | `VARCHAR(200)` | NOT NULL | `'DW Transport'` | Legal trading name |
| `entity_type` | `VARCHAR(50)` | NOT NULL, CHECK (`entity_type IN ('sole_proprietorship', 'partnership', 'private_limited')`) | `'sole_proprietorship'` | Legal formation |
| `proprietor_full_name`| `VARCHAR(200)` | NOT NULL | None | Legal name of Sole Proprietor |
| `tin_number` | `VARCHAR(30)` | NOT NULL | None | Inland Revenue Taxpayer Identification Number |
| `is_vat_registered` | `BOOLEAN` | NOT NULL | `FALSE` | **Initial Status: NOT REGISTERED** |
| `vat_registration_number`| `VARCHAR(50)` | NULL | None | Required only if `is_vat_registered = TRUE` |
| `vat_effective_from_date`| `DATE` | NULL | None | Date VAT registration takes effect in future |
| `vat_deregistration_date`| `DATE` | NULL | None | Date deregistered (if applicable) |
| `registered_address` | `TEXT` | NOT NULL | None | Official depot and administrative address |
| `contact_phone` | `VARCHAR(20)` | NOT NULL | None | Primary hotline |
| `contact_email` | `VARCHAR(100)` | NULL | None | Primary operational email |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Update timestamp |

#### 2.2 Table: `profiles`
- **Purpose**: Extends Supabase `auth.users` with company-specific employee information, roles, professional credentials, and driver avatar photo.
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
| `profile_photo_url` | `TEXT` | NULL | None | Driver / staff avatar photo stored in Supabase Storage |
| `preferred_language` | `VARCHAR(5)` | NOT NULL, CHECK (`preferred_language IN ('si', 'en')`) | `'si'` | Preferred UI language (`si`=Sinhala, `en`=English) |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active employment switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Profile creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Profile update timestamp |

---

### Module 2: Customer Relationship Management

#### 2.3 Table: `customers`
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

### Module 3: Fleet Assets, Stock Tanks & Disposal Destinations

#### 2.4 Table: `vehicles`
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

#### 2.5 Table: `disposal_sites`
- **Purpose**: Authorized wastewater treatment plants, municipal pumping stations, and private garden sludge destinations. Initialized with 5 core Sri Lankan sites, manageable via Admin Panel. Tracks prepaid company gate credit balances.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique disposal facility ID |
| `site_code` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | e.g. `DSP-RAD-01`, `DSP-EKA-02`, `DSP-MAD-03` |
| `name` | `VARCHAR(150)` | NOT NULL | None | Facility name |
| `site_category` | `VARCHAR(40)` | NOT NULL, CHECK (`site_category IN ('water_board_plant', 'municipal_pumping_station', 'private_garden_site', 'agricultural_site', 'other')`) | `'water_board_plant'` | Destination classification |
| `governing_authority` | `VARCHAR(150)` | NOT NULL | None | e.g. National Water Supply & Drainage Board, Colombo MC |
| `standard_gate_fee_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`standard_gate_fee_lkr >= 0`) | `0.00` | Mandatory gate charge per load |
| `requires_physical_ticket`| `BOOLEAN`| NOT NULL | `TRUE` | Whether disposal requires driver paper slip upload |
| `accepts_prepaid_credit`| `BOOLEAN`| NOT NULL | `TRUE` | Whether plant operates on prepaid credit account |
| `prepaid_credit_balance_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`prepaid_credit_balance_lkr >= 0`) | `0.00` | Available balance with municipal authority |
| `credit_low_threshold_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`credit_low_threshold_lkr >= 0`) | `10000.00` | Alert threshold triggering low credit warning |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | GPS longitude |
| `operating_hours` | `VARCHAR(100)` | NULL | None | Operating hours |
| `contact_person` | `VARCHAR(100)` | NULL | None | Station / Site in-charge officer |
| `contact_phone` | `VARCHAR(20)` | NULL | None | Phone number |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Operational availability toggle (Admin editable) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Initial Configured Disposal Sites**:
  1. `Water Board – Raddolugama Plant` (`category: water_board_plant`)
  2. `Water Board – Ekala Plant` (`category: water_board_plant`)
  3. `Madampitiya Municipal Council Pumping Station` (`category: municipal_pumping_station`)
  4. `Udugampola Garden` (`category: private_garden_site`)
  5. `Ja-Ela Garden` (`category: private_garden_site`)

#### 2.6 Table: `stock_tanks`
- **Purpose**: Internal yard holding tanks buffering sludge prior to secondary transport. Capacities are completely editable via Admin Web and Admin Mobile (never hardcoded). Supports capacity increases, decreases with safety headroom checks, and full historical capacity audit trails.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique stock tank ID |
| `tank_code` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | e.g. `STK-TNK-01`, `STK-TNK-02` |
| `tank_name` | `VARCHAR(150)` | NOT NULL | None | e.g. "Main Yard Primary Sludge Buffer Tank #1" |
| `yard_location` | `VARCHAR(150)` | NOT NULL | `'Main Depot - Ekala/Nugegoda'`| Physical depot location |
| `max_capacity_liters` | `INTEGER` | NOT NULL, CHECK (`max_capacity_liters > 0`) | None | Max tank volume (Editable by Admin; Never hardcoded) |
| `previous_max_capacity_liters`| `INTEGER` | NULL, CHECK (`previous_max_capacity_liters > 0`) | NULL | Capacity recorded prior to latest edit |
| `capacity_last_changed_at`| `TIMESTAMPTZ`| NULL | NULL | Timestamp of last capacity adjustment |
| `capacity_changed_by_id`| `UUID` | NULL, FK -> `profiles(id)` | NULL | Admin who changed capacity |
| `current_stock_liters` | `INTEGER` | NOT NULL, CHECK (`current_stock_liters >= 0`) | `0` | Current sludge inventory |
| `warning_threshold_pct`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`warning_threshold_pct BETWEEN 50 AND 95`) | `85.00` | High-level alarm threshold % |
| `operational_status` | `VARCHAR(25)` | NOT NULL, CHECK (`operational_status IN ('active', 'maintenance', 'decommissioned')`) | `'active'` | Operating status |
| `notes` | `TEXT` | NULL | None | Construction/inspection notes |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Validation & Guard Constraints**:
  - `CHECK (current_stock_liters <= max_capacity_liters)`
  - **Capacity Downsizing Guard**: A database trigger prevents an administrator from reducing `max_capacity_liters` below the existing `current_stock_liters` unless an audited stock decrease or decanting movement is recorded first.
  - Every capacity alteration logs previous and new values in `stock_tanks.previous_max_capacity_liters` and emits an immutable entry to `audit_logs` (`action = 'CAPACITY_UPDATE'`).

#### 2.7 Table: `stock_adjustments`
- **Purpose**: Audited ledger tracking every manual balance adjustment (increase or decrease) made to a stock tank by an administrator.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique adjustment ID |
| `adjustment_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `ADJ-STK-2026-00045`) |
| `stock_tank_id` | `UUID` | NOT NULL, FK -> `stock_tanks(id)` ON DELETE RESTRICT | None | Affected stock tank |
| `previous_stock_liters`| `INTEGER` | NOT NULL, CHECK (`previous_stock_liters >= 0`) | None | Recorded volume before change |
| `adjustment_type` | `VARCHAR(20)` | NOT NULL, CHECK (`adjustment_type IN ('increase', 'decrease')`) | None | Direction of correction |
| `adjustment_liters` | `INTEGER` | NOT NULL, CHECK (`adjustment_liters > 0`) | None | Magnitude of adjustment in litres |
| `new_stock_liters` | `INTEGER` | NOT NULL, CHECK (`new_stock_liters >= 0`) | None | Computed new stock volume |
| `reason` | `TEXT` | NOT NULL | None | Mandatory explanation (dipstick calibration, decanting) |
| `supporting_proof_url` | `TEXT` | NULL | None | Photo of dipstick gauge, meter sheet, or memo |
| `adjusted_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Administrator authorizing change |
| `adjusted_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Audit timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Trigger Check**:
  - `new_stock_liters` must equal `previous_stock_liters + adjustment_liters` (if increase) or `previous_stock_liters - adjustment_liters` (if decrease).
  - `new_stock_liters` cannot exceed `stock_tanks.max_capacity_liters`.
  - Stock adjustments record physical inventory calibration only; they **never** create customer bookings, jobs, invoices, or revenue.

#### 2.8 Table: `waste_movements`
- **Purpose**: Comprehensive ledger tracking every physical sludge movement between bowsers, internal stock tanks, and external disposal destinations. Supports multi-unloading across destinations, load splitting between external sites and tanks, gate pass / meter photos, and double-counting prevention.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique movement ID |
| `movement_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `WST-MOV-2026-00142`) |
| `movement_type` | `VARCHAR(40)` | NOT NULL, CHECK (`movement_type IN ('bowser_to_external_site', 'bowser_to_stock_tank', 'stock_tank_to_external_site', 'stock_tank_to_stock_tank')`) | None | Movement pathway |
| `job_id` | `UUID` | NULL, FK -> `jobs(id)` ON DELETE SET NULL | None | Linked customer job (NULL for bulk tank-to-site dispatches) |
| `source_type` | `VARCHAR(30)` | NOT NULL, CHECK (`source_type IN ('vehicle', 'stock_tank')`) | None | Origin entity classification |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Transporting bowser vehicle |
| `source_stock_tank_id` | `UUID` | NULL, FK -> `stock_tanks(id)` ON DELETE RESTRICT | None | Source tank (if origin is yard stock tank) |
| `destination_type` | `VARCHAR(30)` | NOT NULL, CHECK (`destination_type IN ('disposal_site', 'stock_tank')`) | None | Destination entity classification |
| `destination_stock_tank_id`| `UUID` | NULL, FK -> `stock_tanks(id)` ON DELETE RESTRICT | None | Dest tank (if discharging into yard stock tank) |
| `destination_disposal_site_id`| `UUID`| NULL, FK -> `disposal_sites(id)` ON DELETE RESTRICT | None | External disposal facility |
| `driver_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Bowser operator executing haulage/unloading |
| `volume_liters` | `INTEGER` | NOT NULL, CHECK (`volume_liters > 0`) | None | Physical sludge volume moved in litres |
| `measurement_method` | `VARCHAR(40)` | NOT NULL, CHECK (`measurement_method IN ('fractional_quarter', 'fractional_half', 'fractional_three_quarter', 'fractional_full', 'flow_meter', 'sight_tube_gauge', 'disposal_weighbridge_slip', 'manual_dipstick')`) | `'fractional_full'` | Measurement origin |
| `movement_timestamp` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp of physical transfer |
| `gate_ticket_photo_url`| `TEXT` | NULL | None | Disposal gate pass / weighbridge paper slip photo |
| `disposal_meter_photo_url`| `TEXT` | NULL | None | Flow meter / discharge gauge photo |
| `notes` | `TEXT` | NULL | None | Operational remarks |
| `recorded_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver or Manager logging movement |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Pathway Routing Constraints**:
  - If `bowser_to_external_site`: `source_type = 'vehicle'`, `vehicle_id`, `driver_id`, `destination_type = 'disposal_site'`, and `destination_disposal_site_id` must be NOT NULL.
  - If `bowser_to_stock_tank`: `source_type = 'vehicle'`, `vehicle_id`, `driver_id`, `destination_type = 'stock_tank'`, and `destination_stock_tank_id` must be NOT NULL.
  - If `stock_tank_to_external_site`: `source_type = 'stock_tank'`, `source_stock_tank_id`, `destination_type = 'disposal_site'`, and `destination_disposal_site_id` must be NOT NULL.
  - If `stock_tank_to_stock_tank`: `source_type = 'stock_tank'`, `source_stock_tank_id`, `destination_type = 'stock_tank'`, and `destination_stock_tank_id` must be NOT NULL (and source != destination).

#### 2.9 Table: `disposal_site_credits`
- **Purpose**: Audited ledger tracking prepaid company credit top-ups with municipal/private disposal facilities (e.g. Water Board Raddolugama/Ekala, Madampitiya Pumping Station) and automatic deductions triggered strictly when bowsers complete confirmed waste unloading.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique credit transaction ID |
| `transaction_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `CRD-DSP-2026-00045`) |
| `disposal_site_id` | `UUID` | NOT NULL, FK -> `disposal_sites(id)` ON DELETE RESTRICT | None | Affected disposal site |
| `transaction_type` | `VARCHAR(30)` | NOT NULL, CHECK (`transaction_type IN ('credit_topup', 'unloading_deduction', 'refund_adjustment')`) | None | Transaction classification |
| `amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`amount_lkr > 0`) | None | Transaction magnitude in LKR |
| `previous_balance_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`previous_balance_lkr >= 0`) | None | Balance before transaction |
| `new_balance_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`new_balance_lkr >= 0`) | None | Balance after transaction |
| `waste_movement_id` | `UUID` | NULL, FK -> `waste_movements(id)` ON DELETE SET NULL | None | Linked movement consuming credit (NULL for topups) |
| `payment_reference` | `VARCHAR(100)` | NULL | None | Bank transfer / cheque reference for top-up |
| `proof_document_url` | `TEXT` | NULL | None | Official bank receipt / Water Board deposit slip |
| `recorded_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Admin/Manager who executed transaction |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Trigger Check**:
  - For `credit_topup`: `new_balance_lkr = previous_balance_lkr + amount_lkr`.
  - For `unloading_deduction`: `new_balance_lkr = previous_balance_lkr - amount_lkr`, and `disposal_sites.prepaid_credit_balance_lkr` is updated synchronously.
  - Credit consumption occurs **only upon confirmed unloading** (`waste_movements` insertion with driver verification).

---

### Module 4: Pricing, Service Zones & Tariffs

#### 2.10 Table: `service_zones`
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

#### 2.11 Table: `pricing_rules`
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

#### 2.12 Table: `bookings`
- **Purpose**: Inbound customer requests initiated via office phone, Web Admin, or AI Telephone Voice Agent. Supports fractional loads and precision custom litres.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique booking ID |
| `booking_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `BK-2026-00452`) |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Associated customer |
| `source` | `VARCHAR(25)` | NOT NULL, CHECK (`source IN ('phone_call', 'web_admin', 'ai_voice_call', 'whatsapp', 'walk_in')`) | `'phone_call'` | Inbound intake source |
| `requested_service_date`| `DATE` | NOT NULL | None | Target execution date |
| `requested_time_slot` | `VARCHAR(30)` | NOT NULL, CHECK (`requested_time_slot IN ('morning_8_12', 'afternoon_12_4', 'evening_4_8', 'night_emergency')`) | `'morning_8_12'` | Time window |
| `estimated_load_fraction`| `VARCHAR(30)` | NOT NULL, CHECK (`estimated_load_fraction IN ('quarter', 'half', 'three_quarter', 'full', 'custom_liters')`) | `'full'` | Fractional estimate |
| `estimated_waste_liters`| `INTEGER` | NOT NULL, CHECK (`estimated_waste_liters > 0`) | `5000` | Estimated volume in litres |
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

#### 2.13 Table: `jobs`
- **Purpose**: Central operational trip execution entity. Retains job date, vehicle compatibility, driver assignment/acceptance, trip execution, failure tracking, dual price retention, and load measurement overrides.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique job ID |
| `job_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `JOB-2026-00318`) |
| `booking_id` | `UUID` | UNIQUE, NOT NULL, FK -> `bookings(id)` ON DELETE RESTRICT | None | Originating customer booking |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Billed customer |
| `vehicle_id` | `UUID` | NOT NULL, FK -> `vehicles(id)` ON DELETE RESTRICT | None | Assigned gully bowser |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Assigned bowser driver |
| `helper_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | Assigned helper / crew member |
| `primary_disposal_site_id`| `UUID`| NULL, FK -> `disposal_sites(id)` ON DELETE RESTRICT | None | Primary planned discharge facility |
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
| `estimated_load_fraction`| `VARCHAR(30)` | NOT NULL, CHECK (`estimated_load_fraction IN ('quarter', 'half', 'three_quarter', 'full', 'custom_liters')`) | `'full'` | Estimated fraction |
| `actual_load_fraction` | `VARCHAR(30)` | NULL, CHECK (`actual_load_fraction IN ('quarter', 'half', 'three_quarter', 'full', 'custom_liters')`) | NULL | Field confirmed fraction |
| `actual_waste_liters` | `INTEGER` | NULL, CHECK (`actual_waste_liters > 0`) | None | Overridden/calibrated volume in litres |
| `load_measurement_method`| `VARCHAR(40)` | NULL, CHECK (`load_measurement_method IN ('visual_fraction', 'sight_tube_gauge', 'flow_meter', 'dipstick', 'disposal_weighbridge_slip')`) | NULL | Measurement source |
| `actual_hose_deployed_meters`| `INTEGER`| NULL | `30` | Actual hose length deployed on site |
| `driver_notes` | `TEXT` | NULL | None | Driver field remarks |
| `customer_feedback_rating`| `SMALLINT`| NULL, CHECK (`customer_feedback_rating BETWEEN 1 AND 5`) | NULL | Customer satisfaction rating |
| `customer_signature_url`| `TEXT` | NULL | None | Customer digital signature image/SVG URL |
| `started_at` | `TIMESTAMPTZ` | NULL | None | Time driver embarked on trip |
| `completed_at` | `TIMESTAMPTZ` | NULL | None | Time job reached completion or failure |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record created |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record updated |

#### 2.14 Table: `job_stages`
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

#### 2.15 Table: `invoices`
- **Purpose**: Formal billing records in Sri Lankan Rupees (LKR) with tax flexibility, tracking cleared collections, pending uncleared cheques, and outstanding balances. Enforces that VAT is strictly disabled while `business_profile.is_vat_registered = FALSE`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique invoice ID |
| `invoice_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `INV-2026-00215`) |
| `job_id` | `UUID` | UNIQUE, NOT NULL, FK -> `jobs(id)` ON DELETE RESTRICT | None | Operational job billed |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Customer debtor |
| `subtotal_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`subtotal_lkr >= 0`) | None | Sum of all line items before tax |
| `discount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`discount_lkr >= 0`) | `0.00` | Authorized manager discount |
| `is_tax_applicable` | `BOOLEAN` | NOT NULL | `FALSE` | Locked to FALSE while VAT is Not Registered |
| `tax_rate_percent` | `NUMERIC(5, 2)` | NOT NULL, CHECK (`tax_rate_percent >= 0`) | `0.00` | `0.00` while VAT is Not Registered |
| `tax_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`tax_amount_lkr >= 0`) | `0.00` | `0.00` while VAT is Not Registered |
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

#### 2.16 Table: `invoice_items`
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

#### 2.17 Table: `payments` (Actual Payment Receipts)
- **Purpose**: Master ledger of physical and electronic monetary receipts (money received from a customer via cash, bank transfer, or cheque). Supports both current job payments and company-specific previous pending cash collections entered blindly by drivers on site.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique payment receipt ID |
| `receipt_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `REC-2026-00412`) |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Customer remitting payment |
| `collection_type` | `VARCHAR(40)` | NOT NULL, CHECK (`collection_type IN ('current_job', 'previous_pending_collection', 'office_direct', 'customer_advance')`) | `'current_job'` | Distinguishes current job cash from previous pending collection |
| `originating_job_id` | `UUID` | NULL, FK -> `jobs(id)` ON DELETE SET NULL | None | Current operational job during which cash was collected |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Bowser vehicle operated by driver when cash was received |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash', 'bank_transfer', 'cheque')`) | `'cash'` | Remittance method |
| `total_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_amount_lkr > 0`) | None | Total gross payment received in LKR |
| `allocated_amount_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`allocated_amount_lkr >= 0 AND allocated_amount_lkr <= total_amount_lkr`) | `0.00` | Sum of all active allocations to jobs |
| `unallocated_amount_lkr`| `NUMERIC(12, 2)`| GENERATED ALWAYS AS (`total_amount_lkr - allocated_amount_lkr`) STORED | NULL | Remaining unapplied customer credit balance |
| `payment_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Actual date funds or cheque handed over |
| `collected_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Precise timestamp of collection |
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

#### 2.18 Table: `payment_allocations` (Bridge Between Payments & Jobs)
- **Purpose**: Handles both **Individual Job Payments** (many allocations to one job) and **Multi-Job Bulk Payments** (one payment allocated across several jobs of the same customer). Enables Admin to allocate previous pending cash collections across past invoices.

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

#### 2.19 Table: `cash_handovers`
- **Purpose**: Manages end-of-day driver cash settlement and company payable reconciliation. Reconciles cash collected by drivers from customers, deducts approved on-road driver cash expenses, tracks previous carried-over unpaid payables, and isolates driver salary/advances from company cash.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique handover ID |
| `handover_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence code (e.g. `HND-2026-00084`) |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver handing over cash |
| `manager_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Manager receiving and auditing cash |
| `handover_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date of settlement |
| `total_cash_collected_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_cash_collected_lkr >= 0`) | None | System-tallied cash from completed customer trips |
| `approved_expenses_deducted_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`approved_expenses_deducted_lkr >= 0`) | `0.00` | Approved cash expenses (fuel, punctures) paid by driver |
| `previous_unpaid_payable_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`previous_unpaid_payable_lkr >= 0`) | `0.00` | Unremitted company payable carried forward from prior shifts |
| `net_company_payable_lkr`| `NUMERIC(12, 2)`| NOT NULL | None | Total owed to company (`collected - expenses + previous_unpaid`) |
| `actual_cash_handed_over_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`actual_cash_handed_over_lkr >= 0`) | None | Physical currency counted and received by manager |
| `closing_unpaid_payable_lkr`| `NUMERIC(12, 2)`| NOT NULL | `0.00` | Remaining unremitted payable balance carried forward |
| `discrepancy_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Difference between expected and actual cash count |
| `discrepancy_reason` | `TEXT` | NULL | None | Explanation if cash is short or disputed |
| `is_salary_or_loan_isolated`| `BOOLEAN`| NOT NULL | `TRUE` | Enforces zero commingling with salary or driver loans |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('pending_manager_count', 'verified_match', 'verified_with_shortage', 'disputed')`) | `'pending_manager_count'` | Reconciliation status |
| `driver_signed_at` | `TIMESTAMPTZ` | NULL | None | Driver digital acknowledgement |
| `manager_signed_at` | `TIMESTAMPTZ` | NULL | None | Manager physical count confirmation |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### Module 7: Fleet Fuel & Configurable Expenses (With Multi-Document Proof)

#### 2.19 Table: `fuel_logs`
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

#### 2.20 Table: `expense_categories` (Configurable Chart of Accounts)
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

#### 2.21 Table: `expenses`
- **Purpose**: Operational and capital expenditure records supporting supplier details, payment method, tax treatment tags, and accountant sign-off.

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

#### 2.22 Table: `expense_documents`
- **Purpose**: Multi-document attachments per expense (invoices, receipts, work orders, photos). Supports explicit recording of missing or unavailable receipts without fabrication, preserving document audit history.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique document record ID |
| `expense_id` | `UUID` | NOT NULL, FK -> `expenses(id)` ON DELETE CASCADE | None | Associated expense |
| `document_title` | `VARCHAR(150)` | NOT NULL | None | Descriptive title (e.g. "DIMO Parts Invoice", "POS Slip") |
| `document_type` | `VARCHAR(40)` | NOT NULL, CHECK (`document_type IN ('printed_tax_invoice', 'cash_receipt', 'pos_slip', 'bank_debit_advice', 'work_order_card', 'photo_evidence', 'missing_receipt_affidavit')`) | `'cash_receipt'` | Document classification |
| `document_status` | `VARCHAR(30)` | NOT NULL, CHECK (`document_status IN ('attached', 'missing_and_logged', 'vendor_unavailable')`) | `'attached'` | Attachment state |
| `file_url` | `TEXT` | NULL | None | Supabase Storage URL (NULL if missing) |
| `file_size_bytes` | `INTEGER` | NULL | None | File size |
| `mime_type` | `VARCHAR(50)` | NULL | None | MIME type (image/jpeg, application/pdf) |
| `missing_reason` | `TEXT` | NULL | None | Mandatory explanation if document is missing |
| `uploaded_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Staff who uploaded / logged document |
| `uploaded_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Upload timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**:
  - `CHECK ((document_status = 'attached' AND file_url IS NOT NULL) OR (document_status != 'attached' AND missing_reason IS NOT NULL))`

---

### Module 8: Commercial Financing & Business Loans

#### 2.23 Table: `business_loans`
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

#### 2.24 Table: `loan_repayments`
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

#### 2.25 Table: `proprietor_drawings`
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

#### 2.26 Table: `proprietor_other_incomes`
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

### Module 10: Tax Years, Category-Specific Capital Allowances & Computations

#### 2.27 Table: `tax_year_configs`
- **Purpose**: Defines statutory Sri Lankan tax years (1 April to 31 March) with configurable personal relief, corporate tax rates, and progressive individual brackets under the Inland Revenue Act. Completely versioned by effective dates (no hardcoded rates).

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique tax year ID |
| `year_of_assessment` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | e.g. `2024/2025`, `2025/2026`, `2026/2027` |
| `start_date` | `DATE` | NOT NULL | None | Statutory start date (Always `01 April`) |
| `end_date` | `DATE` | NOT NULL | None | Statutory end date (Always `31 March` next year) |
| `corporate_tax_rate_percent`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`corporate_tax_rate_percent >= 0`) | `30.00` | Standard corporate tax rate % |
| `personal_relief_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`personal_relief_lkr >= 0`) | `1200000.00` | Standard statutory annual relief (Configurable per year) |
| `individual_tax_brackets` | `JSONB` | NOT NULL | None | Progressive tax brackets table (JSON array) |
| `is_closed` | `BOOLEAN` | NOT NULL | `FALSE` | Tax year locked after final return filing |
| `locked_at` | `TIMESTAMPTZ` | NULL | None | Lock timestamp |
| `locked_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Accountant / Admin who locked tax year |
| `notes` | `TEXT` | NULL | None | Inland Revenue circular notes and gazette references |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraint**:
  - `CHECK (end_date > start_date)`

#### 2.28 Table: `capital_assets` (Asset Register)
- **Purpose**: Fixed asset register tracking gully bowser trucks, high-vacuum pumps, plant, and equipment. Tax depreciation rates and useful lives depend on statutory asset category and accountant review (never assumes a blanket 20%).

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
| `capital_allowance_rate_pct`| `NUMERIC(5, 2)`| NOT NULL, CHECK (`capital_allowance_rate_pct > 0`) | None | Statutory rate determined by asset class & tax year |
| `capital_allowance_recovery_years`| `INTEGER` | NOT NULL, CHECK (`capital_allowance_recovery_years > 0`) | None | Statutory recovery years (e.g. 5 yrs vehicles, 4 yrs computers) |
| `accounting_depreciation_rate_pct`| `NUMERIC(5, 2)`| NOT NULL | None | Financial accounting depreciation rate |
| `supplier_name` | `VARCHAR(150)` | NOT NULL | None | Vendor / Importer / Dealership |
| `invoice_proof_url` | `TEXT` | NOT NULL | None | Official purchase invoice / customs bill of entry |
| `disposal_date` | `DATE` | NULL | None | Date sold, decommissioned, or scrapped |
| `disposal_proceeds_lkr`| `NUMERIC(14, 2)`| NULL | None | Realized selling price upon disposal |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('in_service', 'fully_depreciated', 'disposed', 'scrapped')`) | `'in_service'` | Asset lifecycle state |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

#### 2.29 Table: `capital_allowance_schedules`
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

#### 2.30 Table: `tax_adjustments`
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

#### 2.31 Table: `annual_tax_computations`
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

#### 2.32 Table: `tax_computation_line_items`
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

#### 2.33 Table: `accountant_reviews`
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

---

### Module 11: Payroll, HR & Governance Audit Ledger

#### 2.35 Table: `compensation_rules`
- **Purpose**: Configurable, administrator-maintained salary, commission, and turn-based compensation rules for drivers and helpers. Eliminates hardcoded formulas. Supports vehicle-specific rates, driver-specific overrides, and distinguishes Customer Collection Turns from Yard Stock Tank Transfer Turns.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique rule ID |
| `rule_name` | `VARCHAR(100)` | NOT NULL | None | e.g. "Isuzu 6,000L Primary Driver 2026 Package" |
| `target_role` | `VARCHAR(20)` | NOT NULL, CHECK (`target_role IN ('driver', 'helper')`) | `'driver'` | Target role |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Specific vehicle link (NULL = role default across all bowsers) |
| `staff_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE CASCADE | None | Specific driver override (NULL = standard rule for vehicle/role) |
| `salary_model` | `VARCHAR(30)` | NOT NULL, CHECK (`salary_model IN ('per_turn', 'percentage_commission', 'base_plus_commission', 'base_plus_allowances', 'custom_combination')`) | `'per_turn'` | Compensation model |
| `monthly_base_salary_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`monthly_base_salary_lkr >= 0`) | `0.00` | Fixed monthly base salary in LKR |
| `rate_per_customer_turn_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`rate_per_customer_turn_lkr >= 0`) | `1000.00` | **Activity A**: Rate per completed customer-service turn |
| `rate_per_stock_transfer_turn_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`rate_per_stock_transfer_turn_lkr >= 0`)| `500.00` | **Activity B**: Rate per stock tank unloading turn |
| `transfer_destination_site_id`| `UUID`| NULL, FK -> `disposal_sites(id)` ON DELETE SET NULL | None | Specific disposal site for Activity B (e.g. Ja-Ela Garden) |
| `commission_percentage` | `NUMERIC(5, 2)` | NOT NULL, CHECK (`commission_percentage >= 0 AND commission_percentage <= 100`) | `0.00` | Commission % of job invoiced total |
| `distance_bonus_per_km_lkr`| `NUMERIC(6, 2)`| NOT NULL, CHECK (`distance_bonus_per_km_lkr >= 0`) | `15.00` | Per-KM incentive beyond standard radius |
| `night_trip_bonus_lkr` | `NUMERIC(8, 2)`| NOT NULL, CHECK (`night_trip_bonus_lkr >= 0`) | `1000.00` | Extra allowance for late night emergencies |
| `sunday_poya_holiday_bonus_lkr`| `NUMERIC(8, 2)`| NOT NULL, CHECK (`sunday_poya_holiday_bonus_lkr >= 0`) | `1500.00` | Extra incentive for working on Poya / holidays |
| `effective_start_date` | `DATE` | NOT NULL | None | Activation date |
| `effective_end_date` | `DATE` | NULL | None | Expiration date |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active rule indicator |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Rule**:
  - Customer collection turns (`jobs.status = 'job_completed'`) and yard stock transfers (`waste_movements.movement_type = 'stock_tank_to_external_site'`) are evaluated independently. Customer turns are never counted as stock transfers and vice versa.

#### 2.36 Table: `crew_settlements`
- **Purpose**: Monthly or periodic crew payroll statements aggregating customer turns, stock transfer turns, commissions, bonuses, cash advances, and deductions. Enforces frozen historical rate snapshots and duplicate-calculation prevention.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Settlement ID |
| `settlement_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | e.g. `PAY-2026-05-DRV01` |
| `staff_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver or Helper employee |
| `compensation_rule_id` | `UUID` | NOT NULL, FK -> `compensation_rules(id)` ON DELETE RESTRICT | None | Calculation rule applied |
| `period_start_date` | `DATE` | NOT NULL | None | Payroll cycle start |
| `period_end_date` | `DATE` | NOT NULL | None | Payroll cycle end |
| `base_salary_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`base_salary_amount_lkr >= 0`) | `0.00` | Base salary component |
| `customer_turns_count` | `INTEGER` | NOT NULL, CHECK (`customer_turns_count >= 0`) | `0` | Number of completed customer service jobs |
| `customer_turn_rate_snapshot_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`customer_turn_rate_snapshot_lkr >= 0`) | `0.00` | Frozen rate snapshot (e.g. LKR 1,000.00) |
| `customer_turns_total_pay_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`customer_turns_total_pay_lkr >= 0`) | `0.00` | Subtotal for customer turns |
| `stock_transfer_turns_count`| `INTEGER` | NOT NULL, CHECK (`stock_transfer_turns_count >= 0`) | `0` | Number of completed stock tank transfer trips |
| `stock_transfer_rate_snapshot_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`stock_transfer_rate_snapshot_lkr >= 0`)| `0.00` | Frozen rate snapshot (e.g. LKR 500.00) |
| `stock_transfer_total_pay_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`stock_transfer_total_pay_lkr >= 0`) | `0.00` | Subtotal for stock transfer trips |
| `commission_rate_snapshot_pct`| `NUMERIC(5, 2)` | NOT NULL, CHECK (`commission_rate_snapshot_pct >= 0`) | `0.00` | Frozen commission rate % |
| `commission_total_pay_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`commission_total_pay_lkr >= 0`) | `0.00` | Total commission earned |
| `special_bonuses_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`special_bonuses_lkr >= 0`) | `0.00` | Night trips, Poya days, distance bonuses |
| `adjustments_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | Approved adjustments (+ incentive / - penalty) |
| `adjustments_reason` | `TEXT` | NULL | None | Mandatory explanation if adjustments applied |
| `deductions_cash_advances_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`deductions_cash_advances_lkr >= 0`)| `0.00` | Cash advances deducted from salary |
| `deductions_penalties_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`deductions_penalties_lkr >= 0`)| `0.00` | Disciplinary or damage deductions |
| `net_payable_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | None | Final net payout amount in LKR |
| `payout_status` | `VARCHAR(20)` | NOT NULL, CHECK (`payout_status IN ('draft', 'approved_by_admin', 'disbursed')`) | `'draft'` | Payroll lifecycle status |
| `disbursed_payment_method`| `VARCHAR(20)`| NULL, CHECK (`disbursed_payment_method IN ('bank_transfer', 'cash', 'cheque')`) | NULL | Payout method |
| `disbursed_at` | `TIMESTAMPTZ` | NULL | None | Date and time funds transferred |
| `settled_job_ids` | `UUID[]` | NOT NULL | `ARRAY[]::UUID[]` | Array of settled job IDs preventing double-counting |
| `settled_waste_movement_ids`| `UUID[]`| NOT NULL | `ARRAY[]::UUID[]` | Array of settled movement IDs preventing double-counting |
| `notes` | `TEXT` | NULL | None | Payroll breakdown notes |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Integrity Constraints**:
  - `UNIQUE (staff_id, period_start_date, period_end_date)`
  - Frozen rate snapshots ensure modifying rates in `compensation_rules` **never retroactively modifies finalized settlements**.

#### 2.37 Table: `staff_leave_requests`
- **Purpose**: Tracks driver and helper leave requests, dates, categories, and Admin approval state.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique leave request ID |
| `request_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `LEV-2026-00034`) |
| `staff_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | None | Driver or Helper requesting leave |
| `leave_type` | `VARCHAR(30)` | NOT NULL, CHECK (`leave_type IN ('casual', 'medical', 'annual', 'emergency', 'unpaid')`) | `'casual'` | Leave category |
| `start_date` | `DATE` | NOT NULL | None | First day of absence |
| `end_date` | `DATE` | NOT NULL | None | Final day of absence |
| `total_days` | `INTEGER` | NOT NULL, CHECK (`total_days > 0`) | `1` | Total leave days |
| `reason` | `TEXT` | NOT NULL | None | Driver's explanation |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('pending', 'approved', 'rejected', 'cancelled')`) | `'pending'` | Approval state |
| `reviewed_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Admin/Manager who reviewed request |
| `reviewed_at` | `TIMESTAMPTZ` | NULL | None | Review timestamp |
| `reviewer_notes` | `TEXT` | NULL | None | Admin approval/rejection remarks |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Validation Constraint**:
  - `CHECK (end_date >= start_date)`

#### 2.38 Table: `broadcast_messages`
- **Purpose**: High-priority managerial alerts, dispatch directives, safety notices, and operational instructions broadcast to drivers and crew.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique broadcast ID |
| `message_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence (e.g. `MSG-2026-00102`) |
| `sender_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Admin/Manager sending message |
| `target_audience` | `VARCHAR(30)` | NOT NULL, CHECK (`target_audience IN ('all_drivers', 'specific_driver', 'all_staff', 'managers_only')`) | `'all_drivers'` | Audience scope |
| `target_profile_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE CASCADE | None | Specific driver recipient (if targeted) |
| `priority` | `VARCHAR(25)` | NOT NULL, CHECK (`priority IN ('normal', 'high', 'urgent_emergency')`) | `'normal'` | Message urgency |
| `title` | `VARCHAR(200)` | NOT NULL | None | Announcement headline |
| `body` | `TEXT` | NOT NULL | None | Message content (Sinhala / English) |
| `requires_acknowledgement`| `BOOLEAN`| NOT NULL | `FALSE` | Enforces explicit driver "Acknowledge" button tap |
| `expires_at` | `TIMESTAMPTZ` | NULL | None | Optional expiration timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Broadcast timestamp |

#### 2.39 Table: `message_read_receipts`
- **Purpose**: Tracks individual driver read receipts and explicit safety acknowledgements for broadcast messages.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique receipt ID |
| `message_id` | `UUID` | NOT NULL, FK -> `broadcast_messages(id)` ON DELETE CASCADE | None | Linked broadcast message |
| `profile_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | None | Driver / staff recipient |
| `read_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | First view timestamp |
| `acknowledged_at` | `TIMESTAMPTZ` | NULL | None | Timestamp driver tapped "Acknowledge" |

- **Integrity Constraint**:
  - `UNIQUE (message_id, profile_id)`

#### 2.40 Table: `audit_logs`
- **Purpose**: Immutable governance and security audit trail tracking every operational mutation, stock adjustment, tax adjustment, payment creation, loan repayment change, cheque bounce, and role override.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique log ID |
| `performed_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | User executing action |
| `action` | `VARCHAR(50)` | NOT NULL | None | `CREATE`, `UPDATE`, `STOCK_ADJUST`, `TAX_COMPUTATION_SIGN`, `LOAN_REPAYMENT`, `PRICE_OVERRIDE`, `CAPACITY_UPDATE`, `SETTLEMENT_DISBURSE` |
| `entity_table` | `VARCHAR(50)` | NOT NULL | None | Modified table name |
| `entity_id` | `UUID` | NOT NULL | None | Primary key of affected record |
| `old_data` | `JSONB` | NULL | None | Record snapshot before mutation |
| `new_data` | `JSONB` | NULL | None | Record snapshot after mutation |
| `ip_address` | `INET` | NULL | None | Originating IP |
| `user_agent` | `TEXT` | NULL | None | Client browser/mobile app identifier |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Immutable timestamp |

---

## 3. Advanced Payment Management & Allocation Engine

### 3.1 Mode 1: Individual Job Payments & Partial Settlements
- A customer job results in an invoice with `invoices.total_amount_lkr`.
- Customers may settle in installments (e.g. LKR 15,000 cash on site, and LKR 15,000 via bank transfer 3 days later).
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

### 3.4 Driver Company Cash Settlement & Cumulative Payable Engine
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

### 3.5 Company-Specific Previous Pending Cash Collection Engine (Driver Blind Intake & Admin Allocation)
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

---

## 4. Waste Movement Ledger & Stock Tank Integrity Engine

### 4.1 Strict Separation: Physical Waste Volume vs. Business Revenue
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

### 4.2 Comprehensive Admin Stock Tank Controls (Admin Web & Admin Mobile)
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

### 4.3 Invariant Stock Balance Calculation & Anti-Double-Counting Architecture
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

### 4.4 Waste Movement Reconciliation & Multi-Unloading Scenarios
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

### 4.5 Driver Mobile & Admin Real-Time Operational Workflows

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

### 4.6 Prepaid Disposal Credit Engine & Consumption Rules
1. **Prepaid Facility Accounts**: Municipal wastewater plants (Water Board Ekala and Raddolugama) and pumping stations often require advance deposits (e.g. LKR 50,000). Table `disposal_sites` tracks `prepaid_credit_balance_lkr` and `credit_low_threshold_lkr`.
2. **Deposit / Top-Up Audit**: Management deposits funds via bank transfer or cheque, recorded in `disposal_site_credits` (`transaction_type = 'credit_topup'`).
3. **Confirmed Unloading Deduction**: Prepaid disposal credits are deducted **strictly and only after confirmed unloading** occurs in `waste_movements`. The database trigger deducts `disposal_sites.standard_gate_fee_lkr` and logs a matching `unloading_deduction` in `disposal_site_credits` referencing `waste_movement_id`.
4. **Low Balance Alerting**: When `prepaid_credit_balance_lkr` drops below `credit_low_threshold_lkr`, automated push alerts notify Admin Web and Mobile to replenish credits before bowsers are turned away at the plant gates.

---

### 4.7 Multi-Model Driver Compensation & Turn-Based Payroll Engine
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

## 5. Sole Proprietorship Tax Management & Inland Revenue Statutory Framework

### 5.1 VAT Registration Status: Strict "NOT REGISTERED" Policy
- `business_profile.is_vat_registered` is explicitly initialized as **`FALSE`**.
- In accordance with Sri Lankan law, DW Transport cannot charge or collect VAT while unregistered.
- Database triggers on `invoices` enforce that `is_tax_applicable = FALSE`, `tax_rate_percent = 0.00`, and `tax_amount_lkr = 0.00` for all invoices issued while `is_vat_registered = FALSE`.
- VAT invoicing can only be activated by an authorized administrator updating `business_profile` with an official VAT registration number and effective date.

### 5.2 Dynamic Capital Allowances (No Blanket 20% Assumption)
- In the Inland Revenue Act No. 24 of 2017, capital allowances differ by asset class:
  - Commercial Motor Vehicles: 5 years (20% p.a.).
  - Data processing equipment and computer software: 4 years (25% p.a.).
  - Plant, machinery, and tools: 5 years (20% p.a.).
  - Buildings and structures: 10–20 years (5%–10% p.a.).
- Table `capital_assets` stores `capital_allowance_rate_pct` and `capital_allowance_recovery_years` dynamically per asset. The schedule is reviewed and verified by a qualified accountant rather than applying an automated blanket assumption.

### 5.3 Strict Separation: Business Income vs. Personal Drawings
- Personal drawings of the sole proprietor are recorded in `proprietor_drawings` (`tax_classification = 'equity_drawing_strictly_non_deductible'`).
- Drawings reduce owner's equity on the balance sheet but are **strictly barred** from entering the profit and loss deduction stream, eliminating tax audit penalties.

### 5.4 Strict Separation: Loan Principal vs. Tax-Deductible Interest
- Table `loan_repayments` enforces that every monthly installment is split into:
  - `principal_portion_lkr`: Balance sheet liability reduction (strictly non-deductible).
  - `interest_portion_lkr`: Finance expense incurred in producing income (legitimately deductible under Section 12).
- Supported by attached bank advices and verified by an accountant.

---

## 6. Comprehensive Financial, Operational & Tax Reporting Suite

The schema natively generates three suites of executive reports:

### 6.1 Suite A: Business Management Reports (Operating Reality)
1. **Completed Jobs & Operating Gross Revenue Report**: Aggregates all completed bowser trips, pumped litres, and invoiced revenue.
2. **Customer Invoices & Receivables Ledger**: Master debtor aging (Current 0–30, 31–60, 61–90, 90+ days).
3. **Actual Payment Collections Report (Cash Basis)**: Daily cash, bank transfer, and cleared cheque reconciliation.
4. **Comprehensive Operating Expenses Report**: Itemized breakdown across all expense categories with document links.
5. **Monthly & Annual Management Profit and Loss Statement**: Unadjusted operational commercial profit.

### 6.2 Suite B: Logistics, Tank & Waste Movement Reports
1. **Stock Tank Inventory & Capacity Utilization Report**: Real-time volumes, available space, and percentage filled across all yard buffer tanks.
2. **Waste Movement Audit Ledger**: Itemized transfers between bowsers, stock tanks, and disposal sites, cross-referenced with customer jobs.
3. **Disposal Destination Gate Fee Reconciliation**: Summary of loads discharged and gate fees paid across Water Board Raddolugama, Ekala, Madampitiya, and garden sites.

### 6.3 Suite C: Statutory Tax Preparation Reports (Inland Revenue Compliance)
1. **Tax Computation Working Paper**: Detailed statutory reconciliation bridging accounting net profit to taxable income with statutory add-backs, loan interest deductions, and capital allowances.
2. **Expense Summary by Category & Deductibility Report**: Deductible vs. non-deductible vs. capitalized items with direct receipt links and missing-document flags.
3. **Vehicle-Wise Expense & Maintenance Report**: Per-bowser fuel and maintenance cost audits.
4. **Capital Asset Register**: Full fixed asset inventory with acquisition documentation.
5. **Capital Allowance Schedule**: Asset-class-specific tax depreciation matrix compliant with Sri Lankan rules.
6. **Annual Tax-Year Summary**: Consolidated gross business income, allowable deductions, personal relief, and estimated tax liability.
7. **Accountant Review & Sign-Off Report**: Formal audit log of all accountant verifications and adjustments.

---

## 7. Security, Row-Level Security (RLS) & Database Validation Rules

### 7.1 Row-Level Security (RLS) Policy Matrix (40 Tables)

| Table | `admin` (Owner) | `accountant` (Tax/Audit) | `manager` (Operations) | `driver` | `helper` |
|---|---|---|---|---|---|
| `business_profile` | ALL | SELECT only | SELECT only | No access | No access |
| `profiles` | ALL | SELECT all; UPDATE self | SELECT all; UPDATE self | SELECT all; UPDATE self | SELECT self |
| `customers` | ALL | SELECT all | ALL | SELECT all | SELECT assigned |
| `vehicles` | ALL | SELECT all | ALL | SELECT all | SELECT assigned |
| `disposal_sites`| ALL | SELECT all | ALL | SELECT all | SELECT all |
| `stock_tanks` | ALL | SELECT all | ALL | SELECT active | No access |
| `stock_adjustments`| ALL | SELECT all | SELECT only | No access | No access |
| `waste_movements`| ALL | SELECT all | ALL | SELECT & INSERT own | No access |
| `disposal_site_credits`| ALL | SELECT all | ALL & AUDIT | No access | No access |
| `service_zones` | ALL | SELECT all | ALL | SELECT active | SELECT active |
| `pricing_rules` | ALL | SELECT all | ALL | SELECT active | No access |
| `bookings` | ALL | SELECT all | ALL | SELECT assigned | No access |
| `jobs` | ALL | SELECT all | ALL | SELECT & UPDATE assigned | SELECT assigned |
| `job_stages` | ALL | SELECT all | ALL | SELECT & INSERT assigned | SELECT assigned |
| `invoices` | ALL | SELECT all | ALL | SELECT assigned | No access |
| `invoice_items` | ALL | SELECT all | ALL | SELECT assigned | No access |
| `payments` | ALL | SELECT all | ALL & VERIFY | INSERT cash on assigned job | No access |
| `payment_allocations`| ALL | SELECT all | ALL | SELECT own job only; INSERT/UPDATE No access | No access |
| `cash_handovers`| ALL | SELECT all | ALL & VERIFY | SELECT & INSERT own | No access |
| `fuel_logs` | ALL | SELECT all | ALL & VERIFY | SELECT & INSERT own | No access |
| `expense_categories` | ALL | ALL | SELECT active | No access | No access |
| `expenses` | ALL | ALL & TAX APPROVE | INSERT & OPERATIONAL APPROVE | SELECT & INSERT own | No access |
| `expense_documents` | ALL | ALL | ALL | SELECT & INSERT own | No access |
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
| `compensation_rules`| ALL | SELECT active | SELECT active | No access | No access |
| `crew_settlements`| ALL | SELECT all | SELECT all | SELECT own | SELECT own |
| `staff_leave_requests`| ALL | SELECT all | ALL & APPROVE | SELECT & INSERT own | SELECT & INSERT own |
| `broadcast_messages`| ALL | SELECT all | ALL | SELECT relevant | SELECT relevant |
| `message_read_receipts`| ALL | SELECT all | ALL | SELECT & INSERT own | SELECT & INSERT own |
| `audit_logs` | SELECT all | SELECT all | SELECT all | No access | No access |

---

## 8. Assumptions & Confirmed Business Settings

### 8.1 Confirmed Business Settings & Final Logic Validations
1. **Physical Waste Volume Strictly Separated from Revenue**: Confirmed that `jobs.actual_waste_liters` and `waste_movements.volume_liters` represent physical mass only. Business turnover is derived exclusively from `invoices` and `invoice_items`. Waste movements and stock adjustments generate zero revenue.
2. **Comprehensive Admin Stock Tank Controls**: Confirmed that both Admin Web and Admin Mobile support adding tanks, editing details, increasing/decreasing max capacity (with shrinkage guard), audited stock adjustments (increase/decrease), and viewing movement, adjustment, and capacity update histories.
3. **Exact Stock Balance Invariant**: Confirmed calculation formula:
   $$\text{Current Stock Balance} = \text{Opening Stock} + \text{Inflows from Jobs} - \text{Dispatches to Disposal Sites} + \text{Adjustment Increases} - \text{Adjustment Decreases}$$
   Anti-double-counting verified across direct job disposal, yard buffering, bulk secondary dispatch, and tank transfers. Stock adjustments never create artificial jobs or revenue.
4. **Waste Movement Reconciliation**: Confirmed multi-unloading across disposal sites, split unloading between external sites and yard stock tanks, secondary tank-to-site bulk dispatches, and full 8-point metadata tracking with gate pass and flow meter photo proofs.
5. **Driver Salary Architecture & Independent Activities**:
   - **Activity A (Customer Turn)**: LKR 1,000 per completed customer visit (independent of volume/tank size).
   - **Activity B (Stock Tank to Ja-Ela Garden)**: LKR 500 per completed transfer trip.
   - Configurable independently per vehicle and per driver; historical settlements frozen with rate snapshots so rate edits never trigger retroactive recalculations.
   - Distinct database sources (`jobs` vs `waste_movements`) prevent activity mixing and double-counting.
6. **Driver Cash Settlement & Company Payable Invariants**:
   - $\text{Net Company Payable} = \text{Cash Collected} - \text{Approved Driver Expenses} + \text{Carried-over Unpaid Payable}$.
   - Unapproved expenses, credit jobs, driver loans/advances, and driver salary are strictly excluded from company cash payable.
   - Online transfers remain pending until Admin verification; cheques follow 4-stage lifecycle.
7. **Prepaid Disposal Credit System**: Table `disposal_sites` tracks prepaid credit balances; automatic deduction occurs strictly upon confirmed unloading in `waste_movements`.
8. **HR & Communications**: Integrated driver leave requests (`staff_leave_requests`) and high-priority admin broadcast messages with read receipts (`broadcast_messages`, `message_read_receipts`).
9. **VAT Registration Status**: Formally confirmed as **NOT REGISTERED**. All VAT invoicing remains disabled by default.
10. **Expense Document Policy**: Multi-document support with explicit logging of missing documents (zero fabrication).
11. **Company-Specific Previous Pending Cash Collection**: Confirmed blind driver intake on the current job screen without revealing past debts, linked to customer, current job, vehicle, driver, and timestamp. Stored as an unallocated cash receipt (`payments.collection_type = 'previous_pending_collection'`). Admin alone allocates across past invoices via Admin Web/Mobile. Increases driver cash-in-hand and company cash collection exactly once with zero duplicate payments.

### 8.2 Questions for Business Owner & Qualified Accountant Confirmation
1. **WHT / AIT Certificates**: Confirm whether DW Transport receives withholding tax certificates from commercial bank fixed deposits to credit against quarterly self-assessment installments.
2. **Garden Disposal Permits**: Confirm whether disposal at Udugampola and Ja-Ela private garden sites requires local Pradeshiya Sabha environmental permit numbers to be tracked in `disposal_sites`.

---

## 9. Complete Summary of Proposed Tables (40 Tables)

| # | Table Name | Domain Module | Primary Function |
|---|---|---|---|
| **1** | `business_profile` | 1. Entity & Identity | Company legal metadata, TIN, and initial VAT status: NOT REGISTERED |
| **2** | `profiles` | 1. Entity & Identity | Staff accounts, roles (`admin`, `manager`, `accountant`, `driver`, `helper`) & avatar photo |
| **3** | `customers` | 2. CRM & Debtors | Household & corporate client directory (TIN, VAT, credit terms) |
| **4** | `vehicles` | 3. Fleet & Yard Assets | Bowser fleet, tank capacity, hose reach, access lane class |
| **5** | `disposal_sites` | 3. Fleet & Yard Assets | Wastewater plants (Raddolugama, Ekala, Madampitiya, Udugampola, Ja-Ela) & prepaid credit balance |
| **6** | `stock_tanks` | 3. Fleet & Yard Assets | Yard holding tanks with editable capacity, downsizing guard & capacity audit trail |
| **7** | `stock_adjustments` | 3. Fleet & Yard Assets | Audited manual tank stock corrections (increase/decrease, zero revenue impact) |
| **8** | `waste_movements` | 3. Fleet & Yard Assets | Sludge movement ledger (Bowser/Tank/Site flows, load splitting, gate/meter proofs) |
| **9** | `disposal_site_credits`| 3. Fleet & Yard Assets | Audited ledger of prepaid disposal credits & deductions triggered upon confirmed unloading |
| **10** | `service_zones` | 4. Pricing & Tariffs | Sri Lankan geographic operational logistics zones |
| **11** | `pricing_rules` | 4. Pricing & Tariffs | Configurable tariffs by zone, capacity tier, and extra hose |
| **12** | `bookings` | 5. Bookings & Field Ops | Inbound customer requests (fractional loads & custom litres) |
| **13** | `jobs` | 5. Bookings & Field Ops | Trip orders, driver dispatch, dual price tracking, load volume overrides |
| **14** | `job_stages` | 5. Bookings & Field Ops | Timestamped GPS milestones and photographic suction/dump logs |
| **15** | `invoices` | 6. Billing & Allocations | Formal invoices (VAT disabled while unregistered, tracking balances) |
| **16** | `invoice_items` | 6. Billing & Allocations | Itemized charges: base suction, distance, extra hose, dump fee |
| **17** | `payments` | 6. Billing & Allocations | Master payment receipts: current job cash & blind previous pending collections, cheque lifecycle |
| **18** | `payment_allocations`| 6. Billing & Allocations | Portioned allocations linking payments to jobs/invoices (multi-job & partial) |
| **19** | `cash_handovers` | 6. Billing & Allocations | Driver daily cash reconciliation, approved expense deduction, cumulative payable & shortage audit |
| **20** | `fuel_logs` | 7. Fleet Expenses | Diesel consumption with multi-angle photographic evidence |
| **21** | `expense_categories` | 7. Fleet Expenses | Configurable chart of accounts with tax deductibility tags |
| **22** | `expenses` | 7. Fleet Expenses | Operating & fleet expenses with supplier TIN & tax status |
| **23** | `expense_documents` | 7. Fleet Expenses | Multi-document attachments per expense & missing-receipt tracking |
| **24** | `business_loans` | 8. Commercial Loans | Bowser financing, leases, and commercial bank loan facilities |
| **25** | `loan_repayments` | 8. Commercial Loans | Monthly loan installments (Principal vs. Deductible Interest) |
| **26** | `proprietor_drawings`| 9. Proprietor Finances | Personal drawings strictly isolated from business expenses |
| **27** | `proprietor_other_incomes`| 9. Proprietor Finances | External employment, rental, interest & dividend streams |
| **28** | `tax_year_configs` | 10. Tax & Statutory | Sri Lankan tax year (01 Apr - 31 Mar), personal relief, tax slabs |
| **29** | `capital_assets` | 10. Tax & Statutory | Fixed asset register with category-specific capital allowance rates |
| **30** | `capital_allowance_schedules`| 10. Tax & Statutory | Annual statutory capital allowance depreciation matrix |
| **31** | `tax_adjustments` | 10. Tax & Statutory | Statutory add-backs, depreciation reversals & allowances |
| **32** | `annual_tax_computations`| 10. Tax & Statutory | Master annual individual tax return computation sheet |
| **33** | `tax_computation_line_items`| 10. Tax & Statutory | Detailed computation lines & statutory Act references |
| **34** | `accountant_reviews`| 10. Tax & Statutory | Formal certified accountant audit sign-off log (CA/CIMA/AAT) |
| **35** | `compensation_rules`| 11. Payroll & HR | Configurable multi-model driver rates (Activity A customer turn LKR 1000, Activity B Ja-Ela transfer LKR 500) |
| **36** | `crew_settlements` | 11. Payroll & HR | Crew payroll statements, frozen rate snapshots, settled job/movement anti-duplicate tracking |
| **37** | `staff_leave_requests`| 11. Payroll & HR | Driver/crew leave requests and managerial approval workflows |
| **38** | `broadcast_messages` | 11. Governance & Comm | Admin broadcast announcements, safety directives & high-priority driver alerts |
| **39** | `message_read_receipts`| 11. Governance & Comm | Driver read receipts and safety acknowledgement tracking |
| **40** | `audit_logs` | 11. Governance & Comm | Immutable security and financial audit trail |
