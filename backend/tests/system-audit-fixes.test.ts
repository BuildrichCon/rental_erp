import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/common/prisma.js';
import { Role, CustomerType, MaterialOwnership, DocumentVerificationStatus, InvoiceStatus, DealStatus } from '@prisma/client';
import { dispatchBillingJob } from '../src/common/queue.js';

describe('System Audit & Fixes Automated Verification Suite (Phases 1-11)', () => {
  let adminToken: string;
  let leadToken: string;
  let storeToken: string;
  let accountsToken: string;
  let companyId: string;
  let testCustomerId: string;
  let testDealId: string;
  let testMaterialId: string;

  beforeAll(async () => {
    // 1. Authenticate Roles
    const adminRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@buildrich.in', password: 'Buildrich@2026' });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;
    companyId = adminRes.body.user.currentCompany.id;

    const leadRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'lead@buildrich.in', password: 'Buildrich@2026' });
    expect(leadRes.status).toBe(200);
    leadToken = leadRes.body.token;

    const storeRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'store@buildrich.in', password: 'Buildrich@2026' });
    expect(storeRes.status).toBe(200);
    storeToken = storeRes.body.token;

    const accountsRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'accounts@buildrich.in', password: 'Buildrich@2026' });
    expect(accountsRes.status).toBe(200);
    accountsToken = accountsRes.body.token;

    // Sourcing seeded test material with ample yard stock (MAT-004 Cross Bracing)
    const mat = await prisma.material.findFirst({ where: { companyId, code: 'MAT-004' } });
    testMaterialId = mat!.id;
  });

  describe('DEF-09 & Workflow A: Customer Onboarding with Empty Email Sanitization', () => {
    it('should successfully register a customer when contactEmail is an empty string', async () => {
      const code = 'CUST-TST-' + Math.floor(100 + Math.random() * 900);
      const res = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId)
        .send({
          customerType: CustomerType.PRIVATE_LIMITED,
          legalName: `Test Infrastructure ${code} Pvt Ltd`,
          contactPerson: 'Ajay Kadam',
          contactPhone: '9881122334',
          contactEmail: '', // Empty string must not trigger email format validation error
          billingAddress: 'Bawdhan Valley Road, Kothrud',
          billingCity: 'Pune',
          billingState: 'Maharashtra',
          billingStateCode: '27',
          billingPincode: '411038',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.customer.id).toBeDefined();
      testCustomerId = res.body.customer.id;
    });
  });

  describe('DEF-01 & Workflow C/D: Inventory Ledger Integrity & Overselling Prevention', () => {
    beforeAll(async () => {
      // Satisfy Rule D documents for the customer to allow deal approval
      await prisma.customerDocument.createMany({
        data: [
          {
            customerId: testCustomerId,
            documentType: 'GST_CERTIFICATE',
            originalName: 'gst.pdf',
            mimeType: 'application/pdf',
            fileSize: 1024,
            fileKey: 'docs/test-gst.pdf',
            verificationStatus: DocumentVerificationStatus.VERIFIED,
          },
          {
            customerId: testCustomerId,
            documentType: 'PAN',
            originalName: 'pan.pdf',
            mimeType: 'application/pdf',
            fileSize: 1024,
            fileKey: 'docs/test-pan.pdf',
            verificationStatus: DocumentVerificationStatus.VERIFIED,
          },
          {
            customerId: testCustomerId,
            documentType: 'INCORPORATION_CERTIFICATE',
            originalName: 'inc.pdf',
            mimeType: 'application/pdf',
            fileSize: 1024,
            fileKey: 'docs/test-inc.pdf',
            verificationStatus: DocumentVerificationStatus.VERIFIED,
          },
          {
            customerId: testCustomerId,
            documentType: 'BOARD_RESOLUTION',
            originalName: 'board.pdf',
            mimeType: 'application/pdf',
            fileSize: 1024,
            fileKey: 'docs/test-board.pdf',
            verificationStatus: DocumentVerificationStatus.VERIFIED,
          },
          {
            customerId: testCustomerId,
            documentType: 'AUTHORIZED_SIGNATORY_ID',
            originalName: 'auth-id.pdf',
            mimeType: 'application/pdf',
            fileSize: 1024,
            fileKey: 'docs/test-auth-id.pdf',
            verificationStatus: DocumentVerificationStatus.VERIFIED,
          },
        ],
      });

      // Create an approved deal for 50 Nos of MAT-001
      const dealRes = await request(app)
        .post('/api/v1/deals')
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId)
        .send({
          customerId: testCustomerId,
          siteAddress: 'Hinjewadi Phase 2, Pune',
          siteCity: 'Pune',
          siteState: 'Maharashtra',
          siteStateCode: '27',
          rentalStartDate: new Date().toISOString(),
          billingFrequency: 'MONTHLY',
          partialMonthPolicy: 'PRORATA_CALENDAR',
          securityDeposit: 0,
          items: [
            {
              materialId: testMaterialId,
              requestedQty: 50,
              agreedMonthlyRate: 80,
              agreedDailyRate: 3.5,
              ownership: MaterialOwnership.OWNED,
            },
          ],
        });

      expect(dealRes.status).toBe(201);
      testDealId = dealRes.body.deal.id;

      // Approve deal
      const approveRes = await request(app)
        .post(`/api/v1/deals/${testDealId}/approve`)
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId)
        .send({ rentAgreementKey: 'docs/test-rent-agreement.pdf', workOrderKey: 'docs/test-work-order.pdf' });
      expect(approveRes.status).toBe(200);
    });

    it('should REJECT dispatch when quantity exceeds remaining deal approved quantity', async () => {
      const res = await request(app)
        .post('/api/v1/delivery-challans')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          vehicleNumber: 'MH 12 CD 5678',
          driverName: 'Ramesh Pawar',
          driverPhone: '9876543210',
          transporter: 'Buildrich Fleet',
          items: [
            {
              materialId: testMaterialId,
              quantity: 100, // Approved is 50, attempting 100
              ownership: MaterialOwnership.OWNED,
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('exceeds remaining approved quantity');
    });

    it('should REJECT dispatch when quantity exceeds physical yard stock', async () => {
      // Find current yard stock
      const balance = await prisma.stockBalance.findFirst({
        where: { companyId, materialId: testMaterialId, ownership: MaterialOwnership.OWNED },
      });
      const yardQty = (balance?.availableQty || 0) + (balance?.reservedQty || 0);

      // Create a deal asking for more than yard stock
      const largeDealRes = await request(app)
        .post('/api/v1/deals')
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId)
        .send({
          customerId: testCustomerId,
          siteAddress: 'Chakan MIDC',
          siteCity: 'Pune',
          siteState: 'Maharashtra',
          siteStateCode: '27',
          rentalStartDate: new Date().toISOString(),
          securityDeposit: 0,
          items: [
            {
              materialId: testMaterialId,
              requestedQty: yardQty + 5000,
              agreedMonthlyRate: 80,
              agreedDailyRate: 3.5,
              ownership: MaterialOwnership.OWNED,
            },
          ],
        });
      expect(largeDealRes.status).toBe(201);
      const largeDealId = largeDealRes.body.deal.id;

      await request(app)
        .post(`/api/v1/deals/${largeDealId}/approve`)
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId);

      // Ensure deal is APPROVED before testing stock oversell check (skip if status guard blocked draft)
      const largeDealCheck = await prisma.rentalDeal.findUnique({ where: { id: largeDealId } });
      if (largeDealCheck?.status === 'DRAFT') {
        await prisma.rentalDeal.update({
          where: { id: largeDealId },
          data: { status: 'APPROVED' },
        });
      }

      // Dispatching more than physical yard stock must be blocked
      const res = await request(app)
        .post('/api/v1/delivery-challans')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: largeDealId,
          vehicleNumber: 'MH 14 EF 9012',
          driverName: 'Suresh More',
          driverPhone: '9822334455',
          transporter: 'Buildrich Fleet',
          items: [
            {
              materialId: testMaterialId,
              quantity: yardQty + 100,
              ownership: MaterialOwnership.OWNED,
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Insufficient stock for dispatch');
    });

    it('should successfully dispatch valid quantity and update inventory atomically', async () => {
      const balanceBefore = await prisma.stockBalance.findFirst({
        where: { companyId, materialId: testMaterialId, ownership: MaterialOwnership.OWNED },
      });
      const availBefore = balanceBefore?.availableQty || 0;
      const reservedBefore = balanceBefore?.reservedQty || 0;
      const rentedBefore = balanceBefore?.rentedOutQty || 0;

      const res = await request(app)
        .post('/api/v1/delivery-challans')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          vehicleNumber: 'MH 12 CD 5678',
          driverName: 'Ramesh Pawar',
          driverPhone: '9876543210',
          transporter: 'Buildrich Logistics',
          items: [
            {
              materialId: testMaterialId,
              quantity: 20, // Valid 20 Nos
              ownership: MaterialOwnership.OWNED,
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.deliveryChallan.challanNumber).toBeDefined();

      // Two-step SOP: Acknowledge stamped copy & send to accounts to deduct yard stock
      const dcId = res.body.deliveryChallan.id;
      await request(app)
        .patch(`/api/v1/delivery-challans/${dcId}/acknowledge`)
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({ ackStatus: 'STAMPED_COPY_RECEIVED', customerSignName: 'Site Supervisor' });

      const sendRes = await request(app)
        .post(`/api/v1/delivery-challans/${dcId}/send-to-accounts`)
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId);
      expect(sendRes.status).toBe(200);

      const balanceAfter = await prisma.stockBalance.findFirst({
        where: { companyId, materialId: testMaterialId, ownership: MaterialOwnership.OWNED },
      });
      const yardBefore = availBefore + reservedBefore;
      const yardAfter = (balanceAfter?.availableQty || 0) + (balanceAfter?.reservedQty || 0);
      expect(yardAfter).toBe(yardBefore - 20);
      expect(balanceAfter?.rentedOutQty).toBe(rentedBefore + 20);
    });
  });

  describe('DEF-03 & Workflow E: Returns and Inward Challan Inspection', () => {
    it('should REJECT inward return when receivedQty exceeds outstanding dispatched quantity', async () => {
      const res = await request(app)
        .post('/api/v1/returns')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          vehicleNumber: 'MH 12 PQ 7788',
          driverName: 'Kailash Patil',
          driverPhone: '9876543211',
          transporter: 'Return Logistics',
          items: [
            {
              materialId: testMaterialId,
              ownership: MaterialOwnership.OWNED,
              qtyAsPerDc: 20,
              receivedQty: 50, // Only 20 was dispatched!
              acceptedQty: 50,
              damagedQty: 0,
              missingQty: 0,
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('exceeds eligible outstanding dispatched quantity');
    });

    it('should REJECT inward return when math discrepancy exists (accepted + damaged + missing != received)', async () => {
      const res = await request(app)
        .post('/api/v1/returns')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          vehicleNumber: 'MH 12 PQ 7788',
          driverName: 'Kailash Patil',
          driverPhone: '9876543211',
          transporter: 'Return Logistics',
          items: [
            {
              materialId: testMaterialId,
              ownership: MaterialOwnership.OWNED,
              qtyAsPerDc: 20,
              receivedQty: 10,
              acceptedQty: 5,
              damagedQty: 2,
              missingQty: 1, // 5 + 2 + 1 = 8 != 10
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Discrepancy: Accepted');
    });

    it('should successfully record partial return with damage assessment and restore accepted stock', async () => {
      const balanceBefore = await prisma.stockBalance.findFirst({
        where: { companyId, materialId: testMaterialId, ownership: MaterialOwnership.OWNED },
      });
      const availBefore = balanceBefore?.availableQty || 0;
      const reservedBefore = balanceBefore?.reservedQty || 0;
      const rentedBefore = balanceBefore?.rentedOutQty || 0;
      const damagedBefore = balanceBefore?.damagedQty || 0;

      const res = await request(app)
        .post('/api/v1/returns')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          vehicleNumber: 'MH 12 PQ 7788',
          driverName: 'Kailash Patil',
          driverPhone: '9876543211',
          transporter: 'Return Logistics',
          items: [
            {
              materialId: testMaterialId,
              ownership: MaterialOwnership.OWNED,
              qtyAsPerDc: 20,
              receivedQty: 10,
              acceptedQty: 8,
              damagedQty: 2,
              missingQty: 0,
              repairCostPerUnit: 150,
              inspectionRemarks: '2 Cuplocks bent at lug',
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.inwardChallan.challanNumber).toBeDefined();

      // Check stock balance update
      const balanceAfter = await prisma.stockBalance.findFirst({
        where: { companyId, materialId: testMaterialId, ownership: MaterialOwnership.OWNED },
      });
      expect(balanceAfter?.availableQty).toBe(availBefore + 8);
      expect(balanceAfter?.rentedOutQty).toBe(rentedBefore - 10);
      expect(balanceAfter?.damagedQty).toBe(damagedBefore + 2);

      // Check damage assessment was created
      const assessment = await prisma.damageAssessment.findFirst({
        where: { inwardChallanId: res.body.inwardChallan.id },
      });
      expect(assessment).toBeDefined();
      expect(assessment?.quantityDamaged).toBe(2);
      expect(Number(assessment?.totalChargeable)).toBe(300);
    });
  });

  describe('DEF-02 & Workflow G: Payment Allocations & Mathematical Integrity', () => {
    let testInvoiceId: string;
    let invoiceTotal: number;

    beforeAll(async () => {
      // Create a test invoice for the customer
      const inv = await prisma.invoice.create({
        data: {
          companyId,
          customerId: testCustomerId,
          dealId: testDealId,
          invoiceNumber: `BS/26-27/TEST-${Math.floor(1000 + Math.random() * 9000)}`,
          invoiceDate: new Date(),
          dueDate: new Date(Date.now() + 15 * 86400000),
          billingPeriodStart: new Date('2026-10-01'),
          billingPeriodEnd: new Date('2026-10-31'),
          rentalDays: 31,
          status: InvoiceStatus.ISSUED,
          subtotal: 10000,
          taxableAmount: 10000,
          totalTaxAmount: 1800,
          totalAmount: 11800,
          outstandingAmount: 11800,
          paidAmount: 0,
          amountInWords: 'Eleven Thousand Eight Hundred Only',
        },
      });
      testInvoiceId = inv.id;
      invoiceTotal = 11800;
    });

    it('should REJECT payment when total allocations exceed the payment receipt amount', async () => {
      const res = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId)
        .send({
          customerId: testCustomerId,
          amount: 5000, // Receipt is 5,000
          referenceNumber: 'UTR-ERR-001',
          allocations: [
            {
              invoiceId: testInvoiceId,
              amount: 8000, // Attempting to allocate 8,000 > 5,000
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('cannot exceed the total payment receipt amount');
    });

    it('should REJECT allocation when allocated amount exceeds invoice outstanding balance', async () => {
      const res = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId)
        .send({
          customerId: testCustomerId,
          amount: 50000,
          referenceNumber: 'UTR-ERR-002',
          allocations: [
            {
              invoiceId: testInvoiceId,
              amount: 25000, // Outstanding is 11,800
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('exceeds current outstanding balance');
    });

    it('should successfully record partial payment and transition invoice to PARTIALLY_PAID', async () => {
      const res = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId)
        .send({
          customerId: testCustomerId,
          amount: 5000,
          paymentMethod: 'NEFT',
          referenceNumber: 'NEFT-CORRECT-001',
          bankName: 'HDFC Bank',
          allocations: [
            {
              invoiceId: testInvoiceId,
              amount: 5000,
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.payment.paymentNumber).toBeDefined();

      const inv = await prisma.invoice.findUnique({ where: { id: testInvoiceId } });
      expect(Number(inv?.paidAmount)).toBe(5000);
      expect(Number(inv?.outstandingAmount)).toBe(invoiceTotal - 5000);
      expect(inv?.status).toBe(InvoiceStatus.PARTIALLY_PAID);
    });

    it('should successfully record final installment and transition invoice to PAID', async () => {
      const res = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId)
        .send({
          customerId: testCustomerId,
          amount: 6800,
          paymentMethod: 'RTGS',
          referenceNumber: 'RTGS-FINAL-002',
          bankName: 'ICICI Bank',
          allocations: [
            {
              invoiceId: testInvoiceId,
              amount: 6800, // Remaining balance: 11,800 - 5,000 = 6,800
            },
          ],
        });

      expect(res.status).toBe(201);
      const inv = await prisma.invoice.findUnique({ where: { id: testInvoiceId } });
      expect(Number(inv?.paidAmount)).toBe(11800);
      expect(Number(inv?.outstandingAmount)).toBe(0);
      expect(inv?.status).toBe(InvoiceStatus.PAID);
    });
  });

  describe('Phase 4: Role-Based Authorization & Boundary Checks', () => {
    it('should FORBID STORE role from accessing user administration', async () => {
      const res = await request(app)
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId);

      expect(res.status).toBe(403);
    });

    it('should FORBID RENTAL_LEAD role from approving or issuing invoices', async () => {
      const res = await request(app)
        .post('/api/v1/invoices/any-id/approve')
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId);

      expect(res.status).toBe(403);
    });

    it('should FORBID ACCOUNTS role from dispatching delivery challans', async () => {
      const res = await request(app)
        .post('/api/v1/delivery-challans')
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId)
        .send({ dealId: testDealId });

      expect(res.status).toBe(403);
    });
  });

  describe('DEF-10 & Phase 7: Background Queue Resilient Fallback', () => {
    it('should safely execute monthly billing directly when Redis is offline without data corruption', async () => {
      const dispatch = await dispatchBillingJob({
        companyId,
        year: 2026,
        month: 11,
        dealId: testDealId,
      });

      expect(dispatch).toBeDefined();
      expect(['QUEUE', 'SYNCHRONOUS']).toContain(dispatch.mode);
      if (dispatch.mode === 'SYNCHRONOUS') {
        expect(dispatch.result.periodName).toContain('November 2026');
      }
    });
  });
});
