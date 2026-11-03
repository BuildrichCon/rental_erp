import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { recordAuditLog } from '../../common/audit.js';

const router = Router();

router.use(authenticate);

// ---------------------------------------------------------------------------
// GET /api/v1/recovery - List recovery follow-ups and commitments
// ---------------------------------------------------------------------------
router.get('/', authorizeRoles('ADMIN', 'RENTAL_LEAD', 'ACCOUNTS'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { customerId, activityType, onlyPendingCommitments } = req.query;

    const activities = await prisma.recoveryActivity.findMany({
      where: {
        companyId: req.user!.companyId,
        ...(customerId ? { customerId: String(customerId) } : {}),
        ...(activityType ? { activityType: String(activityType) } : {}),
        ...(onlyPendingCommitments === 'true'
          ? {
              commitmentDate: { not: null },
              isCommitmentMet: false,
            }
          : {}),
      },
      include: {
        customer: true,
        invoice: true,
        deal: true,
      },
      orderBy: { activityDate: 'desc' },
    });

    res.json({
      success: true,
      data: activities,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/recovery - Log recovery call, site visit, or payment commitment
// ---------------------------------------------------------------------------
const createRecoveryActivitySchema = z.object({
  customerId: z.string(),
  invoiceId: z.string().optional().nullable(),
  dealId: z.string().optional().nullable(),
  activityType: z.enum([
    'PHONE_CALL',
    'MAIL_SENT',
    'SITE_VISIT',
    'OFFICE_VISIT',
    'WHATSAPP',
    'LEGAL_NOTICE',
  ]),
  contactPerson: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  discussedSummary: z.string().min(1, 'Discussion summary is required'),
  commitmentDate: z.string().optional().nullable(),
  commitmentAmount: z.number().min(0).optional().nullable(),
  nextFollowUpDate: z.string().optional().nullable(),
});

router.post('/', authorizeRoles('ADMIN', 'RENTAL_LEAD', 'ACCOUNTS'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = createRecoveryActivitySchema.parse(req.body);
    const companyId = req.user!.companyId;

    const activity = await prisma.recoveryActivity.create({
      data: {
        companyId,
        customerId: data.customerId,
        invoiceId: data.invoiceId || null,
        dealId: data.dealId || null,
        activityType: data.activityType,
        contactPerson: data.contactPerson || null,
        phone: data.phone || null,
        discussedSummary: data.discussedSummary,
        commitmentDate: data.commitmentDate ? new Date(data.commitmentDate) : null,
        commitmentAmount: data.commitmentAmount || null,
        nextFollowUpDate: data.nextFollowUpDate ? new Date(data.nextFollowUpDate) : null,
        performedByUserId: req.user!.id,
      },
      include: {
        customer: true,
        invoice: true,
      },
    });

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'RECOVERY_ACTIVITY',
      entityId: activity.id,
      action: 'LOG',
      afterState: activity,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: `Recovery activity recorded successfully.`,
      data: activity,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/v1/recovery/:id/commitment - Mark payment commitment as met
// ---------------------------------------------------------------------------
router.patch('/:id/commitment', authorizeRoles('ADMIN', 'ACCOUNTS', 'RENTAL_LEAD'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { isCommitmentMet } = z.object({ isCommitmentMet: z.boolean() }).parse(req.body);

    const updated = await prisma.recoveryActivity.update({
      where: { id },
      data: { isCommitmentMet },
    });

    res.json({
      success: true,
      message: `Commitment status updated.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});

export { router as recoveryRouter };
