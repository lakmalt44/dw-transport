# DW Transport Management System — Cloud Database Design Review (Phase 2)

## 1. Executive Summary & Gap Analysis vs. Existing `DATABASE_PLAN.md`

This document presents the detailed, production-grade cloud database schema design for the **DW Transport Management System (Gully Bowser Services)** using **Supabase PostgreSQL**.

Following a thorough evaluation of the initial architectural outline in `documentation/DATABASE_PLAN.md` against real-world Sri Lankan gully bowser operating realities, several critical operational gaps and conflicting requirements were identified and rectified in this schema specification.

---

### 1.1 Gap Analysis & Identified Rectifications

| # | Domain Area | Initial `DATABASE_PLAN.md` State | Real-World Business Need | Rectification in this Review |
|---|---|---|---|---|
| **1** | **Pricing Model** | Static `quoted_price_lkr` field in `bookings`. No configurable rules. | Pricing depends on capacity tier, service zone, distance (KM), and suction hose extensions. | Introduced `pricing_rules` and `service_zones` tables with configurable rates. |
| **2** | **Vehicle & Hose Constraints** | Only tracked `tank_capacity_liters`. | Many Sri Lankan houses have narrow access lanes or septic tanks 100ft–150ft away from the road. | Added `carried_hose_length_meters`, `max_hose_extension_meters`, and `lane_access_class` to `vehicles`. |
| **3** | **Job Assignment & Failure States** | Linear status progression (`scheduled` -> `completed`). | Drivers may reject assignments; jobs fail due to narrow lanes, unreachable customers, solid sludge, or pump failure. | Added driver acceptance flow (`assigned`, `accepted`, `rejected`) and comprehensive `failure_reason` tracking on `jobs`. |
| **4** | **Quoted vs. Final Price** | Only tracked invoice totals without retaining quote variance. | On-site inspections often reveal extra loads, difficult access, or customer price negotiation. | Explicitly separate `original_quoted_price_lkr`, `final_agreed_price_lkr`, and `price_adjustment_reason`. |
| **5** | **Driver Cash Handovers** | Payments recorded individually without day-end reconciliation. | Drivers collect cash from multiple residential jobs and must hand it to the manager at the yard. | Introduced dedicated `cash_handovers` table tracking collections, physical handover, shortages, and manager sign-off. |
| **6** | **Salaries & Payroll Rules** | Hardcoded fields in `crew_settlements`. | Business rules for per-load allowances, distance bonuses, and base salaries change periodically and must be configurable. | Introduced `compensation_rules` table; removed hardcoded rates from code. |
| **7** | **Fuel Monitoring & Evidence** | Single receipt photo field in `fuel_logs`. | High fuel pilferage risk requires photographic proof of meter before, meter after, pump meter, and odometer. | Added `fuel_gauge_before_photo_url`, `fuel_gauge_after_photo_url`, `pump_meter_photo_url`, and `odometer_photo_url`. |
| **8** | **Invoicing & Taxes** | Flat invoice table without line items or tax toggles. | Commercial accounts require itemized invoices (base fee, extra hose, dump fee, VAT/SSCL); households do not. | Introduced `invoice_items`, tax rate flags (`is_tax_applied`, `tax_rate_percent`), and digital signature fields. |
| **9** | **Cheque Payment Tracking** | Single `payment_method` enum with no clearance workflow. | Corporate clients frequently pay via post-dated cheques that take days to clear or may bounce. | Added cheque lifecycle fields: `cheque_number`, `bank_name`, `cheque_date`, `cheque_status` (`pending`, `cleared`, `bounced`). |
| **10** | **Company Customer Terms** | Flat customer entity treating households and companies identically. | Companies have Tax Identification Numbers (TIN), credit limits, and credit periods (e.g., Net 30). | Added `tin_number`, `credit_limit_lkr`, and `payment_terms_days` to `customers`. |
| **11** | **AI Telephone Bookings** | Simple text column for `ai_transcript`. | Real telephony needs audio recording URLs, call duration, caller phone, Sinhala/English detection, and confidence scores. | Structured AI voice intake fields in `bookings` with verification workflows. |

---

## 2. Complete Relational Database Schema Specification

```mermaid
erDiagram
    PROFILES ||--o{ BOOKINGS : "manages"
    PROFILES ||--o{ JOBS : "driver_or_helper"
    PROFILES ||--o{ CASH_HANDOVERS : "driver_or_manager"
    PROFILES ||--o{ CREW_SETTLEMENTS : "earns"
    CUSTOMERS ||--o{ BOOKINGS : "places"
    CUSTOMERS ||--o{ INVOICES : "billed_to"
    SERVICE_ZONES ||--o{ PRICING_RULES : "governs"
    PRICING_RULES ||--o{ JOBS : "applies_to"
    VEHICLES ||--o{ JOBS : "assigned_to"
    VEHICLES ||--o{ FUEL_LOGS : "consumes"
    VEHICLES ||--o{ EXPENSES : "incurs"
    DISPOSAL_SITES ||--o{ JOBS : "sludge_dumped_at"
    BOOKINGS ||--o| JOBS : "converts_to"
    JOBS ||--o{ JOB_STAGES : "progresses_through"
    JOBS ||--o| INVOICES : "generates"
    INVOICES ||--o{ INVOICE_ITEMS : "contains"
    INVOICES ||--o{ PAYMENTS : "settled_by"
    COMPENSATION_RULES ||--o{ CREW_SETTLEMENTS : "determines_pay"
    PROFILES ||--o{ AUDIT_LOGS : "performed_by"
```

---

### 2.1 Table: `profiles`
- **Purpose**: Extends Supabase `auth.users` with company-specific employee information, roles, and localized contact details.
- **Relationships**:
  - 1:1 with `auth.users(id)`.
  - 1:N with `jobs` (as driver or helper).
  - 1:N with `cash_handovers` (as driver or receiving manager).
  - 1:N with `crew_settlements`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK, FK -> `auth.users(id)` ON DELETE CASCADE | None | User UUID matching Supabase Auth |
| `role` | `VARCHAR(20)` | NOT NULL, CHECK (`role IN ('admin', 'manager', 'driver', 'helper')`) | `'driver'` | User system role |
| `full_name` | `VARCHAR(150)` | NOT NULL | None | Full legal name |
| `display_name` | `VARCHAR(100)` | NULL | None | Nickname / familiar name for dispatch board |
| `phone_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan mobile number (e.g. `+94771234567`) |
| `emergency_contact_phone` | `VARCHAR(20)` | NULL | None | Emergency family contact |
| `nic_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan National Identity Card number |
| `driving_license_number` | `VARCHAR(30)` | UNIQUE, NULL | None | Required for drivers; Heavy vehicle endorsed |
| `driving_license_expiry` | `DATE` | NULL | None | Required for drivers |
| `preferred_language` | `VARCHAR(5)` | NOT NULL, CHECK (`preferred_language IN ('si', 'en')`) | `'si'` | Preferred UI language (`si`=Sinhala, `en`=English) |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active employment status flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Profile creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Profile update timestamp |

- **Indexes & Unique Constraints**:
  - `UNIQUE (phone_number)`
  - `UNIQUE (nic_number)`
  - `UNIQUE (driving_license_number)`
  - `INDEX idx_profiles_role (role)`

---

### 2.2 Table: `customers`
- **Purpose**: Master directory of residential households, commercial businesses, industrial factories, and governmental bodies.
- **Relationships**:
  - 1:N with `bookings`.
  - 1:N with `invoices`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique customer ID |
| `customer_code` | `VARCHAR(25)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `CUST-00245`) |
| `customer_type` | `VARCHAR(20)` | NOT NULL, CHECK (`customer_type IN ('household', 'company', 'government')`) | `'household'` | Customer classification |
| `full_name` | `VARCHAR(200)` | NOT NULL | None | Individual name or Registered Business name |
| `tin_number` | `VARCHAR(30)` | NULL | None | Taxpayer Identification Number (for companies) |
| `vat_registration_number`| `VARCHAR(30)` | NULL | None | VAT registration number (for VAT invoices) |
| `contact_person_name` | `VARCHAR(150)` | NULL | None | Primary contact person for corporate accounts |
| `contact_person_designation` | `VARCHAR(100)` | NULL | None | e.g. Factory Manager, Maintenance Officer |
| `phone_primary` | `VARCHAR(20)` | NOT NULL | None | Primary contact number |
| `phone_secondary` | `VARCHAR(20)` | NULL | None | Secondary or landline number |
| `email` | `VARCHAR(120)` | NULL | None | Email for PDF invoice dispatch |
| `address_line1` | `VARCHAR(255)` | NOT NULL | None | Street number and street name |
| `address_line2` | `VARCHAR(255)` | NULL | None | Locality / village / estate |
| `city` | `VARCHAR(100)` | NOT NULL | None | Town/City (e.g. Nugegoda, Homagama) |
| `district` | `VARCHAR(50)` | NOT NULL | `'Colombo'` | Sri Lankan Administrative District |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | GPS longitude |
| `landmark_notes` | `TEXT` | NULL | None | Landmark description (e.g. "Opposite temple, yellow gate") |
| `road_access_notes` | `TEXT` | NULL | None | Access guidance (e.g. "Narrow lane, 10-wheeler cannot enter") |
| `credit_limit_lkr` | `NUMERIC(12, 2)`| NOT NULL | `0.00` | Maximum credit permitted for corporate accounts |
| `payment_terms_days` | `INTEGER` | NOT NULL | `0` | `0` = Cash on delivery; `30` = Net 30 days for companies |
| `is_blacklisted` | `BOOLEAN` | NOT NULL | `FALSE` | Blacklist flag for non-paying customers |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Registration timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Last modified timestamp |

- **Indexes & Unique Constraints**:
  - `UNIQUE (customer_code)`
  - `INDEX idx_customers_phone (phone_primary)`
  - `INDEX idx_customers_city (city)`
  - `INDEX idx_customers_type (customer_type)`

---

### 2.3 Table: `vehicles`
- **Purpose**: Gully bowser fleet assets, capacity ratings, suction hose configurations, and legal compliance tracking.
- **Relationships**:
  - 1:N with `jobs`.
  - 1:N with `fuel_logs`.
  - 1:N with `expenses`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique vehicle identifier |
| `registration_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan vehicle plate (e.g. `WP NA-4521`) |
| `vehicle_make_model` | `VARCHAR(100)` | NOT NULL | None | Vehicle brand & model (e.g. Isuzu Forward, Tata 1613) |
| `chassis_number` | `VARCHAR(50)` | UNIQUE, NULL | None | Vehicle chassis identifier |
| `tank_capacity_liters` | `INTEGER` | NOT NULL, CHECK (`tank_capacity_liters > 0`) | None | Sludge tank capacity (e.g. 4000, 6000, 10000) |
| `carried_hose_length_meters`| `INTEGER` | NOT NULL, CHECK (`carried_hose_length_meters >= 10`) | `30` | Standard hose permanently mounted on truck |
| `max_hose_extension_meters` | `INTEGER` | NOT NULL, CHECK (`max_hose_extension_meters >= carried_hose_length_meters`) | `60` | Max extension hose lengths vehicle can operate |
| `lane_access_class` | `VARCHAR(30)` | NOT NULL, CHECK (`lane_access_class IN ('compact_narrow_lane', 'standard_lane', 'heavy_arterial_only')`) | `'standard_lane'` | Size classification for matching street width |
| `pump_model` | `VARCHAR(100)` | NOT NULL | None | High-vacuum pump make and model |
| `fuel_type` | `VARCHAR(20)` | NOT NULL | `'diesel'` | Fuel category |
| `current_odometer` | `INTEGER` | NOT NULL, CHECK (`current_odometer >= 0`) | `0` | Latest verified odometer reading (KM) |
| `operational_status` | `VARCHAR(25)` | NOT NULL, CHECK (`operational_status IN ('available', 'assigned', 'maintenance', 'breakdown', 'decommissioned')`) | `'available'` | Fleet availability status |
| `insurance_expiry_date` | `DATE` | NOT NULL | None | Commercial vehicle insurance renewal date |
| `revenue_license_expiry_date`| `DATE`| NOT NULL | None | Annual revenue license expiration date |
| `fitness_certificate_expiry` | `DATE`| NULL | None | Annual vehicle fitness test expiry date |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Asset record creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Asset update timestamp |

- **Indexes & Unique Constraints**:
  - `UNIQUE (registration_number)`
  - `INDEX idx_vehicles_status (operational_status)`
  - `INDEX idx_vehicles_capacity (tank_capacity_liters)`

---

### 2.4 Table: `disposal_sites`
- **Purpose**: Authorized municipal wastewater treatment plants, pumping stations, and sludge dumping beds where bowsers legally discharge.
- **Relationships**:
  - 1:N with `jobs`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique disposal facility ID |
| `name` | `VARCHAR(150)` | NOT NULL | None | Facility name (e.g. Wellawatta Sludge Treatment Plant) |
| `governing_authority` | `VARCHAR(150)` | NOT NULL | None | Council/Authority (e.g. Colombo Municipal Council) |
| `standard_gate_fee_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`standard_gate_fee_lkr >= 0`) | `0.00` | Mandatory municipal gate charge per load in LKR |
| `requires_physical_ticket`| `BOOLEAN`| NOT NULL | `TRUE` | Whether disposal requires driver paper slip upload |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | Facility GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | Facility GPS longitude |
| `operating_hours` | `VARCHAR(100)` | NULL | None | e.g. "06:00 AM - 08:00 PM Daily" |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Operational availability |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `INDEX idx_disposal_sites_active (is_active)`

---

### 2.5 Table: `service_zones`
- **Purpose**: Geographical operational areas in Sri Lanka governing localized travel base fees and logistics zones.
- **Relationships**:
  - 1:N with `pricing_rules`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique zone ID |
| `zone_name` | `VARCHAR(100)` | UNIQUE, NOT NULL | None | e.g. "Colombo Metro Area", "Gampaha Suburban" |
| `district` | `VARCHAR(50)` | NOT NULL | `'Colombo'` | Administrative district |
| `base_dispatch_yard_name`| `VARCHAR(100)`| NOT NULL | `'Main Depot - Nugegoda'`| Reference vehicle yard |
| `description` | `TEXT` | NULL | None | Geographical boundaries notes |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active zone indicator |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Modification timestamp |

---

### 2.6 Table: `pricing_rules`
- **Purpose**: Configurable, administrator-managed tariff engine removing hardcoded prices from the codebase.
- **Relationships**:
  - N:1 with `service_zones(id)`.
  - 1:N with `jobs(pricing_rule_id)`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique pricing rule ID |
| `rule_code` | `VARCHAR(50)` | UNIQUE, NOT NULL | None | Code (e.g. `PR-COL-5000L-2026`) |
| `service_zone_id` | `UUID` | FK -> `service_zones(id)` ON DELETE RESTRICT | None | Applicable geographical zone |
| `capacity_tier_liters` | `INTEGER` | NOT NULL, CHECK (`capacity_tier_liters > 0`) | None | e.g. 4000, 6000, 10000 |
| `customer_type` | `VARCHAR(20)` | NOT NULL, CHECK (`customer_type IN ('household', 'company', 'all')`) | `'all'` | Targeted segment |
| `base_fare_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`base_fare_lkr >= 0`) | None | Base service fee including suction & base disposal |
| `included_distance_km` | `NUMERIC(6, 2)` | NOT NULL, CHECK (`included_distance_km >= 0`) | `10.00` | Roundtrip KM covered by base fare |
| `extra_per_km_rate_lkr` | `NUMERIC(8, 2)` | NOT NULL, CHECK (`extra_per_km_rate_lkr >= 0`) | `180.00` | Per-KM surcharge beyond included distance |
| `standard_included_hose_meters`| `INTEGER` | NOT NULL | `30` | Hose length included in base charge (approx 100ft) |
| `extra_hose_per_meter_lkr` | `NUMERIC(8, 2)`| NOT NULL | `150.00` | Surcharge per meter of additional hose deployed |
| `emergency_surcharge_lkr` | `NUMERIC(10, 2)`| NOT NULL | `2500.00` | Surcharge for urgent same-day septic overflows |
| `night_surcharge_lkr` | `NUMERIC(10, 2)`| NOT NULL | `3000.00` | Surcharge for operations between 8:00 PM and 6:00 AM |
| `effective_from` | `DATE` | NOT NULL | None | Activation date |
| `effective_to` | `DATE` | NULL | None | Deactivation date (NULL = ongoing) |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Current active rule switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `INDEX idx_pricing_zone_cap (service_zone_id, capacity_tier_liters, is_active)`

---

### 2.7 Table: `bookings`
- **Purpose**: Inbound customer requests initiated via office phone, Web Admin, or AI Telephone Voice Agent.
- **Relationships**:
  - N:1 with `customers(id)`.
  - 1:1 with `jobs(booking_id)` upon dispatch.
  - N:1 with `profiles(created_by_id)`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique booking ID |
| `booking_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `BK-2026-00452`) |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Associated customer |
| `source` | `VARCHAR(25)` | NOT NULL, CHECK (`source IN ('phone_call', 'web_admin', 'ai_voice_call', 'whatsapp', 'walk_in')`) | `'phone_call'` | Inbound intake source |
| `requested_service_date`| `DATE` | NOT NULL | None | Target execution date |
| `requested_time_slot` | `VARCHAR(30)` | NOT NULL, CHECK (`requested_time_slot IN ('morning_8_12', 'afternoon_12_4', 'evening_4_8', 'night_emergency')`) | `'morning_8_12'` | Time window |
| `estimated_waste_liters`| `INTEGER` | NULL | `5000` | Estimated volume in liters |
| `estimated_hose_length_meters`| `INTEGER` | NULL | `30` | Estimated distance from road to septic tank |
| `access_lane_notes` | `TEXT` | NULL | None | Road width notes (e.g. "Cannot bring large 10-wheeler") |
| `urgency` | `VARCHAR(20)` | NOT NULL, CHECK (`urgency IN ('normal', 'urgent', 'emergency_overflow')`) | `'normal'` | Priority |
| `site_address` | `TEXT` | NOT NULL | None | Service destination address |
| `site_latitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded latitude |
| `site_longitude` | `DECIMAL(10, 7)` | NULL | None | Geocoded longitude |
| `quoted_price_lkr` | `NUMERIC(10, 2)`| NULL | None | Original price estimate quoted to customer |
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

- **Indexes & Unique Constraints**:
  - `UNIQUE (booking_number)`
  - `INDEX idx_bookings_customer (customer_id)`
  - `INDEX idx_bookings_status (status)`
  - `INDEX idx_bookings_date (requested_service_date)`

---

### 2.8 Table: `jobs`
- **Purpose**: Central operational trip execution entity. Enforces vehicle compatibility, driver assignment/acceptance, trip execution, failure tracking, and dual price retention.
- **Relationships**:
  - 1:1 with `bookings(id)`.
  - N:1 with `customers(id)`.
  - N:1 with `vehicles(id)`.
  - N:1 with `profiles(driver_id)`.
  - N:1 with `profiles(helper_id)`.
  - N:1 with `disposal_sites(id)`.
  - N:1 with `pricing_rules(id)`.
  - 1:N with `job_stages`.
  - 1:1 with `invoices(job_id)`.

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
| `scheduled_date` | `DATE` | NOT NULL | None | Execution date |
| `scheduled_time_slot` | `VARCHAR(30)` | NOT NULL | None | Time window |
| `original_quoted_price_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`original_quoted_price_lkr >= 0`) | None | Quoted price at booking creation |
| `final_agreed_price_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`final_agreed_price_lkr >= 0`) | None | Final price billed (retains audit trail if negotiated) |
| `price_adjustment_reason`| `TEXT` | NULL | None | Required if `final_agreed_price_lkr != original_quoted_price_lkr` |
| `driver_acceptance_status`| `VARCHAR(20)`| NOT NULL, CHECK (`driver_acceptance_status IN ('assigned', 'accepted', 'rejected')`) | `'assigned'` | Driver dispatch acknowledgement |
| `driver_rejection_reason`| `TEXT` | NULL | None | Reason logged if driver rejects trip |
| `status` | `VARCHAR(30)` | NOT NULL, CHECK (`status IN ('scheduled', 'driver_accepted', 'en_route_pickup', 'arrived_at_site', 'suction_in_progress', 'suction_completed', 'en_route_disposal', 'disposal_in_progress', 'job_completed', 'failed', 'cancelled')`) | `'scheduled'` | Real-time execution status |
| `failure_reason` | `VARCHAR(50)` | NULL, CHECK (`failure_reason IN ('road_blocked_too_narrow', 'hose_length_insufficient', 'customer_unreachable', 'customer_cancelled_on_arrival', 'solidified_sludge_unpumpable', 'vehicle_breakdown', 'disposal_site_closed', 'other')`) | NULL | Structured failure code |
| `failure_notes` | `TEXT` | NULL | None | Detailed description of failure |
| `cancellation_fee_lkr` | `NUMERIC(10, 2)`| NOT NULL | `0.00` | Transport/callout fee charged if customer cancels on arrival |
| `start_odometer` | `INTEGER` | NULL, CHECK (`start_odometer >= 0`) | None | Odometer upon leaving yard |
| `end_odometer` | `INTEGER` | NULL, CHECK (`end_odometer >= start_odometer`) | None | Odometer upon returning to yard |
| `total_km_travelled` | `INTEGER` | GENERATED ALWAYS AS (`end_odometer - start_odometer`) STORED | NULL | Computed total distance in KM |
| `actual_waste_liters` | `INTEGER` | NULL, CHECK (`actual_waste_liters > 0`) | None | Actual volume sucked into tank |
| `actual_hose_deployed_meters`| `INTEGER`| NULL | `30` | Actual hose length deployed on site |
| `driver_notes` | `TEXT` | NULL | None | Driver field remarks in Sinhala or English |
| `customer_feedback_rating`| `SMALLINT`| NULL, CHECK (`customer_feedback_rating BETWEEN 1 AND 5`) | NULL | Optional customer satisfaction rating |
| `customer_signature_url`| `TEXT` | NULL | None | Customer digital signature image/SVG URL |
| `started_at` | `TIMESTAMPTZ` | NULL | None | Time driver embarked on trip |
| `completed_at` | `TIMESTAMPTZ` | NULL | None | Time job reached completion or failure |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record created |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Record updated |

- **Indexes & Unique Constraints**:
  - `UNIQUE (job_number)`
  - `UNIQUE (booking_id)`
  - `INDEX idx_jobs_driver_date (driver_id, scheduled_date)`
  - `INDEX idx_jobs_vehicle_date (vehicle_id, scheduled_date)`
  - `INDEX idx_jobs_status (status)`

---

### 2.9 Table: `job_stages`
- **Purpose**: High-resolution GPS and photographic milestone log during trip execution.
- **Relationships**:
  - N:1 with `jobs(id)`.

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

- **Indexes & Unique Constraints**:
  - `INDEX idx_job_stages_job (job_id, recorded_at)`

---

### 2.10 Table: `invoices`
- **Purpose**: Formal billing records in Sri Lankan Rupees (LKR) with tax flexibility, partial payment balance tracking, and customer signatures.
- **Relationships**:
  - 1:1 with `jobs(id)`.
  - N:1 with `customers(id)`.
  - 1:N with `invoice_items`.
  - 1:N with `payments`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique invoice ID |
| `invoice_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `INV-2026-00215`) |
| `job_id` | `UUID` | UNIQUE, NOT NULL, FK -> `jobs(id)` ON DELETE RESTRICT | None | Operational job billed |
| `customer_id` | `UUID` | NOT NULL, FK -> `customers(id)` ON DELETE RESTRICT | None | Customer debtor |
| `subtotal_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`subtotal_lkr >= 0`) | None | Total sum of all line items before tax |
| `discount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`discount_lkr >= 0`) | `0.00` | Authorized manager discount |
| `is_tax_applicable` | `BOOLEAN` | NOT NULL | `FALSE` | Toggle for VAT/SSCL on corporate invoices |
| `tax_rate_percent` | `NUMERIC(5, 2)` | NOT NULL, CHECK (`tax_rate_percent >= 0`) | `0.00` | Applicable tax % (e.g. 18.00% VAT, 2.5% SSCL) |
| `tax_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`tax_amount_lkr >= 0`) | `0.00` | Calculated tax in LKR |
| `total_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_amount_lkr >= 0`) | None | Net payable amount in LKR |
| `paid_amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`paid_amount_lkr >= 0`) | `0.00` | Sum of all verified payments |
| `balance_due_lkr` | `NUMERIC(12, 2)`| NOT NULL | None | Outstanding debt (`total_amount_lkr - paid_amount_lkr`) |
| `payment_status` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_status IN ('unpaid', 'partially_paid', 'paid', 'overdue', 'written_off')`) | `'unpaid'` | Collection status |
| `due_date` | `DATE` | NOT NULL | None | Due date based on customer credit terms |
| `issued_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Invoice issuance timestamp |
| `customer_signature_url`| `TEXT` | NULL | None | Signed proof of invoice acceptance |
| `manager_signature_url` | `TEXT` | NULL | None | Authorized company signatory |
| `notes` | `TEXT` | NULL | None | Payment instructions / bank details |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `UNIQUE (invoice_number)`
  - `UNIQUE (job_id)`
  - `INDEX idx_invoices_customer (customer_id)`
  - `INDEX idx_invoices_status (payment_status)`
  - `INDEX idx_invoices_due (due_date)`

---

### 2.11 Table: `invoice_items`
- **Purpose**: Itemized billing breakdown supporting flexible calculations (base suction, extra hose lengths, distance surcharges, municipal dumping gate fee pass-through).
- **Relationships**:
  - N:1 with `invoices(id)`.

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

---

### 2.12 Table: `payments`
- **Purpose**: Financial settlement ledger supporting field cash collections, bank transfers, and corporate cheques with clearance workflows.
- **Relationships**:
  - N:1 with `invoices(id)`.
  - N:1 with `profiles(collected_by_id)`.
  - N:1 with `profiles(verified_by_id)`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique payment ID |
| `receipt_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted receipt sequence (e.g. `REC-2026-00189`) |
| `invoice_id` | `UUID` | NOT NULL, FK -> `invoices(id)` ON DELETE RESTRICT | None | Linked invoice |
| `amount_lkr` | `NUMERIC(12, 2)`| NOT NULL, CHECK (`amount_lkr > 0`) | None | Payment amount in LKR |
| `payment_method` | `VARCHAR(20)` | NOT NULL, CHECK (`payment_method IN ('cash', 'bank_transfer', 'cheque', 'online_card')`) | `'cash'` | Method of payment |
| `payment_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date payment took place |
| `collected_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver or Manager who took money |
| `transaction_reference`| `VARCHAR(100)` | NULL | None | Bank transfer slip reference code |
| `bank_name` | `VARCHAR(100)` | NULL | None | Bank name (e.g. Commercial Bank, BOC, Sampath) |
| `cheque_number` | `VARCHAR(50)` | NULL | None | Cheque number (for cheques) |
| `cheque_date` | `DATE` | NULL | None | Date written on cheque |
| `cheque_status` | `VARCHAR(25)` | NULL, CHECK (`cheque_status IN ('pending_deposit', 'deposited', 'cleared', 'bounced')`) | NULL | Cheque clearance state |
| `cheque_cleared_date` | `DATE` | NULL | None | Date cheque funds landed in account |
| `proof_document_url` | `TEXT` | NULL | None | Photo of cash voucher, bank slip, or cheque |
| `is_verified_by_manager`| `BOOLEAN`| NOT NULL | `FALSE` | Management verification of deposit |
| `verified_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Manager who verified funds |
| `verified_at` | `TIMESTAMPTZ` | NULL | None | Verification timestamp |
| `notes` | `TEXT` | NULL | None | Payment remarks |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `UNIQUE (receipt_number)`
  - `INDEX idx_payments_invoice (invoice_id)`
  - `INDEX idx_payments_method (payment_method)`
  - `INDEX idx_payments_cheque_status (cheque_status)`

---

### 2.13 Table: `cash_handovers`
- **Purpose**: Manages end-of-day driver cash settlement. Reconciles cash collected by drivers from household clients against physical cash handed over to the yard manager.
- **Relationships**:
  - N:1 with `profiles(driver_id)`.
  - N:1 with `profiles(manager_id)`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique handover ID |
| `handover_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Sequence code (e.g. `HND-2026-00084`) |
| `driver_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Driver handing over cash |
| `manager_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Manager receiving and auditing cash |
| `handover_date` | `DATE` | NOT NULL | `CURRENT_DATE` | Date of settlement |
| `total_cash_collected_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`total_cash_collected_lkr >= 0`) | None | System-tallied cash from driver's completed trips |
| `cash_handed_over_lkr`| `NUMERIC(12, 2)`| NOT NULL, CHECK (`cash_handed_over_lkr >= 0`) | None | Physical currency counted by manager |
| `discrepancy_amount_lkr`| `NUMERIC(10, 2)`| NOT NULL | `0.00` | `cash_handed_over_lkr - total_cash_collected_lkr` |
| `discrepancy_reason` | `TEXT` | NULL | None | Explanation if cash is short or over |
| `status` | `VARCHAR(25)` | NOT NULL, CHECK (`status IN ('pending_manager_count', 'verified_match', 'verified_with_shortage', 'disputed')`) | `'pending_manager_count'` | Reconciliation status |
| `driver_signed_at` | `TIMESTAMPTZ` | NULL | None | Driver digital acknowledgement |
| `manager_signed_at` | `TIMESTAMPTZ` | NULL | None | Manager physical count confirmation |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `UNIQUE (handover_number)`
  - `INDEX idx_handovers_driver_date (driver_id, handover_date)`

---

### 2.14 Table: `fuel_logs`
- **Purpose**: Multi-point photographic evidence monitoring bowser diesel consumption, pump meters, odometer readings, and fuel economy.
- **Relationships**:
  - N:1 with `vehicles(id)`.
  - N:1 with `profiles(driver_id)`.
  - N:1 with `profiles(verified_by_id)`.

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
| `fuel_station_name` | `VARCHAR(150)` | NOT NULL | None | Station (e.g. CEYPETCO Nugegoda, IOC Maharagama) |
| `fuel_gauge_before_photo_url`| `TEXT`| NOT NULL | None | Photo of dashboard fuel needle before fill |
| `fuel_gauge_after_photo_url` | `TEXT`| NOT NULL | None | Photo of dashboard fuel needle after fill |
| `pump_meter_photo_url` | `TEXT` | NOT NULL | None | Photo of petrol shed dispenser screen |
| `odometer_photo_url` | `TEXT` | NOT NULL | None | Photo of instrument cluster odometer |
| `receipt_slip_photo_url`| `TEXT` | NOT NULL | None | Photo of printed POS receipt |
| `is_full_tank` | `BOOLEAN` | NOT NULL | `TRUE` | Whether tank was topped to full (for KM/L calc) |
| `calculated_km_per_liter`| `NUMERIC(5, 2)`| NULL | None | Calculated fuel economy |
| `is_verified` | `BOOLEAN` | NOT NULL | `FALSE` | Management verification |
| `verified_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Manager auditor |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `INDEX idx_fuel_vehicle_date (vehicle_id, fill_date)`

---

### 2.15 Table: `expenses`
- **Purpose**: Operational expense auditing covering emergency repairs, tyre punctures, vacuum pump oil, municipal dump gate fees, highway expressway tolls, spot police fines, and crew refreshments.
- **Relationships**:
  - N:1 with `vehicles(id)`.
  - N:1 with `jobs(id)`.
  - N:1 with `profiles(recorded_by_id)`.
  - N:1 with `profiles(approved_by_id)`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique expense ID |
| `expense_number` | `VARCHAR(30)` | UNIQUE, NOT NULL | None | Formatted sequence (e.g. `EXP-2026-00412`) |
| `category` | `VARCHAR(30)` | NOT NULL, CHECK (`category IN ('fuel', 'vehicle_repair', 'tyre_puncture', 'vacuum_pump_maintenance', 'municipal_dump_gate_fee', 'highway_toll', 'police_spot_fine', 'crew_meals', 'vehicle_fitness_license', 'other')`) | None | Expense category |
| `vehicle_id` | `UUID` | NULL, FK -> `vehicles(id)` ON DELETE SET NULL | None | Associated vehicle |
| `job_id` | `UUID` | NULL, FK -> `jobs(id)` ON DELETE SET NULL | None | Associated job |
| `amount_lkr` | `NUMERIC(10, 2)`| NOT NULL, CHECK (`amount_lkr > 0`) | None | Expense amount in LKR |
| `description` | `TEXT` | NOT NULL | None | Description in Sinhala or English |
| `vendor_name` | `VARCHAR(150)` | NULL | None | Workshop / Shop name |
| `receipt_document_url` | `TEXT` | NULL | None | Photo of paper voucher, bill, or ticket |
| `recorded_by_id` | `UUID` | NOT NULL, FK -> `profiles(id)` ON DELETE RESTRICT | None | Staff who incurred expense |
| `status` | `VARCHAR(20)` | NOT NULL, CHECK (`status IN ('pending_approval', 'approved', 'rejected', 'reimbursed')`) | `'pending_approval'` | Management approval status |
| `approved_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Manager/Admin who approved |
| `approved_at` | `TIMESTAMPTZ` | NULL | None | Approval timestamp |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `UNIQUE (expense_number)`
  - `INDEX idx_expenses_category (category)`
  - `INDEX idx_expenses_vehicle (vehicle_id)`
  - `INDEX idx_expenses_status (status)`

---

### 2.16 Table: `compensation_rules`
- **Purpose**: Configurable, administrator-maintained salary and trip allowance compensation rules for drivers and helpers. Eliminates hardcoded payroll formulas.
- **Relationships**:
  - 1:N with `crew_settlements`.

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
| `effective_end_date` | `DATE` | NULL | None | Expiration date (NULL = ongoing) |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active rule indicator |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### 2.17 Table: `crew_settlements`
- **Purpose**: Monthly or fortnightly crew payroll statements aggregating base pay, completed load allowances, bonuses, and cash advance deductions.
- **Relationships**:
  - N:1 with `profiles(staff_id)`.
  - N:1 with `compensation_rules(id)`.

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

- **Indexes & Unique Constraints**:
  - `UNIQUE (settlement_number)`
  - `INDEX idx_settlements_staff_period (staff_id, period_start_date, period_end_date)`

---

### 2.18 Table: `audit_logs`
- **Purpose**: Immutable governance and security audit trail tracking every mutation, financial modification, cancellation, and role override.
- **Relationships**:
  - N:1 with `profiles(performed_by_id)`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique log ID |
| `performed_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | User executing action |
| `action` | `VARCHAR(50)` | NOT NULL | None | `CREATE`, `UPDATE`, `DELETE`, `PRICE_OVERRIDE`, `CHEQUE_BOUNCE`, `CASH_VERIFY` |
| `entity_table` | `VARCHAR(50)` | NOT NULL | None | Modified table name |
| `entity_id` | `UUID` | NOT NULL | None | Primary key of affected record |
| `old_data` | `JSONB` | NULL | None | Record snapshot before mutation |
| `new_data` | `JSONB` | NULL | None | Record snapshot after mutation |
| `ip_address` | `INET` | NULL | None | Originating IP |
| `user_agent` | `TEXT` | NULL | None | Client browser/mobile app identifier |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Immutable timestamp |

- **Indexes & Unique Constraints**:
  - `INDEX idx_audit_entity (entity_table, entity_id)`
  - `INDEX idx_audit_created (created_at)`

---

## 3. Business Rules Implementation & Constraints

### 3.1 Non-Hardcoded Salary and Commission Calculations
- Salaries and per-load allowances must **never** be hardcoded in application logic.
- When an administrator adjusts remuneration rates (e.g. diesel price inflation adjustment), they insert an updated record into `compensation_rules`.
- Historical settlements in `crew_settlements` link to the exact `compensation_rule_id` active at that time, ensuring prior financial audit figures never change retroactively.

### 3.2 Household Cash Collections vs. Company Credit Terms
- **Household Clients**:
  - `customers.customer_type = 'household'`.
  - `customers.payment_terms_days = 0`.
  - Invoices default to immediate payment upon suction completion.
  - Driver collects cash, enters receipt in `payments` (`payment_method = 'cash'`), and obtains customer digital signature.
  - At day's end, driver performs a formal `cash_handovers` settlement with the Operations Manager.
- **Company Clients**:
  - `customers.customer_type = 'company'`.
  - Configurable credit terms: `customers.payment_terms_days` (e.g. 15, 30, or 45 days) and `customers.credit_limit_lkr`.
  - If a company's total outstanding balance (`SUM(invoices.balance_due_lkr)`) exceeds `credit_limit_lkr`, booking dispatch is blocked until approved by an Admin.
  - Company settlements arrive via Bank Transfer or Corporate Cheques (`payments.payment_method = 'cheque'`). Cheque status transitions from `pending_deposit` -> `deposited` -> `cleared` or `bounced`.

### 3.3 Partial Payments & Outstanding Balances
- Multiple `payments` records can link to a single `invoices` record.
- PostgreSQL database trigger updates `invoices.paid_amount_lkr` as `SUM(payments.amount_lkr)` for all verified payments, recalculates `invoices.balance_due_lkr`, and updates `invoices.payment_status` accordingly:
  - If `paid_amount_lkr == 0` -> `'unpaid'`
  - If `0 < paid_amount_lkr < total_amount_lkr` -> `'partially_paid'`
  - If `paid_amount_lkr >= total_amount_lkr` -> `'paid'`

### 3.4 Quoted Price vs. Final Agreed Price Integrity
- When a customer calls or books, a price is estimated: `jobs.original_quoted_price_lkr`.
- Upon vehicle arrival, if conditions differ (e.g. septic tank requires 30m extra hose, or customer requests suction of a second pit), the driver/manager logs `jobs.final_agreed_price_lkr`.
- If `final_agreed_price_lkr != original_quoted_price_lkr`, the system enforces a non-null `jobs.price_adjustment_reason` and writes an audit event.

### 3.5 Vehicle Eligibility Verification Algorithm
Before assigning a vehicle to a job, the system evaluates:
1. **Capacity Compatibility**: `vehicles.tank_capacity_liters >= bookings.estimated_waste_liters` (or multiple trips scheduled).
2. **Hose Reach Compatibility**: `vehicles.max_hose_extension_meters >= bookings.estimated_hose_length_meters`.
3. **Street Access Width**: If customer address has narrow lane constraints (`customers.road_access_notes` or `bookings.access_lane_notes`), vehicle `lane_access_class` must equal `'compact_narrow_lane'`. Heavy 10-wheelers cannot be assigned.
4. **Availability & Compliance**: `vehicles.operational_status = 'available'`, `vehicles.revenue_license_expiry_date > CURRENT_DATE`, and `vehicles.insurance_expiry_date > CURRENT_DATE`.

---

## 4. Security, Row-Level Security (RLS) & Data Integrity

### 4.1 Row-Level Security (RLS) Policy Specifications

Supabase Row-Level Security is enabled on **all 18 tables**. The database evaluates custom claims inside the JWT token (`auth.jwt() ->> 'role'`).

```sql
-- Helper function to extract user role from auth token
CREATE OR REPLACE FUNCTION auth.user_role() 
RETURNS TEXT AS $$
  SELECT COALESCE(
    current_setting('request.jwt.claims', true)::json->>'role',
    (SELECT role FROM public.profiles WHERE id = auth.uid())
  );
$$ LANGUAGE sql STABLE;
```

#### Detailed RLS Matrix

| Table | `admin` | `manager` | `driver` | `helper` |
|---|---|---|---|---|
| `profiles` | ALL | SELECT all; UPDATE self | SELECT all; UPDATE self | SELECT self; UPDATE self |
| `customers` | ALL | ALL | SELECT all | SELECT assigned job customer |
| `vehicles` | ALL | ALL | SELECT all | SELECT assigned vehicle |
| `disposal_sites`| ALL | ALL | SELECT all | SELECT all |
| `service_zones` | ALL | ALL | SELECT active | SELECT active |
| `pricing_rules` | ALL | ALL | SELECT active | No access |
| `bookings` | ALL | ALL | SELECT where `id IN (SELECT booking_id FROM jobs WHERE driver_id = auth.uid())` | No access |
| `jobs` | ALL | ALL | SELECT & UPDATE where `driver_id = auth.uid()` | SELECT where `helper_id = auth.uid()` |
| `job_stages` | ALL | ALL | SELECT & INSERT where `job_id IN (SELECT id FROM jobs WHERE driver_id = auth.uid())` | SELECT where helper on job |
| `invoices` | ALL | ALL | SELECT where `job_id IN (SELECT id FROM jobs WHERE driver_id = auth.uid())` | No access |
| `invoice_items` | ALL | ALL | SELECT where invoice is on assigned job | No access |
| `payments` | ALL | ALL & VERIFY | INSERT cash payment for assigned job; SELECT own | No access |
| `cash_handovers`| ALL | ALL & VERIFY | SELECT & INSERT where `driver_id = auth.uid()` | No access |
| `fuel_logs` | ALL | ALL & VERIFY | SELECT & INSERT where `driver_id = auth.uid()` | No access |
| `expenses` | ALL | ALL & APPROVE | SELECT & INSERT where `recorded_by_id = auth.uid()` | No access |
| `compensation_rules`| ALL | SELECT active | No access | No access |
| `crew_settlements`| ALL | SELECT all | SELECT where `staff_id = auth.uid()` | SELECT where `staff_id = auth.uid()` |
| `audit_logs` | SELECT all | SELECT all | No access | No access |

### 4.2 Financial Confidentiality Enforcement
- Drivers and Helpers have **no read access** to `crew_settlements` belonging to other staff members.
- Drivers have **no read or write access** to `pricing_rules`, general ledger `expenses`, or company profit analytics.
- Only users with `role = 'admin'` or `role = 'manager'` can execute payment verification (`is_verified_by_manager = TRUE`) and approve driver cash handovers.

### 4.3 Database Triggers & Data Integrity Constraints
1. **Automated Serial Sequencing**:
   - PostgreSQL triggers generate human-readable, collision-proof sequence codes: `BK-YYYY-XXXXX`, `JOB-YYYY-XXXXX`, `INV-YYYY-XXXXX`, `REC-YYYY-XXXXX`, `HND-YYYY-XXXXX`.
2. **Updated_at Maintenance**:
   - Universal `BEFORE UPDATE` trigger on all tables automatically sets `updated_at = NOW()`.
3. **Odometer Progression Validation**:
   - Constraint ensures `jobs.end_odometer >= jobs.start_odometer` and prevents resetting vehicle meters backwards.
4. **Automatic Invoice Balance Calculation**:
   - `AFTER INSERT OR UPDATE OR DELETE ON payments`: Automatically aggregates payments for the corresponding invoice, updating `invoices.paid_amount_lkr`, `invoices.balance_due_lkr`, and `invoices.payment_status`.
5. **Driver Cash Handover Check**:
   - Validates that `discrepancy_amount_lkr = cash_handed_over_lkr - total_cash_collected_lkr`.

### 4.4 Cloud Backup Strategy
- **Point-in-Time Recovery (PITR)**: Supabase PostgreSQL WAL archiving enabled for 7 to 30 days recovery window, allowing second-by-second rollback in case of accidental data loss.
- **Daily Automated Logical Dumps**: Scheduled pg_dump backups exported to secure, encrypted, geo-replicated cloud object storage.
- **File Storage Redundancy**: Photos of fuel receipts, pump meters, customer signatures, and disposal slips stored in Supabase Storage with Cross-Region Geo-Replication.

---

## 5. Assumptions & Open Architectural Questions

### 5.1 Documented Assumptions
1. **Telephony Ingestion**: Assumes incoming customer calls from Dialog/Mobitel/SLT networks are routed via Twilio Voice or an Asterisk SIP trunk, and that speech recognition will provide bilingual (Sinhala & English) transcribed text.
2. **Fuel Station Infrastructure**: Assumes drivers in Sri Lanka receive printed POS receipts or manual vouchers from CEYPETCO / Lanka IOC / Sinopec stations, which are photographed alongside the vehicle dashboard and pump dispenser.
3. **Municipal Dump Slip Verification**: Assumes municipal wastewater dumping sites (e.g. Colombo Municipal Council) provide stamped paper entry tickets that drivers photograph to claim gate fee reimbursement.
4. **Currency Handling**: Sri Lankan Rupees (LKR) do not require multi-currency conversion for domestic operations; all ledgers and financial calculations remain strictly in LKR (`NUMERIC(12, 2)`).

### 5.2 Questions for Stakeholder Approval
1. **Tax Regimes**: Should corporate invoices default to 18% VAT and 2.5% SSCL, or should tax rates remain fully customizable per client profile?
2. **Driver Overtime vs. Per-Load Allowance**: Does DW Transport pay drivers a standard monthly base salary plus a flat fee per load, or does pay transition to an hourly overtime model after 8 hours of duty?
3. **Helper Requirement**: Is a helper mandatory for 100% of bowser trips, or can single-operator compact bowsers execute smaller residential jobs without an assigned helper?
4. **Municipal Fee Treatment**: Are municipal dump gate fees charged directly to the customer as a separate invoice line item, or are they absorbed within the base service tariff?

---

## 6. Summary of Proposed Tables and Relationships

| # | Table Name | Purpose | Key Relationships |
|---|---|---|---|
| **1** | `profiles` | Staff user accounts and role definitions | Extends `auth.users`; linked to jobs, handovers, settlements |
| **2** | `customers` | Household & corporate client directory | 1:N with `bookings`, 1:N with `invoices` |
| **3** | `vehicles` | Bowser fleet, tank & hose capacity, availability | 1:N with `jobs`, `fuel_logs`, `expenses` |
| **4** | `disposal_sites` | Municipal wastewater dumping plants | 1:N with `jobs` |
| **5** | `service_zones` | Geographic service zones in Sri Lanka | 1:N with `pricing_rules` |
| **6** | `pricing_rules` | Configurable tariffs by zone, capacity, and hose | 1:N with `jobs` |
| **7** | `bookings` | Inbound manual & AI voice requests | N:1 with `customers`, 1:1 with `jobs` |
| **8** | `jobs` | Core operational trip orders & driver execution | Central pivot: vehicle, driver, helper, booking, invoice |
| **9** | `job_stages` | Timestamped GPS & photo milestone log | N:1 with `jobs` |
| **10** | `invoices` | Billing records, taxes, and balance tracking | 1:1 with `jobs`, 1:N with `invoice_items`, `payments` |
| **11** | `invoice_items` | Line items (base fee, hose, distance, dump fee) | N:1 with `invoices` |
| **12** | `payments` | Cash, transfer, and cheque settlement records | N:1 with `invoices`, N:1 with `profiles` (collector) |
| **13** | `cash_handovers` | Daily driver-to-manager cash reconciliation | N:1 with `profiles` (driver), N:1 with `profiles` (manager) |
| **14** | `fuel_logs` | Diesel fill records with before/after photo proof | N:1 with `vehicles`, N:1 with `profiles` (driver) |
| **15** | `expenses` | Operational expenses, repairs, tolls, fines | N:1 with `vehicles`, N:1 with `jobs`, N:1 with `profiles` |
| **16** | `compensation_rules`| Configurable salary and load commission rules | 1:N with `crew_settlements` |
| **17** | `crew_settlements` | Monthly payroll, trip bonuses, and deductions | N:1 with `profiles` (staff), N:1 with `compensation_rules` |
| **18** | `audit_logs` | Immutable security and financial audit trail | N:1 with `profiles` (actor) |
