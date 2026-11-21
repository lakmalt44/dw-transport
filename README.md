# DW Transport Management System (Gully Bowser Services)

A modern, cloud-based Gully Bowser & Wastewater Transport Service Management System engineered specifically for **DW Transport** operations in **Sri Lanka**.

---

## 🚛 Project Overview

DW Transport operates specialized gully bowser vehicles (cesspool emptiers / sludge suction trucks) servicing residential, commercial, industrial, and municipal clients across Sri Lanka. This enterprise system digitizes and synchronizes the complete operational lifecycle:

- Inbound customer requests & dispatching
- Bowser fleet tracking & trip execution
- Driver & helper field operations
- Municipal disposal gate fee and fuel expense tracking
- Invoicing and payment collection in Sri Lankan Rupees (LKR)
- Automated crew allowances & payroll calculations
- Future AI-assisted telephone booking ingestion (Sinhala & English)

---

## 🧱 Monorepo Architecture

The repository is structured as an **npm workspaces** monorepo:

```text
dw-transport/
├── apps/
│   ├── admin-web/          # Web Admin Portal (Next.js 14, React, TypeScript, Tailwind)
│   ├── admin-mobile/       # Manager Mobile App (React Native with Expo)
│   └── driver-mobile/      # Driver & Crew Mobile App (React Native with Expo, Android first)
├── packages/
│   ├── shared-types/       # TypeScript interfaces, enums, DTOs, Zod schemas
│   ├── business-logic/     # Pricing algorithms (LKR), commission logic, distance calculators
│   └── database/           # Shared Supabase client, query definitions, repository abstractions
├── supabase/
│   ├── migrations/         # PostgreSQL DDL migrations & Row-Level Security policies
│   └── seed/               # Initial seed data (Sri Lankan vehicle models, roles, municipal dumps)
├── documentation/          # Architectural blueprints and engineering guides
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
| **Web Admin** | Next.js 14+ (App Router), React, TypeScript, Tailwind CSS | High performance, server-side rendering, responsive desktop/tablet dashboard |
| **Admin Mobile** | React Native with Expo (iOS & Android) | Quick executive reviews, real-time dispatch, push notifications |
| **Driver Mobile** | React Native with Expo (Android first) | Rugged field interface, offline queue, GPS location telemetry, photo capture |
| **Backend & Database** | Supabase (PostgreSQL 15+) | Unified database, Auth, Storage, Realtime pub/sub, Row-Level Security |
| **Authentication** | Supabase Auth | Role-Based Access Control (Admin, Manager, Driver, Helper) |
| **File Storage** | Supabase Storage | Secure buckets for fuel receipts, job completion photos, dump slips |
| **Mapping & Routing** | Google Maps Platform | Distance Matrix API, Geocoding, Places API, Directions API |
| **Localization** | i18next (Sinhala `si-LK` & English `en-LK`) | Full bilingual UI for field staff and admin operators |
| **Currency** | Sri Lankan Rupees (`LKR`, `Rs.`, `රු.`) | Localized financial formatting and tax handling |
| **Future Voice AI** | Telephony Webhooks + Whisper / Sinhala Speech AI + LLM | Automated inbound phone call triage and draft booking creation |

---

## 👥 User Roles & Permissions

1. **Admin (Super Admin)**: Full administrative authority, financial ledger, crew payroll approvals, fleet lifecycle management, audit logs.
2. **Manager**: Booking intake, bowser dispatching, customer quotes, invoice issuance, fuel & expense verification.
3. **Driver**: Daily assigned trips, turn-by-turn navigation, suction & disposal stage logging, cash collection receipts, fuel meter logging.
4. **Helper**: Crew trip attendance, vehicle assignment verification, trip allowance logging.

---

## 📖 Key Documentation Index

For in-depth architectural and operational specifications, consult:

- [Project Overview](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/documentation/PROJECT_OVERVIEW.md)
- [System Architecture](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/documentation/SYSTEM_ARCHITECTURE.md)
- [Database Plan](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/documentation/DATABASE_PLAN.md)
- [Development Roadmap](file:///c:/Users/PC%20Headquarters/Desktop/dw%20transport/documentation/DEVELOPMENT_ROADMAP.md)

---

## 🚦 Current Status

- **Phase 1 (Task 1) - Project Foundation**: Monorepo scaffolding, Git repository initialization, and core architectural documentation complete.
- **Next Step**: Awaiting product owner approval to proceed to Phase 2 (Shared packages initialization & Supabase schema configuration).
