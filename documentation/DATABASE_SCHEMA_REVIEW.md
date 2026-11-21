# DW Transport Management System — Cloud Database Design Review (Phase 2)
## Incorporating Advanced Payment Management, Multi-Job Allocations & Financial Accounting Rules

---

## 1. Executive Summary & Architecture Evolution

This document presents the detailed, production-grade cloud database schema design for the **DW Transport Management System (Gully Bowser Services)** using **Supabase PostgreSQL**.

Following stakeholder feedback and direct requirements from business leadership, the financial and payment subsystems have been upgraded to support both **Individual Job Payments** (including partial payments) and **Multi-Job Payment Allocations** (e.g. corporate clients issuing a single LKR 100,000 cheque settling multiple past trips).

### 1.1 Summary of Architectural Upgrades

| Domain Area | Initial Architecture | Enhanced Architecture in this Review |
|---|---|---|
| **Payment Receipt vs. Job Linkage** | 1:1 or 1:N direct foreign key from `payments` to `invoices`. | Decoupled into `payments` (the monetary receipt / instrument) and `payment_allocations` (line-by-line distribution to jobs/invoices). |
| **Multi-Job Settlement** | Not supported; required manual splitting of receipts. | Supported natively: a single payment (cash, transfer, or cheque) can be allocated across multiple jobs of the same customer. |
| **Partial Payments & Unallocated Funds**| Required exact invoice settlement. | Supports partial job payments and tracks unallocated payment balances (e.g., advance customer deposits) for future job allocations. |
| **Cheque Management Lifecycle**| Static text field for cheque status. | Rigorous state machine (`received` -> `deposited` -> `cleared` / `bounced`) with deposit dates, clearance dates, and bounce reversal mechanics. |
| **Accrual vs. Cash Accounting**| Conflated job dates with collection dates. | Strict separation: Job scheduled date (`jobs.scheduled_date`) vs. Invoice issuance date (`invoices.issued_at`) vs. Actual payment received date (`payments.payment_date`) vs. Cheque clearance date (`payments.cheque_clearance_date`). |
| **Financial Immutability**| Standard soft deletes. | Strict immutable accounting: zero hard deletes permitted on financial tables; corrections handled via auditable reversal allocations. |
| **Executive Financial Reports**| Ad-hoc query concept. | Explicit schema support for 7 dedicated operational and financial reports (accrual revenue, cash collections, aging, unallocated balances, cheque pipeline, cash flow). |

---

## 2. Complete Relational Database Schema Specification (19 Tables)

```mermaid
erDiagram
    PROFILES ||--o{ BOOKINGS : "manages"
    PROFILES ||--o{ JOBS : "driver_or_helper"
    PROFILES ||--o{ CASH_HANDOVERS : "driver_or_manager"
    PROFILES ||--o{ CREW_SETTLEMENTS : "earns"
    PROFILES ||--o{ PAYMENTS : "collects_or_verifies"
    PROFILES ||--o{ PAYMENT_ALLOCATIONS : "allocates"
    CUSTOMERS ||--o{ BOOKINGS : "places"
    CUSTOMERS ||--o{ INVOICES : "billed_to"
    CUSTOMERS ||--o{ PAYMENTS : "remits"
    SERVICE_ZONES ||--o{ PRICING_RULES : "governs"
    PRICING_RULES ||--o{ JOBS : "applies_to"
    VEHICLES ||--o{ JOBS : "assigned_to"
    VEHICLES ||--o{ FUEL_LOGS : "consumes"
    VEHICLES ||--o{ EXPENSES : "incurs"
    DISPOSAL_SITES ||--o{ JOBS : "sludge_dumped_at"
    BOOKINGS ||--o| JOBS : "converts_to"
    JOBS ||--o{ JOB_STAGES : "tracks_milestones"
    JOBS ||--o| INVOICES : "generates"
    INVOICES ||--o{ INVOICE_ITEMS : "contains"
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : "settled_by"
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : "distributes_funds_to"
    COMPENSATION_RULES ||--o{ CREW_SETTLEMENTS : "determines_pay"
    PROFILES ||--o{ AUDIT_LOGS : "performed_by"
```

---

### 2.1 Table: `profiles`
- **Purpose**: Extends Supabase `auth.users` with company-specific employee information, roles, and localized contact details.
- **Relationships**: 1:1 with `auth.users(id)`; 1:N with `jobs`, `cash_handovers`, `payments`, `payment_allocations`, `crew_settlements`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK, FK -> `auth.users(id)` ON DELETE CASCADE | None | User UUID matching Supabase Auth |
| `role` | `VARCHAR(20)` | NOT NULL, CHECK (`role IN ('admin', 'manager', 'driver', 'helper')`) | `'driver'` | User system authorization role |
| `full_name` | `VARCHAR(150)` | NOT NULL | None | Full legal employee name |
| `display_name` | `VARCHAR(100)` | NULL | None | Familiar name for dispatch board |
| `phone_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan mobile number (e.g. `+94771234567`) |
| `emergency_contact_phone` | `VARCHAR(20)` | NULL | None | Emergency family contact |
| `nic_number` | `VARCHAR(20)` | UNIQUE, NOT NULL | None | Sri Lankan National Identity Card number |
| `driving_license_number` | `VARCHAR(30)` | UNIQUE, NULL | None | Required for drivers; Heavy vehicle endorsement |
| `driving_license_expiry` | `DATE` | NULL | None | Required for drivers |
| `preferred_language` | `VARCHAR(5)` | NOT NULL, CHECK (`preferred_language IN ('si', 'en')`) | `'si'` | Preferred UI language (`si`=Sinhala, `en`=English) |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Active employment switch |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### 2.2 Table: `customers`
- **Purpose**: Master directory of residential households, commercial businesses, factories, and governmental bodies.
- **Relationships**: 1:N with `bookings`, `invoices`, `payments`.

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
| `landmark_notes` | `TEXT` | NULL | None | Landmark description (Sinhala / English) |
| `road_access_notes` | `TEXT` | NULL | None | Access guidance (e.g. "Narrow lane, 10-wheeler blocked") |
| `credit_limit_lkr` | `NUMERIC(12, 2)`| NOT NULL | `0.00` | Maximum credit permitted for corporate accounts |
| `payment_terms_days` | `INTEGER` | NOT NULL | `0` | `0` = Cash on delivery; `30` = Net 30 days for companies |
| `is_blacklisted` | `BOOLEAN` | NOT NULL | `FALSE` | Blacklist flag for non-paying clients |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Registration timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Last modified timestamp |

---

### 2.3 Table: `vehicles`
- **Purpose**: Gully bowser fleet assets, capacity ratings, suction hose configurations, and legal compliance tracking.
- **Relationships**: 1:N with `jobs`, `fuel_logs`, `expenses`.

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

---

### 2.4 Table: `disposal_sites`
- **Purpose**: Authorized municipal wastewater treatment plants, pumping stations, and sludge dumping beds.
- **Relationships**: 1:N with `jobs`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique disposal facility ID |
| `name` | `VARCHAR(150)` | NOT NULL | None | Facility name (e.g. Wellawatta Pumping Station) |
| `governing_authority` | `VARCHAR(150)` | NOT NULL | None | Authority (e.g. Colombo Municipal Council) |
| `standard_gate_fee_lkr`| `NUMERIC(10, 2)`| NOT NULL, CHECK (`standard_gate_fee_lkr >= 0`) | `0.00` | Mandatory municipal gate charge per load in LKR |
| `requires_physical_ticket`| `BOOLEAN`| NOT NULL | `TRUE` | Whether disposal requires driver paper ticket |
| `latitude` | `DECIMAL(10, 7)` | NULL | None | GPS latitude |
| `longitude` | `DECIMAL(10, 7)` | NULL | None | GPS longitude |
| `operating_hours` | `VARCHAR(100)` | NULL | None | Operating hours |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | Operational availability |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### 2.5 Table: `service_zones`
- **Purpose**: Geographical operational areas in Sri Lanka governing localized base tariffs.
- **Relationships**: 1:N with `pricing_rules`.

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

---

### 2.6 Table: `pricing_rules`
- **Purpose**: Configurable, administrator-managed tariff engine removing hardcoded prices from the codebase.
- **Relationships**: N:1 with `service_zones(id)`; 1:N with `jobs(pricing_rule_id)`.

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

### 2.7 Table: `bookings`
- **Purpose**: Inbound customer requests initiated via office phone, Web Admin, or AI Telephone Voice Agent.
- **Relationships**: N:1 with `customers(id)`; 1:1 with `jobs(booking_id)`; N:1 with `profiles(created_by_id)`.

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

---

### 2.8 Table: `jobs`
- **Purpose**: Central operational trip execution entity. Retains job date, vehicle compatibility, driver assignment/acceptance, trip execution, failure tracking, and dual price retention.
- **Relationships**: 1:1 with `bookings`; N:1 with `customers`, `vehicles`, `profiles(driver)`, `profiles(helper)`, `disposal_sites`, `pricing_rules`; 1:N with `job_stages`, `payment_allocations`; 1:1 with `invoices`.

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
| `scheduled_date` | `DATE` | NOT NULL | None | Operational Job Date (accrual basis revenue date) |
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

---

### 2.9 Table: `job_stages`
- **Purpose**: High-resolution GPS and photographic milestone log during trip execution.
- **Relationships**: N:1 with `jobs(id)`.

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

### 2.10 Table: `invoices`
- **Purpose**: Formal billing records in Sri Lankan Rupees (LKR) with tax flexibility, tracking cleared collections, pending uncleared cheques, and outstanding balances.
- **Relationships**: 1:1 with `jobs(id)`; N:1 with `customers(id)`; 1:N with `invoice_items`, `payment_allocations`.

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

---

### 2.11 Table: `invoice_items`
- **Purpose**: Itemized billing breakdown supporting flexible calculations (base suction, extra hose lengths, distance surcharges, municipal dumping gate fee pass-through).
- **Relationships**: N:1 with `invoices(id)`.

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

### 2.12 Table: `payments` (Actual Payment Receipts)
- **Purpose**: Master ledger of physical and electronic monetary receipts (money received from a customer via cash, bank transfer, or cheque). Tracks total received, allocated amount, unallocated balance, and complete cheque clearing lifecycle.
- **Relationships**: N:1 with `customers(id)`; N:1 with `profiles(collected_by_id)`; N:1 with `profiles(verified_by_id)`; 1:N with `payment_allocations`.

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
| `bank_name` | `VARCHAR(100)` | NULL | None | Payer or receiving bank (Commercial Bank, BOC, etc.) |
| `transaction_reference`| `VARCHAR(100)` | NULL | None | Bank transfer transaction slip reference code |
| `cheque_number` | `VARCHAR(50)` | NULL | None | Physical cheque number (mandatory for cheques) |
| `cheque_received_date` | `DATE` | NULL | None | Date cheque was physically received |
| `cheque_bank` | `VARCHAR(100)` | NULL | None | Issuing bank branch printed on cheque |
| `cheque_amount` | `NUMERIC(12, 2)`| NULL, CHECK (`cheque_amount > 0`) | None | Face value written on cheque |
| `cheque_deposit_date` | `DATE` | NULL | None | Date cheque deposited into DW Transport bank account |
| `cheque_clearance_date`| `DATE` | NULL | None | Date cheque funds were cleared and credited by bank |
| `cheque_status` | `VARCHAR(25)` | NULL, CHECK (`cheque_status IN ('received', 'deposited', 'cleared', 'bounced')`) | NULL | Cheque processing state machine |
| `cheque_bounce_reason`| `TEXT` | NULL | None | Reason code if bounced (insufficient funds, signature, etc.) |
| `cheque_bounce_date` | `DATE` | NULL | None | Date notification of dishonor was received |
| `accounting_status` | `VARCHAR(25)` | NOT NULL, CHECK (`accounting_status IN ('funds_pending', 'funds_cleared', 'funds_reversed', 'voided')`) | `'funds_cleared'` | Funds availability (`funds_pending` for uncleared cheques) |
| `proof_document_url` | `TEXT` | NULL | None | Photo of cash voucher, bank slip, or physical cheque |
| `is_verified_by_manager`| `BOOLEAN`| NOT NULL | `FALSE` | Management audit verification |
| `verified_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Manager auditor |
| `verified_at` | `TIMESTAMPTZ` | NULL | None | Verification timestamp |
| `notes` | `TEXT` | NULL | None | Payment remarks / special instructions |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

- **Indexes & Unique Constraints**:
  - `UNIQUE (receipt_number)`
  - `INDEX idx_payments_customer (customer_id)`
  - `INDEX idx_payments_date (payment_date)`
  - `INDEX idx_payments_method (payment_method)`
  - `INDEX idx_payments_cheque_status (cheque_status)`
  - `INDEX idx_payments_unallocated (unallocated_amount_lkr) WHERE unallocated_amount_lkr > 0`

---

### 2.13 Table: `payment_allocations` (Bridge Between Payments & Jobs)
- **Purpose**: Handles both **Individual Job Payments** (many allocations to one job) and **Multi-Job Bulk Payments** (one payment allocated across several jobs of the same customer). Enforces strict invariants and immutable audit tracking.
- **Relationships**: N:1 with `payments(id)`; N:1 with `jobs(id)`; N:1 with `invoices(id)`; N:1 with `profiles(allocated_by_id)`.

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

- **Indexes & Unique Constraints**:
  - `UNIQUE (allocation_number)`
  - `INDEX idx_allocations_payment (payment_id, status)`
  - `INDEX idx_allocations_invoice (invoice_id, status)`
  - `INDEX idx_allocations_job (job_id, status)`

---

### 2.14 Table: `cash_handovers`
- **Purpose**: Manages end-of-day driver cash settlement. Reconciles cash collected by drivers from household clients against physical cash handed over to the yard manager.
- **Relationships**: N:1 with `profiles(driver_id)`; N:1 with `profiles(manager_id)`.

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

### 2.15 Table: `fuel_logs`
- **Purpose**: Multi-point photographic evidence monitoring bowser diesel consumption, pump meters, odometer readings, and fuel economy.
- **Relationships**: N:1 with `vehicles(id)`; N:1 with `profiles(driver_id)`; N:1 with `profiles(verified_by_id)`.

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
| `pump_meter_photo_url` | `TEXT` | NOT NULL | None | Photo of dispenser screen |
| `odometer_photo_url` | `TEXT` | NOT NULL | None | Photo of instrument cluster odometer |
| `receipt_slip_photo_url`| `TEXT` | NOT NULL | None | Photo of printed POS receipt |
| `is_full_tank` | `BOOLEAN` | NOT NULL | `TRUE` | Whether tank was topped to full |
| `calculated_km_per_liter`| `NUMERIC(5, 2)`| NULL | None | Calculated fuel economy |
| `is_verified` | `BOOLEAN` | NOT NULL | `FALSE` | Management verification |
| `verified_by_id` | `UUID` | NULL, FK -> `profiles(id)` | None | Manager auditor |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | Timestamp |

---

### 2.16 Table: `expenses`
- **Purpose**: Operational expense auditing covering emergency repairs, tyre punctures, vacuum pump oil, municipal dump gate fees, highway tolls, spot police fines, and crew refreshments.
- **Relationships**: N:1 with `vehicles(id)`, `jobs(id)`, `profiles(recorded_by_id)`, `profiles(approved_by_id)`.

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

---

### 2.17 Table: `compensation_rules`
- **Purpose**: Configurable, administrator-maintained salary and trip allowance compensation rules for drivers and helpers. Eliminates hardcoded payroll formulas.
- **Relationships**: 1:N with `crew_settlements`.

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

---

### 2.18 Table: `crew_settlements`
- **Purpose**: Monthly or fortnightly crew payroll statements aggregating base pay, completed load allowances, bonuses, and cash advance deductions.
- **Relationships**: N:1 with `profiles(staff_id)`, `compensation_rules(id)`.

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

---

### 2.19 Table: `audit_logs`
- **Purpose**: Immutable governance and security audit trail tracking every mutation, financial modification, cancellation, cheque bounce, and role override.
- **Relationships**: N:1 with `profiles(performed_by_id)`.

| Column Name | PostgreSQL Type | Constraints | Default | Description |
|---|---|---|---|---|
| `id` | `UUID` | PK | `gen_random_uuid()` | Unique log ID |
| `performed_by_id` | `UUID` | NULL, FK -> `profiles(id)` ON DELETE SET NULL | None | User executing action |
| `action` | `VARCHAR(50)` | NOT NULL | None | `PAYMENT_CREATE`, `ALLOCATE_JOB`, `REVERSE_ALLOCATION`, `CHEQUE_BOUNCE`, `PRICE_OVERRIDE` |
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
- A corporate client (e.g., an industrial factory or hotel chain) receives 4 separate gully bowser trips during the month, billed under 4 invoices:
  - Job 101 / Invoice 201: LKR 25,000
  - Job 102 / Invoice 202: LKR 25,000
  - Job 103 / Invoice 203: LKR 30,000
  - Job 104 / Invoice 204: LKR 20,000
  - Total Billed: LKR 100,000
- The company issues a single cheque for LKR 100,000.
- The administrator enters the payment receipt **once** in `payments`:
  - `total_amount_lkr = 100000.00`
  - `payment_method = 'cheque'`
  - `cheque_number = 'CHQ-89214'`
- In the Web Admin interface, the administrator selects the 4 open invoices and creates 4 `payment_allocations`:
  1. Allocation 1: `payment_id` -> Invoice 201 (`allocated_amount_lkr = 25000.00`)
  2. Allocation 2: `payment_id` -> Invoice 202 (`allocated_amount_lkr = 25000.00`)
  3. Allocation 3: `payment_id` -> Invoice 203 (`allocated_amount_lkr = 30000.00`)
  4. Allocation 4: `payment_id` -> Invoice 204 (`allocated_amount_lkr = 20000.00`)
- Total Allocated: LKR 100,000. `unallocated_amount_lkr` automatically resolves to `0.00`.

### 3.3 Partially Allocated Payments & Unallocated Balances (Customer Credit)
- If a customer sends LKR 100,000, but only has two open jobs totaling LKR 60,000:
  - Allocations sum to LKR 60,000.
  - `payments.allocated_amount_lkr = 60000.00`.
  - `payments.unallocated_amount_lkr = 40000.00`.
- The remaining LKR 40,000 is stored as an unallocated customer credit balance.
- When the customer books their next gully bowser service, the Web Admin highlights the existing unallocated credit and allows the operator to apply it immediately without requiring a new monetary transaction.

### 3.4 Cheque Lifecycle State Machine & Accounting Recognition
Cheques are governed by a strict financial state machine:

```mermaid
stateDiagram-v2
    [*] --> Received: Physical Cheque Received
    Received --> Deposited: Deposited into Bank
    Deposited --> Cleared: Bank Cleared & Credited
    Deposited --> Bounced: Dishonored / Insufficient Funds
    Received --> Bounced: Dishonored on Presentment
    Bounced --> [*]: Reversal & Penalty Logged
    Cleared --> [*]: Funds Fully Recognized
```

#### Financial Recognition Invariant:
1. When a cheque is in `received` or `deposited` status:
   - `payments.accounting_status = 'funds_pending'`.
   - The invoice balance does **NOT** treat the funds as cleared cash.
   - The invoice updates `pending_cheque_amount_lkr = SUM(active cheque allocations)`.
   - The invoice status becomes `'pending_cheque_clearance'` (if pending amount covers the balance).
   - `invoices.balance_due_lkr` remains technically open until bank clearance.
2. When the bank clears the cheque (`cheque_status = 'cleared'`):
   - `payments.cheque_clearance_date = bank clearance date`.
   - `payments.accounting_status = 'funds_cleared'`.
   - Trigger moves allocation amounts from `invoices.pending_cheque_amount_lkr` into `invoices.cleared_paid_amount_lkr`.
   - `invoices.payment_status` becomes `'paid'`.
3. If a cheque bounces (`cheque_status = 'bounced'`):
   - `payments.accounting_status = 'funds_reversed'`.
   - `payments.cheque_bounce_date` and `cheque_bounce_reason` logged.
   - All associated `payment_allocations` are automatically marked `status = 'reversed'`.
   - `invoices.pending_cheque_amount_lkr` drops to `0.00`.
   - `invoices.balance_due_lkr` is fully restored, and `invoices.payment_status` reverts to `'unpaid'` or `'overdue'`.
   - An alert is flagged on the customer profile, and an immutable audit log entry is written.

### 3.5 Cross-Customer Allocation Controls
- **Standard Rule**: `payment_allocations.payment_id.customer_id == payment_allocations.invoice_id.customer_id`. The database rejects any cross-customer allocation by default.
- **Authorized Corporate Sister-Company Exception**: In Sri Lankan commercial sectors, a parent conglomerate may pay for a subsidiary factory's bowser service.
- To execute this, the schema requires:
  - `is_cross_customer_override = TRUE`
  - `override_approved_by_id = [Admin User UUID]`
  - `override_authorization_notes = "Written authorization received from Parent Co (Ref: HQ-2026-X)"`
  - Complete before/after logging in `audit_logs`.

### 3.6 Non-Destructive Accounting & Immutable Audit History
- **No Hard Deletes**: The database applies `ON DELETE RESTRICT` on `payments` and `payment_allocations`.
- If an allocation is entered with an incorrect amount or against the wrong invoice:
  1. The administrator does **not** delete the record.
  2. The administrator triggers a **Reversal**: the allocation status is set to `'reversed'`, logging `reversal_reason`, `reversed_by_id`, and `reversed_at`.
  3. A new correcting `payment_allocations` entry is inserted.
  4. The complete audit trail remains fully inspectable for external financial audits.

---

## 4. Security, Row-Level Security (RLS) & Database Validation Rules

### 4.1 Row-Level Security (RLS) Policy Matrix (19 Tables)

| Table | `admin` | `manager` | `driver` | `helper` |
|---|---|---|---|---|
| `profiles` | ALL | SELECT all; UPDATE self | SELECT all; UPDATE self | SELECT self; UPDATE self |
| `customers` | ALL | ALL | SELECT all | SELECT assigned job customer |
| `vehicles` | ALL | ALL | SELECT all | SELECT assigned vehicle |
| `disposal_sites`| ALL | ALL | SELECT all | SELECT all |
| `service_zones` | ALL | ALL | SELECT active | SELECT active |
| `pricing_rules` | ALL | ALL | SELECT active | No access |
| `bookings` | ALL | ALL | SELECT assigned | No access |
| `jobs` | ALL | ALL | SELECT & UPDATE assigned | SELECT assigned |
| `job_stages` | ALL | ALL | SELECT & INSERT assigned | SELECT assigned |
| `invoices` | ALL | ALL | SELECT assigned job invoice | No access |
| `invoice_items` | ALL | ALL | SELECT assigned job items | No access |
| `payments` | ALL | ALL & VERIFY | INSERT cash payment on assigned job; SELECT own | No access |
| `payment_allocations` | ALL | ALL | SELECT allocations on assigned jobs | No access |
| `cash_handovers`| ALL | ALL & VERIFY | SELECT & INSERT own handovers | No access |
| `fuel_logs` | ALL | ALL & VERIFY | SELECT & INSERT own logs | No access |
| `expenses` | ALL | ALL & APPROVE | SELECT & INSERT own expenses | No access |
| `compensation_rules`| ALL | SELECT active | No access | No access |
| `crew_settlements`| ALL | SELECT all | SELECT own settlements | SELECT own settlements |
| `audit_logs` | SELECT all | SELECT all | No access | No access |

### 4.2 Database Triggers & Financial Validation Constraints

```sql
-- Invariant Trigger 1: Prevent Over-Allocation of a Payment Receipt
CREATE OR REPLACE FUNCTION validate_payment_allocation_cap()
RETURNS TRIGGER AS $$
DECLARE
  v_total_payment NUMERIC(12, 2);
  v_current_allocated NUMERIC(12, 2);
BEGIN
  SELECT total_amount_lkr INTO v_total_payment 
  FROM payments WHERE id = NEW.payment_id;

  SELECT COALESCE(SUM(allocated_amount_lkr), 0.00) INTO v_current_allocated
  FROM payment_allocations 
  WHERE payment_id = NEW.payment_id 
    AND status = 'active' 
    AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);

  IF (v_current_allocated + NEW.allocated_amount_lkr) > v_total_payment THEN
    RAISE EXCEPTION 'Allocation Error: Total active allocations (LKR %) exceed payment receipt amount (LKR %)', 
      (v_current_allocated + NEW.allocated_amount_lkr), v_total_payment;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_payment_allocation_cap
BEFORE INSERT OR UPDATE ON payment_allocations
FOR EACH ROW EXECUTE FUNCTION validate_payment_allocation_cap();
```

```sql
-- Invariant Trigger 2: Prevent Over-Allocation Beyond Invoice Balance
CREATE OR REPLACE FUNCTION validate_invoice_allocation_cap()
RETURNS TRIGGER AS $$
DECLARE
  v_invoice_total NUMERIC(12, 2);
  v_existing_active_allocations NUMERIC(12, 2);
BEGIN
  SELECT total_amount_lkr INTO v_invoice_total 
  FROM invoices WHERE id = NEW.invoice_id;

  SELECT COALESCE(SUM(allocated_amount_lkr), 0.00) INTO v_existing_active_allocations
  FROM payment_allocations 
  WHERE invoice_id = NEW.invoice_id 
    AND status = 'active'
    AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);

  IF (v_existing_active_allocations + NEW.allocated_amount_lkr) > v_invoice_total THEN
    RAISE EXCEPTION 'Allocation Error: Allocations (LKR %) exceed invoice total amount (LKR %)',
      (v_existing_active_allocations + NEW.allocated_amount_lkr), v_invoice_total;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_invoice_allocation_cap
BEFORE INSERT OR UPDATE ON payment_allocations
FOR EACH ROW EXECUTE FUNCTION validate_invoice_allocation_cap();
```

```sql
-- Invariant Trigger 3: Prevent Cross-Customer Allocation without Authorization
CREATE OR REPLACE FUNCTION validate_customer_allocation_match()
RETURNS TRIGGER AS $$
DECLARE
  v_payment_customer UUID;
  v_invoice_customer UUID;
BEGIN
  SELECT customer_id INTO v_payment_customer FROM payments WHERE id = NEW.payment_id;
  SELECT customer_id INTO v_invoice_customer FROM invoices WHERE id = NEW.invoice_id;

  IF v_payment_customer != v_invoice_customer THEN
    IF NEW.is_cross_customer_override = FALSE OR NEW.override_approved_by_id IS NULL THEN
      RAISE EXCEPTION 'Cross-Customer Error: Payment customer (%) does not match invoice customer (%). Admin override authorization required.',
        v_payment_customer, v_invoice_customer;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_customer_allocation_match
BEFORE INSERT OR UPDATE ON payment_allocations
FOR EACH ROW EXECUTE FUNCTION validate_customer_allocation_match();
```

---

## 5. Financial & Management Reporting Architecture

The schema natively supports the 7 essential financial reports demanded by leadership without needing fragile manual spreadsheets:

```mermaid
flowchart TD
    subgraph Reports["Executive & Financial Reporting Engine"]
        R1["1. Job-Date Revenue Report\n(Accrual Basis)"]
        R2["2. Payment-Date Collection Report\n(Cash Basis)"]
        R3["3. Customer Outstanding & Ledger\n(Net Receivables)"]
        R4["4. Accounts Receivable Ageing\n(Current, 30, 60, 90+ Days)"]
        R5["5. Unallocated Payments Report\n(Customer Advance Balances)"]
        R6["6. Cheque Lifecycle & Clearance\n(Received, Deposited, Cleared, Bounced)"]
        R7["7. Monthly Operating Cash Flow\n(Collections vs. Fuel, Dump Fees, Payroll)"]
    end
```

### 5.1 Report 1: Job-Date-Based Revenue Report (Accrual Basis)
- **Accounting Purpose**: Measures true economic production and trip performance on the day jobs were performed, regardless of whether payment has been collected.
- **Underlying SQL Logic**:
  ```sql
  SELECT 
    j.scheduled_date AS job_date,
    COUNT(j.id) AS total_jobs_completed,
    SUM(j.actual_waste_liters) AS total_liters_handled,
    SUM(i.subtotal_lkr) AS gross_revenue_lkr,
    SUM(i.discount_lkr) AS total_discounts_lkr,
    SUM(i.tax_amount_lkr) AS total_tax_billed_lkr,
    SUM(i.total_amount_lkr) AS net_invoiced_revenue_lkr
  FROM jobs j
  JOIN invoices i ON i.job_id = j.id
  WHERE j.status = 'job_completed'
    AND j.scheduled_date BETWEEN :start_date AND :end_date
  GROUP BY j.scheduled_date
  ORDER BY j.scheduled_date ASC;
  ```

### 5.2 Report 2: Actual Payment-Date-Based Collection Report (Cash Basis)
- **Accounting Purpose**: Measures actual cash inflows recognized on each calendar date, categorized by settlement method, for reconciling daily bank deposits and cash drawer balances.
- **Underlying SQL Logic**:
  ```sql
  SELECT 
    p.payment_date,
    p.payment_method,
    COUNT(p.id) AS transaction_count,
    SUM(CASE WHEN p.accounting_status = 'funds_cleared' THEN p.total_amount_lkr ELSE 0 END) AS cleared_collections_lkr,
    SUM(CASE WHEN p.accounting_status = 'funds_pending' THEN p.total_amount_lkr ELSE 0 END) AS pending_cheques_lkr,
    SUM(p.total_amount_lkr) AS gross_receipts_lkr
  FROM payments p
  WHERE p.payment_date BETWEEN :start_date AND :end_date
  GROUP BY p.payment_date, p.payment_method
  ORDER BY p.payment_date ASC;
  ```

### 5.3 Report 3: Customer Outstanding Report
- **Accounting Purpose**: Provides a master debtor ledger for each client, showing total historical billings, cleared collections, pending uncleared cheques, unallocated deposits, and net open balance.
- **Underlying SQL Logic**:
  ```sql
  SELECT 
    c.id AS customer_id,
    c.customer_code,
    c.full_name AS customer_name,
    c.customer_type,
    c.phone_primary,
    c.credit_limit_lkr,
    COALESCE(SUM(i.total_amount_lkr), 0.00) AS total_invoiced_lkr,
    COALESCE(SUM(i.cleared_paid_amount_lkr), 0.00) AS total_cleared_paid_lkr,
    COALESCE(SUM(i.pending_cheque_amount_lkr), 0.00) AS total_pending_cheques_lkr,
    COALESCE(SUM(i.balance_due_lkr), 0.00) AS total_outstanding_balance_lkr,
    (SELECT COALESCE(SUM(p.unallocated_amount_lkr), 0.00) 
     FROM payments p WHERE p.customer_id = c.id) AS unallocated_credit_lkr,
    (COALESCE(SUM(i.balance_due_lkr), 0.00) - 
     (SELECT COALESCE(SUM(p.unallocated_amount_lkr), 0.00) FROM payments p WHERE p.customer_id = c.id)) AS net_receivable_lkr
  FROM customers c
  LEFT JOIN invoices i ON i.customer_id = c.id
  GROUP BY c.id, c.customer_code, c.full_name, c.customer_type, c.phone_primary, c.credit_limit_lkr
  HAVING COALESCE(SUM(i.balance_due_lkr), 0.00) > 0
  ORDER BY total_outstanding_balance_lkr DESC;
  ```

### 5.4 Report 4: Ageing Report for Overdue Payments
- **Accounting Purpose**: Categorizes overdue debt into standard aging buckets (Current 0–30 days, 31–60 days, 61–90 days, 90+ days overdue) based on `invoices.due_date`.
- **Underlying SQL Logic**:
  ```sql
  SELECT 
    c.customer_code,
    c.full_name AS customer_name,
    i.invoice_number,
    j.scheduled_date AS job_date,
    i.issued_at::DATE AS invoice_date,
    i.due_date,
    (CURRENT_DATE - i.due_date) AS days_overdue,
    i.total_amount_lkr,
    i.balance_due_lkr,
    CASE 
      WHEN (CURRENT_DATE - i.due_date) <= 30 THEN i.balance_due_lkr ELSE 0 
    END AS bucket_0_to_30_days,
    CASE 
      WHEN (CURRENT_DATE - i.due_date) BETWEEN 31 AND 60 THEN i.balance_due_lkr ELSE 0 
    END AS bucket_31_to_60_days,
    CASE 
      WHEN (CURRENT_DATE - i.due_date) BETWEEN 61 AND 90 THEN i.balance_due_lkr ELSE 0 
    END AS bucket_61_to_90_days,
    CASE 
      WHEN (CURRENT_DATE - i.due_date) > 90 THEN i.balance_due_lkr ELSE 0 
    END AS bucket_over_90_days
  FROM invoices i
  JOIN customers c ON c.id = i.customer_id
  JOIN jobs j ON j.id = i.job_id
  WHERE i.balance_due_lkr > 0
    AND i.payment_status != 'paid'
  ORDER BY days_overdue DESC;
  ```

### 5.5 Report 5: Unallocated Payment Report
- **Accounting Purpose**: Flags all payment receipts where funds have not been 100% matched to jobs/invoices, safeguarding customer credit.
- **Underlying SQL Logic**:
  ```sql
  SELECT 
    p.receipt_number,
    p.payment_date,
    c.customer_code,
    c.full_name AS customer_name,
    p.payment_method,
    p.total_amount_lkr,
    p.allocated_amount_lkr,
    p.unallocated_amount_lkr AS unapplied_credit_lkr,
    p.accounting_status,
    p.notes
  FROM payments p
  JOIN customers c ON c.id = p.customer_id
  WHERE p.unallocated_amount_lkr > 0
  ORDER BY p.payment_date ASC;
  ```

### 5.6 Report 6: Cheque Clearance Report
- **Accounting Purpose**: Dedicated pipeline monitoring every commercial cheque through its lifecycle, highlighting cheques deposited but uncleared after 3+ business days or flagged as bounced.
- **Underlying SQL Logic**:
  ```sql
  SELECT 
    p.receipt_number,
    c.full_name AS customer_name,
    p.cheque_number,
    p.cheque_bank,
    p.cheque_amount,
    p.cheque_received_date,
    p.cheque_deposit_date,
    p.cheque_clearance_date,
    p.cheque_status,
    CASE 
      WHEN p.cheque_status = 'deposited' THEN (CURRENT_DATE - p.cheque_deposit_date)
      ELSE NULL 
    END AS days_pending_clearance,
    p.cheque_bounce_reason,
    p.proof_document_url
  FROM payments p
  JOIN customers c ON c.id = p.customer_id
  WHERE p.payment_method = 'cheque'
  ORDER BY 
    CASE p.cheque_status 
      WHEN 'bounced' THEN 1 
      WHEN 'received' THEN 2 
      WHEN 'deposited' THEN 3 
      WHEN 'cleared' THEN 4 
    END, 
    p.cheque_received_date DESC;
  ```

### 5.7 Report 7: Monthly Operating Cash Flow Summary
- **Accounting Purpose**: Consolidated executive summary comparing cleared cash inflows against operational cash outflows (diesel fuel, municipal disposal gate fees, vehicle repairs, and crew payroll settlements).
- **Underlying SQL Logic**:
  ```sql
  WITH Inflows AS (
    SELECT 
      DATE_TRUNC('month', payment_date) AS month_date,
      SUM(CASE WHEN payment_method = 'cash' THEN total_amount_lkr ELSE 0 END) AS cash_collections_lkr,
      SUM(CASE WHEN payment_method = 'bank_transfer' THEN total_amount_lkr ELSE 0 END) AS transfer_collections_lkr,
      SUM(CASE WHEN payment_method = 'cheque' AND accounting_status = 'funds_cleared' THEN total_amount_lkr ELSE 0 END) AS cleared_cheque_collections_lkr,
      SUM(CASE WHEN accounting_status = 'funds_cleared' THEN total_amount_lkr ELSE 0 END) AS total_cleared_inflow_lkr
    FROM payments
    GROUP BY DATE_TRUNC('month', payment_date)
  ),
  Outflows AS (
    SELECT 
      DATE_TRUNC('month', fill_date) AS month_date,
      SUM(total_cost_lkr) AS fuel_expense_lkr
    FROM fuel_logs
    GROUP BY DATE_TRUNC('month', fill_date)
  ),
  GeneralExpenses AS (
    SELECT 
      DATE_TRUNC('month', created_at::DATE) AS month_date,
      SUM(CASE WHEN category = 'municipal_dump_gate_fee' THEN amount_lkr ELSE 0 END) AS municipal_dump_fees_lkr,
      SUM(CASE WHEN category IN ('vehicle_repair', 'tyre_puncture', 'vacuum_pump_maintenance') THEN amount_lkr ELSE 0 END) AS vehicle_maintenance_lkr,
      SUM(amount_lkr) AS total_general_expenses_lkr
    FROM expenses
    WHERE status = 'approved'
    GROUP BY DATE_TRUNC('month', created_at::DATE)
  ),
  Payroll AS (
    SELECT 
      DATE_TRUNC('month', period_end_date) AS month_date,
      SUM(net_payable_amount_lkr) AS crew_payroll_disbursed_lkr
    FROM crew_settlements
    WHERE payout_status = 'disbursed'
    GROUP BY DATE_TRUNC('month', period_end_date)
  )
  SELECT 
    TO_CHAR(i.month_date, 'YYYY-MM') AS month_year,
    COALESCE(i.total_cleared_inflow_lkr, 0.00) AS total_cash_inflow_lkr,
    COALESCE(o.fuel_expense_lkr, 0.00) AS fuel_outflow_lkr,
    COALESCE(g.municipal_dump_fees_lkr, 0.00) AS dump_fees_outflow_lkr,
    COALESCE(g.vehicle_maintenance_lkr, 0.00) AS maintenance_outflow_lkr,
    COALESCE(p.crew_payroll_disbursed_lkr, 0.00) AS payroll_outflow_lkr,
    (COALESCE(o.fuel_expense_lkr, 0.00) + COALESCE(g.total_general_expenses_lkr, 0.00) + COALESCE(p.crew_payroll_disbursed_lkr, 0.00)) AS total_operating_outflow_lkr,
    (COALESCE(i.total_cleared_inflow_lkr, 0.00) - 
     (COALESCE(o.fuel_expense_lkr, 0.00) + COALESCE(g.total_general_expenses_lkr, 0.00) + COALESCE(p.crew_payroll_disbursed_lkr, 0.00))) AS net_operating_cash_flow_lkr
  FROM Inflows i
  LEFT JOIN Outflows o ON o.month_date = i.month_date
  LEFT JOIN GeneralExpenses g ON g.month_date = i.month_date
  LEFT JOIN Payroll p ON p.month_date = i.month_date
  ORDER BY i.month_date DESC;
  ```

---

## 6. Assumptions & Open Architectural Questions

### 6.1 Documented Assumptions
1. **Unallocated Funds Holding**: Customer unallocated balances act as unapplied credits and do not accrue interest or expire unless written off by an Administrator.
2. **Cheque Clearing Timeframe**: In Sri Lanka, local clearing cheques deposited into Commercial Bank, BOC, or Sampath Bank take 1 to 2 business days; outstation cheques may take 3 business days.
3. **Cash Handover Shortages**: If a driver has a day-end shortage, it does not alter the customer's payment receipt; the customer remains credited, and the driver's shortage is deducted during monthly payroll via `crew_settlements.deductions_penalties_lkr`.

### 6.2 Questions for Business Approval
1. **Bounced Cheque Administrative Fee**: When a cheque bounces, should the system automatically append a bank return surcharge (e.g. LKR 1,500.00) to the customer's open invoice?
2. **Partial Payment Allocation Priority**: Should the Web Admin auto-allocate bulk payments against the oldest invoice first (FIFO basis), or always require manual line-by-line operator allocation?
3. **Receipt Issuance on Uncleared Cheques**: When a driver or manager accepts a cheque, does the system print/SMS a "Provisional Receipt (Subject to Realization)", followed by a final "Tax Invoice / Final Receipt" once cleared?

---

## 7. Summary of Proposed Tables and Relationships (19 Tables)

| # | Table Name | Purpose | Key Relationships |
|---|---|---|---|
| **1** | `profiles` | Staff user accounts and role definitions | Extends `auth.users`; linked to jobs, handovers, settlements |
| **2** | `customers` | Household & corporate client directory | 1:N with `bookings`, `invoices`, `payments` |
| **3** | `vehicles` | Bowser fleet, tank & hose capacity, availability | 1:N with `jobs`, `fuel_logs`, `expenses` |
| **4** | `disposal_sites` | Municipal wastewater dumping plants | 1:N with `jobs` |
| **5** | `service_zones` | Geographic service zones in Sri Lanka | 1:N with `pricing_rules` |
| **6** | `pricing_rules` | Configurable tariffs by zone, capacity, and hose | 1:N with `jobs` |
| **7** | `bookings` | Inbound manual & AI voice requests | N:1 with `customers`, 1:1 with `jobs` |
| **8** | `jobs` | Core operational trip orders & driver execution | Central pivot: vehicle, driver, helper, booking, invoice |
| **9** | `job_stages` | Timestamped GPS & photo milestone log | N:1 with `jobs` |
| **10** | `invoices` | Billing records, taxes, and balance tracking | 1:1 with `jobs`, 1:N with `invoice_items`, `payment_allocations` |
| **11** | `invoice_items` | Line items (base fee, hose, distance, dump fee) | N:1 with `invoices` |
| **12** | `payments` | Actual payment receipts (cash, transfer, cheque) | N:1 with `customers`, 1:N with `payment_allocations` |
| **13** | `payment_allocations`| Portioned allocations linking payments to jobs/invoices| N:1 with `payments`, `jobs`, `invoices` |
| **14** | `cash_handovers` | Daily driver-to-manager cash reconciliation | N:1 with `profiles` (driver), N:1 with `profiles` (manager) |
| **15** | `fuel_logs` | Diesel fill records with before/after photo proof | N:1 with `vehicles`, N:1 with `profiles` (driver) |
| **16** | `expenses` | Operational expenses, repairs, tolls, fines | N:1 with `vehicles`, N:1 with `jobs`, N:1 with `profiles` |
| **17** | `compensation_rules`| Configurable salary and load commission rules | 1:N with `crew_settlements` |
| **18** | `crew_settlements` | Monthly payroll, trip bonuses, and deductions | N:1 with `profiles` (staff), N:1 with `compensation_rules` |
| **19** | `audit_logs` | Immutable security and financial audit trail | N:1 with `profiles` (actor) |
