# DW Transport Pilot MVP — Repository Audit & Implementation Plan

**Project:** Gully Bowser & Wastewater Management System (Commercial Multi-Tenant SaaS Platform)  
**Pilot Customer:** DW Transport Services (Pvt) Ltd (Ja-Ela, Sri Lanka)  
**Date of Audit:** 2026-11-24  
**Audit Status:** COMPLETE & VERIFIED  

---

## 1. Executive Summary

This repository contains the codebase for the **Gully Bowser & Wastewater Management System**, a commercial multi-tenant cloud platform built for gully bowser and wastewater management service providers. The immediate objective is to convert this repository into an operational **Pilot MVP for DW Transport** within a strict two-day implementation timebox.

The Pilot MVP requires three connected applications running against a unified backend and data model:
1. **Admin Web Application** (`apps/admin-web`) — For dispatchers and management (Customer CRM, Booking, Dispatching, Real-time Job Tracking, Invoicing, Payment Verification).
2. **Driver Mobile Application** (`apps/driver-mobile`) — For bowser drivers and field crew on Android (Job acceptance, Trip status transitions, Photo/odometer evidence capture, On-site payment collection).
3. **Admin Mobile Application** (`apps/admin-mobile`) — For fleet managers on Android (Live job queue, Driver status, Bowser capacity, Payment approval).

---

## 2. Current Repository State

### 2.1 Git Status & Commit Baseline
- **Current Branch:** `master`
- **Head Commit:** `27fc75392a18cc31913bdd4d48a562917b070e6e`
- **Working Tree:** Contains uncommitted verification scripts and test repairs from Migration 023 validation consolidation.
- **Rule Enforcement:** Per guidelines, no direct Git commits or pushes are made; all modifications are executed locally in the repository working tree.

### 2.2 Workspace Directory & Package Topology

| Directory / Package | Package Name | Current State | Reusability / Readiness |
| :--- | :--- | :--- | :--- |
| `packages/shared-types` | `@dw/shared-types` | Complete TypeScript domain models | **100% Ready**. Contains models for Customers, Fleet, Operations, Jobs, Invoices, Payments, Handovers, Fuel Logs. |
| `packages/database` | `@dw/database` | TypeScript Supabase client factories & basic repositories | **Partially Ready**. Contains client factories (`createBrowserClient`, `createMobileClient`, `createAdminClient`) and account security logic. Needs full operational repositories for Jobs, Customers, Fleet, and Payments. |
| `packages/business-logic` | `@dw/business-logic` | Unit-tested business calculation engines | **100% Ready**. Includes quotation calculator, document status machine, employee lifecycle, offboarding engine, and account security managers. |
| `supabase/migrations` | N/A | 23 Migration files (001 to 023) | **Baseline Complete**. Migrations 001–022 define 97 tables with 100% RLS enforcement. Migration 023 structurally audited and validated (20/20 tests accounted for). |
| `supabase/seed` | N/A | Seed data script (`seed.sql`) | **Pilot Seed Ready**. Contains DW Transport founding tenant (`t0000000-0000-0000-0000-000000000001`), vehicles (`WP-DAF-7821`, `WP-LY-4490`), yard holding tanks, and disposal sites (`WDB-RADDOLUGAMA`, `WDB-EKALA`). |
| `apps/admin-web` | `@gully-bowser/admin-web` | Stub (`package.json`, `.gitkeep`) | **Needs Implementation**. No UI screens or Next.js components exist yet. |
| `apps/admin-mobile` | `@gully-bowser/admin-mobile` | Stub (`package.json`, `app.json`, `.gitkeep`) | **Needs Implementation**. No Expo/React Native screens exist yet. |
| `apps/driver-mobile` | `@gully-bowser/driver-mobile` | Stub (`package.json`, `app.json`, `.gitkeep`) | **Needs Implementation**. No Expo/React Native screens exist yet. |

---

## 3. Database Readiness & Schema Analysis

The relational database architecture (Migrations 001–022) is fully specified and audited:

### 3.1 Relational Tables Available for Pilot MVP
- **Tenant & Organization:** `tenants`, `business_profile`, `tenant_roles`, `tenant_memberships`, `branches`, `employees`
- **Customer CRM:** `customers`, `service_zones`, `pricing_rules`
- **Fleet & Infrastructure:** `vehicles`, `disposal_sites`, `stock_tanks`, `waste_movements`
- **Operations & Dispatch:** `bookings`, `jobs`, `job_stages`, `field_audit_logs`
- **Billing & Finance:** `invoices`, `invoice_items`, `payments`, `payment_allocations`, `cash_handovers`
- **Fleet Maintenance:** `fuel_logs`, `fleet_expenses`

### 3.2 Security Constraints
- **RLS Enforced:** 97 out of 97 tables (100%) have Row Level Security and `FORCE ROW LEVEL SECURITY`.
- **Key Isolation:** Service role key (`SUPABASE_SERVICE_ROLE_KEY`) is strictly quarantined to server environments. Client applications use anon key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) or mock data adapters.
- **Migration Restrictions:** Migration 023 is preserved in static state without executing live DDL against Supabase, adhering to gate constraints.

---

## 4. Reusable Code Inventory

1. **`packages/shared-types/src`**:
   - `Customer`, `ServiceZone`, `PricingRule` (`customers.ts`)
   - `Vehicle`, `DisposalSite`, `StockTank`, `WasteMovement` (`fleet.ts`)
   - `Booking`, `Job`, `JobStage`, `ServiceStatus` (`operations.ts`)
   - `Invoice`, `Payment`, `CashHandover`, `FuelLog` (`finance.ts`)
   - `EmployeeProfile`, `EmployeeSalaryProfile` (`employee-lifecycle.ts`)
2. **`packages/database/src`**:
   - `client.ts`: Supabase client constructors with browser and mobile storage adapter support.
   - `repositories.ts`: `TenantRepository`, `EmployeeRepository`.
   - `security.ts`: `verifyLiveCallerAccountStatus`, `executeServerAccountBlock`.
3. **`packages/business-logic/src`**:
   - `quotationCalculator.js`: VAT calculations, per-load and per-liter pricing rules.
   - `documentValidator.js`: State machine for lifecycle status progression.
   - `employeeLifecycleValidator.js`: Role checks and status transitions.

---

## 5. Gap Analysis (What is Missing for Pilot MVP)

1. **Unified Operational Repository & Mock-Sync Client**:
   - A unified data service is required that handles CRUD operations for Customers, Bookings, Jobs, Vehicles, Invoices, and Payments.
   - It must support a dual-mode architecture:
     * **Live Supabase Mode:** Interacts with Supabase tables via anon key.
     * **Local Standalone / Offline Mode:** Uses an in-memory/localStorage seeded data store pre-populated with DW Transport operational data so the apps can run and be demonstrated immediately without requiring a live cloud database.
2. **Admin Web Application (`apps/admin-web`)**:
   - Executive Dashboard (Jobs today, Pending Dispatches, Fleet status, Daily Revenue).
   - Customer CRM (List customers, create customer with Sri Lankan address/phone/category).
   - Job Booking & Dispatch Board (Create booking, assign vehicle WP-DAF-7821 or WP-LY-4490, assign driver Kamal/Nimal, set scheduled time).
   - Live Operations Monitor (View active jobs, stage progression, pre/post-suction photos, odometer readings).
   - Invoicing & Billing (Generate invoice from completed job, view outstanding balances).
   - Payment Verification (Record payments via cash, bank transfer, or cheque; verify cash handovers).
   - Fleet & Bowser Overview (Tank levels, vehicle mileage, fuel log summary).
3. **Driver Mobile Application (`apps/driver-mobile`)**:
   - Driver Login & Selection (Kamal Perera, Nimal Silva).
   - Job Queue (List of assigned jobs for today with customer name, phone, address, and status).
   - Interactive Workflow Action Bar:
     * `scheduled` ➔ `en_route` (Driver starts journey)
     * `en_route` ➔ `on_site` (Driver arrives at customer location)
     * `on_site` ➔ `pumping` (Suction started; pre-suction photo capture & odometer recorded)
     * `pumping` ➔ `dumping` (Disposal site selected: WDB-Raddolugama / WDB-Ekala)
     * `dumping` ➔ `completed` (Post-suction photo, liters pumped, completion note)
   - Payment Collection (Driver records cash collected on-site or confirms bank transfer receipt).
4. **Admin Mobile Application (`apps/admin-mobile`)**:
   - Mobile Operations Dashboard (Active jobs count, bowsers on road, pending cash handovers).
   - Quick Dispatch (Assign incoming urgent customer calls to available bowsers).
   - Driver & Fleet Status Tracker (Live status of Kamal Perera and Nimal Silva).
   - Payment Handover Verification (Approve or flag driver cash handovers).

---

## 6. Two-Day Implementation Plan

### Day 1: Foundation & Admin Web Application
- **Milestone 1.1: Shared Repository & Data Service Layer**
  - Implement `@dw/database/src/operations-repository.ts` providing full CRUD operations for Customers, Bookings, Jobs, Vehicles, Invoices, and Payments.
  - Implement realistic DW Transport pilot seed dataset (Ja-Ela depot, 2 bowsers, 4 customers, 2 disposal sites, 2 drivers).
  - Implement seamless dual-mode client adapter (Supabase live + Standalone mock fallback).
- **Milestone 1.2: Admin Web Application (`apps/admin-web`)**
  - Setup Next.js / React application with modern Tailwind CSS styling.
  - Build navigation layout with branding: "Gully Bowser & Wastewater Management System — DW Transport Pilot".
  - Build Dashboard with operational KPIs (Active Jobs, Revenue LKR, Fleet Status).
  - Build Customer CRM view (Create, Edit, List, Search).
  - Build Job Booking & Dispatch view (Create Job, Select Customer, Assign Bowser & Driver).
  - Build Job Live Tracking & Evidence Review (View photos, stages, odometer, liters).
  - Build Invoicing & Payment Management (Generate invoice, record payment, print invoice).
  - Build Bowser Fleet & Fuel Logging view.

### Day 2: Mobile Applications, End-to-End Integration & Verification
- **Milestone 2.1: Driver Mobile Application (`apps/driver-mobile`)**
  - Setup React Native / Expo application structure.
  - Build Driver Login / Switcher screen.
  - Build Today's Assigned Jobs queue.
  - Build Job Execution Detail view with step-by-step workflow (`Accept` ➔ `Start Trip` ➔ `Arrive` ➔ `Pump` ➔ `Dump` ➔ `Complete`).
  - Build Photo / Evidence capture simulation with camera/upload preview.
  - Build On-site Payment Collection module.
- **Milestone 2.2: Admin Mobile Application (`apps/admin-mobile`)**
  - Setup React Native / Expo application structure.
  - Build Executive Mobile Dashboard.
  - Build Dispatch & Bowser status overview.
  - Build Payment & Cash Handover approval screen.
- **Milestone 2.3: Verification, Test Suites & Documentation**
  - Implement comprehensive integration test script verifying the entire operational flow.
  - Run syntax, build, and test validation across all packages and apps.
  - Produce `DW_PILOT_MVP_IMPLEMENTATION_REPORT.md` and `DW_PILOT_MVP_TEST_REPORT.md`.
  - Update `README.md` with complete startup instructions for Web and Mobile.

---

## 7. Audit Conclusion
The repository possesses a mature database schema (Migrations 001–022, 97 tables) and solid TypeScript domain contracts (`@dw/shared-types`). The immediate priority is building the shared operational repository service and implementing the three user-facing frontends to complete the DW Transport Pilot MVP.
