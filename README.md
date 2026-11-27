# Gully Bowser & Wastewater Management System

A modern, cloud-based, commercial multi-tenant SaaS platform engineered specifically for **Gully Bowser & Wastewater Management Companies** in **Sri Lanka**.

---

## 🚛 DW Transport Pilot MVP — Quickstart

The DW Transport Pilot deployment (Ja-Ela Depot) is ready for immediate operation across three connected applications:

```text
1. Admin Web Application    --> http://localhost:3000
2. Driver Mobile Simulator  --> http://localhost:3001
3. Admin Mobile Simulator   --> http://localhost:3002
```

### 1. Launch Admin Web Application
The primary dispatch, customer CRM, invoicing, and fleet telemetry portal:
```bash
# From workspace root
node apps/admin-web/server.js
# Or inside apps/admin-web: npm start
```
Open **[http://localhost:3000](http://localhost:3000)** in any browser.

### 2. Launch Driver Mobile Application (Android / Expo)
The rugged field application for bowser drivers (Kamal Perera, Nimal Silva):
```bash
# Launch Android mobile simulator preview:
node apps/driver-mobile/server.js

# Or start Expo build for physical Android device:
cd apps/driver-mobile && npm run android
```
Open **[http://localhost:3001](http://localhost:3001)** for the mobile viewport simulator.

### 3. Launch Admin Mobile Application (Android / Expo)
The executive mobile application for managers and dispatchers on the go:
```bash
# Launch Android mobile simulator preview:
node apps/admin-mobile/server.js

# Or start Expo build for physical Android device:
cd apps/admin-mobile && npm run android
```
Open **[http://localhost:3002](http://localhost:3002)** for the mobile viewport simulator.

### 4. Run Complete Verification Test Suite
Execute all 8 automated test suites verifying document engines, security, database migrations, operations service lifecycle, Government Plant rules, and connected 3-application HTTP integration:
```bash
node packages/business-logic/test/run-all-tests.js
```

> **Note:** `apps/driver-mobile` (`:3001`) and `apps/admin-mobile` (`:3002`) currently run as Android browser preview apps via `node server.js`; native Expo/APK builds are not yet compiled. See [`documentation/PROJECT_CONTINUATION.md`](documentation/PROJECT_CONTINUATION.md) for GitHub setup and cloning instructions for another laptop.

---

## 🚛 Project Overview

The **Gully Bowser & Wastewater Management System** is a commercial Software-as-a-Service (SaaS) platform designed for multiple independent wastewater logistics, cesspool emptying, septic pumping, and municipal/industrial sludge transport operators. 

Each subscribing company operates as an isolated tenant with its own dedicated company branding, fleet, crew, branches, invoices, and letterheads. (DW Transport serves as the platform's initial pilot tenant).

The system digitizes and synchronizes the complete operational lifecycle:

- Inbound customer requests & dispatching
- Bowser fleet tracking & trip execution
- Driver & helper field operations
- Municipal disposal gate fee and fuel expense tracking
- Invoicing and payment collection in Sri Lankan Rupees (LKR)
- Automated crew allowances & statutory payroll calculations (EPF/ETF)
- Native Word-like document and quotation engine with bilingual Sinhala/English support
- Future AI-assisted telephone booking ingestion (Sinhala & English)

---

## 🧱 Monorepo Architecture

The repository is structured as an **npm workspaces** monorepo:

```text
gully-bowser-management-system/
├── apps/
│   ├── admin-web/          # Web Admin Portal (Port 3000 — CRM, Dispatch, Invoicing, Evidence Review)
│   ├── admin-mobile/       # Manager Mobile App (Port 3002 — React Native / Expo "Gully Bowser Management")
│   └── driver-mobile/      # Driver Mobile App (Port 3001 — React Native / Expo "Gully Bowser Driver")
├── packages/
│   ├── shared-types/       # TypeScript domain models (Customers, Jobs, Invoices, Fleet, Handover)
│   ├── business-logic/     # Quotation math, document engine, lifecycle validator, test runners
│   └── database/           # Supabase client factories, DW Operations Service, Pilot seed data
├── supabase/
│   ├── migrations/         # 23 PostgreSQL DDL migrations & Row-Level Security policies
│   └── seed/               # Reference seed data and pilot tenant setup
├── documentation/          # Architectural blueprints and engineering guides
│   ├── DW_PILOT_MVP_REPOSITORY_AUDIT.md
│   ├── DW_PILOT_MVP_IMPLEMENTATION_REPORT.md
│   ├── DW_PILOT_MVP_TEST_REPORT.md
│   ├── PROJECT_OVERVIEW.md
│   ├── SYSTEM_ARCHITECTURE.md
│   ├── DATABASE_PLAN.md
│   └── DEVELOPMENT_ROADMAP.md
├── .gitignore
├── package.json
└── README.md
```

---

## 🛠️ Technology Stack

| Layer | Technology | Rationale |
|---|---|---|
| **Web Admin** | Next.js 14 / Vanilla Node HTTP Server, HTML5, CSS3 | High performance, responsive desktop/tablet dashboard, print-ready invoices |
| **Admin Mobile** | React Native with Expo (iOS & Android) | Quick executive reviews, real-time dispatch, push notifications |
| **Driver Mobile** | React Native with Expo (Android first) | Rugged field interface, offline queue, GPS location telemetry, photo capture |
| **Backend & Database** | Supabase (PostgreSQL 17+) + DW Operations Service | Unified database, Auth, Storage, Realtime pub/sub, Row-Level Security |
| **Authentication** | Supabase Auth | Role-Based Access Control (Tenant Owner, Admin, Driver, Helper, etc.) |
| **File Storage** | Supabase Storage | Secure buckets for fuel receipts, job completion photos, dump slips |
| **Mapping & Routing** | Google Maps Platform | Distance Matrix API, Geocoding, Places API, Directions API |
| **Currency** | Sri Lankan Rupees (`LKR`, `Rs.`, `රු.`) | Localized financial formatting and tax handling |

---

## 👥 Multi-Tenant Architecture & Roles

The platform enforces strict logical data isolation across all companies using PostgreSQL Row-Level Security (RLS) on all 97 public tables. Each company's staff access only their tenant's data:

1. **Company Owner (`tenant_owner`)**: Full authority over company workspace, financial ledgers, settings, and subscription.
2. **System Administrator (`tenant_admin`)**: General administration of fleet, crew, jobs, customers, and operations.
3. **Branch Manager (`branch_admin`)**: Depot-level dispatching and operations management.
4. **Dispatcher (`dispatcher`)**: Bowser scheduling and real-time trip coordination.
5. **Office Manager (`office_manager`)**: Customer inquiries, quotes, and service agreements.
6. **Financial Accountant (`accountant`)**: Invoices, payments, credit limits, and statutory payroll.
7. **Operations Supervisor (`supervisor`)**: Field sludge suction and disposal manifest oversight.
8. **Bowser Driver (`driver`)**: Mobile app user for trip navigation, execution logging, and receipts.
9. **Bowser Helper (`helper`)**: Crew assistant for suction equipment and task confirmation.

---

## 📖 Key Documentation Index

For in-depth architectural and operational specifications, consult:

- [Project Continuation & Laptop Setup](documentation/PROJECT_CONTINUATION.md)
- [Supabase Connection Setup](documentation/DW_SUPABASE_CONNECTION_SETUP.md)
- [DW Pilot MVP Repository Audit](documentation/DW_PILOT_MVP_REPOSITORY_AUDIT.md)
- [DW Pilot MVP Implementation Report](documentation/DW_PILOT_MVP_IMPLEMENTATION_REPORT.md)
- [DW Pilot MVP Test Report](documentation/DW_PILOT_MVP_TEST_REPORT.md)
- [Project Overview](documentation/PROJECT_OVERVIEW.md)
- [System Architecture](documentation/SYSTEM_ARCHITECTURE.md)
- [Database Plan](documentation/DATABASE_PLAN.md)
- [Development Roadmap](documentation/DEVELOPMENT_ROADMAP.md)
