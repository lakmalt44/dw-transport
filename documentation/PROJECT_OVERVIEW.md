# DW Transport Management System — Commercial Multi-Tenant SaaS Platform Project Overview

## 1. Executive Summary

The **DW Transport Management System** is a commercial, cloud-based, multi-company **Software-as-a-Service (SaaS)** platform engineered specifically for the **Gully Bowser & Environmental Waste Logistics Industry in Sri Lanka**.

While initially commissioned to digitize and automate the fleet and accounting operations of **DW Transport**—a premier gully bowser operator in the Western Province—the platform has been architected from the ground up as a scalable, multi-tenant commercial SaaS solution. It enables independent gully bowser service companies across Sri Lanka (e.g., *ABC Gully Bowser Service*, *XYZ Environmental Services*, and future regional operators) to register, subscribe across flexible monthly or annual tiers, and operate their own isolated business management systems.

- **DW Transport as Pilot Tenant**: **DW Transport** serves as the founding reference customer (Tenant 1) of the platform.
- **Strict Multi-Tenant Isolation**: Every subscribing company operates within a logically isolated environment governed by PostgreSQL Row-Level Security (RLS). One tenant can **never** view, search, modify, export, or access another company's customers, jobs, financial records, pricing tariffs, or fleet telemetry.
- **Unified Central Infrastructure**: All tenants are powered by a centrally maintained npm workspaces monorepo and a unified **Supabase PostgreSQL** cloud backend.

---

## 2. Business Context & Operational Domain in Sri Lanka

### 2.1 The Gully Bowser Industry in Sri Lanka
Gully bowsers (vacuum tankers) are specialized heavy commercial vehicles equipped with high-capacity suction pumps and sludge tanks (ranging from 3,000 to 10,000 liters). Their operations in Sri Lanka encompass:
- **Residential Clients**: Private house cesspools, septic tanks, and soakage pits.
- **Commercial & Hospitality**: Hotels, restaurants, retail malls, and office complexes requiring periodic wastewater extraction.
- **Industrial Facilities**: Factories, garment manufacturing plants (BOI export processing zones e.g., Katunayake, Biyagama, Seethawaka), and construction sites.
- **Municipal Dumps & Wastewater Treatment Plants**: Authorized municipal treatment facilities (e.g., Water Board Raddolugama & Ekala, Madampitiya Pumping Station) where discharge permits and dumping fees apply.
- **Private Agricultural Lands & Gardens**: Approved disposal sites (e.g., Udugampola Garden, Ja-Ela Garden) requiring specific transport allowance structures.
- **Company Yard Stock Tanks**: Intermediate holding tanks used for temporary sludge decanting, load splitting, and overnight buffer storage.

### 2.2 Operational Realities & Field Logistics
- **Road & Terrain Diversity**: Congested urban lanes requiring compact bowsers vs. open arterial highways for heavy 10,000L trucks.
- **Bilingual Field Operations**: Drivers and helpers operate primarily in **Sinhala (සිංහල)**, while administrative management and corporate invoicing utilize **English**.
- **Cash & Field Collections**: High volume of on-site cash collections upon suction completion, mandating strict reconciliation between drivers and depot managers.
- **Driver Financial Blindness**: To prevent conflicts of interest and maintain business confidentiality, drivers are kept **100% financially blind**—they cannot view customer debt history, previous invoices, or company turnover. Drivers perform blind cash collection entries only.
- **Fuel Tracking & Pilferage Control**: High diesel costs in Sri Lanka mandate verification of odometer readings, pump meter photos, and vehicle fuel efficiency.
- **Independent Turn-Based Salary Activities**: Driver remuneration separates customer suction turns (Activity A, e.g. LKR 1,000) from stock tank unloading turns (Activity B, e.g. LKR 500).

---

## 3. Core Problems Solved by the SaaS Platform

| Operational Challenge | Traditional Manual Practice | SaaS Platform Solution |
|---|---|---|
| **Multi-Company Operations** | Isolated desktop spreadsheets or paper logbooks per operator. | Commercial multi-tenant cloud platform with self-service registration and independent company workspaces. |
| **Data Security & Privacy** | Fear of data leakage between competing operators. | Supabase PostgreSQL Row-Level Security (RLS) enforcing complete cross-tenant data isolation. |
| **Booking & Smart Dispatch** | Phone calls written in paper diaries; frequent double-booking. | Centralized dispatch board with GPS-based vehicle allocation, access lane constraints, and hose extension tracking. |
| **Sludge & Stock Management** | Sludge decanted into yard tanks without volume auditing. | Multi-tank inventory ledger with non-hardcoded capacities, dip-tape reconciliations, and physical sludge flow tracking. |
| **Driver Cash Collections** | Disputed cash handovers and confusion over historical debt. | Blind driver cash intake; driver enters amount collected today without seeing customer balances; Admin allocates to invoices. |
| **Custom Financial Reporting** | Rigid monthly reports mixing unwanted dates or double-counting debt. | Manual transaction picker allowing selection across non-contiguous dates, full itemized PDF export, and zero "Selected" terminology. |
| **Statutory Tax Compliance** | Complex end-of-year scramble to segregate drawings and loan interest. | Sri Lankan Inland Revenue Act No. 24 of 2017 compliant engine with asset-specific capital allowances and certified accountant reviews. |
| **Subscription Governance** | Manual tracking of software access and subscription renewals. | Automated 10-stage subscription lifecycle with approved **Grace Period + Read-Only Access** policy. |

---

## 4. Multi-Tenant SaaS Commercial & Subscription Model

### 4.1 Two Strictly Separated Financial Universes
The platform enforces absolute separation between SaaS platform billing and each tenant's business accounting:
1. **SaaS Platform Finances**: Platform subscription invoices and payments (e.g. LKR 5,000, LKR 8,500, LKR 10,500) are managed exclusively by the Super Admin. They represent SaaS platform MRR and **never enter any tenant's business revenue or P&L**.
2. **Tenant Business Finances**: Customer job charges, callout fees, fuel costs, and staff salaries belong exclusively to the subscribing company. They **never appear in SaaS platform income or another company's records**.

### 4.2 Subscription Tier Catalog
All pricing, vehicle limits, user quotas, and storage allocations are non-hardcoded and dynamically configurable by Super Admin:

```mermaid
graph LR
    subgraph S["Silver Tier (LKR 5,000 / mo)"]
        S1["Small Operators\nUp to 2 Vehicles\nUp to 5 Users\nBasic Dispatch & Invoicing"]
    end
    subgraph G["Gold Tier (LKR 8,500 / mo)"]
        G1["Growing Fleets\nUp to 5 Vehicles\nUp to 15 Users\nStock Tanks & Turn Payroll"]
    end
    subgraph P["Premium Tier (LKR 10,500 / mo)"]
        P1["Enterprise Fleets\nUp to 20 Vehicles\nUp to 50 Users\nCustom Reports & Tax Portal"]
    end
    S --> G --> P
```

### 4.3 Approved Subscription Expiry Policy
- **Grace Period (Default: 7 Days)**: Subscriptions past due enter an active grace period with renewal notifications.
- **Read-Only Mode**: When the grace period ends without verified payment, the company workspace automatically locks into **`READ_ONLY` mode**. Users can view, search, and export historical data, but all insertions and updates are disabled.
- **Data Retention Guarantee**: Subscribing company records are **never deleted upon expiry** and are preserved for at least **365 days**.

---

## 5. User Personas & Organizational Roles

```mermaid
flowchart TD
    SA["Super Admin\n(SaaS Platform Owner)"]
    
    subgraph TenantWorkspace["Subscribing Company Workspace (e.g. DW Transport)"]
        TA["Tenant Admin\n(Managing Director / Proprietor)"]
        TM["Operations Manager\n(Dispatch & Field Supervisor)"]
        AC["Certified Accountant\n(Tax & Financial Auditor)"]
        DR["Bowser Driver\n(Fleet Operator)"]
        HL["Bowser Helper\n(Crew Member)"]
        
        TA --> TM
        TA --> AC
        TM --> DR
        TM --> HL
        DR <--> HL
    end
    
    SA -.->|"Global Platform Governance\n(No casual access to private data)"| TenantWorkspace
```

1. **Super Admin (Platform Owner)**: Governs tenant registrations, subscription plans, platform billing invoices, system announcements, and platform audit trails. Emergency access to tenant data requires an audited, time-limited **Support Access Grant** (max 2 hours).
2. **Tenant Admin (Company Owner / Proprietor)**: Full administrative authority over company fleet, customers, jobs, financial allocations, pricing rules, stock tanks, staff salaries, and tax computations.
3. **Certified Accountant**: Reviews 100% unaltered operational ledgers, verifies allowable deductions and capital allowances, and provides certified sign-offs for Inland Revenue tax filings.
4. **Operations Manager**: Manages day-to-day customer bookings, dispatches vehicles, verifies fuel logs, and approves on-road expenses.
5. **Bowser Driver**: Uses the Driver Mobile App to execute trips, navigate via Google Maps, capture fuel receipts with 4 photos, and log blind cash collections. Strictly blocked from financial turnover and customer debt records.
6. **Bowser Helper**: Crew member assisting with suction hose extensions; eligible for trip allowances linked to completed loads.

---

## 6. Comprehensive Reporting & Custom Financial Generator

The platform incorporates two distinct reporting engines:
1. **Operational & Management Suite**: Real-time business P&L, customer debt ledgers, bowser fuel efficiency audits, and stock tank balance sheets.
2. **Custom Final Financial Report Generator**:
   - Allows administrators to manually pick individual transactions across non-contiguous dates (e.g. 2 jobs from Day 1, 4 from Day 2, all 10 from Day 3).
   - Independent selection of Income, Expenses, and Salaries.
   - **Strict Terminology**: The word "Selected" is strictly prohibited in final PDF and Excel outputs (uses clean terms: *Total Income*, *Total Expenses*, *Total Salaries*, *Net Profit / Net Balance*).
   - **12 Anti-Double-Counting Rules**: Prevents counting invoices and payments twice, separates accounting profit from cash balance, and excludes stock transfers.
   - **Immutable Snapshots**: Generates frozen JSON snapshots stored in `custom_financial_reports` ensuring reports remain 100% unchanged during future tax audits.

---

## 7. Technology Stack & Multi-Platform Infrastructure

- **Web Applications**: Next.js 14+ (App Router), React, TypeScript, Tailwind CSS.
  - `apps/platform-admin`: Dedicated Super Admin control portal.
  - `apps/admin-web`: Full-featured Tenant Admin and Accountant portal.
- **Mobile Applications**: React Native with Expo (TypeScript).
  - `apps/admin-mobile`: Executive mobile dashboard with tank capacity editing and WhatsApp report sharing.
  - `apps/driver-mobile`: High-contrast, touch-optimized Android app with offline queuing.
- **Shared Packages (Monorepo)**: `@dw/shared-types`, `@dw/business-logic`, `@dw/database`.
- **Backend & Database**: **Supabase PostgreSQL 15+** with Row-Level Security, Supabase Auth, Storage, and Realtime.
- **Hosting & CI/CD**: Netlify for web applications, Expo Application Services (EAS) for Android/iOS builds, GitHub repository.
