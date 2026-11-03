# Buildrich Scaffolding Rental System — User Manual & SOP Guide

## 1. Introduction & Overview

The **Buildrich Scaffolding Rental CRM & Inventory Management System** is an enterprise-grade solution designed specifically for construction scaffolding rental operations across India. It supports multi-company operations (e.g., **Buildrich Scaffolding**, **BCEPL**, and **BHS**) with strict separation of stock, legal entity profiles, customer registries, delivery challans, and monthly billing.

This user manual guides each operational team member through their daily responsibilities as mapped to the company's 19-Step Standard Operating Procedure (`Rental Process.xlsx`).

---

## 2. User Roles & Login Access

All users log into the web application via their authorized company email address and password.

### Pre-configured Demo Accounts
> **Default Password**: `Buildrich@2026`

| Role | Email ID | Key Operational Responsibilities |
| :--- | :--- | :--- |
| **ADMIN** | `admin@buildrich.in` | User administration, multi-company settings, document requirements, 57-material catalog, audit log supervision, and executive overrides. |
| **RENTAL_LEAD** | `lead@buildrich.in` | Lead intake, client calls, site requirement qualification, customer KYC registration, document uploads, and quotation drafting. |
| **STORE_INCHARGE** | `store@buildrich.in` | Physical stock verification, stock reservation, loading & dispatch, Delivery Challan (`DC`) creation, returns & Inward Challans (`IN`), and damage assessment. |
| **ACCOUNTS** | `accounts@buildrich.in` | Document KYC verification, advance payment receipts, 1st-of-month draft billing run, invoice review & issue, courier dispatch tracking, and final settlements. |

---

## 3. Step-by-Step SOP Workflow (The 19 Steps)

### Phase 1: Lead Intake & Customer Onboarding

#### Step 1: Customer Engagement
1. Navigate to **Leads** in the side navigation menu.
2. Click **+ New Lead**.
3. Fill in:
   - **Customer / Lead Name**: Company or Proprietor name.
   - **Contact Person & Phone**: Primary on-site coordinator.
   - **Source**: Select from `PHONE_CALL`, `WALK_IN`, `WEBSITE`, `REFERRAL`, or `SOCIAL_MEDIA`.
   - **Requirement Notes**: Approximate quantities, required scaffolding types, and expected tenure.
4. Click **Save Lead**.

#### Step 2: Requirement Understanding & Commercial Terms
1. During customer calls or visits, clarify:
   - Scaffolding usage (external plaster, slab support, painting, aluminum tower).
   - Expected rental tenure.
   - 1-Month Advance Payment requirement.
   - Transportation policy (Customer-arranged vs. Company-arranged).
2. Move lead stage from `NEW` &rarr; `CONTACTED` &rarr; `QUALIFIED`.

#### Step 3: Internal Stock Validation
1. Before committing to a quotation or signing an agreement, verify material availability internally.
2. Navigate to **Inventory**.
3. Check the **Available to Rent** column for all requested items.
4. *Important*: If physical stock is insufficient, coordinate with authorized suppliers (**RNP**, **JK Scaffolding**, **M R Hussain**, or **Sol Tech**) via the **Suppliers** module.

#### Step 4 & 5: Customer Document Collection & Verification
1. Navigate to **Customers** &rarr; Select customer &rarr; Click **Documents**.
2. Upload the required KYC documents based on customer category:
   - **Work Order**: On client official letterhead with authorized stamp & seal.
   - **GST Registration Certificate**: Formal 15-character GSTIN proof.
   - **Security Cheque**: Signed cheque copy.
   - **Office & Site Address Proof**: Electricity bill, lease deed, or tax receipt.
   - **Authorized Signatory ID & Photo**.
3. **Accounts Review**: An Accounts user reviews each document and clicks **Verify** or **Reject** (with mandatory reason).
4. *System Enforcement*: No deal can be approved or dispatched if mandatory documents remain unverified!

---

### Phase 2: Rental Deal & Dispatch Operations

#### Step 6: Advance Payment Confirmation
1. Collect the agreed 1-month advance rental deposit and transport charges.
2. Navigate to **Payments** &rarr; Click **+ Record Payment**.
3. Select the customer, enter amount, choose payment mode (`NEFT`, `RTGS`, `IMPS`, `CHEQUE`), enter transaction UTR / Cheque number, and select the Buildrich receiving bank account.

#### Step 7: Order Processing & Store Coordination
1. Navigate to **Rental Deals** &rarr; Click **+ Create Deal**.
2. Select customer, project site address, tenure start/end dates, and agreed daily/monthly rates per material.
3. Configure **Transport Responsibility**:
   - `COMPANY_ARRANGED_CUSTOMER_BEARS` (Buildrich books vehicle, charges added to invoice)
   - `CUSTOMER_ARRANGED` (Customer sends vehicle, no transport fee charged)
   - `COMPANY_ARRANGED_INCLUDED` (Transport fee absorbed in rental rate)
4. Submit deal for approval. Once documents and advance payment are verified, click **Approve Deal**.

#### Step 8 & 9: Material Dispatch & Delivery Challan Generation
1. Navigate to **Delivery Challans** &rarr; Click **+ Create Delivery Challan**.
2. Select the approved deal and items to dispatch.
3. Enter dispatch details:
   - **Vehicle Number**: e.g., `MH14JL5581`
   - **Driver Name & Mobile**: e.g., `Somnath Kumbar (9579580089)`
   - **Transporter**: e.g., `CUSTOMER VEHICLE` or `BUILDRICH LOGISTICS`
   - **Remarks**: e.g., `All New Material`
4. Click **Generate Challan**.
5. The system generates an official Delivery Challan matching the standard format (`DC/283/2026-27`).
6. Click **Print / Download PDF**. Print 3 copies:
   - Store copy (signed by driver upon exit).
   - Customer site copy (stamped and signed by client site incharge upon unloading).
   - Accounts return copy.

---

### Phase 3: Material Return & Damage Assessment

#### Step 10: Material Return & Inward Challan
1. When scaffolding returns from the site, navigate to **Inward Challans** &rarr; Click **+ Create Inward Challan**.
2. Select original deal and vehicle/driver details (`MH12MV4065`, `Hanumant Kurhade`).
3. For each returned line item:
   - System auto-populates **Qty as DC** (e.g., `1200`).
   - Enter **Received Qty** (e.g., `1200` or `1180` if short).
   - Inspect material: If bent, broken, cut, or damaged, enter **Damaged Qty** and assessment remarks.
4. Click **Process Inward Challan**.
5. The system generates an official Inward Challan (`IN/219/2026-27`).
6. *Damage Recovery*: Any recorded damage/repair costs automatically flow into the client's next monthly billing draft.

---

### Phase 4: Monthly Billing, Review & Payment Collection

#### Step 11 & 12: Scheduled Draft Billing Run
1. On the **1st of each month** at 00:00 IST, the automated billing engine processes rental activity for the **previous calendar month** (e.g., on Nov 1, generates draft invoices for Oct 1–31).
2. To run manual draft generation, go to **Invoices** &rarr; Click **Generate Draft Invoices**.
3. Invoices are created strictly in `DRAFT` status. **They are never sent to clients automatically.**

#### Step 13 & 14: Accounts Review & Verification
1. Navigate to **Invoices**.
2. Click on a `DRAFT` invoice to inspect:
   - Active rental days for each material.
   - Agreed monthly/daily unit rental rates.
   - Inward/outward transport charges.
   - Damage / missing material recovery fees.
   - GST calculation (SAC code `995457`, CGST 9% + SGST 9% for intra-state Maharashtra, or IGST 18% for inter-state).
3. If adjustments are required, Accounts edits the draft before approval.

#### Step 15, 16 & 17: Invoice Approval, Issuance & Dispatch
1. When satisfied, click **Approve Invoice**.
2. Click **Issue Invoice**.
   - *Permanent Lock*: Once issued, the invoice receives a permanent sequence number (e.g., `BS/26-27/0458`) and becomes **immutable**.
3. Click **View / Print PDF** to generate the customer invoice matching the official format (`Aaraa Infras_Rental_BS_26-27_0458.pdf`).
4. Update invoice distribution tracker:
   - Mark as **Sent by Email** or **Sent by WhatsApp**.
   - For physical copies, enter courier company and docket number (e.g., `DTDC - D12847192`) and mark **Courier Dispatched**.

#### Step 18 & 19: Payment Follow-up & Final Settlement
1. Monitor outstanding receivables in **Payments** &rarr; **Aging Dashboard**.
2. Record incoming payments and allocate them against issued invoices.
3. When the rental deal terminates and all material is received back and settled, navigate to **Deals** &rarr; Click **Final Settlement**.
4. The system calculates:
   - Total rental charges billed.
   - Total transport & damage charges.
   - Total payments received + advance deposit.
   - Net refundable balance or net payable balance.
5. Refund security deposit or collect final balancing payment, and mark deal as `CLOSED`.

---

## 4. Frequently Asked Questions (FAQ)

### Q1: Why is the "Approve Deal" button disabled?
> **Answer**: Check the customer's documents. Under **Mandatory Business Rule D**, if any mandatory document (Work Order, GST, Security Cheque, Address Proof) is missing or unverified, the system strictly prevents deal approval and dispatch.

### Q2: What happens if we run the monthly billing job twice?
> **Answer**: Under **Mandatory Business Rule A**, the database enforces a unique compound index `[companyId, dealId, billingPeriodStart, billingPeriodEnd]`. Re-running billing will safely skip already-generated invoices and will **never create duplicate drafts**.

### Q3: How do we track material rented from external suppliers?
> **Answer**: Go to **Suppliers** &rarr; **Supplier Allocations**. Supplier-owned material is tracked in a completely separate ledger (Rule B) and will never be mixed with company-owned stock balances.

