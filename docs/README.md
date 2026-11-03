# Buildrich Scaffolding Rental System — Documentation Index

Welcome to the comprehensive documentation suite for the **Buildrich Scaffolding Rental CRM & Inventory Management System**.

## Documentation Modules

| Document | Target Audience | Description | Link |
| :--- | :--- | :--- | :--- |
| **User Manual & SOP Guide** | End Users (Admins, Sales Leads, Store Incharge, Accounts) | Step-by-step operational guide covering the full 19-step rental lifecycle, role-based workflows, document generation, and troubleshooting. | [USER_MANUAL.md](./USER_MANUAL.md) |
| **Technical & Developer Documentation** | Software Engineers & System Architects | System architecture, ER diagrams, data models, API specifications, business logic services, testing strategy, and code organization. | [TECHNICAL_DOC.md](./TECHNICAL_DOC.md) |
| **DevOps & Deployment Guide** | DevOps Engineers & System Admins | Docker Compose orchestration, VPS installation, Nginx reverse proxy, SSL setup, automated backup/restore, and maintenance runbooks. | [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) |
| **Business Rules & Compliance Guide** | Auditors, Business Heads & Accounts | In-depth technical and financial validation of Mandatory Business Rules A through E (Monthly Billing, Supplier Stock, Transport, Documents, Invoice Immutable Lifecycle). | [BUSINESS_RULES_AND_COMPLIANCE.md](./BUSINESS_RULES_AND_COMPLIANCE.md) |

---

## Quick Reference Summary

- **Primary Stack**: React 19, TypeScript, Vite, Tailwind CSS, Node.js 22 LTS, Express 5, Prisma ORM, PostgreSQL 17, Redis 7, BullMQ.
- **Reference Layouts Implemented**:
  - Monthly Rental Tax Invoice (SAC `995457`, CGST+SGST/IGST, Bank Details) &rarr; Matches `Aaraa Infras_Rental_BS_26-27_0458.pdf`.
  - Delivery Challan (`DC/283/2026-27`) &rarr; Matches Image 2.
  - Inward Challan (`IN/219/2026-27`) &rarr; Matches Image 3.
  - 57 Scaffolding Material Master with physical & supplier balances &rarr; Matches Image 1.
- **Business Process**: 100% compliant with `Rental Process.xlsx` (19 Action Plan steps).

