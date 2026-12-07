import { Router } from 'express';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { MaterialOwnership, InvoiceStatus, DealStatus } from '@prisma/client';
import { getCommercialsReviewMap } from '../../common/commercials.js';

export const dashboardRouter = Router();

// GET /api/v1/dashboard/metrics
dashboardRouter.get('/metrics', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0));
    const todayEnd = new Date(new Date().setHours(23, 59, 59, 999));

    // All independent queries run in ONE parallel batch (previously 6 sequential round-trips).
    // Aggregations are pushed into PostgreSQL instead of loading every row into Node.
    const [
      // 1. Leads
      totalLeads,
      newLeads,
      wonLeads,
      leadsDueToday,
      // 2. Deals
      activeDeals,
      docsPendingDeals,
      stockCheckDeals,
      totalDeals,
      // 3. Inventory (Rule B: owned vs supplier stock strictly separated)
      stockByOwnership,
      // 4. Accounts
      draftInvoicesCount,
      approvedInvoicesCount,
      issuedInvoicesCount,
      receivablesAgg,
      // 5. SOP role queues
      pendingQuotationsCount,
      dealsAwaitingAdvanceCount,
      approvedDealsAwaitingDcCount,
      dcPendingAckCount,
      invoicesAwaitingDistributionCount,
      pendingCommitmentsCount,
      // 6. Recent activity
      recentActivities,
    ] = await Promise.all([
      prisma.lead.count({ where: { companyId } }),
      prisma.lead.count({ where: { companyId, status: 'NEW' } }),
      prisma.lead.count({ where: { companyId, status: 'WON' } }),
      prisma.lead.count({ where: { companyId, followUpDate: { gte: todayStart, lte: todayEnd } } }),

      prisma.rentalDeal.count({
        where: {
          companyId,
          status: { in: [DealStatus.ACTIVE_RENTAL, DealStatus.PARTIALLY_DISPATCHED, DealStatus.PARTIALLY_RETURNED] },
        },
      }),
      prisma.rentalDeal.count({ where: { companyId, status: DealStatus.DOCUMENTS_PENDING } }),
      prisma.rentalDeal.count({ where: { companyId, status: DealStatus.STOCK_CHECK } }),
      prisma.rentalDeal.count({ where: { companyId } }),

      prisma.stockBalance.groupBy({
        by: ['ownership'],
        where: { companyId },
        _sum: { availableQty: true, reservedQty: true, rentedOutQty: true, damagedQty: true },
      }),

      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.DRAFT } }),
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.APPROVED } }),
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.ISSUED } }),
      prisma.invoice.aggregate({
        where: { companyId, status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] } },
        _sum: { outstandingAmount: true, totalAmount: true, paidAmount: true },
      }),

      prisma.quotation.count({ where: { companyId, status: 'DRAFT' } }),
      prisma.rentalDeal.count({ where: { companyId, securityDeposit: { gt: 0 }, isAdvanceVerified: false } }),
      prisma.rentalDeal.count({
        where: { companyId, status: { in: [DealStatus.APPROVED, DealStatus.STOCK_CONFIRMED] } },
      }),
      prisma.deliveryChallan.count({ where: { companyId, ackStatus: 'PENDING_ACK' } }),
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.ISSUED, sharingStatus: 'NOT_SHARED' } }),
      prisma.recoveryActivity.count({
        where: { companyId, commitmentDate: { not: null }, isCommitmentMet: false },
      }),

      prisma.auditLog.findMany({
        where: { companyId },
        select: {
          id: true,
          action: true,
          entityType: true,
          reason: true,
          createdAt: true,
          user: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
    ]);

    let companyOwnedAvailable = 0;
    let companyOwnedReserved = 0;
    let companyOwnedRentedOut = 0;
    let companyOwnedDamaged = 0;
    let supplierOwnedAtYard = 0;
    let supplierOwnedAtCustomerSites = 0;

    for (const g of stockByOwnership) {
      if (g.ownership === MaterialOwnership.OWNED) {
        companyOwnedAvailable += g._sum.availableQty || 0;
        companyOwnedReserved += g._sum.reservedQty || 0;
        companyOwnedRentedOut += g._sum.rentedOutQty || 0;
        companyOwnedDamaged += g._sum.damagedQty || 0;
      } else {
        supplierOwnedAtYard += g._sum.availableQty || 0;
        supplierOwnedAtCustomerSites += g._sum.rentedOutQty || 0;
      }
    }

    const totalReceivables = Number(receivablesAgg._sum.outstandingAmount || 0);
    const totalIssuedValue = Number(receivablesAgg._sum.totalAmount || 0);
    const totalCollected = Number(receivablesAgg._sum.paidAmount || 0);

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

// GET /api/v1/dashboard/notifications
// Real-time dynamic notifications for missed deadlines, overdue tasks, and operational action items
dashboardRouter.get('/notifications', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;
    const now = new Date();
    const notifications: Array<{
      id: string;
      type: 'MISSED_DEADLINE' | 'OVERDUE_PAYMENT' | 'MISSED_FOLLOWUP' | 'PENDING_DISPATCH' | 'MISSING_STAMP' | 'KYC_PENDING' | 'PENDING_ACTION';
      category: 'PAYMENT' | 'RECOVERY' | 'LEAD' | 'DISPATCH' | 'CHALLAN' | 'ACCOUNTS' | 'DOCUMENTS';
      severity: 'critical' | 'warning' | 'info';
      title: string;
      message: string;
      overdueText: string;
      deadline?: string | null;
      link: string;
      actionLabel: string;
      createdAt: string;
    }> = [];

    const customerName = { select: { legalName: true } } as const;

    // All notification sources are independent: fetch them in parallel and only
    // select the columns the messages need (previously 7+N sequential queries
    // pulling full customer/deal/invoice rows).
    const [
      missedCommitments,
      overdueInvoices,
      undistributedInvoices,
      overdueLeads,
      delayedDispatches,
      pendingStampedChallans,
      dealsInAccounts,
    ] = await Promise.all([
      // 1. Missed Recovery Payment Commitments (SOP 24)
      prisma.recoveryActivity.findMany({
        where: { companyId, commitmentDate: { lt: now }, isCommitmentMet: false },
        select: {
          id: true,
          commitmentDate: true,
          commitmentAmount: true,
          discussedSummary: true,
          createdAt: true,
          customer: customerName,
        },
        orderBy: { commitmentDate: 'asc' },
      }),
      // 2. Overdue / Due Invoices (Rule E)
      prisma.invoice.findMany({
        where: {
          companyId,
          status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
          outstandingAmount: { gt: 0 },
          dueDate: { lt: now },
        },
        select: {
          id: true,
          invoiceNumber: true,
          dueDate: true,
          outstandingAmount: true,
          createdAt: true,
          customer: customerName,
          deal: { select: { siteAddress: true } },
        },
        orderBy: { dueDate: 'asc' },
      }),
      // 3. Undistributed Invoices (SOP 18)
      prisma.invoice.findMany({
        where: { companyId, status: InvoiceStatus.ISSUED, distributionMode: null },
        select: { id: true, invoiceNumber: true, issuedAt: true, createdAt: true, customer: customerName },
        orderBy: { issuedAt: 'asc' },
      }),
      // 4. Overdue Leads (SOP 1)
      prisma.lead.findMany({
        where: {
          companyId,
          OR: [
            { status: 'NEW', createdAt: { lt: new Date(Date.now() - 30 * 60 * 1000) } },
            { followUpDate: { lt: now }, status: { in: ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT', 'NEGOTIATION'] } },
          ],
        },
        select: {
          id: true,
          status: true,
          leadNumber: true,
          customerName: true,
          contactPhone: true,
          followUpDate: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
        take: 8,
      }),
      // 5. Missed Dispatch Start Date / Pending Deliveries
      prisma.rentalDeal.findMany({
        where: {
          companyId,
          status: { in: [DealStatus.APPROVED, DealStatus.STOCK_CONFIRMED, DealStatus.READY_FOR_DISPATCH] },
          rentalStartDate: { lte: now },
        },
        select: { id: true, dealNumber: true, siteAddress: true, rentalStartDate: true, createdAt: true, customer: customerName },
        orderBy: { rentalStartDate: 'asc' },
        take: 8,
      }),
      // 6. DCs Awaiting Customer Signed & Stamped Copy (SOP 11)
      prisma.deliveryChallan.findMany({
        where: { companyId, ackStatus: 'PENDING_ACK' },
        select: {
          id: true,
          challanNumber: true,
          challanDate: true,
          createdAt: true,
          deal: { select: { customer: customerName } },
        },
        orderBy: { challanDate: 'asc' },
        take: 8,
      }),
      // 7. Deals handed to Accounts (commercials review checked below in one batch)
      prisma.rentalDeal.findMany({
        where: { companyId, isSentToAccounts: true },
        select: { id: true, dealNumber: true, sentToAccountsAt: true, updatedAt: true, customer: customerName },
      }),
    ]);

    const commercialsMap = await getCommercialsReviewMap(
      companyId,
      dealsInAccounts.map((d) => d.id)
    );

    for (const c of missedCommitments) {
      const commitDate = new Date(c.commitmentDate!);
      const daysPassed = Math.max(1, Math.floor((now.getTime() - commitDate.getTime()) / (1000 * 60 * 60 * 24)));
      const amtStr = c.commitmentAmount ? `₹ ${Number(c.commitmentAmount).toLocaleString('en-IN')}` : 'promised dues';
      notifications.push({
        id: `missed-commit-${c.id}`,
        type: 'MISSED_DEADLINE',
        category: 'RECOVERY',
        severity: 'critical',
        title: `Missed Payment Commitment: ${c.customer.legalName}`,
        message: `Client promised to clear ${amtStr} by ${commitDate.toLocaleDateString('en-GB')}${c.discussedSummary ? ` ("${c.discussedSummary}")` : ''}, but payment was not received!`,
        overdueText: `Missed by ${daysPassed} day${daysPassed > 1 ? 's' : ''}`,
        deadline: commitDate.toISOString(),
        link: '/invoices',
        actionLabel: 'Take Follow-up',
        createdAt: c.createdAt.toISOString(),
      });
    }

    for (const inv of overdueInvoices) {
      const dueDate = new Date(inv.dueDate);
      const daysOverdue = Math.max(1, Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)));
      notifications.push({
        id: `overdue-inv-${inv.id}`,
        type: 'OVERDUE_PAYMENT',
        category: 'PAYMENT',
        severity: 'critical',
        title: `Overdue Invoice: ${inv.invoiceNumber}`,
        message: `Invoice for ${inv.customer.legalName} (${inv.deal?.siteAddress || 'Site'}) of ₹ ${Number(inv.outstandingAmount).toLocaleString('en-IN')} was due on ${dueDate.toLocaleDateString('en-GB')}.`,
        overdueText: `${daysOverdue} day${daysOverdue > 1 ? 's' : ''} overdue`,
        deadline: dueDate.toISOString(),
        link: '/invoices',
        actionLabel: 'Collect Payment',
        createdAt: inv.createdAt.toISOString(),
      });
    }

    for (const inv of undistributedInvoices) {
      const issuedDate = inv.issuedAt ? new Date(inv.issuedAt) : new Date(inv.createdAt);
      const daysIssued = Math.max(0, Math.floor((now.getTime() - issuedDate.getTime()) / (1000 * 60 * 60 * 24)));
      notifications.push({
        id: `undistributed-inv-${inv.id}`,
        type: 'PENDING_ACTION',
        category: 'PAYMENT',
        severity: daysIssued > 2 ? 'warning' : 'info',
        title: `Undistributed Invoice: ${inv.invoiceNumber}`,
        message: `Tax invoice issued on ${issuedDate.toLocaleDateString('en-GB')} has not been shared or dispatched via Courier/Email to ${inv.customer.legalName}.`,
        overdueText: daysIssued > 0 ? `Pending ${daysIssued}d` : 'Action Required',
        deadline: null,
        link: '/invoices',
        actionLabel: 'Distribute Invoice',
        createdAt: issuedDate.toISOString(),
      });
    }

    for (const lead of overdueLeads) {
      const isNew = lead.status === 'NEW';
      notifications.push({
        id: `lead-tat-${lead.id}`,
        type: 'MISSED_FOLLOWUP',
        category: 'LEAD',
        severity: 'warning',
        title: isNew ? `Missed Lead Contact SLA: ${lead.customerName || lead.leadNumber}` : `Missed Lead Follow-up: ${lead.customerName}`,
        message: isNew
          ? `Inquiry ${lead.leadNumber} received on ${new Date(lead.createdAt).toLocaleDateString('en-GB')} has exceeded the 10-minute first-contact SLA.`
          : `Scheduled follow-up for prospect ${lead.customerName} (${lead.contactPhone}) was due on ${lead.followUpDate ? new Date(lead.followUpDate).toLocaleDateString('en-GB') : ''} and was missed.`,
        overdueText: isNew ? 'SLA Exceeded' : 'Follow-up Missed',
        deadline: lead.followUpDate ? new Date(lead.followUpDate).toISOString() : lead.createdAt.toISOString(),
        link: '/leads',
        actionLabel: 'Contact Lead',
        createdAt: lead.createdAt.toISOString(),
      });
    }

    for (const deal of delayedDispatches) {
      const startDate = new Date(deal.rentalStartDate);
      const daysPassed = Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
      notifications.push({
        id: `delayed-dispatch-${deal.id}`,
        type: 'PENDING_DISPATCH',
        category: 'DISPATCH',
        severity: daysPassed > 1 ? 'critical' : 'warning',
        title: `Missed Dispatch Deadline: ${deal.dealNumber}`,
        message: `Deal for ${deal.customer.legalName} at ${deal.siteAddress} was scheduled to start rental on ${startDate.toLocaleDateString('en-GB')}. Delivery challan not yet dispatched!`,
        overdueText: daysPassed > 0 ? `Delayed by ${daysPassed}d` : 'Due Today',
        deadline: startDate.toISOString(),
        link: '/deals',
        actionLabel: 'Process Dispatch',
        createdAt: deal.createdAt.toISOString(),
      });
    }

    for (const dc of pendingStampedChallans) {
      const dcDate = new Date(dc.challanDate);
      const daysPending = Math.max(0, Math.floor((now.getTime() - dcDate.getTime()) / (1000 * 60 * 60 * 24)));
      notifications.push({
        id: `pending-stamp-${dc.id}`,
        type: 'MISSING_STAMP',
        category: 'CHALLAN',
        severity: daysPending > 2 ? 'warning' : 'info',
        title: `Pending Customer Stamp: ${dc.challanNumber}`,
        message: `Delivery Challan for ${dc.deal.customer.legalName} dispatched on ${dcDate.toLocaleDateString('en-GB')}. Signed & stamped copy is required before Accounts handover.`,
        overdueText: daysPending > 0 ? `Pending ${daysPending}d` : 'Stamp Needed',
        deadline: null,
        link: '/deals',
        actionLabel: 'Upload Stamped DC',
        createdAt: dc.createdAt.toISOString(),
      });
    }

    for (const deal of dealsInAccounts) {
      if (!commercialsMap.has(deal.id)) {
        notifications.push({
          id: `pending-commercials-${deal.id}`,
          type: 'PENDING_ACTION',
          category: 'ACCOUNTS',
          severity: 'warning',
          title: `Commercials Review Pending: ${deal.dealNumber}`,
          message: `Store has handed over ${deal.customer.legalName}. Review agreed rental rates, start date, and billing cycle before invoicing.`,
          overdueText: 'Review Required',
          deadline: null,
          link: '/deals',
          actionLabel: 'Review Terms',
          createdAt: (deal.sentToAccountsAt || deal.updatedAt).toISOString(),
        });
      }
    }

    // Sort notifications: critical first, then warning, then info, sorted by date
    const severityOrder = { critical: 0, warning: 1, info: 2 };
    notifications.sort((a, b) => {
      const sevDiff = severityOrder[a.severity] - severityOrder[b.severity];
      if (sevDiff !== 0) return sevDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const criticalCount = notifications.filter((n) => n.severity === 'critical').length;
    const warningCount = notifications.filter((n) => n.severity === 'warning').length;

    return res.json({
      success: true,
      notifications,
      summary: {
        total: notifications.length,
        critical: criticalCount,
        warning: warningCount,
      },
    });
  } catch (error) {
    next(error);
  }
});

