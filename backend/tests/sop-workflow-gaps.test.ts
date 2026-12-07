import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/common/prisma.js';
import { DealStatus, MaterialOwnership } from '@prisma/client';

describe('SOP Workflow & Gap Analysis Integration Tests (G-01 through G-08)', () => {
  let adminToken: string;
  let leadToken: string;
  let storeToken: string;
  let accountsToken: string;
  let companyId: string;
  let customerId: string;
  let materialId: string;
  let quotationId: string;
  let dealId: string;
  let challanId: string;
  let invoiceId: string;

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

    // Find seeded customer and material
    const cust = await prisma.customer.findFirst({ where: { companyId } });
    customerId = cust!.id;

    const mat = await prisma.material.findFirst({ where: { companyId, code: 'MAT-004' } });
    materialId = mat!.id;
  });

  // -------------------------------------------------------------------------
  // G-01: Quotation Lifecycle & Generation
  // -------------------------------------------------------------------------
  describe('G-01: Quotations & Commercial Rate Proposals', () => {
    it('should create a formal quotation with material rates, transport, and 18% GST', async () => {
      const res = await request(app)
        .post('/api/v1/quotations')
        .set('Authorization', `Bearer ${leadToken}`)
        .send({
          customerId,
          siteAddress: 'Hinjewadi Phase 2, Pune',
          tenureDurationDays: 30,
          validUntilDays: 15,
          estimatedTransport: 2500,
          advanceDepositRequired: 5000,
          items: [
            {
              materialId,
              quantity: 20,
              proposedMonthlyRate: 50,
              proposedDailyRate: 1.67,
              remarks: 'Standard Cross Bracing',
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quotationNumber).toMatch(/^QUO-26-27-\d{4}$/);
      expect(Number(res.body.data.subtotal)).toBe(1000); // 20 * 50
      expect(Number(res.body.data.estimatedTransport)).toBe(2500);
      // Taxable: 1000 + 2500 = 3500. GST: 3500 * 0.18 = 630. Total: 4130
      expect(Number(res.body.data.totalEstimatedAmount)).toBe(4130);
      quotationId = res.body.data.id;
    });

    it('should allow client acceptance of quotation', async () => {
      const res = await request(app)
        .post(`/api/v1/quotations/${quotationId}/accept`)
        .set('Authorization', `Bearer ${leadToken}`)
        .send({});

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // G-02: Security Cheque & PDC Register
  // -------------------------------------------------------------------------
  describe('G-02: Security Cheques & PDCs Safe Custody', () => {
    let chequeId: string;

    it('should record a signed blank security cheque into Safe Custody', async () => {
      const res = await request(app)
        .post('/api/v1/cheques')
        .set('Authorization', `Bearer ${leadToken}`)
        .send({
          customerId,
          chequeNumber: '009841',
          bankName: 'HDFC Bank, Kothrud',
          chequeType: 'SECURITY_BLANK',
          isStampedAndSigned: true,
          notes: 'Signed and stamped with company seal as per SOP Step 7',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('IN_SAFE');
      chequeId = res.body.data.id;
    });

    it('should allow accounts to update cheque status to DEPOSITED and CLEARED', async () => {
      const res = await request(app)
        .patch(`/api/v1/cheques/${chequeId}/status`)
        .set('Authorization', `Bearer ${accountsToken}`)
        .send({
          status: 'CLEARED',
          notes: 'Clearance confirmed in company HDFC account',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CLEARED');
      expect(res.body.data.clearanceDate).toBeDefined();
    });
  });

  // -------------------------------------------------------------------------
  // G-03: Advance Payment Verification Barrier
  // -------------------------------------------------------------------------
  describe('G-03: Advance Payment Verification Gate Before Material Dispatch', () => {
    beforeAll(async () => {
      // Create a deal with security deposit > 0 and documents verified
      const count = await prisma.rentalDeal.count({ where: { companyId } });
      const deal = await prisma.rentalDeal.create({
        data: {
          companyId,
          customerId,
          dealNumber: `DEAL-ADV-TEST-${count + 1}`,
          status: DealStatus.APPROVED,
          siteAddress: 'Test Site, Pune',
          siteCity: 'Pune',
          siteState: 'Maharashtra',
          siteStateCode: '27',
          rentalStartDate: new Date(),
          securityDeposit: 15000, // Requires 1-month advance deposit
          isAdvanceVerified: false, // NOT YET VERIFIED
          items: {
            create: [
              {
                materialId,
                requestedQty: 10,
                approvedQty: 10,
                agreedMonthlyRate: 60,
                agreedDailyRate: 2,
              },
            ],
          },
        },
      });
      dealId = deal.id;
    });

    it('should strictly BLOCK delivery challan creation if advance payment is not verified', async () => {
      const res = await request(app)
        .post('/api/v1/delivery-challans')
        .set('Authorization', `Bearer ${storeToken}`)
        .send({
          dealId,
          vehicleNumber: 'MH-12-AB-9999',
          driverName: 'Suresh Kumar',
          driverPhone: '9876543210',
          transporter: 'Buildrich Logistics',
          items: [
            {
              materialId,
              quantity: 10,
              ownership: MaterialOwnership.OWNED,
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('BLOCKED by SOP Step 8');
    });

    it('should allow Accounts to verify 1-month advance deposit', async () => {
      const res = await request(app)
        .post(`/api/v1/deals/${dealId}/verify-advance`)
        .set('Authorization', `Bearer ${accountsToken}`)
        .send({ depositUtrNumber: 'UTR-TEST-000123' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.deal.isAdvanceVerified).toBe(true);
    });

    it('should allow Store to dispatch material once advance payment is verified', async () => {
      const res = await request(app)
        .post('/api/v1/delivery-challans')
        .set('Authorization', `Bearer ${storeToken}`)
        .send({
          dealId,
          vehicleNumber: 'MH-12-AB-9999',
          driverName: 'Suresh Kumar',
          driverPhone: '9876543210',
          transporter: 'Buildrich Logistics',
          items: [
            {
              materialId,
              quantity: 10,
              ownership: MaterialOwnership.OWNED,
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      challanId = res.body.deliveryChallan.id;
    });
  });

  // -------------------------------------------------------------------------
  // G-04: Delivery Challan Stamping & Acknowledgment
  // -------------------------------------------------------------------------
  describe('G-04: Delivery Challan Acknowledgment Tracking (SOP Steps 11 & 12)', () => {
    it('should record driver sign-off / customer stamped copy receipt', async () => {
      const res = await request(app)
        .patch(`/api/v1/delivery-challans/${challanId}/acknowledge`)
        .set('Authorization', `Bearer ${storeToken}`)
        .send({
          ackStatus: 'STAMPED_COPY_RECEIVED',
          customerSignName: 'Gajanan Patil (Site Head)',
          stampedCopyUrl: 'DC_stamped_scan_01.pdf',
          dispatchEmailSent: true,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.deliveryChallan.ackStatus).toBe('STAMPED_COPY_RECEIVED');
      expect(res.body.deliveryChallan.customerSignName).toBe('Gajanan Patil (Site Head)');
      expect(res.body.deliveryChallan.dispatchEmailSent).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // G-05: Invoice Distribution Tracking
  // -------------------------------------------------------------------------
  describe('G-05: Invoice Distribution Tracker (SOP Steps 18–23)', () => {
    beforeAll(async () => {
      // Find an issued invoice or issue one
      let inv = await prisma.invoice.findFirst({
        where: { companyId, status: 'ISSUED' },
      });
      if (!inv) {
        inv = await prisma.invoice.create({
          data: {
            companyId,
            customerId,
            dealId,
            invoiceNumber: `TEST-INV-${Date.now()}`,
            dueDate: new Date(),
            billingPeriodStart: new Date('2026-10-01'),
            billingPeriodEnd: new Date('2026-10-31'),
            rentalDays: 31,
            status: 'ISSUED',
            subtotal: 5000,
            taxableAmount: 5000,
            totalTaxAmount: 900,
            totalAmount: 5900,
            outstandingAmount: 5900,
            amountInWords: 'Five Thousand Nine Hundred Rupees Only',
          },
        });
      }
      invoiceId = inv.id;
    });

    it('should record courier tracking with AWB docket number and dispatch date', async () => {
      const res = await request(app)
        .post(`/api/v1/invoices/${invoiceId}/distribution`)
        .set('Authorization', `Bearer ${accountsToken}`)
        .send({
          distributionMode: 'COURIER',
          courierName: 'DTDC Courier',
          docketNumber: 'D384918292',
          courierDate: '2026-10-29',
          deliveryDate: '2026-10-31',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.invoice.distributionMode).toBe('COURIER');
      expect(res.body.invoice.docketNumber).toBe('D384918292');
      expect(res.body.invoice.sharingStatus).toBe('SENT_BY_COURIER');
    });
  });

  // -------------------------------------------------------------------------
  // G-06: Recovery Follow-up & Site Visit Tracker
  // -------------------------------------------------------------------------
  describe('G-06: Recovery Activities & Client Payment Commitments (SOP Steps 24 & 25)', () => {
    let activityId: string;

    it('should log a site visit discussion and payment commitment', async () => {
      const res = await request(app)
        .post('/api/v1/recovery')
        .set('Authorization', `Bearer ${leadToken}`)
        .send({
          customerId,
          invoiceId,
          activityType: 'SITE_VISIT',
          contactPerson: 'Accounts Manager Mr. Shinde',
          phone: '9822012345',
          discussedSummary: 'Met at client office. Client committed to clear invoice by Friday via NEFT.',
          commitmentDate: '2026-11-05',
          commitmentAmount: 5900,
          nextFollowUpDate: '2026-11-06',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.commitmentAmount).toBe('5900');
      activityId = res.body.data.id;
    });

    it('should mark a payment commitment as met once payment is collected', async () => {
      const res = await request(app)
        .patch(`/api/v1/recovery/${activityId}/commitment`)
        .set('Authorization', `Bearer ${accountsToken}`)
        .send({ isCommitmentMet: true });

      expect(res.status).toBe(200);
      expect(res.body.data.isCommitmentMet).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // G-07: Stock Reconciliation vs Challan Book
  // -------------------------------------------------------------------------
  describe('G-07: Month-End Stock vs Challan Book Reconciliation (SOP Step 15)', () => {
    it('should return real-time reconciliation balances', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/reconciliation')
        .set('Authorization', `Bearer ${storeToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.currentSummary.totalPhysicalQty).toBeGreaterThanOrEqual(0);
      expect(res.body.currentSummary.totalDcDispatchedQty).toBeGreaterThanOrEqual(0);
      expect(res.body.currentSummary.reconciliationStatus).toBeDefined();
    });

    it('should record month-end reconciliation log into database', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/reconciliation')
        .set('Authorization', `Bearer ${storeToken}`)
        .send({
          reconciledMonth: '2026-10',
          remarks: 'Month-end physical yard count matched with Challan book.',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.reconciliation.reconciledMonth).toBe('2026-10');
    });
  });

  // -------------------------------------------------------------------------
  // G-08: Role-Specific Action Queues
  // -------------------------------------------------------------------------
  describe('G-08: Role-Specific Action Queues on Dashboard', () => {
    it('should return roleQueues for rentalLead, store, and accounts', async () => {
      const res = await request(app)
        .get('/api/v1/dashboard/metrics')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.metrics.roleQueues).toBeDefined();
      expect(res.body.metrics.roleQueues.rentalLead).toBeDefined();
      expect(res.body.metrics.roleQueues.store).toBeDefined();
      expect(res.body.metrics.roleQueues.accounts).toBeDefined();
    });
  });
});

