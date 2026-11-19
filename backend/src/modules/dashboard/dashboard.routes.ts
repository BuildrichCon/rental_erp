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

    // 1. Missed Recovery Payment Commitments (SOP 24)
    const missedCommitments = await prisma.recoveryActivity.findMany({
      where: {
        companyId,
        commitmentDate: { lt: now },
        isCommitmentMet: false,
      },
      include: { customer: true, invoice: true, deal: true },
      orderBy: { commitmentDate: 'asc' },
    });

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

    // 2. Overdue / Due Invoices (Rule E)
    const overdueInvoices = await prisma.invoice.findMany({
      where: {
        companyId,
        status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
        outstandingAmount: { gt: 0 },
        dueDate: { lt: now },
      },
      include: { customer: true, deal: true },
      orderBy: { dueDate: 'asc' },
    });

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

    // 3. Undistributed Invoices (SOP 18 - Issued but neither sent by email nor courier)
    const undistributedInvoices = await prisma.invoice.findMany({
      where: {
        companyId,
        status: InvoiceStatus.ISSUED,
        distributionMode: null,
      },
      include: { customer: true },
      orderBy: { issuedAt: 'asc' },
    });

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

    // 4. Overdue Leads (SOP 1 - Exceeded 10 min contact TAT or missed scheduled follow-up)
    const overdueLeads = await prisma.lead.findMany({
      where: {
        companyId,
        OR: [
          { status: 'NEW', createdAt: { lt: new Date(Date.now() - 30 * 60 * 1000) } },
          { followUpDate: { lt: now }, status: { in: ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT', 'NEGOTIATION'] } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: 8,
    });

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

    // 5. Missed Dispatch Start Date / Pending Deliveries
    const delayedDispatches = await prisma.rentalDeal.findMany({
      where: {
        companyId,
        status: { in: [DealStatus.APPROVED, DealStatus.STOCK_CONFIRMED, DealStatus.READY_FOR_DISPATCH] },
        rentalStartDate: { lte: now },
      },
      include: { customer: true },
      orderBy: { rentalStartDate: 'asc' },
      take: 8,
    });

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

    // 6. DCs Awaiting Customer Signed & Stamped Copy (SOP 11)
    const pendingStampedChallans = await prisma.deliveryChallan.findMany({
      where: {
        companyId,
        ackStatus: 'PENDING_ACK',
      },
      include: { deal: { include: { customer: true } } },
      orderBy: { challanDate: 'asc' },
      take: 8,
    });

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

    // 7. Commercial Terms Review Pending for Accounts
    const dealsInAccounts = await prisma.rentalDeal.findMany({
      where: {
        companyId,
        isSentToAccounts: true,
      },
      include: { customer: true },
    });

    for (const deal of dealsInAccounts) {
      const commercialAudit = await prisma.auditLog.findFirst({
        where: {
          companyId,
          entityType: 'DEAL',
          entityId: deal.id,
          action: 'COMMERCIALS_CONFIRMED',
        },
      });

      if (!commercialAudit) {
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

