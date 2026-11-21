# DW Transport Management System — Project Overview

## 1. Executive Summary

**DW Transport** is a premier environmental logistics and waste management service provider in **Sri Lanka**, specializing in **Gully Bowser Services** (cesspool emptying, septic tank cleaning, wastewater extraction, and industrial sludge transport). 

As urbanization and industrial zones expand in the Western Province and across Sri Lanka, the demand for timely, hygienic, and compliant septic waste removal has surged. To overcome the limitations of pen-and-paper booking, phone call disorganization, unaccounted fuel consumption, and delayed invoicing, DW Transport is developing an integrated, cloud-native, multi-platform Transport Management System.

---

## 2. Business Context & Operational Domain in Sri Lanka

### 2.1 The Gully Bowser Industry in Sri Lanka
Gully bowsers are heavy commercial vehicles equipped with high-vacuum suction pumps and pressurized sludge tanks (typically ranging from 3,000 to 10,000 liters). Their operations involve:
- **Residential Clients**: Private house cesspools, soakage pits, and septic tanks.
- **Commercial & Hospitality**: Hotels, restaurants, shopping centers, and commercial offices with high wastewater volume.
- **Industrial Facilities**: Factories, garment manufacturing plants (BOI zones e.g., Katunayake, Biyagama), and construction sites.
- **Municipal Dumps & Wastewater Treatment Plants**: Authorized municipal treatment facilities (e.g., Colombo Municipal Council treatment works, local Pradeshiya Sabha sludge beds) where discharge fees must be paid per load.

### 2.2 Operational Realities & Challenges
- **Road & Terrain Diversity**: Operations range from congested urban roads with narrow residential access lanes (requiring compact 4,000L bowsers) to open arterial highways suited for 10,000L heavy trucks.
- **Bilingual Workforce**: Drivers and helpers communicate primarily in **Sinhala (සිංහල)**, while office management and corporate clients frequently utilize **English**.
- **Cash & Field Payments**: A significant portion of residential customers settle via cash upon job completion. Drivers must record cash collections accurately to prevent discrepancies.
- **Fuel Tracking & Pilferage Control**: High diesel costs in Sri Lanka mandate strict verification of kilometers travelled, pump station receipts, and vehicle fuel efficiency.
- **Crew Incentive Structure**: Drivers and helpers receive base salaries supplemented with **trip allowances (ට්‍රිප් දීමනා)** based on successfully completed loads.

---

## 3. Core Problems Solved by the System

| Problem Area | Current Manual Process | DW Transport System Solution |
|---|---|---|
| **Booking & Dispatch** | Phone calls written in paper logbooks; high chance of double-booking or lost orders. | Centralized booking dashboard with status tracking, time slots, and smart vehicle dispatch. |
| **Driver Communication** | Unstructured phone calls explaining customer addresses and landmarks. | Driver Mobile App displaying exact GPS coordinates, Google Maps navigation, and customer contacts. |
| **Trip Stage Verification** | Management has no visibility into when suction starts, when the truck leaves, or when it dumps. | Step-by-step job stage milestones logged with timestamps and geolocation stamps. |
| **Billing & Invoicing** | Handwritten paper receipts; delayed corporate invoices leading to late payments. | Instant PDF invoice generation in Sri Lankan Rupees (LKR) with breakdown of base fare, distance, and municipal dumping fees. |
| **Fuel & Expense Audits** | Paper fuel receipts collected at month-end; difficult to detect inflated claims. | Direct camera upload of fuel receipts, pump meter photos, and odometer readings tagged to trips. |
| **Crew Payroll** | Time-consuming manual tallying of trip allowances and cash reconciliations. | Automated calculation of trip commissions for drivers and helpers linked to completed jobs. |
| **Peak-Hour Call Bottlenecks** | Hundreds of calls during monsoon/heavy rain periods leading to missed customer opportunities. | Future AI Telephone Booking Agent to handle inbound calls 24/7 in Sinhala and English. |

---

## 4. User Personas & Organizational Structure

```mermaid
flowchart TD
    Admin["Super Admin (Business Owner)"]
    Manager["Operations Manager"]
    Driver["Bowser Driver"]
    Helper["Bowser Helper"]
    Customer["Customer (Residential / Corporate)"]

    Admin --> Manager
    Manager --> Driver
    Manager --> Helper
    Driver <--> Helper
    Customer -->|Phone / Web / AI Call| Manager
```

### Persona Details

1. **Super Admin (Business Owner / Managing Director)**
   - Access to consolidated financial dashboards (gross revenue, operating costs, net margins in LKR).
   - Approval authority for vehicle acquisitions, major maintenance overhauls, and monthly crew payroll.
   - Comprehensive system audit logs and role configuration.

2. **Operations Manager**
   - Handles customer inquiries, quotes, and booking triage.
   - Assigns optimal bowser trucks, drivers, and helpers based on capacity, proximity, and schedule.
   - Verifies driver cash deposits, approves daily expenses, and issues corporate invoices.

3. **Bowser Driver**
   - Receives daily scheduled trips via the Driver Mobile App (Android first).
   - Navigates to customer sites using integrated Google Maps directions.
   - Updates trip stages (`Dispatched` -> `Arrived` -> `Suction Completed` -> `Disposed at Plant`).
   - Collects payments (cash or proof of bank transfer) and logs diesel fill-ups with receipts.

4. **Bowser Helper (Crew Member)**
   - Assists driver with suction hose deployment, tank leveling, and customer premises safety.
   - Verified on trips for accurate trip allowance allocation.

5. **Customer**
   - Places service requests via phone, website, or AI voice booking.
   - Receives booking confirmation SMS, digital receipts, and professional invoices.

---

## 5. End-to-End Operational Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Cust as Customer
    participant Sys as DW Transport System
    actor Mgr as Operations Manager
    actor Drv as Driver & Bowser
    participant Plant as Municipal Disposal Plant

    Cust->>Sys: Inbound Booking (Web / Phone / AI Voice)
    Sys->>Mgr: Notify New Booking Request
    Mgr->>Sys: Assign Vehicle, Driver & Helper
    Sys->>Drv: Push Notification to Driver App
    Drv->>Sys: Accept Job & Start Trip (Odometer logged)
    Drv->>Cust: Arrive at Site & Conduct Suction
    Drv->>Sys: Mark Suction Done (Waste Volume & Site Photos)
    Drv->>Plant: Transport Sludge to Municipal Disposal Site
    Drv->>Sys: Upload Gate Disposal Slip & Exit
    Drv->>Cust: Issue Invoice & Collect Payment (LKR)
    Drv->>Sys: Mark Job Complete & Deposit Cash
    Sys->>Mgr: Reconcile Payment & Settle Crew Trip Allowances
```

---

## 6. Language & Localization Architecture

- **Primary Languages**: Sinhala (**සිංහල**) and English (**English**).
- **Architecture**: Universal key-based JSON translation tables (`en-LK.json`, `si-LK.json`) managed via standard i18n frameworks.
- **Cultural Adaptations**:
  - Sri Lankan phone numbers: `+94 7X XXX XXXX`.
  - Sri Lankan administrative divisions: Provinces, Districts, and Pradeshiya Sabhas / Municipal Councils.
  - Number & Currency Formatting: `LKR 12,500.00` or `රු. 12,500.00`.
  - Date and Time: `Asia/Colombo` timezone (UTC+5:30).

---

## 7. Future AI Telephone Booking Vision

During Sri Lankan monsoon seasons, septic tanks fill rapidly, resulting in high call volumes. An integrated **AI Telephone Voice Agent** is designed into the roadmap:
- Inbound voice calls routed via SIP/telephony webhooks.
- Automatic language detection (Sinhala or English).
- Speech-to-Text conversion tailored to Sri Lankan accents and Sinhala vocabulary.
- Extraction of key parameters: Customer Name, Phone, Address/Town, Tank Capacity, Urgency.
- Direct insertion of a `Draft Booking` into Supabase for Manager one-click verification and dispatch.
