import { Router } from 'express';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { Role, MaterialOwnership, InvoiceStatus, DealStatus } from '@prisma/client';
import { getCommercialsReviewMap } from '../../common/commercials.js';

export const dashboardRouter = Router();

// GET /api/v1/dashboard/metrics
dashboardRouter.get('/metrics', authenticate, async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0));
    const todayEnd = new Date(new Date().setHours(23, 59, 59, 999));

    // Optional date range filter (?from=YYYY-MM-DD&to=YYYY-MM-DD)
    let filterStart: Date | undefined;
    let filterEnd: Date | undefined;
    if (typeof req.query.from === 'string' && req.query.from.trim()) {
      const d = new Date(`${req.query.from.trim()}T00:00:00.000Z`);
      if (!Number.isNaN(d.getTime())) filterStart = d;
    }
    if (typeof req.query.to === 'string' && req.query.to.trim()) {
      const d = new Date(`${req.query.to.trim()}T23:59:59.999Z`);
      if (!Number.isNaN(d.getTime())) filterEnd = d;
    }
    const createdFilter =
      filterStart || filterEnd
        ? {
            createdAt: {
              ...(filterStart ? { gte: filterStart } : {}),
              ...(filterEnd ? { lte: filterEnd } : {}),
            },
          }
        : {};
    const invoiceDateFilter =
      filterStart || filterEnd
        ? {
            invoiceDate: {
              ...(filterStart ? { gte: filterStart } : {}),
              ...(filterEnd ? { lte: filterEnd } : {}),
            },
          }
        : {};
    const dcDateFilter =
      filterStart || filterEnd
        ? {
            challanDate: {
              ...(filterStart ? { gte: filterStart } : {}),
              ...(filterEnd ? { lte: filterEnd } : {}),
            },
          }
        : {};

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
      prisma.lead.count({ where: { companyId, ...createdFilter } }),
      prisma.lead.count({ where: { companyId, status: 'NEW', ...createdFilter } }),
      prisma.lead.count({ where: { companyId, status: 'WON', ...createdFilter } }),
      prisma.lead.count({ where: { companyId, followUpDate: { gte: todayStart, lte: todayEnd } } }),

      prisma.rentalDeal.count({
        where: {
          companyId,
          status: { in: [DealStatus.ACTIVE_RENTAL, DealStatus.PARTIALLY_DISPATCHED, DealStatus.PARTIALLY_RETURNED] },
          ...createdFilter,
        },
      }),
      prisma.rentalDeal.count({ where: { companyId, status: DealStatus.DOCUMENTS_PENDING, ...createdFilter } }),
      prisma.rentalDeal.count({ where: { companyId, status: DealStatus.STOCK_CHECK, ...createdFilter } }),
      prisma.rentalDeal.count({ where: { companyId, ...createdFilter } }),

      prisma.stockBalance.groupBy({
        by: ['ownership'],
        where: { companyId },
        _sum: { availableQty: true, reservedQty: true, rentedOutQty: true, damagedQty: true },
      }),

      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.DRAFT, ...invoiceDateFilter } }),
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.APPROVED, ...invoiceDateFilter } }),
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.ISSUED, ...invoiceDateFilter } }),
      prisma.invoice.aggregate({
        where: { companyId, status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] }, ...invoiceDateFilter },
        _sum: { outstandingAmount: true, totalAmount: true, paidAmount: true },
      }),

      prisma.quotation.count({ where: { companyId, status: 'DRAFT', ...createdFilter } }),
      prisma.rentalDeal.count({ where: { companyId, securityDeposit: { gt: 0 }, isAdvanceVerified: false, ...createdFilter } }),
      prisma.rentalDeal.count({
        where: { companyId, status: { in: [DealStatus.APPROVED, DealStatus.STOCK_CONFIRMED] }, ...createdFilter },
      }),
      prisma.deliveryChallan.count({ where: { companyId, ackStatus: 'PENDING_ACK', ...dcDateFilter } }),
      prisma.invoice.count({ where: { companyId, status: InvoiceStatus.ISSUED, sharingStatus: 'NOT_SHARED', ...invoiceDateFilter } }),
      prisma.recoveryActivity.count({
        where: { companyId, commitmentDate: { not: null }, isCommitmentMet: false },
      }),

      prisma.auditLog.findMany({
        where: { companyId, ...createdFilter },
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
    const userRole = req.user!.role;
    const canSeeLeadsDeals = userRole === Role.ADMIN || userRole === Role.RENTAL_LEAD;
    const canSeeStore = userRole === Role.ADMIN || userRole === Role.STORE;
    const canSeeAccounts = userRole === Role.ADMIN || userRole === Role.ACCOUNTS;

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

    // Fetch role-relevant notification sources in parallel
    const [
      missedCommitments,
      overdueInvoices,
      undistributedInvoices,
      overdueLeads,
      kycPendingLeads,
      kycPendingDeals,
      readyForDispatchDeals,
      pendingStampedChallans,
      dealsInAccounts,
    ] = await Promise.all([
      // 1. Missed / Due Recovery Payment Commitments & Follow-ups (Accounts / Admin)
      canSeeAccounts
        ? prisma.recoveryActivity.findMany({
            where: {
              companyId,
              isCommitmentMet: false,
              OR: [
                { nextFollowUpDate: { lte: now } },
                { commitmentDate: { lte: now } },
              ],
            },
            select: {
              id: true,
              commitmentDate: true,
              nextFollowUpDate: true,
              commitmentAmount: true,
              discussedSummary: true,
              createdAt: true,
              customer: customerName,
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      // 2. Overdue / Due Invoices (Accounts / Admin)
      canSeeAccounts
        ? prisma.invoice.findMany({
            where: {
              companyId,
              status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
              outstandingAmount: { gt: 0 },
              dueDate: { lte: now },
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
          })
        : Promise.resolve([]),
      // 3. Newly Generated / Undistributed Invoices (Accounts / Admin)
      canSeeAccounts
        ? prisma.invoice.findMany({
            where: { companyId, status: InvoiceStatus.ISSUED, distributionMode: null },
            select: { id: true, invoiceNumber: true, issuedAt: true, createdAt: true, customer: customerName },
            orderBy: { issuedAt: 'asc' },
          })
        : Promise.resolve([]),
      // 4. Overdue / Due Leads (Rental Lead / Admin)
      canSeeLeadsDeals
        ? prisma.lead.findMany({
            where: {
              companyId,
              OR: [
                { status: 'NEW', createdAt: { lt: new Date(Date.now() - 30 * 60 * 1000) } },
                { followUpDate: { lte: now }, status: { in: ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT', 'NEGOTIATION'] } },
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
          })
        : Promise.resolve([]),
      // 5. Leads needing KYC completion as per follow-up time (Rental Lead / Admin)
      canSeeLeadsDeals
        ? prisma.lead.findMany({
            where: {
              companyId,
              status: { in: ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT', 'NEGOTIATION'] },
              OR: [
                { followUpDate: { lte: now } },
                { followUpDate: null },
              ],
              AND: [
                {
                  OR: [
                    { convertedCustomerId: null },
                    { customer: { isVerified: false } },
                  ],
                },
              ],
            },
            select: {
              id: true,
              leadNumber: true,
              customerName: true,
              followUpDate: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 8,
          })
        : Promise.resolve([]),
      // 6. Deals needing KYC / Confirmation (Rental Lead / Admin)
      canSeeLeadsDeals
        ? prisma.rentalDeal.findMany({
            where: {
              companyId,
              status: { in: [DealStatus.DRAFT, DealStatus.DOCUMENTS_PENDING] },
            },
            select: {
              id: true,
              dealNumber: true,
              status: true,
              createdAt: true,
              customer: { select: { legalName: true, isVerified: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 8,
          })
        : Promise.resolve([]),
      // 7. Deals pushed to Store ready for dispatch (Store / Admin)
      canSeeStore
        ? prisma.rentalDeal.findMany({
            where: {
              companyId,
              status: { in: [DealStatus.APPROVED, DealStatus.STOCK_CONFIRMED, DealStatus.READY_FOR_DISPATCH] },
            },
            select: { id: true, dealNumber: true, siteAddress: true, rentalStartDate: true, createdAt: true, updatedAt: true, customer: customerName },
            orderBy: { updatedAt: 'desc' },
            take: 10,
          })
        : Promise.resolve([]),
      // 8. DCs Awaiting Customer Signed & Stamped Copy (Store / Admin)
      canSeeStore
        ? prisma.deliveryChallan.findMany({
            where: { companyId, ackStatus: 'PENDING_ACK' },
            select: {
              id: true,
              challanNumber: true,
              challanDate: true,
              createdAt: true,
              deal: { select: { customer: customerName } },
            },
            orderBy: { challanDate: 'asc' },
            take: 10,
          })
        : Promise.resolve([]),
      // 9. Deals handed to Accounts (Accounts / Admin)
      canSeeAccounts
        ? prisma.rentalDeal.findMany({
            where: { companyId, isSentToAccounts: true },
            select: {
              id: true,
              dealNumber: true,
              sentToAccountsAt: true,
              updatedAt: true,
              customer: customerName,
              _count: { select: { invoices: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const commercialsMap = await getCommercialsReviewMap(
      companyId,
      dealsInAccounts.map((d) => d.id)
    );

    for (const c of missedCommitments) {
      const targetDate = c.nextFollowUpDate || c.commitmentDate;
      if (!targetDate) continue;
      const commitDate = new Date(targetDate);
      const daysPassed = Math.max(0, Math.floor((now.getTime() - commitDate.getTime()) / (1000 * 60 * 60 * 24)));
      const amtStr = c.commitmentAmount ? `₹ ${Number(c.commitmentAmount).toLocaleString('en-IN')}` : 'promised dues';
      notifications.push({
        id: `missed-commit-${c.id}`,
        type: 'MISSED_DEADLINE',
        category: 'RECOVERY',
        severity: daysPassed > 0 ? 'critical' : 'warning',
        title: daysPassed > 0 ? `Missed Payment Commitment: ${c.customer.legalName}` : `Payment Follow-up Due: ${c.customer.legalName}`,
        message: `Scheduled follow-up (${amtStr}) at ${commitDate.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}${c.discussedSummary ? ` — "${c.discussedSummary}"` : ''}.`,
        overdueText: daysPassed > 0 ? `Missed by ${daysPassed} day${daysPassed > 1 ? 's' : ''}` : 'Due Now',
        deadline: commitDate.toISOString(),
        link: '/payments',
        actionLabel: 'Take Follow-up',
        createdAt: c.createdAt.toISOString(),
      });
    }

    for (const inv of overdueInvoices) {
      const dueDate = new Date(inv.dueDate);
      const daysOverdue = Math.max(0, Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)));
      notifications.push({
        id: `overdue-inv-${inv.id}`,
        type: 'OVERDUE_PAYMENT',
        category: 'PAYMENT',
        severity: daysOverdue > 0 ? 'critical' : 'warning',
        title: daysOverdue > 0 ? `Overdue Invoice: ${inv.invoiceNumber}` : `Invoice Payment Due: ${inv.invoiceNumber}`,
        message: `Invoice for ${inv.customer.legalName} (${inv.deal?.siteAddress || 'Site'}) of ₹ ${Number(inv.outstandingAmount).toLocaleString('en-IN')} is due on ${dueDate.toLocaleDateString('en-GB')}.`,
        overdueText: daysOverdue > 0 ? `${daysOverdue} day${daysOverdue > 1 ? 's' : ''} overdue` : 'Due Today',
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
        title: `Invoice Generated: ${inv.invoiceNumber}`,
        message: `Tax invoice for ${inv.customer.legalName} issued on ${issuedDate.toLocaleDateString('en-GB')} is ready to share & track payment.`,
        overdueText: daysIssued > 0 ? `Pending ${daysIssued}d` : 'New Invoice',
        deadline: null,
        link: '/invoices',
        actionLabel: 'Open Invoices',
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
        title: isNew ? `Lead Contact SLA: ${lead.customerName || lead.leadNumber}` : `Lead Follow-up Due: ${lead.customerName}`,
        message: isNew
          ? `Inquiry ${lead.leadNumber} received on ${new Date(lead.createdAt).toLocaleDateString('en-GB')} needs prompt follow-up.`
          : `Scheduled follow-up for prospect ${lead.customerName} (${lead.contactPhone}) was due on ${lead.followUpDate ? new Date(lead.followUpDate).toLocaleDateString('en-GB') : ''}.`,
        overdueText: isNew ? 'SLA Exceeded' : 'Follow-up Due',
        deadline: lead.followUpDate ? new Date(lead.followUpDate).toISOString() : lead.createdAt.toISOString(),
        link: '/leads',
        actionLabel: 'Contact Lead',
        createdAt: lead.createdAt.toISOString(),
      });
    }

    for (const lead of kycPendingLeads) {
      notifications.push({
        id: `kyc-pending-lead-${lead.id}`,
        type: 'KYC_PENDING',
        category: 'LEAD',
        severity: lead.followUpDate && new Date(lead.followUpDate) <= now ? 'warning' : 'info',
        title: `Complete KYC: ${lead.customerName || lead.leadNumber}`,
        message: `Lead ${lead.leadNumber} (${lead.customerName}) has incomplete KYC documents. Complete KYC as per scheduled follow-up.`,
        overdueText: 'KYC Incomplete',
        deadline: lead.followUpDate ? new Date(lead.followUpDate).toISOString() : null,
        link: '/leads',
        actionLabel: 'Complete KYC',
        createdAt: lead.createdAt.toISOString(),
      });
    }

    for (const deal of kycPendingDeals) {
      if (!deal.customer.isVerified || deal.status === DealStatus.DOCUMENTS_PENDING) {
        notifications.push({
          id: `kyc-pending-deal-${deal.id}`,
          type: 'KYC_PENDING',
          category: 'LEAD',
          severity: 'warning',
          title: `Deal KYC Pending: ${deal.dealNumber}`,
          message: `Deal for ${deal.customer.legalName} is waiting on KYC verification before dispatch approval.`,
          overdueText: 'KYC Pending',
          deadline: null,
          link: '/deals',
          actionLabel: 'Verify KYC',
          createdAt: deal.createdAt.toISOString(),
        });
      }
    }

    for (const deal of readyForDispatchDeals) {
      const startDate = new Date(deal.rentalStartDate);
      const daysPassed = Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
      const isDue = startDate <= now;
      notifications.push({
        id: `ready-dispatch-${deal.id}`,
        type: 'PENDING_DISPATCH',
        category: 'DISPATCH',
        severity: isDue && daysPassed > 1 ? 'critical' : isDue ? 'warning' : 'info',
        title: `New Dispatch Ready: ${deal.dealNumber}`,
        message: `Approved order for ${deal.customer.legalName} (${deal.siteAddress}) has been pushed to Store. Process Delivery Challan dispatch.`,
        overdueText: isDue ? (daysPassed > 0 ? `Due ${daysPassed}d ago` : 'Due Today') : 'New in Store',
        deadline: startDate.toISOString(),
        link: '/deals',
        actionLabel: 'Process Dispatch',
        createdAt: (deal.updatedAt || deal.createdAt).toISOString(),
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
        title: `Upload Stamped DC: ${dc.challanNumber}`,
        message: `Delivery Challan for ${dc.deal.customer.legalName} dispatched on ${dcDate.toLocaleDateString('en-GB')}. Signed & stamped copy is pending upload.`,
        overdueText: daysPending > 0 ? `Pending ${daysPending}d` : 'Follow-up',
        deadline: null,
        link: '/delivery-challans',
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
          title: `New Data in Accounts: ${deal.dealNumber}`,
          message: `Store handed over ${deal.customer.legalName}. Review agreed rates & billing cycle to generate invoice.`,
          overdueText: 'Review Required',
          deadline: null,
          link: '/deals',
          actionLabel: 'Review Terms',
          createdAt: (deal.sentToAccountsAt || deal.updatedAt).toISOString(),
        });
      } else if ((deal._count?.invoices ?? 0) === 0) {
        notifications.push({
          id: `ready-invoice-${deal.id}`,
          type: 'PENDING_ACTION',
          category: 'ACCOUNTS',
          severity: 'info',
          title: `Generate Invoice: ${deal.dealNumber}`,
          message: `Commercials confirmed for ${deal.customer.legalName}. Ready to generate rental invoice.`,
          overdueText: 'Invoice Pending',
          deadline: null,
          link: '/invoices',
          actionLabel: 'Generate Invoice',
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

