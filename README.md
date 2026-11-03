# Buildrich Scaffolding Rental CRM & Inventory Management System

A production-ready, multi-company scaffolding rental CRM and inventory management system designed for construction scaffolding rental operations in India.

---

## 1. Document Layouts & Reference Matching

The application strictly implements the document formats and business workflows from the provided reference files:

1. **Tax Invoice Layout (`Aaraa Infras_Rental_BS_26-27_0458.pdf`)**:
   - Standard Indian GST Tax Invoice for Scaffolding Rental Services (SAC `995457`).
   - Distinct Consignee (Ship to) and Buyer (Bill to) boxes.
   - Rental period calculations with notes: `Rent From 01/10/2026 to 31/10/2026 (One Month Rent)`.
   - Tax engine:
     - Intra-state (Maharashtra 27 to Maharashtra 27): Output CGST 9% + Output SGST 9%.
     - Inter-state (Maharashtra 27 to Tamil Nadu 33 / other states): Output IGST 18%.
   - Decimal rounding and Amount in Words converter (`INR Three Thousand Eight Hundred Six Only`).
   - HSN/SAC Tax break-up summary table and Authorised Signatory box.

2. **Delivery Challan Layout (`DC/283/2026-27` - Image 2)**:
   - Header with Buildrich Scaffolding letterhead, Marunji (Pune) address, contact, and GSTIN.
   - Customer details, site delivery address, vehicle number, driver name, driver phone number, transporter (`CUSTOMER VEHICLE` / `COMPANY VEHICLE`).
   - Items table with `Sr.No.`, `Description of Goods`, `Qty`, `Unit`, `Remark`.
   - Returnable Material watermark and explicit declaration terms.
   - Receiver signature, customer seal, and storekeeper/authorised signatory boxes.

3. **Inward Challan Layout (`IN/219/2026-27` - Image 3)**:
   - Returns receiving letterhead with W.O. number and vehicle details.
   - Items table with `Qty as DC` vs `Received` quantities.
   - Quality inspection routing: accepted units return to `AVAILABLE` stock, while damaged/shortage units create auditable `DamageAssessment` records.

4. **57-Item Material Master & Stock Ledger (`Stock as on 28-10-2026` - Image 1)**:
   - All 57 scaffolding materials categorized across Frames, Bracings, Platforms, Couplers, Pipes, Spigot Pins, Cuplocks, Jacks, Props, Trolleys, and Accessories.
   - Strict tracking across market companies (`BCEPL`, `BHS`, `Buildrich Scaffolding`), Stock in Hand, and separate Supplier Stock (`RNP`, `JK Scaffolding`, `M R HUSSAIN`, `SOL TECH`).

---

## 2. Mandatory Business Rules Implemented

- **Rule A — Monthly Rental Billing**:
  - Scheduled billing run on the 1st of every month for the **previous calendar month** in Asia/Kolkata timezone.
  - Calculated on actual dispatches, rental rates, and agreed terms.
  - Generates **DRAFT invoices only**.
  - Strict database-level uniqueness constraint on `[companyId, dealId, billingPeriodStart, billingPeriodEnd]` ensures re-running the job never creates duplicate invoices.
- **Rule B — Supplier-Owned Scaffolding**:
  - Supplier stock remains strictly isolated from company stock totals in the database ledger.
  - Direct delivery from supplier to customer sites is tracked without increasing company-owned inventory.
- **Rule C — Transport Policy**:
  - Transport responsibility configurable per deal/dispatch (`COMPANY_ARRANGED` vs `CUSTOMER_ARRANGED`).
  - Transport charges separately billed or included only when explicitly agreed.
- **Rule D — Mandatory Customer Documents**:
  - Configurable document policies by customer type (`INDIVIDUAL`, `PROPRIETORSHIP`, `PARTNERSHIP`, `PRIVATE_LIMITED`).
  - Deal approval and dispatch blocked until all mandatory documents are uploaded and verified.
- **Rule E — Accounts Review & Issue Lifecycle**:
  - Status progression: `DRAFT` &rarr; `PENDING_REVIEW` &rarr; `APPROVED` &rarr; `ISSUED` &rarr; `PARTIALLY_PAID` / `PAID`.
  - Once issued, an invoice is immutable. Adjustments require credit/debit notes.

---

## 3. Four Roles & Credentials

The system seeds demo users for all 4 roles (Password for all: `Buildrich@2026`):

| Role | Email | Responsibilities |
|---|---|---|
| **ADMIN** | `admin@buildrich.in` | User management, company settings, document policies, system overrides, audit review. |
| **RENTAL_LEAD** | `lead@buildrich.in` | Lead capture, customer onboarding, document collection, rental deal creation. |
| **STORE** | `store@buildrich.in` | Stock reservations, supplier direct deliveries, delivery challans, inward returns inspection. |
| **ACCOUNTS** | `accounts@buildrich.in` | Review draft invoices, approve and issue invoices, record payment receipts, final settlements. |

---

## 4. Automated Test Suite Results

The project includes integration tests covering all critical business rules using Vitest and Supertest:

```bash
cd backend
npm test
```

### Verified Test Outcomes:
- `Rule B`: Supplier stock isolated; company stock never artificially inflated.
- `Rule B`: Direct supplier-to-site delivery attributed without adding to company stock.
- `Rule D`: Deal approval blocked when mandatory documents are missing.
- `Rule D`: Deal approval unlocked once mandatory documents are verified.
- `Inventory`: Transactional reservation prevents overselling.
- `Logistics`: Delivery challan posts movements to `RENTED_OUT`.
- `Logistics`: Inward challan routes damaged units to damage assessment.
- `Rule A`: Previous calendar month rental charges calculated as DRAFT invoices.
- `Rule A`: Idempotent re-run protection creates 0 duplicate invoices.
- `Finance`: Indian GST tax engine correctly computes intra-state CGST+SGST and inter-state IGST with number to words conversion.
- `Rule E`: Full invoice lifecycle: `DRAFT` &rarr; `APPROVED` &rarr; `ISSUED`.

---

## 5. Docker & VPS Deployment Guide (Hostinger / Linux VPS)

### 1. Prerequisites
- Docker & Docker Compose installed on VPS.
- Ports 80 / 443 open in firewall.

### 2. Deployment Steps
```bash
# 1. Clone repository
git clone <repo-url> /var/www/buildrich
cd /var/www/buildrich

# 2. Configure environment variables
cp .env.example .env
nano .env

# 3. Start services with Docker Compose
docker compose up -d --build

# 4. Apply database schema and seed initial data
docker compose exec api npx prisma db push
docker compose exec api npm run prisma:seed

# 5. Verify services are running
docker compose ps
```

### 3. Automated Backups
```bash
chmod +x infra/scripts/backup.sh infra/scripts/restore.sh
# Add to crontab for daily backup at 2 AM
crontab -e
0 2 * * * /var/www/buildrich/infra/scripts/backup.sh >> /var/log/buildrich-backup.log 2>&1
```

