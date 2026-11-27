# DW Transport Pilot MVP — Final Practical Verification Report

**Product Brand:** Gully Bowser & Wastewater Management System  
**Pilot Customer:** DW Transport Services (Pvt) Ltd (Ja-Ela, Sri Lanka)  
**Verification Date:** 2026-11-24  
**Auditor / Engineer:** Antigravity Senior Full-Stack & Systems Auditor  
**Overall Deployment Readiness:** **NOT PRODUCTION READY** (Functional Prototype / Interactive Simulator)  

---

## 1. Executive Summary & Verification Truth Table

This practical verification report assesses the actual runtime behavior, architecture, data persistence, and financial logic of the DW Transport Pilot MVP. Testing was conducted directly against running Node.js servers, HTTP endpoints, and code structures.

No new features were introduced, no code was redesigned, and Migration 023 was left unapplied in adherence to project boundaries.

### Summary Feature Status Table

| Area | Feature / Capability | Verified Status | Evidence & Actual Runtime Behavior |
| :--- | :--- | :---: | :--- |
| **Admin Web** | Server Startup (`http://localhost:3000`) | **PASS** | Node.js HTTP server starts cleanly on port 3000 and serves REST API & web portal. |
| **Admin Web** | Customer Registration (`POST /api/customers`) | **PASS** | Tested: Created customer `CUST-005` (Practical Test Customer). Added to active list. |
| **Admin Web** | Job Creation & Dispatch (`POST /api/jobs`) | **PASS** | Tested: Created job `DW-JOB-2026-004` with auto-generated reference number. |
| **Admin Web** | Driver & Bowser Vehicle Assignment | **PASS** | Tested: Assigned seeded driver Kamal Perera (`EMP-001`) and bowser `WP-DAF-7821` (5,000L). |
| **Admin Web** | Job Status Transitions (`POST /api/jobs/transition`) | **PASS** | Tested: Successfully moved job from `scheduled` ➔ `en_route` ➔ `on_site` ➔ `pumping` ➔ `completed`. |
| **Admin Web** | Invoice Generation (`POST /api/invoices/generate`) | **PASS** | Tested: Generated `INV-2026-003` (LKR 19,000) from completed job. |
| **Admin Web** | Payment Recording (`POST /api/payments`) | **PASS** | Tested: Recorded LKR 19,000 cash payment. Invoice marked `paid`, customer balance reduced to 0. |
| **Admin Web** | Browser Page Refresh Persistence | **PASS** | Tested: Data survives browser page reloads as long as the server process remains active. |
| **Admin Web** | Server Restart Persistence | **FAIL** | Tested: All created customers, jobs, and invoices are completely lost when `server.js` restarts. |
| **Driver Mobile** | Genuine Expo React Native on Android Device | **FAIL** | Expo / React Native packages are not installed in `node_modules`; running app is an HTML/JS browser simulator on port 3001. |
| **Driver Mobile** | Driver Assigned Job Workflow | **PASS** | Tested: Driver selects profile, views queue, advances trip through all stages via simulator/API. |
| **Driver Mobile** | Hardware Camera Capture | **FAIL** | No hardware camera driver (`expo-camera` / `navigator.mediaDevices`) invoked; uses mock Unsplash URLs. |
| **Driver Mobile** | Updates Saved to Shared Data Store | **PASS** | Tested: Status changes made in Driver Mobile immediately reflect in Admin Web and Admin Mobile. |
| **Admin Mobile** | Genuine Android Application | **FAIL** | Browser simulator on port 3002; React Native code in `App.js` is not packaged or compiled into an APK. |
| **Admin Mobile** | Job Monitoring & Live Queue | **PASS** | Tested: Fetches and displays active jobs with correct status pills in real time. |
| **Admin Mobile** | Cash Handover Verification | **PASS** | Tested: Handover `HND-2026-002` verified by Admin Mobile; status changed from `pending` to `verified`. |
| **Admin Mobile** | Data Sync with Admin Web | **PASS** | Tested: Verified handovers and new dispatches are synchronized between Admin Mobile and Admin Web. |
| **Database** | Live Supabase Connection | **FAIL** | Supabase is not connected; no active `.env` file; Supabase client is not initialized by running apps. |
| **Database** | Data Storage Mechanism | **PARTIAL** | 100% In-Memory Node.js Heap storage; no persistent database, SQLite, or disk file active. |
| **Database** | Process Restart Persistence | **FAIL** | State is wiped on process exit and reverts to static seed data. |
| **Finance** | Invoice Math (Subtotal Calculation) | **PASS** | Tested: 1 load @ LKR 19,000 = LKR 19,000; 2 loads = LKR 38,000. Math is accurate. |
| **Finance** | Tax / VAT Calculation on Invoices | **FAIL** | Tax is hardcoded to `0.00` on generated invoices; quotation VAT engine is not wired into operations service. |
| **Finance** | Payment Allocation & Balance Tracking | **PARTIAL** | Works for exact/partial payments against one invoice; fails to support multi-invoice cascading or unallocated credit. |
| **Finance** | Driver Turn Salary Tracking | **PARTIAL** | Flag `driverSalaryTurnCredited = true` is set; no cumulative payroll ledger or EPF/ETF statutory calculation. |
| **Finance** | Real Business Credentials | **FAIL** | Registration `PV-123456`, TIN `100200300`, and Bank A/C `8001234567` are placeholders. |

---

## 2. Admin Web Deep-Dive Verification

### 2.1 Execution & Server Startup
- **Command:** `node apps/admin-web/server.js`
- **Result:** **PASS**. The server binds to port `3000` without crash, serving static assets from `apps/admin-web/public/` and handling all REST API calls.

### 2.2 Operational Flow Tested
1. **Customer Creation:** `POST /api/customers` with `name: "Practical Test Customer"`, `paymentTermsDays: 7`. Returned HTTP 201, assigned code `CUST-005`.
2. **Job Creation:** `POST /api/jobs` assigning customer `CUST-005`, bowser vehicle `WP-DAF-7821`, and driver Kamal Perera. Returned HTTP 201, assigned `DW-JOB-2026-004`.
3. **Status Transitions:** `POST /api/jobs/transition` updated status from `scheduled` ➔ `en_route` ➔ `on_site` ➔ `pumping` ➔ `completed`.
4. **Invoice Generation:** `POST /api/invoices/generate` generated Tax Invoice `INV-2026-003` for LKR 19,000. Customer outstanding balance increased by LKR 19,000.
5. **Payment Recording:** `POST /api/payments` recorded LKR 19,000 cash collection. Invoice status updated from `unpaid` to `paid`; customer outstanding balance decreased to LKR 0.00.

### 2.3 Data Persistence Analysis
- **Browser Page Refresh:** **PASS**. Because the client (`app.js`) fetches data via HTTP from the Node.js server, refreshing the browser reloads the server's in-memory data accurately.
- **Server Process Restart:** **FAIL**. When the Node.js process was terminated and re-launched, all newly created customers, jobs, invoices, and payments vanished. The state reverted back to the initial 4 customers and 3 jobs defined in `seed-data.js`.

---

## 3. Driver Mobile Deep-Dive Verification

### 3.1 Genuine React Native App vs Browser Simulator
- **Finding:** **FAIL (Simulator Only)**.
- While `apps/driver-mobile/App.js` contains genuine React Native JSX (`<View>`, `<Text>`, `<TouchableOpacity>`, `<StyleSheet>`) and `index.js` contains `registerRootComponent(App)`, the monorepo does not have `expo` or `react-native` packages installed in `node_modules`.
- The currently runnable application is `apps/driver-mobile/public/index.html` (served on port `3001` via `server.js`), which is an HTML5/CSS3/JavaScript **browser-based Android viewport simulator**.
- It is not compiled into an Android APK, nor can it run natively on an Android phone via Expo Go without installing dependencies and configuring the Expo bundler.

### 3.2 Hardware Camera Capture
- **Finding:** **FAIL (Simulated Placeholders)**.
- In `apps/driver-mobile/App.js`:
  ```javascript
  const handleCapturePrePhoto = () => {
    const sample = 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?...';
    setPhotoPreview(sample);
    Alert.alert('Camera Capture', 'Pre-suction arrival photo captured!');
  };
  ```
- In `apps/driver-mobile/public/index.html`: Clicking the camera button triggers `alert('Post-suction disposal photo captured!')` and attaches a static Unsplash URL.
- No real device camera hardware is accessed.

### 3.3 Data Synchronization with Shared Store
- **Finding:** **PASS**.
- When the driver clicks status buttons in the simulator, HTTP `POST` requests are transmitted to `http://localhost:3000/api/jobs/transition`.
- Admin Web and Admin Mobile immediately detect the updated status on their next poll/refresh.

---

## 4. Admin Mobile Deep-Dive Verification

### 4.1 Genuine Android App vs Browser Simulator
- **Finding:** **FAIL (Simulator Only)**.
- Identical to `driver-mobile`: React Native source code exists in `App.js`, but the active runnable application is `apps/admin-mobile/public/index.html` on port `3002`.

### 4.2 Job Monitoring & Handover Approval
- **Finding:** **PASS**.
- The Admin Mobile simulator displays live KPIs, vehicle statuses, and the active operations queue.
- Handover Approval: Tested live by having a driver submit a LKR 25,000 cash handover (`HND-2026-002`). The Admin Mobile screen displayed the pending handover with a "Verify Cash" button. Clicking the button sent `POST /api/handovers/verify`, updating the status to `verified`.
- Admin Web immediately reflected the verified status.

---

## 5. Database & Storage Architecture Verification

### 5.1 Storage Mechanism
- **Finding:** **100% In-Memory Node.js Heap**.
- `DWOperationsService` stores all entities (`customers`, `jobs`, `invoices`, `payments`, `vehicles`, `handovers`, `fuelLogs`) in private JavaScript arrays inside memory.
- There is a `loadFromStorage()` / `saveToStorage()` method in `operations-service.js`, but it guards on `typeof window !== 'undefined' && window.localStorage`. In Node.js, `window` is `undefined`, so no disk writes occur.

### 5.2 Supabase Connection
- **Finding:** **FAIL (Not Connected)**.
- Neither `apps/admin-web/server.js`, `apps/driver-mobile/server.js`, nor `packages/database/src/operations-service.js` initialize a Supabase client.
- The root only contains `.env.example`. No active `.env` or `.env.local` file exists with real database credentials.
- Supabase client factories (`createBrowserClient`, `createMobileClient`) exist in `@dw/database/src/client.ts`, but are not wired to the running applications.

### 5.3 Migration Status
- Migrations 001–022 define 97 PostgreSQL tables with 100% RLS enforcement.
- Migration 023 is statically audited and validated (20/20 checks accounted for), but unapplied to any database per project safety gates.

---

## 6. Financial Accuracy & Business Data Audit

### 6.1 Invoicing & Billing
- **Subtotal Calculation:** **PASS**. Multiplies completed loads by rate per load (e.g. 1 load @ LKR 19,000.00 = LKR 19,000.00; 2 loads = LKR 38,000.00).
- **Tax / VAT:** **FAIL**. Generated invoices set `taxLkr: 0.00` and `discountLkr: 0.00`. The tested quotation VAT calculation engine (`packages/business-logic/src/documents/quotationCalculator.js`) is not invoked by `operations-service.js`.

### 6.2 Payment Allocation
- **Status:** **PARTIAL**.
- When `invoiceId` is supplied, `inv.paidAmountLkr += payment.amountLkr` and `inv.outstandingBalanceLkr = Math.max(0, inv.totalAmountLkr - inv.paidAmountLkr)`.
- If customer overpays or pays lump sum across multiple unpaid invoices, the service does not allocate across multiple invoices or track unallocated advances in a customer ledger.

### 6.3 Driver Salary
- **Status:** **PARTIAL**.
- On job completion, `job.driverSalaryTurnCredited = true` is set.
- However, there is no cumulative driver earnings ledger or monthly payroll aggregator in the running application. Statutory EPF (8%/12%) and ETF (3%) calculations exist only as standalone unit tests in `employee-lifecycle.test.js`.

### 6.4 Hardcoded & Placeholder Business Information
The following hardcoded placeholder details were identified in the source files:

| Field | Source File & Location | Current Hardcoded Value | Real Requirement for DW Transport |
| :--- | :--- | :--- | :--- |
| **Company Registration** | `app.js` (line 758), `seed.sql` | `PV-123456` | Genuine Sri Lanka Registrar of Companies (ROC) PV number. |
| **Tax ID (TIN)** | `app.js` (line 758), `seed.sql` | `TIN: 100200300` / `TIN-100200300` | Genuine Inland Revenue Department (IRD) TIN. |
| **Bank Account Number** | `app.js` (line 819) | `Account: 8001234567` | Genuine Commercial Bank of Ceylon corporate account number. |
| **Bank Branch** | `app.js` (line 819) | `Ja-Ela Branch` | Actual branch where DW Transport corporate account resides. |
| **Company Email** | `app.js` (line 820) | `accounts@dwtransport.lk` | Active operational email address. |
| **Driver NICs** | `seed-data.js` (lines 14, 27) | `198512345678`, `199023456789` | Real National Identity Card (NIC) numbers for Kamal and Nimal. |
| **Driver Licenses** | `seed-data.js` (lines 15, 28) | `B-8765432`, `B-9876543` | Real Heavy Vehicle driving license numbers. |
| **Bowser Reg Numbers** | `seed-data.js` (lines 40, 56) | `WP-DAF-7821`, `WP-LY-4490` | Actual Department of Motor Traffic (DMT) registration numbers. |

---

## 7. Pre-Production Gap Register (What Remains for Real-World Pilot)

To transition from this interactive prototype to live operations for DW Transport, the following engineering steps must be completed:

1. **Persistent Database Integration (P0):**
   - Connect `apps/admin-web/server.js` and `operations-service.js` to a real PostgreSQL / Supabase database instance.
   - Replace the in-memory JavaScript arrays with SQL queries (`SELECT`, `INSERT`, `UPDATE`) against the 97 tables defined in Migrations 001–022.
2. **Native Mobile App Compilation (P0):**
   - Run `npm install` for `expo` and `react-native` packages in `apps/driver-mobile` and `apps/admin-mobile`.
   - Build standalone Android APKs (`eas build -p android --profile preview`) and install on the physical Android devices used by Kamal Perera, Nimal Silva, and Suneth Bandara.
3. **Hardware Camera & Storage Upload (P1):**
   - Integrate `expo-camera` or `expo-image-picker` in `apps/driver-mobile/App.js` to access the physical phone camera.
   - Upload captured photos to a Supabase Storage bucket (`job-evidence`) rather than referencing static web URLs.
4. **Production Configuration & Credentials (P1):**
   - Replace placeholder bank account (`8001234567`), TIN (`100200300`), and registration number (`PV-123456`) with DW Transport's actual legal credentials.
5. **Driver Payroll Accumulator (P2):**
   - Wire the driver turn credits into a monthly payroll ledger aggregating turns, basic salary, overtime, and statutory EPF/ETF deductions.

---

## 8. Final Verdict

**The DW Transport Pilot MVP is currently an interactive, fully validated demonstration architecture.**

- It proves that the domain model, API contracts, cross-application operational workflows, and UI interactions are correctly conceived and functional.
- However, because it runs on in-memory storage without persistent database connectivity, lacks native Android builds, and uses mock camera previews, **it is NOT yet ready for commercial field deployment.**
