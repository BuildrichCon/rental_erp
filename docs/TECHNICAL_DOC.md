# Buildrich Scaffolding Rental System — Technical & Developer Documentation

## 1. System Architecture

The application is structured as a **Modular Monolith** optimized for maintainability, strict transaction boundaries, and auditability.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            FRONTEND (React 19 + Vite)                       │
│      React Router 6  •  TanStack Query  •  Tailwind CSS  •  Lucide Icons    │
│            Print CSS Layouts (Tax Invoice, Delivery & Inward Challans)      │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTP / REST APIs + JWT
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                            BACKEND (Node.js 22 LTS + Express 5)              │
│  src/modules/                                                               │
│    ├── auth/               (JWT, Company switching, RBAC)                   │
│    ├── companies/          (Multi-company legal profiles & bank details)    │
│    ├── customers/          (KYC categories, GSTIN validation)               │
│    ├── documents/          (Mandatory policies, verification engine)        │
│    ├── materials/          (57 scaffolding items catalog)                   │
│    ├── inventory/          (Stock reservations, double-entry movements)    │
│    ├── suppliers/          (Isolated supplier stock ledger - Rule B)        │
│    ├── deals/              (Rental agreements, transport rules)             │
│    ├── delivery-challans/  (Outward dispatch & DC generation)               │
│    ├── returns/            (Inward challans & damage assessments)           │
│    ├── billing/            (Monthly pro-rata billing & GST engine - Rule A) │
│    ├── payments/           (Payment allocation & deposit reconciliation)    │
│    └── audit/              (Immutable audit event logging)                  │
└──────────────────────┬───────────────────────────────┬──────────────────────┘
                       │ Prisma ORM                    │ BullMQ
┌──────────────────────▼──────────────┐ ┌──────────────▼──────────────────────┐
│        PostgreSQL 17 Database       │ │          Redis 7 Cache / Queue      │
│  21 Normalized Relational Models    │ │  Scheduled Jobs (1st of Month)      │
│  Compound Constraints & Triggers    │ │  Async PDF rendering & Email queues │
└─────────────────────────────────────┘ └─────────────────────────────────────┘
```

---

## 2. Directory Structure

```
d:\Rental_Scoffoldoing/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma            # 21 Models with multi-company multi-tenancy
│   │   └── seed.ts                  # Seeds 3 companies, 4 roles, 57 materials, policies
│   ├── src/
│   │   ├── config/                  # Environment variables & constants
│   │   ├── middleware/              # Auth, Company Context, Error Handling
│   │   ├── modules/                 # Modular domain logic & controllers
│   │   │   ├── auth/
│   │   │   ├── billing/             # Monthly billing engine & GST calculator
│   │   │   ├── delivery-challans/
│   │   │   ├── inventory/
│   │   │   └── ...
│   │   ├── app.ts                   # Express app configuration & middleware
│   │   └── server.ts                # Server startup & port binding
│   ├── tests/
│   │   └── business-rules.test.ts   # 12 Vitest + Supertest integration tests
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/              # Modal dialogs, printable layouts, UI controls
│   │   ├── context/                 # AuthContext (multi-company switcher)
│   │   ├── pages/                   # Feature views (Dashboard, Leads, Inventory, etc.)
│   │   ├── lib/                     # API client, utilities, formatting helpers
│   │   ├── index.css                # Tailwind imports & print layout rules
│   │   └── App.jsx                  # Route definitions
│   ├── vite.config.js               # Dev server proxy & path alias configs
│   └── package.json
├── docs/                            # Documentation suite
├── docker-compose.yml               # Multi-container orchestration
└── README.md
```

---

## 3. Database Schema & Data Models

### 3.1 Key Relational Models (`backend/prisma/schema.prisma`)

```mermaid
erDiagram
    Company ||--o{ CompanyMembership : has
    User ||--o{ CompanyMembership : belongs_to
    Company ||--o{ Material : catalogs
    Company ||--o{ Customer : registers
    Customer ||--o{ CustomerDocument : uploads
    Customer ||--o{ RentalDeal : executes
    RentalDeal ||--o{ RentalDealItem : contains
    RentalDeal ||--o{ DeliveryChallan : dispatches
    DeliveryChallan ||--o{ DeliveryChallanItem : lists
    RentalDeal ||--o{ InwardChallan : returns
    InwardChallan ||--o{ InwardChallanItem : lists
    InwardChallan ||--o{ DamageAssessment : assesses
    RentalDeal ||--o{ Invoice : bills
    Invoice ||--o{ InvoiceItem : details
    Customer ||--o{ Payment : pays
    Payment ||--o{ PaymentAllocation : settles
    Company ||--o{ StockBalance : owns
    Company ||--o{ StockMovement : audits
    Supplier ||--o{ SupplierAllocation : allocates
```

### 3.2 Core Table Descriptions

1. **`Company`**: Represents legal entities (`Buildrich Scaffolding`, `BCEPL`, `BHS`). Stores GSTIN, PAN, registered office address, invoice sequence prefixes, and bank details.
2. **`Material`**: The 57 standard scaffolding components with dimensions, unit weight, replacement value, and standard monthly rental rate.
3. **`StockBalance` & `StockMovement`**: Double-entry ledger. `StockBalance` tracks `physicalTotal`, `rentedOut`, `reserved`, and `damaged`. Every movement generates an immutable `StockMovement` record.
4. **`Supplier` & `SupplierAllocation`**: Strictly isolates supplier-owned inventory (`RNP`, `JK Scaffolding`, `M R HUSSAIN`, `SOL TECH`) from company-owned assets (Rule B).
5. **`CustomerDocumentPolicy` & `CustomerDocument`**: Admin-defined rules per constitution (`PROPRIETORSHIP`, `PRIVATE_LIMITED`, etc.). Stores document verification audit logs.
6. **`RentalDeal` & `RentalDealItem`**: The commercial agreement. Stores agreed billing frequency, transport responsibility, advance deposit, and active rental quantities.
7. **`DeliveryChallan` (`DC/283/2026-27`)**: Outward dispatch document with vehicle number, driver details, destination, and returnable goods inventory.
8. **`InwardChallan` (`IN/219/2026-27`)**: Return document comparing `dispatchedQty` against `receivedQty`, flagging missing materials.
9. **`DamageAssessment`**: Logs damaged/bent quantities and calculates repair costs to be billed to the customer.
10. **`Invoice` (`BS/26-27/0458`)**: Monthly rental invoice. Stores billing period, SAC `995457`, CGST/SGST/IGST, transport charges, damage recovery, and courier delivery tracking.
11. **`AuditLog`**: Tamper-evident log of all critical operations (overrides, status transitions, invoice issue events).

---

## 4. Key Business Logic Services

### 4.1 Monthly Billing Engine (`BillingService.ts`)
- **Execution Schedule**: Automatically invoked on the 1st of every month at 00:00 IST via BullMQ scheduler.
- **Previous Calendar Month Window**:
  ```typescript
  // Example: Running on Nov 1, 2026 -> Period: Oct 1, 2026 00:00 to Oct 31, 2026 23:59:59
  const now = new Date();
  const billingPeriodStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const billingPeriodEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  ```
- **Pro-Rata Calculation Formula**:
  $$\text{Rental Charge} = \text{Active Quantity} \times \left(\frac{\text{Monthly Rate}}{30}\right) \times \text{Billable Days in Month}$$
- **Zero-Duplicate Idempotency**:
  Guaranteed via database unique compound constraint:
  `@@unique([companyId, rentalDealId, billingPeriodStart, billingPeriodEnd])`
- **Draft Only**: All generated invoices start in `DRAFT` status and require explicit human Accounts approval.

### 4.2 GST & Tax Engine
- **Service Accounting Code (SAC)**: `995457` (Rental or leasing services of construction machinery and scaffolding without operator).
- **Intra-State (Maharashtra &rarr; Maharashtra)**:
  - CGST: 9%
  - SGST: 9%
- **Inter-State (Maharashtra &rarr; Other States)**:
  - IGST: 18%
- **Tax Summary Calculation**:
  $$\text{Taxable Amount} = \sum (\text{Rental Charges}) + \text{Transport Charges} + \text{Damage Recovery}$$
  $$\text{Total Invoice Amount} = \text{Taxable Amount} + \text{CGST} + \text{SGST} + \text{IGST} + \text{Rounding}$$

### 4.3 Stock Ledger & Reservation Service
- Prevents double-booking by establishing transactional locks during deal quotation:
  `stockBalance.reserved += requestedQuantity;`
- Converts reservation into active dispatch upon Delivery Challan generation:
  ```typescript
  await prisma.$transaction([
    prisma.stockBalance.update({
      where: { companyId_materialId: { companyId, materialId } },
      data: {
        reserved: { decrement: qty },
        rentedOut: { increment: qty },
        inHand: { decrement: qty }
      }
    }),
    prisma.stockMovement.create({
      data: { movementType: 'DELIVERY_DISPATCH', quantity: qty, ... }
    })
  ]);
  ```

---

## 5. API Reference Summary

### Authentication & Company Context
- `POST /api/auth/login`: Authenticate with email/password, returns JWT token.
- `GET /api/auth/me`: Current user session and company memberships.
- `POST /api/auth/switch-company`: Switch active tenant context.

### Customers & KYC Documents
- `GET /api/customers`: List customers for active company.
- `POST /api/customers`: Create new customer profile.
- `POST /api/documents/upload`: Upload KYC document.
- `PUT /api/documents/:id/verify`: Approve or reject document (Accounts/Admin only).

### Inventory & Materials
- `GET /api/materials`: 57 scaffolding materials master.
- `GET /api/inventory/balances`: Real-time stock in hand, rented, reserved, and supplier balances.
- `POST /api/inventory/reserve`: Reserve material for deal.

### Challans & Operations
- `GET /api/delivery-challans`: Delivery challan register.
- `POST /api/delivery-challans`: Generate new Delivery Challan (`DC`).
- `GET /api/returns/inward-challans`: Inward challan register.
- `POST /api/returns/inward-challans`: Process returned material (`IN`) & record damages.

### Billing & Invoices
- `POST /api/billing/generate-monthly`: Trigger scheduled or manual monthly draft billing run.
- `GET /api/invoices`: Invoice register with filter by status (`DRAFT`, `APPROVED`, `ISSUED`, `PAID`).
- `PUT /api/invoices/:id/approve`: Approve draft invoice (Accounts only).
- `PUT /api/invoices/:id/issue`: Permanently issue invoice and assign sequential tax invoice number.
- `PUT /api/invoices/:id/dispatch`: Update courier / email tracking information.

---

## 6. Testing Strategy

The system is tested using **Vitest** and **Supertest** against an isolated database environment:
- Integration tests in `backend/tests/business-rules.test.ts` verify all 5 Mandatory Rules.
- To execute test suite:
  ```powershell
  cd d:\Rental_Scoffoldoing\backend
  npm test
  ```
- **Test Results**: 12 passing tests validating monthly billing idempotency, supplier separation, document blocking, and immutable invoice status transitions.

