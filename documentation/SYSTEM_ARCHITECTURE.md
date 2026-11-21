# DW Transport Management System — System Architecture

## 1. Architecture Overview

The **DW Transport Management System** is built on a modern, decoupled, cloud-native architecture using an **npm workspaces** monorepo. It powers three distinct client applications backed by a single, unified **Supabase PostgreSQL** cloud database.

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Applications)"]
        Web["Admin Web Portal\n(Next.js 14 + TypeScript)\nDesktop / Tablet"]
        AdminApp["Admin Mobile App\n(React Native + Expo)\niOS / Android"]
        DriverApp["Driver Mobile App\n(React Native + Expo)\nAndroid First (Rugged)"]
    end

    subgraph MonorepoPackages["Shared Workspace Packages"]
        ST["@dw/shared-types\n(TypeScript Models, Enums, DTOs)"]
        BL["@dw/business-logic\n(Pricing LKR, Distance, Allowances)"]
        DB["@dw/database\n(Supabase Client, Repositories, RLS)"]
    end

    subgraph Backend["Cloud Backend & Infrastructure (Supabase)"]
        Auth["Supabase Auth\n(JWT, RBAC, Phone/Email)"]
        Postgres[("Supabase PostgreSQL 15+\nShared Central Database")]
        Storage["Supabase Storage\n(Job Photos, Fuel Receipts, Dump Slips)"]
        Realtime["Supabase Realtime\n(Live Driver Dispatch & Geo-Tracking)"]
    end

    subgraph External["External Services & APIs"]
        GMaps["Google Maps Platform\n(Geocoding, Distance Matrix, Directions)"]
        SMS["Sri Lankan SMS Gateway\n(Dialog / Mobitel / Notify.lk)"]
        AIVoice["AI Voice Telephony\n(SIP / Twilio + Sinhala/English LLM)"]
    end

    Web --> ST
    Web --> BL
    Web --> DB

    AdminApp --> ST
    AdminApp --> BL
    AdminApp --> DB

    DriverApp --> ST
    DriverApp --> BL
    DriverApp --> DB

    DB --> Auth
    DB --> Postgres
    DB --> Storage
    DB --> Realtime

    Web --> GMaps
    DriverApp --> GMaps
    Backend --> SMS
    AIVoice --> Postgres
```

---

## 2. Monorepo Organization (npm Workspaces)

The codebase is organized into independent, version-controlled packages under a root workspace:

```text
/
├── apps/
│   ├── admin-web/       # Next.js 14 App Router, Server & Client Components, Tailwind CSS
│   ├── admin-mobile/    # React Native with Expo, optimized for management on the go
│   └── driver-mobile/   # React Native with Expo, Android-first, touch-optimized for drivers
├── packages/
│   ├── shared-types/    # Domain interfaces, enums, API request/response types, Zod schemas
│   ├── business-logic/  # Calculation engines (pricing, distances, trip allowances, tax)
│   └── database/        # Supabase client singletons, query hooks, and data access layer
├── supabase/
│   ├── migrations/      # Versioned SQL migration files (.sql)
│   └── seed/            # Seed data for Sri Lankan districts, vehicle types, dump sites
```

### Workspace Dependency Flow
- `apps/*` depend on `@dw/shared-types`, `@dw/business-logic`, and `@dw/database`.
- `packages/database` and `packages/business-logic` depend on `@dw/shared-types`.
- Packages never import code from `apps/*`.

---

## 3. Application Specifications

### 3.1 Web Admin Portal (`apps/admin-web`)
- **Framework**: Next.js 14+ (App Router), React, TypeScript.
- **Styling**: Tailwind CSS with Radix UI / Shadcn UI primitives.
- **Responsiveness**: Responsive grid layout catering to desktop monitors (1920x1080) and operations tablets (iPads / Galaxy Tabs).
- **Core Capabilities**:
  - Live Interactive Fleet Map (monitoring bowsers en route).
  - Drag-and-drop Dispatch Calendar & Scheduler.
  - Customer CRM & credit balance management.
  - Invoicing engine generating bilingual LKR PDF invoices.
  - Financial Ledger: Fuel audit, maintenance costs, disposal gate fee reconciliation.
  - Crew payroll & monthly trip allowance calculations.

### 3.2 Admin Mobile App (`apps/admin-mobile`)
- **Framework**: React Native with Expo (cross-platform iOS & Android).
- **Use Case**: Enables business owners and field managers to inspect live operations, quickly approve urgent bookings, review cash collections, and contact drivers while away from the office desk.

### 3.3 Driver Mobile App (`apps/driver-mobile`)
- **Framework**: React Native with Expo (Android first).
- **Hardware Integrations**:
  - GPS Geolocation (continuous background pinging during active trips).
  - Device Camera (capturing septic tank access points, disposal slips, and fuel station receipts).
  - Offline-first cache (AsyncStorage / WatermelonDB) to safeguard data during cellular dropouts in rural areas.
- **UI Design**: High-contrast, large touch targets, minimal typing, fully translated into **Sinhala** and **English**.

---

## 4. Shared Database & Backend (Supabase)

All client applications connect to a single **Supabase PostgreSQL** instance, ensuring strict consistency across the enterprise.

### 4.1 Authentication & RBAC
- Built on **Supabase Auth** with custom JWT claims storing the user's role:
  - `admin`
  - `manager`
  - `driver`
  - `helper`
- Passwords and sessions managed securely; SMS OTP login planned for drivers.

### 4.2 Row-Level Security (RLS) Strategy
- Security is enforced at the database level via PostgreSQL RLS policies.
- Even if a malicious client bypasses the frontend, the database denies unauthorized reads, updates, or deletes.
- Example rules:
  - `admin` and `manager` can read and write all records.
  - `driver` can only read jobs assigned to them, and can only update the job status, odometer, and stage logs for their active assignments.
  - `helper` has read-only visibility into their assigned trips and allowance summaries.

### 4.3 Supabase Storage Architecture
Dedicated secure storage buckets:
- `job-photos`: Pre-suction and post-suction proof photos.
- `fuel-receipts`: Photos of diesel pump meters and cash/card fuel slips.
- `disposal-slips`: Municipal wastewater plant entry/dumping tickets.
- `vehicle-documents`: Revenue licenses, insurance certificates, and emission test cards.

### 4.4 Supabase Realtime
- Subscriptions on `jobs` and `vehicles` tables allow the Web Admin and Admin Mobile apps to receive instant updates when a driver updates a job stage or logs an arrival.

---

## 5. Third-Party Integrations

### 5.1 Google Maps Platform
- **Distance Matrix API**: Accurately computes road distance between DW Transport vehicle yard, customer location, and nearest municipal dumping station to calculate trip pricing.
- **Geocoding & Places API**: Pinpoints residential addresses, estate names, and landmarks in Sri Lanka.
- **Directions API**: Navigates heavy gully bowsers via suitable road networks.

### 5.2 Sri Lankan SMS Gateway
- Outbound transactional SMS sent via providers such as Notify.lk, Dialog, or Mobitel.
- Automatically sends booking confirmation, bowser departure alert, and digital invoice links to the customer's mobile number.

### 5.3 AI Telephone Voice Booking Pipeline
```mermaid
flowchart LR
    Caller[Customer Call] --> SIP[Telephony / Twilio Gateway]
    SIP --> STT[Speech to Text\nSinhala / English]
    STT --> LLM[AI Agent / LLM\nIntent & Slot Filling]
    LLM --> Draft[Create Draft Booking\nin Supabase DB]
    Draft --> ManagerAlert[Manager Dispatch Alert]
```

---

## 6. Offline Tolerance & Data Integrity

In many parts of Sri Lanka, mobile data signals can fluctuate. The Driver Mobile App incorporates an **Offline Queue Strategy**:
1. When offline, job stage transitions, timestamps, GPS coordinates, and photos are saved locally.
2. An upload manager retries syncing once internet connectivity is restored.
3. Every local mutation is timestamped with the device's monotonic clock to prevent out-of-order stage updates.
