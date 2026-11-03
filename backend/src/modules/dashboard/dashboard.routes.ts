import { Router } from 'express';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { MaterialOwnership, InvoiceStatus, DealStatus } from '@prisma/client';

export const dashboardRouter = Router();

// GET /api/v1/dashboard/metrics
dashboardRouter.get('/metrics', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;

    // 1. Leads Analytics
    const [totalLeads, newLeads, wonLeads, leadsDueToday] = await Promise.all([
      prisma.lead.count({ where: { companyId } }),
      prisma.lead.count({ where: { companyId, status: 'NEW' } }),
      prisma.lead.count({ where: { companyId, status: 'WON' } }),
      prisma.lead.count({
        where: {
          companyId,
          followUpDate: {
            gte: new Date(new Date().setHours(0, 0, 0, 0)),
            lte: new Date(new Date().setHours(23, 59, 59, 999)),
          },
        },
      }),
    ]);

    // 2. Rental Deals Analytics
    const [activeDeals, docsPendingDeals, stockCheckDeals, totalDeals] = await Promise.all([
      prisma.rentalDeal.count({
        where: {
          companyId,
          status: { in: [DealStatus.ACTIVE_RENTAL, DealStatus.PARTIALLY_DISPATCHED, DealStatus.PARTIALLY_RETURNED] },
        },
      }),
      prisma.rentalDeal.count({ where: { companyId, status: DealStatus.DOCUMENTS_PENDING } }),
      prisma.rentalDeal.count({ where: { companyId, status: DealStatus.STOCK_CHECK } }),
      prisma.rentalDeal.count({ where: { companyId } }),
    ]);

    // 3. Inventory Stock Analytics (Strictly Separated Rule B)
    const stockBalances = await prisma.stockBalance.findMany({
      where: { companyId },
    });

    let companyOwnedAvailable = 0;
    let companyOwnedReserved = 0;
    let companyOwnedRentedOut = 0;
    let companyOwnedDamaged = 0;

    let supplierOwnedAtYard = 0;
    let supplierOwnedAtCustomerSites = 0;

    for (const b of stockBalances) {
      if (b.ownership === MaterialOwnership.OWNED) {
        companyOwnedAvailable += b.availableQty;
        companyOwnedReserved += b.reservedQty;
        companyOwnedRentedOut += b.rentedOutQty;
        companyOwnedDamaged += b.damagedQty;
      } else {
        supplierOwnedAtYard += b.availableQty;
        supplierOwnedAtCustomerSites += b.rentedOutQty;
      }
    }

    // 4. Accounts & Billing Analytics
    const [draftInvoicesCount, approvedInvoicesCount, issuedInvoicesCount, allInvoices] = await Promise.all([
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.DRAFT } }),
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.APPROVED } }),
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.ISSUED } }),
      prisma.invoice.findMany({
        where: { companyId, status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] } },
        select: { outstandingAmount: true, totalAmount: true, paidAmount: true },
      }),
    ]);

    const totalReceivables = allInvoices.reduce((sum, inv) => sum + Number(inv.outstandingAmount), 0);
    const totalIssuedValue = allInvoices.reduce((sum, inv) => sum + Number(inv.totalAmount), 0);
    const totalCollected = allInvoices.reduce((sum, inv) => sum + Number(inv.paidAmount), 0);

    // 5. SOP Role-Specific Action Queues
    const [
      pendingQuotationsCount,
      dealsAwaitingAdvanceCount,
      approvedDealsAwaitingDcCount,
      dcPendingAckCount,
      invoicesAwaitingDistributionCount,
      pendingCommitmentsCount,
    ] = await Promise.all([
      prisma.quotation.count({ where: { companyId, status: 'DRAFT' } }),
      prisma.rentalDeal.count({
        where: {
          companyId,
          securityDeposit: { gt: 0 },
          isAdvanceVerified: false,
        },
      }),
      prisma.rentalDeal.count({
        where: {
          companyId,
          status: { in: [DealStatus.APPROVED, DealStatus.STOCK_CONFIRMED] },
        },
      }),
      prisma.deliveryChallan.count({
        where: {
          companyId,
          ackStatus: 'PENDING_ACK',
        },
      }),
      prisma.invoice.count({
        where: {
          companyId,
          status: InvoiceStatus.ISSUED,
          sharingStatus: 'NOT_SHARED',
        },
      }),
      prisma.recoveryActivity.count({
        where: {
          companyId,
          commitmentDate: { not: null },
          isCommitmentMet: false,
        },
      }),
    ]);

    // 6. Recent Activity
    const recentActivities = await prisma.auditLog.findMany({
      where: { companyId },
      include: { user: true },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });

    return res.json({
      success: true,
      metrics: {
        roleQueues: {
          rentalLead: {
            newLeadsToContact: newLeads,
            followUpsDueToday: leadsDueToday,
            draftQuotations: pendingQuotationsCount,
            dealsPendingDocs: docsPendingDeals,
          },
          store: {
            approvedDealsToDispatch: approvedDealsAwaitingDcCount,
            dcAwaitingStampedAck: dcPendingAckCount,
            damagedMaterialInYard: companyOwnedDamaged,
          },
          accounts: {
            dealsAwaitingAdvanceVerification: dealsAwaitingAdvanceCount,
            draftInvoicesToReview: draftInvoicesCount,
            approvedInvoicesToIssue: approvedInvoicesCount,
            issuedInvoicesToDistribute: invoicesAwaitingDistributionCount,
            pendingRecoveryCommitments: pendingCommitmentsCount,
          },
        },
        leads: {
          total: totalLeads,
          new: newLeads,
          won: wonLeads,
          followUpsDue: leadsDueToday,
          conversionRate: totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 100) : 0,
        },
        deals: {
          total: totalDeals,
          active: activeDeals,
          pendingDocuments: docsPendingDeals,
          pendingStock: stockCheckDeals,
        },
        inventory: {
          companyOwned: {
            available: companyOwnedAvailable,
            reserved: companyOwnedReserved,
            rentedOut: companyOwnedRentedOut,
            damaged: companyOwnedDamaged,
            totalPhysicalYard: companyOwnedAvailable + companyOwnedReserved + companyOwnedDamaged,
          },
          supplierOwned: {
            atYard: supplierOwnedAtYard,
            atCustomerSites: supplierOwnedAtCustomerSites,
            totalSupplierStock: supplierOwnedAtYard + supplierOwnedAtCustomerSites,
          },
        },
        accounts: {
          draftsAwaitingReview: draftInvoicesCount,
          approvedAwaitingIssue: approvedInvoicesCount,
          issuedInvoicesCount,
          totalOutstandingReceivables: totalReceivables,
          totalIssuedValue,
          totalCollected,
        },
        recentActivities: recentActivities.map((a) => ({
          id: a.id,
          action: a.action,
          entityType: a.entityType,
          reason: a.reason,
          userName: a.user?.name || 'System',
          createdAt: a.createdAt,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

