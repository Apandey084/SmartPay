# SmartPay Demo Credentials & 2-Minute Walkthrough Guide

SmartPay is pre-seeded with a deterministic, production-grade dataset designed for quick live testing of the Multi-Roommate Occupancy Engine, UPI Direct Settlement, UTR Verification, ML Risk Scoring, and Owner-Code Onboarding.

---

## 🔑 Demo Access Credentials

| Role | Name | Email | Password | Pre-Seeded Context / State |
| :--- | :--- | :--- | :--- | :--- |
| **Property Owner** | Atul Pandey | `owner@smartpay.demo` | `Owner@1234` | **Owner Code: `SP-ATUL-2026`**<br>UPI ID: `atul.estates@okhdfcbank` (Atul Estates)<br>Manages Room-101 (2 Beds) & Room-102 (3 Beds) |
| **Tenant (Pending Pay)** | Amitabh Das | `amit@smartpay.demo` | `Tenant@1234` | Room-102 | **HIGH_RISK** | **₹9,000 PENDING**<br>Ready for UPI QR payment or Owner Record Cash demo |
| **Tenant (Pending Approval)** | Priya Verma | `priya@smartpay.demo` | `Tenant@1234` | Room-101 | **MEDIUM_RISK** | **VERIFICATION_PENDING**<br>Submitted UTR: `849201746392` awaiting 1-click verification |
| **Tenant (Settled / Receipt)** | Rohan Sharma | `rohan@smartpay.demo` | `Tenant@1234` | Room-101 | **LOW_RISK** | **PAID ₹8,500**<br>Digital receipt ready for instant download |
| **Tenant (Approval Queue)** | Neha Gupta | `neha@smartpay.demo` | `Tenant@1234` | Room-102 | **PENDING_APPROVAL**<br>Self-signed up via `SP-ATUL-2026`; ready for Owner approval |

---

## 🏢 Live Room & Bed Occupancy State

| Room | Capacity | Occupancy Status | Active Roommates / Tenants | Bed Breakdown |
| :--- | :---: | :---: | :--- | :--- |
| **Room-101** | **2 Beds** | <span style="color:#2E5A4E;font-weight:bold;">FULL (2/2 Beds Filled)</span> | Rohan Sharma (`PAID`)<br>Priya Verma (`VERIFICATION_PENDING`) | **0 Beds Available** |
| **Room-102** | **3 Beds** | <span style="color:#C06B1A;font-weight:bold;">PARTIAL (1/3 Beds Filled)</span> | Amitabh Das (`ACTIVE`, ₹9,000 PENDING)<br>Neha Gupta (`PENDING_APPROVAL`) | **2 Beds Available** *(Increases to 2/3 filled upon Owner approving Neha)* |

---

## ⚡ 2-Minute Guided Demo Walkthrough

### Scenario 1: Owner 1-Click UPI UTR Verification (30 Seconds)
1. Navigate to [`http://localhost:3000/login`](http://localhost:3000/login).
2. Log in as **Owner**: `owner@smartpay.demo` / `Owner@1234`.
3. In the top banner of the **Owner Dashboard**, notice the **Pending UTR Approvals** card showing **Priya Verma** (Room-101, ₹8,500, UTR: `849201746392`).
4. Click **"Verify & Approve"**:
   - The UTR is verified atomically.
   - Priya's cycle transitions immediately from `VERIFICATION_PENDING` to `PAID`.
   - The receipt is logged and an automated confirmation notification is dispatched.

---

### Scenario 2: Tenant UPI Payment & UTR Claim (30 Seconds)
1. Open an incognito window or log out and visit [`http://localhost:3000/login`](http://localhost:3000/login).
2. Log in as **Tenant**: `amit@smartpay.demo` / `Tenant@1234`.
3. On the **Tenant Dashboard**, view the active cycle:
   - Due: **₹9,000** (High Risk).
   - Click **"Pay via UPI QR"**.
   - Scan the dynamic QR code (or copy the generated UPI intent link).
   - Enter a simulated 12-digit UTR (e.g., `910284719283`) and click **"Submit Claim"**.
4. The status updates to `VERIFICATION_PENDING` awaiting landlord verification.

---

### Scenario 3: Owner Cash Collection Ledger (20 Seconds)
1. Switch back to the **Owner Portal** at [`http://localhost:3000/owner/dashboard`](http://localhost:3000/owner/dashboard) (or `/owner/rent-cycles`).
2. If a tenant hands over cash in person, locate their row in the ledger and click **"Record Cash"**.
3. Enter the cash amount (full or partial) and optional notes.
4. SmartPay creates an audit log transaction (`paymentMethod: CASH`) and settles the balance.

---

### Scenario 4: Room Occupancy & Tenant Self-Signup Approval (40 Seconds)
1. As an Owner, visit [`http://localhost:3000/owner/rooms`](http://localhost:3000/owner/rooms):
   - Notice **Room-101** is marked `FULL` (2/2 beds).
   - Notice **Room-102** is marked `PARTIAL` (1/3 beds, 2 beds vacant).
2. Go to [`http://localhost:3000/owner/tenants`](http://localhost:3000/owner/tenants) and click the **"Pending Approvals (1)"** tab.
3. Review **Neha Gupta**:
   - Registered using invite code `SP-ATUL-2026` for Room-102.
4. Click **"Approve Tenant"**:
   - Neha transitions to `ACTIVE`.
   - Re-check `/owner/rooms`: Room-102 live occupancy immediately updates to `2/3 Beds Filled (1 Vacant)`!

---

### Scenario 5: High-Scale Bulk Excel Import
1. Go to [`http://localhost:3000/owner/tenants`](http://localhost:3000/owner/tenants).
2. Click **"Bulk Excel Import"**.
3. Upload an Excel (`.xlsx` or `.csv`) containing hundreds or thousands of tenant rows.
4. The engine executes chunked batch deduplication and upserts records in milliseconds with zero UI freeze.
