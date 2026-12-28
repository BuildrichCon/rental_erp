import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/common/prisma.js';
import { calculateGst, numberToIndianWords } from '../src/common/gst.js';
import { Role, CustomerType, MaterialOwnership, DocumentVerificationStatus } from '@prisma/client';

describe('Buildrich Scaffolding Business Rules & API Integration Tests', () => {
  let adminToken: string;
  let leadToken: string;
  let storeToken: string;
  let accountsToken: string;
  let companyId: string;
  let customerId: string;
  let dealId: string;
  let materialId: string;
  let supplierId: string;

  beforeAll(async () => {
    // 1. Authenticate ADMIN
    const adminRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@buildrich.in', password: 'Buildrich@2026' });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;
    companyId = adminRes.body.user.currentCompany.id;

    // 2. Authenticate RENTAL_LEAD
    const leadRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'lead@buildrich.in', password: 'Buildrich@2026' });
    expect(leadRes.status).toBe(200);
    leadToken = leadRes.body.token;

    // 3. Authenticate STORE
    const storeRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'store@buildrich.in', password: 'Buildrich@2026' });
    expect(storeRes.status).toBe(200);
    storeToken = storeRes.body.token;

    // 4. Authenticate ACCOUNTS
    const accRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'accounts@buildrich.in', password: 'Buildrich@2026' });
    expect(accRes.status).toBe(200);
    accountsToken = accRes.body.token;

    // Fetch seeded material and supplier
    const mat = await prisma.material.findFirst({ where: { companyId, code: 'MAT-004' } }); // Cross Bracing
    materialId = mat!.id;

    const sup = await prisma.supplier.findFirst({ where: { companyId, code: 'RNP' } });
    if (!mat || !sup) throw new Error('Test DB is missing seed data (MAT-004 / supplier RNP). Run: npm run prisma:seed');
    supplierId = sup.id;
  });

  describe('Rule B — Strict Supplier-Owned Scaffolding Isolation', () => {
    it('should never include supplier-owned stock in company-owned stock totals', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/summary')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const totals = res.body.totals;
      expect(totals.companyOwned).toBeDefined();
      expect(totals.supplierOwned).toBeDefined();

      // Ensure company owned available stock does not add supplier stock
      const rnpBalance = await prisma.stockBalance.findFirst({
        where: {
          companyId,
          materialId,
          ownership: MaterialOwnership.SUPPLIER_OWNED,
        },
      });

      const ownedBalance = await prisma.stockBalance.findFirst({
        where: {
          companyId,
          materialId,
          ownership: MaterialOwnership.OWNED,
        },
      });

      expect(rnpBalance?.availableQty).toBeGreaterThanOrEqual(32);
      expect(ownedBalance?.availableQty).toBeGreaterThan(0);
      // Strict separation: they are distinct database rows
      expect(rnpBalance?.id).not.toBe(ownedBalance?.id);
    });

    it('should support direct delivery from supplier to customer site without inflating company stock', async () => {
      const ownedBefore = await prisma.stockBalance.findFirst({
        where: { companyId, materialId, ownership: MaterialOwnership.OWNED },
      });

      // Create a test customer & deal
      const cust = await prisma.customer.findFirst({ where: { companyId, customerCode: 'CUST-001' } });

      const dealRes = await request(app)
        .post('/api/v1/deals')
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId)
        .send({
          customerId: cust!.id,
          siteAddress: 'Hinjewadi Tech Park Site A',
          siteCity: 'Pune',
          siteState: 'Maharashtra',
          siteStateCode: '27',
          rentalStartDate: new Date('2026-10-01').toISOString(),
          billingFrequency: 'MONTHLY',
          partialMonthPolicy: 'PRORATA_CALENDAR',
          items: [
            {
              materialId,
              ownership: MaterialOwnership.SUPPLIER_OWNED,
              supplierId,
              requestedQty: 10,
              agreedMonthlyRate: 75,
              agreedDailyRate: 3,
            },
          ],
        });

      expect(dealRes.status).toBe(201);
      const testDealId = dealRes.body.deal.id;

      // Record direct supplier delivery
      const supDelRes = await request(app)
        .post('/api/v1/suppliers/direct-delivery')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          supplierId,
          materialId,
          quantity: 10,
          challanReference: 'RNP-DC-9081',
        });

      expect(supDelRes.status).toBe(200);
      expect(supDelRes.body.success).toBe(true);

      // Verify company owned available stock remains completely unchanged
      const ownedAfter = await prisma.stockBalance.findFirst({
        where: { companyId, materialId, ownership: MaterialOwnership.OWNED },
      });
      expect(ownedAfter?.availableQty).toBe(ownedBefore?.availableQty);
    });
  });

  describe('Rule D — Mandatory Customer Documents & Deal Approval', () => {
    let unverifiedCustomerId: string;
    let blockedDealId: string;

    it('should create an unverified customer with pending mandatory document checklist', async () => {
      const res = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId)
        .send({
          customerType: CustomerType.PRIVATE_LIMITED,
          legalName: 'Apex Heights Infrastructure Pvt Ltd',
          gstin: '27AAACA9999P1Z3',
          pan: 'AAACA9999P',
          billingAddress: 'Bavdhan Valley Road',
          billingCity: 'Pune',
          billingState: 'Maharashtra',
          billingStateCode: '27',
          billingPincode: '411021',
          contactPerson: 'Sunil Patil',
          contactPhone: '9881122334',
        });

      expect(res.status).toBe(201);
      unverifiedCustomerId = res.body.customer.id;
      expect(res.body.customer.isVerified).toBe(false);

      // Check document checklist
      const detailRes = await request(app)
        .get(`/api/v1/customers/${unverifiedCustomerId}`)
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId);

      expect(detailRes.status).toBe(200);
      expect(detailRes.body.isComplianceComplete).toBe(false);
      expect(detailRes.body.checklist.length).toBeGreaterThan(0);
    });

    it('should BLOCK deal approval when mandatory documents are missing (Rule D)', async () => {
      const dealRes = await request(app)
        .post('/api/v1/deals')
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId)
        .send({
          customerId: unverifiedCustomerId,
          siteAddress: 'Apex Towers Site, Bavdhan, Pune',
          siteCity: 'Pune',
          siteState: 'Maharashtra',
          siteStateCode: '27',
          rentalStartDate: new Date('2026-10-01').toISOString(),
          items: [
            {
              materialId,
              requestedQty: 20,
              agreedMonthlyRate: 75,
              agreedDailyRate: 3,
            },
          ],
        });

      expect(dealRes.status).toBe(201);
      blockedDealId = dealRes.body.deal.id;

      // Attempt approval
      const approveRes = await request(app)
        .post(`/api/v1/deals/${blockedDealId}/approve`)
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId);

      expect(approveRes.status).toBe(400);
      expect(approveRes.body.success).toBe(false);
      expect(approveRes.body.message).toContain('Approval BLOCKED by Rule D (Mandatory Documents Policy)');
    });

    it('should ALLOW approval once mandatory documents are uploaded and verified', async () => {
      // Fetch required mandatory doc policies
      const policiesRes = await request(app)
        .get('/api/v1/customers/document-policies')
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId);

      const pvtPolicies = policiesRes.body.policies.filter(
        (p: any) => p.customerType === 'PRIVATE_LIMITED' && p.isMandatory
      );

      // Upload and verify all mandatory docs
      for (const p of pvtPolicies) {
        const upRes = await request(app)
          .post('/api/v1/documents/upload')
          .set('Authorization', `Bearer ${leadToken}`)
          .set('x-company-id', companyId)
          .send({
            customerId: unverifiedCustomerId,
            documentType: p.documentType,
            originalName: `${p.documentType}.pdf`,
            mimeType: 'application/pdf',
            fileSize: 10240,
            fileKey: `uploads/cust/${unverifiedCustomerId}/${p.documentType}.pdf`,
          });

        expect(upRes.status).toBe(201);

        const verifyRes = await request(app)
          .post(`/api/v1/documents/${upRes.body.document.id}/verify`)
          .set('Authorization', `Bearer ${leadToken}`)
          .set('x-company-id', companyId);

        expect(verifyRes.status).toBe(200);
      }

      // Now attempt approval again — should succeed!
      const retryApproveRes = await request(app)
        .post(`/api/v1/deals/${blockedDealId}/approve`)
        .set('Authorization', `Bearer ${leadToken}`)
        .set('x-company-id', companyId)
        // Zero-deposit deals also need Rent Agreement + Work Order to be approved
        .send({ rentAgreementKey: 'docs/test-rent-agreement.pdf', workOrderKey: 'docs/test-work-order.pdf' });

      expect(retryApproveRes.status).toBe(200);
      expect(retryApproveRes.body.success).toBe(true);
      expect(retryApproveRes.body.deal.status).toBe('APPROVED');
    });
  });

  describe('Inventory Reservation & Delivery Challan Dispatch', () => {
    let testDealId: string;

    beforeAll(async () => {
      const cust = await prisma.customer.findFirst({ where: { companyId, customerCode: 'CUST-002' } }); // SAIGURU
      const deal = await prisma.rentalDeal.create({
        data: {
          companyId,
          customerId: cust!.id,
          dealNumber: `DEAL-DISP-${Date.now()}`,
          status: 'APPROVED',
          siteAddress: 'Vinode Wasti, Lakshmi Chowk, Pune',
          siteCity: 'Pune',
          siteState: 'Maharashtra',
          siteStateCode: '27',
          rentalStartDate: new Date('2026-10-01'),
          items: {
            create: [
              {
                materialId,
                requestedQty: 10,
                approvedQty: 10,
                agreedMonthlyRate: 75,
                agreedDailyRate: 3,
              },
            ],
          },
        },
      });
      testDealId = deal.id;
    });

    it('should transactionally reserve stock and prevent overselling', async () => {
      // 1. Valid reservation
      const res = await request(app)
        .post('/api/v1/inventory/reserve')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          items: [{ materialId, quantity: 10, ownership: 'OWNED' }],
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Check balance updated: reservedQty increased
      const bal = await prisma.stockBalance.findFirst({
        where: { companyId, materialId, ownership: 'OWNED' },
      });
      expect(bal?.reservedQty).toBeGreaterThanOrEqual(10);

      // 2. Overselling attempt (greater than available)
      const oversellRes = await request(app)
        .post('/api/v1/inventory/reserve')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          items: [{ materialId, quantity: 999999, ownership: 'OWNED' }],
        });

      expect(oversellRes.status).toBe(400);
      expect(oversellRes.body.message).toContain('Insufficient available stock');
    });

    it('should generate Delivery Challan and post stock movements to RENTED_OUT', async () => {
      const dcRes = await request(app)
        .post('/api/v1/delivery-challans')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          vehicleNumber: 'MH14JL5581',
          driverName: 'Somnath Kumbar',
          driverPhone: '9579580089',
          transporter: 'CUSTOMER VEHICLE',
          items: [
            {
              materialId,
              quantity: 10,
              ownership: 'OWNED',
              remarks: 'All New Material',
            },
          ],
        });

      expect(dcRes.status).toBe(201);
      expect(dcRes.body.success).toBe(true);
      expect(dcRes.body.deliveryChallan.challanNumber).toContain('DC/');

      // Two-step SOP: Acknowledge stamped copy & send to accounts to deduct yard stock
      const dcId = dcRes.body.deliveryChallan.id;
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

      // Verify stock balance moved to rentedOutQty
      const bal = await prisma.stockBalance.findFirst({
        where: { companyId, materialId, ownership: 'OWNED' },
      });
      expect(bal?.rentedOutQty).toBeGreaterThanOrEqual(10);

      // Verify deal status changed to ACTIVE_RENTAL or DISPATCHED
      const deal = await prisma.rentalDeal.findUnique({ where: { id: testDealId } });
      expect(['ACTIVE_RENTAL', 'DISPATCHED']).toContain(deal?.status);
    });

    it('should receive returns via Inward Challan and route damaged pieces to damage assessment', async () => {
      const inRes = await request(app)
        .post('/api/v1/returns')
        .set('Authorization', `Bearer ${storeToken}`)
        .set('x-company-id', companyId)
        .send({
          dealId: testDealId,
          vehicleNumber: 'MH12MV4065',
          driverName: 'Hanumant Kurhade',
          driverPhone: '8830468200',
          transporter: 'CUSTOMER VEHICLE',
          items: [
            {
              materialId,
              qtyAsPerDc: 10,
              receivedQty: 10,
              acceptedQty: 8,
              damagedQty: 2,
              missingQty: 0,
              inspectionRemarks: '2 pieces bent flange',
              repairCostPerUnit: 150,
              replaceCostPerUnit: 600,
            },
          ],
        });

      expect(inRes.status).toBe(201);
      expect(inRes.body.success).toBe(true);
      expect(inRes.body.inwardChallan.challanNumber).toContain('IN/');

      // Verify DamageAssessment created for 2 damaged units
      const da = await prisma.damageAssessment.findFirst({
        where: { dealId: testDealId, materialId },
      });
      expect(da).toBeDefined();
      expect(da?.quantityDamaged).toBe(2);
      expect(Number(da?.totalChargeable)).toBe(300); // 2 * 150
    });
  });

  describe('Rule A & Rule E — Monthly Rental Billing Engine & Accounts Workflow', () => {
    let billingDealId: string;

    beforeAll(async () => {
      const cust = await prisma.customer.findFirst({ where: { companyId, customerCode: 'CUST-001' } });
      const deal = await prisma.rentalDeal.create({
        data: {
          companyId,
          customerId: cust!.id,
          dealNumber: `DEAL-OCT-${Date.now()}`,
          status: 'ACTIVE_RENTAL',
          siteAddress: 'Hinjewadi Tech Park Phase 2',
          siteCity: 'Pune',
          siteState: 'Maharashtra',
          siteStateCode: '27',
          rentalStartDate: new Date('2026-10-01'),
          items: {
            create: [
              {
                materialId,
                requestedQty: 25,
                approvedQty: 25,
                dispatchedQty: 25,
                agreedMonthlyRate: 75,
                agreedDailyRate: 3,
              },
            ],
          },
          deliveryChallans: {
            create: {
              companyId,
              challanNumber: `DC-BILL-${Date.now()}`,
              challanDate: new Date('2026-10-01'),
              vehicleNumber: 'MH12AB1234',
              driverName: 'Ramesh',
              driverPhone: '9876543210',
              transporter: 'Buildrich Transport',
              siteAddress: 'Hinjewadi Tech Park Phase 2',
              isFinalized: true,
              items: {
                create: {
                  materialId,
                  quantity: 25,
                  uom: 'Nos',
                },
              },
            },
          },
        },
      });
      billingDealId = deal.id;
    });

    it('should calculate previous calendar month rental charges and generate DRAFT invoices only', async () => {
      // Run monthly billing for October 2026
      const billRes = await request(app)
        .post('/api/v1/billing/run')
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId)
        .send({
          year: 2026,
          month: 10,
          dealId: billingDealId,
        });

      expect(billRes.status).toBe(200);
      expect(billRes.body.success).toBe(true);
      expect(billRes.body.result.periodName).toBe('October 2026');
      expect(billRes.body.result.generatedInvoices.length).toBe(1);

      const inv = billRes.body.result.generatedInvoices[0];
      expect(inv.status).toBe('DRAFT');
      expect(inv.amountInWords).toContain('INR');
      expect(Number(inv.subtotal)).toBe(1875); // 25 * 75
    });

    it('should enforce idempotency and never create duplicate invoices on re-run (Rule A)', async () => {
      // Re-run the exact same billing job
      const rerunRes = await request(app)
        .post('/api/v1/billing/run')
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId)
        .send({
          year: 2026,
          month: 10,
          dealId: billingDealId,
        });

      expect(rerunRes.status).toBe(200);
      expect(rerunRes.body.success).toBe(true);
      // Duplicate protection: zero new invoices generated on re-run!
      expect(rerunRes.body.result.generatedCount).toBe(0);
      expect(rerunRes.body.result.skippedCount).toBe(1);
      expect(rerunRes.body.result.skippedDeals[0].reason).toContain('already exists');
    });

    it('should correctly calculate Indian GST and words conversion (Intra-state vs Inter-state)', () => {
      // Test Intra-state (MH 27 to MH 27)
      const intra = calculateGst(10000, '27', '27', 18);
      expect(intra.isInterState).toBe(false);
      expect(intra.cgstRate).toBe(9);
      expect(intra.cgstAmount).toBe(900);
      expect(intra.sgstRate).toBe(9);
      expect(intra.sgstAmount).toBe(900);
      expect(intra.igstAmount).toBe(0);
      expect(intra.totalAmount).toBe(11800);
      expect(numberToIndianWords(11800)).toBe('INR Eleven Thousand Eight Hundred Only');

      // Test Inter-state (MH 27 to TN 33 matching Aaraa Infras reference PDF)
      const inter = calculateGst(3225, '27', '33', 18);
      expect(inter.isInterState).toBe(true);
      expect(inter.cgstAmount).toBe(0);
      expect(inter.sgstAmount).toBe(0);
      expect(inter.igstRate).toBe(18);
      expect(inter.igstAmount).toBe(580.5);
      expect(inter.roundOff).toBe(0.5);
      expect(inter.totalAmount).toBe(3806);
      expect(numberToIndianWords(3806)).toBe('INR Three Thousand Eight Hundred Six Only');
    });

    it('should follow Rule E lifecycle: DRAFT -> APPROVED -> ISSUED', async () => {
      const draftInv = await prisma.invoice.findFirst({
        where: { companyId, status: 'DRAFT' },
      });

      if (!draftInv) return;

      // 1. Accounts Approves
      const approveRes = await request(app)
        .post(`/api/v1/invoices/${draftInv.id}/approve`)
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId);

      expect(approveRes.status).toBe(200);
      expect(approveRes.body.invoice.status).toBe('APPROVED');

      // 2. Accounts Issues
      const issueRes = await request(app)
        .post(`/api/v1/invoices/${draftInv.id}/issue`)
        .set('Authorization', `Bearer ${accountsToken}`)
        .set('x-company-id', companyId);

      expect(issueRes.status).toBe(200);
      expect(issueRes.body.invoice.status).toBe('ISSUED');
      expect(issueRes.body.invoice.issuedAt).toBeDefined();
    });
  });
});
