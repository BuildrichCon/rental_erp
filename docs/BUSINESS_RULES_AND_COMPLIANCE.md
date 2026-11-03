# Buildrich Scaffolding Rental System — Business Rules & Compliance Guide

This guide details the technical enforcement, auditing controls, and business logic governing **Mandatory Rules A through E**.

---

## Rule A — Monthly Rental Billing Engine

### Requirement
- **Billing Period**: Previous calendar month (1st to last day of previous month).
- **Execution Date**: Automatically scheduled on the 1st of each calendar month at 00:00:00 using the `Asia/Kolkata` timezone.
  - *Example*: On 1 November 2026, generate draft invoices for eligible rental activity between 1 October and 31 October 2026.
- **Idempotency Guarantee**: Re-running the billing process must never create duplicate invoices for the same company, deal, and billing period.
- **Review Requirement**: Billing creates `DRAFT` invoices only. Invoices must be explicitly reviewed and issued by the Accounts team.

### Technical Enforcement
1. **Timezone Calculation**:
   The billing window is derived using calendar boundaries in IST:
   ```typescript
   const now = new Date(); // In Asia/Kolkata context
   const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
   const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
   ```
2. **Database Constraint**:
   Idempotency is enforced at the database level by PostgreSQL, preventing race conditions or duplicate queue workers:
   ```prisma
   model Invoice {
     ...
     @@unique([companyId, rentalDealId, billingPeriodStart, billingPeriodEnd])
   }
   ```
3. **Pro-Rata Rental Days Calculation**:
   - For material dispatched mid-month: `Billable Days = (End of Month - Dispatch Date) + 1`
   - For material returned mid-month: `Billable Days = (Return Date - Start of Month) + 1`
   - For ongoing rentals active the whole month: `Billable Days = Full days in month (e.g., 31 days in October)`

---

## Rule B — Supplier-Owned Scaffolding Isolation

### Requirement
- Material sourced from third-party suppliers (**RNP**, **JK Scaffolding**, **M R HUSSAIN**, **SOL TECH**) must remain strictly separated from company-owned inventory at all times.
- Supplier-owned stock must **never** be included in company asset or physical valuation totals.
- The system must track supplier allocations, direct deliveries to customer sites, and outstanding return obligations to suppliers.
- A formal purchase transaction is required before supplier material can ever be converted to company-owned stock.

### Technical Enforcement
1. **Separate Allocation Entity**:
   Supplier inventory does not write to the company's `StockBalance.inHand` counter. It is managed in `SupplierAllocation`:
   ```prisma
   model SupplierAllocation {
     id                 String          @id @default(uuid())
     supplierId         String
     companyId          String
     materialId         String
     rentalDealId       String?
     quantityAllocated  Int
     quantityReturned   Int             @default(0)
     status             SupplierStockStatus // AT_SUPPLIER, AT_CUSTOMER_SITE, RETURNED_TO_SUPPLIER
   }
   ```
2. **Audit & Reconciliation**:
   Reports clearly separate:
   - **Company Owned Stock in Hand**
   - **Company Owned Stock in Market**
   - **Supplier Stock with Us / at Site**
   - **Net Company Stock = Total Stock - Supplier Stock** (matches Image 1 column structure).

---

## Rule C — Transport Responsibility & Billing

### Requirement
- The system must accommodate both **Company-arranged** and **Customer-arranged** transport.
- Responsibility is configurable per deal and per individual dispatch/return challan.
- Transport charges must be clearly recorded and conditionally billed based on commercial terms.
- Transport charges must never be invented or billed without an approved configured rule.

### Technical Enforcement
1. **Configurable Enum on Deals & Challans**:
   ```prisma
   enum TransportResponsibility {
     COMPANY_ARRANGED_CUSTOMER_BEARS // Added to customer invoice
     CUSTOMER_ARRANGED               // Transport fee = 0
     COMPANY_ARRANGED_INCLUDED       // Absorbed in rental fee
   }
   ```
2. **Challan Metadata Capture**:
   - Transporter Name (`CUSTOMER VEHICLE`, `BUILDRICH LOGISTICS`, etc.)
   - Vehicle Registration Number (`MH14JL5581`)
   - Driver Name (`Somnath Kumbar`) and Driver Mobile Number (`9579580089`)
3. **Invoice Line Item Generation**:
   Transport fees appear as a separate line item under SAC `9965` or SAC `995457` on the monthly invoice when `COMPANY_ARRANGED_CUSTOMER_BEARS` is selected.

---

## Rule D — Mandatory Customer Documents & Deal Approval

### Requirement
- The Admin configures mandatory document requirements based on customer category (`INDIVIDUAL`, `PROPRIETORSHIP`, `PARTNERSHIP`, `PRIVATE_LIMITED`).
- Mandatory documents include:
  - Work Order on client letterhead with authorized stamp & seal.
  - GST Registration Certificate.
  - Signed Security Cheque.
  - Site & Office Address Proof.
- Deal approval and material dispatch must be **strictly blocked** if any mandatory document is missing, expired, or unverified.
- Document policy changes must never retroactively invalidate historical deals.

### Technical Enforcement
1. **Verification Middleware & Service Guard**:
   In `RentalDealService.approveDeal()`:
   ```typescript
   const mandatoryPolicies = await prisma.customerDocumentPolicy.findMany({
     where: { companyId, customerCategory: customer.category, isMandatory: true }
   });

   for (const policy of mandatoryPolicies) {
     const doc = await prisma.customerDocument.findFirst({
       where: { customerId: customer.id, documentType: policy.documentType, status: 'VERIFIED' }
     });
     if (!doc) {
       throw new BusinessRuleError(
         `Mandatory document [${policy.documentType}] missing or unverified for customer [${customer.name}]`
       );
     }
   }
   ```
2. **Audit Trail**:
   Each document approval or rejection records `verifiedByUserId`, `verifiedAt`, and rejection remarks.

---

## Rule E — Invoice Review, Approval & Immutable Issue Lifecycle

### Requirement
- The automated billing job produces draft invoices only.
- Invoices must follow the strict state machine:
  $$\text{DRAFT} \longrightarrow \text{PENDING\_REVIEW} \longrightarrow \text{APPROVED} \longrightarrow \text{ISSUED} \longrightarrow \text{PAID / PARTIALLY\_PAID}$$
- Accounts team verifies quantities, rental rates, pro-rata days, transport charges, damage recoveries, and GST.
- **Immutability**: Once an invoice transitions to `ISSUED`, it receives a permanent sequential invoice number and can **never be modified or deleted**.
- Adjustments must be handled via Credit Notes or Debit Notes.

### Technical Enforcement
1. **State Machine Guards**:
   ```typescript
   if (invoice.status === 'ISSUED') {
     throw new BusinessRuleError('Issued invoices are immutable. Silently editing an issued invoice is forbidden.');
   }
   ```
2. **Permanent Sequence Assignment**:
   Sequential numbers (e.g., `BS/26-27/0458`) are assigned only at the exact instant of `ISSUE`, preventing gaps in the tax invoice register caused by deleted or discarded drafts.
3. **Distribution Separation**:
   Tracking whether an invoice was emailed, sent via WhatsApp, or couriered is maintained via `sharingStatus` and does not alter financial numbers or issue timestamps.

