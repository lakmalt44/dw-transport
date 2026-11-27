# Gully Bowser & Wastewater Management System — Database Plan

## 1. Database Architecture & Design Principles

The Gully Bowser & Wastewater Management System utilizes **Supabase PostgreSQL** as its single, shared cloud database. All client applications (Web Admin, Admin Mobile, Driver Mobile) and future AI voice integrations read and write through this unified schema.

### Key Architectural Guidelines
- **Unified Schema**: A single database serves all applications with role-based visibility.
- **Row-Level Security (RLS)**: Enforced on every table to guarantee data privacy and role isolation.
- **Auditability**: Every financial change, booking cancellation, and status mutation is recorded in `audit_logs`.
- **Localization & Currency**: Financial values are stored as integers in cents or numeric decimals (`NUMERIC(12,2)`) in **Sri Lankan Rupees (LKR)**.
- **Spatial Data**: GPS coordinates stored as `DECIMAL(10, 7)` for latitude and longitude (ready for PostGIS extension when needed).

---

## 2. Entity-Relationship Model

```mermaid
erDiagram
    PROFILES ||--o{ BOOKINGS : "creates/manages"
    PROFILES ||--o{ JOBS : "assigned as driver/helper"
    CUSTOMERS ||--o{ BOOKINGS : "requests"
    CUSTOMERS ||--o{ INVOICES : "billed to"
    BOOKINGS ||--o| JOBS : "converted to"
    VEHICLES ||--o{ JOBS : "assigned to"
    VEHICLES ||--o{ FUEL_LOGS : "consumed by"
    VEHICLES ||--o{ EXPENSES : "incurred by"
    JOBS ||--o{ JOB_STAGES : "tracks"
    JOBS ||--o| INVOICES : "generates"
    DISPOSAL_SITES ||--o{ JOBS : "dumped at"
    INVOICES ||--o{ PAYMENTS : "paid via"
    PROFILES ||--o{ CREW_SETTLEMENTS : "earns"
```

---

## 3. Relational Schema Specification

### 3.1 Core Users & Profiles (`profiles`)
Extends Supabase's built-in `auth.users` table with business-specific profile information.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, References `auth.users(id)` ON DELETE CASCADE | Matches Supabase Auth user ID |
| `role` | `TEXT` | NOT NULL, CHECK in (`admin`, `manager`, `driver`, `helper`) | User authorization role |
| `full_name` | `VARCHAR(150)` | NOT NULL | Full name of the user |
| `phone_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | Sri Lankan phone number (e.g. `+94771234567`) |
| `nic_number` | `VARCHAR(20)` | UNIQUE | National Identity Card (NIC) number |
| `preferred_language` | `VARCHAR(10)` | DEFAULT `'si'`, CHECK in (`si`, `en`) | Preferred UI language (`si` = Sinhala, `en` = English) |
| `is_active` | `BOOLEAN` | DEFAULT `TRUE` | Soft disable switch |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Profile creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Profile last updated timestamp |

---

### 3.2 Customers (`customers`)
Stores residential, commercial, industrial, and government clients.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Unique customer ID |
| `customer_code` | `VARCHAR(20)` | UNIQUE, NOT NULL | Human-readable code (e.g. `CUST-00104`) |
| `customer_type` | `TEXT` | NOT NULL, CHECK in (`residential`, `commercial`, `industrial`, `government`) | Classification for pricing and billing terms |
| `full_name` | `VARCHAR(200)` | NOT NULL | Customer name or company name |
| `contact_person` | `VARCHAR(150)` | NULL | For corporate accounts |
| `phone_primary` | `VARCHAR(20)` | NOT NULL | Primary contact phone |
| `phone_secondary` | `VARCHAR(20)` | NULL | Alternative phone |
| `email` | `VARCHAR(100)` | NULL | Billing email |
| `address_line1` | `VARCHAR(255)` | NOT NULL | Street address |
| `address_line2` | `VARCHAR(255)` | NULL | Area / suburb |
| `city` | `VARCHAR(100)` | NOT NULL | City or town (e.g., Maharagama, Wattala) |
| `postal_code` | `VARCHAR(10)` | NULL | Sri Lankan postal code |
| `latitude` | `DECIMAL(10, 7)` | NULL | GPS latitude for routing |
| `longitude` | `DECIMAL(10, 7)` | NULL | GPS longitude for routing |
| `landmark_notes` | `TEXT` | NULL | Landmark guidance for drivers in Sinhala/English |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Record creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Record update timestamp |

---

### 3.3 Bowser Fleet (`vehicles`)
Tracks gully bowsers, vacuum pumps, capacities, and legal document compliance.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Unique vehicle identifier |
| `registration_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | Sri Lankan vehicle plate (e.g. `WP NA-4521`) |
| `vehicle_make_model` | `VARCHAR(100)` | NOT NULL | e.g., Isuzu Forward, Tata LPT 1613 |
| `tank_capacity_liters` | `INTEGER` | NOT NULL | Capacity in liters (e.g., 5000, 7000, 10000) |
| `pump_type` | `VARCHAR(100)` | NOT NULL | Vacuum pump model / specification |
| `fuel_type` | `VARCHAR(20)` | DEFAULT `'diesel'` | Primary fuel type |
| `status` | `TEXT` | NOT NULL, CHECK in (`active`, `on_trip`, `maintenance`, `retired`) | Operational availability |
| `current_odometer` | `INTEGER` | NOT NULL DEFAULT 0 | Latest recorded odometer reading in KM |
| `insurance_expiry` | `DATE` | NOT NULL | Insurance policy renewal date |
| `revenue_license_expiry`| `DATE` | NOT NULL | Sri Lankan revenue license expiry |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp |

---

### 3.4 Municipal Disposal Sites (`disposal_sites`)
Approved wastewater treatment facilities and municipal sludge beds where gully bowsers legally discharge.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Unique facility ID |
| `name` | `VARCHAR(150)` | NOT NULL | Site name (e.g., Wellawatta Pumping Station, Kaduwela Sludge Bed) |
| `authority_name` | `VARCHAR(150)` | NOT NULL | Municipal Council / Pradeshiya Sabha name |
| `standard_gate_fee_lkr` | `NUMERIC(10, 2)`| NOT NULL DEFAULT 0.00 | Fee charged by municipality per discharge in LKR |
| `latitude` | `DECIMAL(10, 7)` | NULL | GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | GPS longitude |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp |

---

### 3.5 Bookings (`bookings`)
Inbound service requests captured via web admin, manual phone intake, or AI telephone agent.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Unique booking ID |
| `booking_number` | `VARCHAR(25)` | UNIQUE, NOT NULL | Formatted sequence (e.g. `BK-2026-0012`) |
| `customer_id` | `UUID` | References `customers(id)` | Associated customer |
| `source` | `TEXT` | NOT NULL, CHECK in (`phone_call`, `web_admin`, `ai_voice_call`, `whatsapp`, `walk_in`) | Intake channel |
| `requested_date` | `DATE` | NOT NULL | Requested service date |
| `requested_time_slot` | `VARCHAR(50)` | NULL | Morning (8am-12pm), Afternoon (12pm-4pm), etc. |
| `estimated_liters` | `INTEGER` | NULL | Estimated sludge volume in liters |
| `urgency` | `TEXT` | DEFAULT `'normal'`, CHECK in (`normal`, `urgent`, `emergency_overflow`) | Priority flag |
| `site_address` | `TEXT` | NOT NULL | Service location |
| `site_latitude` | `DECIMAL(10, 7)` | NULL | Coordinates |
| `site_longitude` | `DECIMAL(10, 7)` | NULL | Coordinates |
| `status` | `TEXT` | NOT NULL, CHECK in (`pending`, `confirmed`, `converted_to_job`, `cancelled`) | Booking state |
| `quoted_price_lkr` | `NUMERIC(10, 2)`| NULL | Estimated price quoted to customer |
| `notes` | `TEXT` | NULL | Operator or customer notes |
| `ai_transcript` | `TEXT` | NULL | Raw transcript if captured by AI voice agent |
| `created_by` | `UUID` | References `profiles(id)` | Operator who created the record |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Modification timestamp |

---

### 3.6 Jobs & Dispatches (`jobs`)
Active operational job orders assigned to a vehicle and crew.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Unique job ID |
| `job_number` | `VARCHAR(25)` | UNIQUE, NOT NULL | Formatted sequence (e.g. `JOB-2026-0089`) |
| `booking_id` | `UUID` | References `bookings(id)` | Originating booking |
| `customer_id` | `UUID` | References `customers(id)` | Customer reference |
| `vehicle_id` | `UUID` | References `vehicles(id)` | Assigned gully bowser |
| `driver_id` | `UUID` | References `profiles(id)` | Assigned driver |
| `helper_id` | `UUID` | References `profiles(id)` | Assigned helper (crew member) |
| `disposal_site_id` | `UUID` | References `disposal_sites(id)` | Target municipal disposal site |
| `scheduled_date` | `DATE` | NOT NULL | Scheduled execution date |
| `status` | `TEXT` | NOT NULL, CHECK in (`scheduled`, `dispatched`, `en_route`, `on_site`, `suction_done`, `dumping`, `completed`, `cancelled`) | Real-time trip status |
| `start_odometer` | `INTEGER` | NULL | Starting kilometer reading |
| `end_odometer` | `INTEGER` | NULL | Finishing kilometer reading |
| `actual_waste_liters`| `INTEGER` | NULL | Actual volume extracted |
| `driver_trip_commission_lkr`| `NUMERIC(8, 2)` | DEFAULT 0.00 | Allowance earned by driver for this trip |
| `helper_trip_commission_lkr`| `NUMERIC(8, 2)` | DEFAULT 0.00 | Allowance earned by helper for this trip |
| `driver_notes` | `TEXT` | NULL | Driver observations |
| `started_at` | `TIMESTAMPTZ` | NULL | Job start timestamp |
| `completed_at` | `TIMESTAMPTZ` | NULL | Completion timestamp |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Updated timestamp |

---

### 3.7 Job Stage Timeline (`job_stages`)
High-resolution milestone tracking for live fleet monitoring.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Stage record ID |
| `job_id` | `UUID` | References `jobs(id)` ON DELETE CASCADE | Associated job |
| `stage_name` | `TEXT` | NOT NULL, CHECK in (`dispatched`, `arrived_site`, `suction_started`, `suction_ended`, `arrived_dump`, `dump_completed`, `returned_yard`) | Milestone name |
| `recorded_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp of milestone |
| `latitude` | `DECIMAL(10, 7)` | NULL | GPS latitude at milestone |
| `longitude` | `DECIMAL(10, 7)` | NULL | GPS longitude at milestone |
| `photo_urls` | `TEXT[]` | DEFAULT ARRAY[]::TEXT[] | Array of Supabase Storage photo paths |
| `notes` | `TEXT` | NULL | Milestone remarks |

---

### 3.8 Invoices (`invoices`)
Financial billing records issued in Sri Lankan Rupees (LKR).

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Invoice ID |
| `invoice_number` | `VARCHAR(25)` | UNIQUE, NOT NULL | Formatted sequence (e.g. `INV-2026-0045`) |
| `job_id` | `UUID` | References `jobs(id)` | Completed job reference |
| `customer_id` | `UUID` | References `customers(id)` | Customer billed |
| `base_service_charge_lkr`| `NUMERIC(10, 2)` | NOT NULL | Base suction fee |
| `distance_surcharge_lkr` | `NUMERIC(10, 2)` | DEFAULT 0.00 | Per-KM surcharge |
| `municipal_disposal_fee_lkr`| `NUMERIC(10, 2)`| DEFAULT 0.00 | Reimbursable council dumping fee |
| `discount_lkr` | `NUMERIC(10, 2)` | DEFAULT 0.00 | Authorized discounts |
| `tax_lkr` | `NUMERIC(10, 2)` | DEFAULT 0.00 | Applicable VAT/SSCL |
| `total_amount_lkr` | `NUMERIC(10, 2)` | NOT NULL | Net payable in LKR |
| `paid_amount_lkr` | `NUMERIC(10, 2)` | DEFAULT 0.00 | Total collected so far |
| `payment_status` | `TEXT` | NOT NULL, CHECK in (`unpaid`, `partially_paid`, `paid`, `waived`) | Payment status |
| `due_date` | `DATE` | NOT NULL | Payment deadline |
| `issued_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Issuance date |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Record created |

---

### 3.9 Payments & Collections (`payments`)
Reconciles money collected in the field by drivers or received via bank transfer.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Payment ID |
| `receipt_number` | `VARCHAR(25)` | UNIQUE, NOT NULL | Receipt sequence (e.g. `REC-2026-0034`) |
| `invoice_id` | `UUID` | References `invoices(id)` | Invoiced debt |
| `amount_lkr` | `NUMERIC(10, 2)` | NOT NULL, CHECK (`amount_lkr > 0`) | Amount collected in LKR |
| `payment_method` | `TEXT` | NOT NULL, CHECK in (`cash`, `bank_transfer`, `cheque`, `online_card`) | Method of settlement |
| `collected_by_id` | `UUID` | References `profiles(id)` | Driver or Manager who received payment |
| `transaction_ref`| `VARCHAR(100)` | NULL | Bank slip reference or cheque number |
| `receipt_photo_url`| `TEXT` | NULL | Photo of cash voucher or bank deposit slip |
| `is_verified_by_manager`| `BOOLEAN` | DEFAULT `FALSE` | Management verification of cash deposit |
| `verified_by_id` | `UUID` | References `profiles(id)` | Manager who approved cash handover |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp |

---

### 3.10 Fuel Logs (`fuel_logs`)
Rigorous diesel monitoring for bowsers.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Fuel log ID |
| `vehicle_id` | `UUID` | References `vehicles(id)` | Bowser fueled |
| `driver_id` | `UUID` | References `profiles(id)` | Driver who pumped fuel |
| `fill_date` | `DATE` | NOT NULL | Date of refueling |
| `odometer_reading`| `INTEGER` | NOT NULL | Kilometer counter at pump |
| `liters_filled` | `NUMERIC(6, 2)` | NOT NULL | Liters of diesel |
| `cost_per_liter_lkr`| `NUMERIC(6, 2)` | NOT NULL | Price per liter (e.g. LKR 370.00) |
| `total_cost_lkr` | `NUMERIC(10, 2)` | NOT NULL | Total cost in LKR |
| `fuel_station_name`| `VARCHAR(150)`| NOT NULL | e.g. CEYPETCO Maharagama, LIOC Nugegoda |
| `receipt_photo_url`| `TEXT` | NOT NULL | Supabase Storage path of fuel bill |
| `is_verified` | `BOOLEAN` | DEFAULT `FALSE` | Manager audit confirmation |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp |

---

### 3.11 Operating Expenses (`expenses`)
Captures vehicle maintenance, spare parts, municipal dumping gate cash, highway tolls, and crew meals.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Expense ID |
| `category` | `TEXT` | NOT NULL, CHECK in (`vehicle_maintenance`, `spare_parts`, `dump_gate_fee`, `toll_fee`, `police_fine`, `crew_meals`, `other`) | Category |
| `vehicle_id` | `UUID` | References `vehicles(id)` | Associated vehicle (optional) |
| `job_id` | `UUID` | References `jobs(id)` | Associated job (optional) |
| `amount_lkr` | `NUMERIC(10, 2)` | NOT NULL | Expense amount in LKR |
| `description` | `TEXT` | NOT NULL | Detailed reason in Sinhala or English |
| `receipt_url` | `TEXT` | NULL | Photo proof of voucher/bill |
| `recorded_by_id` | `UUID` | References `profiles(id)` | Staff member who paid |
| `status` | `TEXT` | DEFAULT `'pending'`, CHECK in (`pending`, `approved`, `rejected`) | Manager approval state |
| `approved_by_id` | `UUID` | References `profiles(id)` | Approver |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp |

---

### 3.12 Crew Settlements & Payroll (`crew_settlements`)
Consolidates base salary, trip allowances, cash advances, and deductions for drivers and helpers.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Settlement record ID |
| `staff_id` | `UUID` | References `profiles(id)` | Driver or Helper |
| `period_start` | `DATE` | NOT NULL | Start of payroll cycle |
| `period_end` | `DATE` | NOT NULL | End of payroll cycle |
| `total_trips_completed`| `INTEGER` | DEFAULT 0 | Count of successful loads |
| `base_salary_lkr` | `NUMERIC(10, 2)` | NOT NULL DEFAULT 0.00 | Monthly base salary |
| `trip_allowances_lkr` | `NUMERIC(10, 2)` | NOT NULL DEFAULT 0.00 | Accumulated trip commissions |
| `deductions_lkr` | `NUMERIC(10, 2)` | NOT NULL DEFAULT 0.00 | Cash advances or penalties |
| `net_payable_lkr` | `NUMERIC(10, 2)` | NOT NULL | Final amount paid in LKR |
| `payment_status` | `TEXT` | DEFAULT `'draft'`, CHECK in (`draft`, `approved`, `disbursed`) | Settlement status |
| `disbursed_at` | `TIMESTAMPTZ` | NULL | Payment date |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp |

---

### 3.13 Audit Logs (`audit_logs`)
System-wide security and compliance ledger.

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | Primary Key, DEFAULT `gen_random_uuid()` | Log entry ID |
| `user_id` | `UUID` | References `profiles(id)` | Actor who triggered event |
| `action` | `VARCHAR(50)` | NOT NULL | e.g. `CREATE`, `UPDATE_STATUS`, `DELETE`, `PAYMENT_OVERRIDE` |
| `entity_type` | `VARCHAR(50)` | NOT NULL | e.g. `jobs`, `invoices`, `payments`, `vehicles` |
| `entity_id` | `UUID` | NOT NULL | ID of modified entity |
| `old_values` | `JSONB` | NULL | Snapshot before mutation |
| `new_values` | `JSONB` | NULL | Snapshot after mutation |
| `ip_address` | `INET` | NULL | Client IP address |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Immutable log time |

---

## 4. Row-Level Security (RLS) Policy Summary

| Table | Admin | Manager | Driver | Helper |
|---|---|---|---|---|
| `profiles` | Full Access | Read all, edit self | Read all, edit self | Read all, edit self |
| `customers` | Full Access | Full Access | Read only | Read only |
| `vehicles` | Full Access | Full Access | Read only | Read only |
| `disposal_sites`| Full Access | Full Access | Read only | Read only |
| `bookings` | Full Access | Full Access | Read assigned | No access |
| `jobs` | Full Access | Full Access | Read & update assigned | Read assigned |
| `job_stages` | Full Access | Full Access | Insert & read assigned | Read assigned |
| `invoices` | Full Access | Full Access | Read assigned job invoice | No access |
| `payments` | Full Access | Full Access & verify | Insert cash payment on assigned job | No access |
| `fuel_logs` | Full Access | Full Access & verify | Insert & read own logs | No access |
| `expenses` | Full Access | Full Access & approve | Insert & read own expenses | No access |
| `crew_settlements`| Full Access| Full Access | Read own settlements | Read own settlements |
| `audit_logs` | Read only | Read only | No access | No access |

---

## 5. Storage Buckets Plan

Four dedicated Supabase Storage buckets configured with authenticated access policies:
1. `job-photos` (Public read via signed URL; Driver write for assigned jobs).
2. `fuel-receipts` (Restricted read to Admin/Manager; Driver write).
3. `disposal-slips` (Restricted read to Admin/Manager; Driver write).
4. `vehicle-documents` (Admin and Manager read/write; Drivers read-only).
