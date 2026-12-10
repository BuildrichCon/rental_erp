import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { recordAuditLog } from '../../common/audit.js';
import { saveUploadIfDataUrl, deleteLocalUploadIfExists } from '../../common/upload-storage.js';

const router = Router();

router.use(authenticate);

// ---------------------------------------------------------------------------
// GET /api/v1/cheques - List security cheques and PDCs (Rental SOP Step 7)
// Accessible by ADMIN, RENTAL_LEAD, ACCOUNTS, and STORE
// ---------------------------------------------------------------------------
router.get(
  '/',
  authorizeRoles('ADMIN', 'RENTAL_LEAD', 'ACCOUNTS', 'STORE'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { customerId, status, chequeType, search } = req.query;

      const whereClause: any = {
        companyId: req.user!.companyId,
        ...(customerId ? { customerId: String(customerId) } : {}),
        ...(status ? { status: String(status) } : {}),
        ...(chequeType ? { chequeType: String(chequeType) } : {}),
      };

      if (search && typeof search === 'string' && search.trim()) {
        const query = search.trim();
        whereClause.OR = [
          { chequeNumber: { contains: query, mode: 'insensitive' } },
          { bankName: { contains: query, mode: 'insensitive' } },
          { customer: { legalName: { contains: query, mode: 'insensitive' } } },
        ];
      }

      const cheques = await prisma.customerCheque.findMany({
        where: whereClause,
        include: {
          customer: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({
        success: true,
        data: cheques,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /api/v1/cheques - Record a new Security Cheque or PDC
// Supports: Option 1 (Photo Upload) OR Option 2 (Manual Details)
// ---------------------------------------------------------------------------
const recordChequeSchema = z.object({
  customerId: z.string({ required_error: 'Customer is required' }),
  chequeNumber: z.string().optional().nullable(),
  bankName: z.string().optional().nullable(),
  branchName: z.string().optional().nullable(),
  chequeType: z.enum(['SECURITY_BLANK', 'PDC', 'ADVANCE']).default('SECURITY_BLANK'),
  chequeDate: z.string().optional().nullable(),
  amount: z.number().min(0).optional().nullable(),
  accountHolderName: z.string().optional().nullable(),
  isStampedAndSigned: z.boolean().default(true),
  notes: z.string().optional().nullable(),
  fileKey: z.string().optional().nullable(),
});

router.post(
  '/',
  authorizeRoles('ADMIN', 'RENTAL_LEAD', 'ACCOUNTS'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = recordChequeSchema.parse(req.body);
      const companyId = req.user!.companyId;

      // Validation: Must have either a cheque photo OR cheque details
      const hasPhoto = Boolean(data.fileKey && data.fileKey.trim());
      const hasChequeNumber = Boolean(data.chequeNumber && data.chequeNumber.trim());

      if (!hasPhoto && !hasChequeNumber) {
        res.status(400).json({
          success: false,
          message: 'Please either upload a cheque photo or enter the cheque number.',
        });
        return;
      }

      const chequeNumber = data.chequeNumber?.trim() || `CHQ-${Date.now().toString().slice(-6)}`;
      const bankName = data.bankName?.trim() || (hasPhoto ? 'Bank (From Cheque Photo)' : 'Bank Details');

      const storedFileKey = data.fileKey
        ? saveUploadIfDataUrl(data.fileKey, 'cheques', `cheque_${chequeNumber}`) || data.fileKey
        : null;

      const cheque = await prisma.customerCheque.create({
        data: {
          companyId,
          customerId: data.customerId,
          chequeNumber,
          bankName,
          branchName: data.branchName || null,
          chequeType: data.chequeType,
          chequeDate: data.chequeDate ? new Date(data.chequeDate) : null,
          amount: data.amount || null,
          accountHolderName: data.accountHolderName || null,
          isStampedAndSigned: data.isStampedAndSigned,
          notes: data.notes || null,
          fileKey: storedFileKey,
          receivedByUserId: req.user!.id,
        },
        include: {
          customer: true,
        },
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'CUSTOMER_CHEQUE',
        entityId: cheque.id,
        action: 'CREATE',
        afterState: cheque,
        ipAddress: req.ip,
      });

      res.status(201).json({
        success: true,
        message: `Cheque ${cheque.chequeNumber} recorded into Safe Custody.`,
        data: cheque,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/v1/cheques/:id - Update cheque details or attach photo
// ---------------------------------------------------------------------------
const updateChequeSchema = z.object({
  status: z.enum(['IN_SAFE', 'DEPOSITED', 'CLEARED', 'BOUNCED', 'RETURNED_TO_CLIENT']).optional(),
  chequeNumber: z.string().optional().nullable(),
  bankName: z.string().optional().nullable(),
  branchName: z.string().optional().nullable(),
  chequeType: z.enum(['SECURITY_BLANK', 'PDC', 'ADVANCE']).optional(),
  chequeDate: z.string().optional().nullable(),
  amount: z.number().min(0).optional().nullable(),
  accountHolderName: z.string().optional().nullable(),
  isStampedAndSigned: z.boolean().optional(),
  notes: z.string().optional().nullable(),
  fileKey: z.string().optional().nullable(),
});

router.patch(
  '/:id',
  authorizeRoles('ADMIN', 'RENTAL_LEAD', 'ACCOUNTS'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = updateChequeSchema.parse(req.body);

      const existing = await prisma.customerCheque.findFirst({
        where: { id, companyId: req.user!.companyId },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Cheque record not found' });
        return;
      }

      const updateData: any = {};
      if (data.status !== undefined) {
        updateData.status = data.status;
        if (data.status === 'DEPOSITED' && !existing.depositedDate) {
          updateData.depositedDate = new Date();
        }
        if (data.status === 'CLEARED' && !existing.clearanceDate) {
          updateData.clearanceDate = new Date();
        }
      }
      if (data.chequeNumber !== undefined) updateData.chequeNumber = data.chequeNumber?.trim();
      if (data.bankName !== undefined) updateData.bankName = data.bankName?.trim();
      if (data.branchName !== undefined) updateData.branchName = data.branchName?.trim() || null;
      if (data.chequeType !== undefined) updateData.chequeType = data.chequeType;
      if (data.chequeDate !== undefined) updateData.chequeDate = data.chequeDate ? new Date(data.chequeDate) : null;
      if (data.amount !== undefined) updateData.amount = data.amount || null;
      if (data.accountHolderName !== undefined) updateData.accountHolderName = data.accountHolderName?.trim() || null;
      if (data.isStampedAndSigned !== undefined) updateData.isStampedAndSigned = data.isStampedAndSigned;
      if (data.notes !== undefined) updateData.notes = data.notes?.trim() || null;
      if (data.fileKey !== undefined) {
        const storedFileKey = data.fileKey
          ? saveUploadIfDataUrl(data.fileKey, 'cheques', `cheque_${existing.chequeNumber}`) || data.fileKey
          : null;
        if (existing.fileKey && existing.fileKey !== storedFileKey) {
          deleteLocalUploadIfExists(existing.fileKey);
        }
        updateData.fileKey = storedFileKey;
      }

      const updated = await prisma.customerCheque.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          customer: true,
        },
      });

      await recordAuditLog({
        companyId: req.user!.companyId,
        userId: req.user!.id,
        entityType: 'CUSTOMER_CHEQUE',
        entityId: updated.id,
        action: 'UPDATE',
        beforeState: existing,
        afterState: updated,
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        message: 'Cheque record updated successfully.',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/v1/cheques/:id/status - Dedicated status updater (backward compatibility)
// ---------------------------------------------------------------------------
const updateChequeStatusSchema = z.object({
  status: z.enum(['IN_SAFE', 'DEPOSITED', 'CLEARED', 'BOUNCED', 'RETURNED_TO_CLIENT']),
  notes: z.string().optional().nullable(),
});

router.patch(
  '/:id/status',
  authorizeRoles('ADMIN', 'ACCOUNTS', 'RENTAL_LEAD'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const { status, notes } = updateChequeStatusSchema.parse(req.body);

      const existing = await prisma.customerCheque.findFirst({
        where: { id, companyId: req.user!.companyId },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Cheque record not found' });
        return;
      }

      const updated = await prisma.customerCheque.update({
        where: { id: existing.id },
        data: {
          status,
          notes: notes || existing.notes,
          ...(status === 'DEPOSITED' ? { depositedDate: new Date() } : {}),
          ...(status === 'CLEARED' ? { clearanceDate: new Date() } : {}),
        },
        include: {
          customer: true,
        },
      });

      await recordAuditLog({
        companyId: req.user!.companyId,
        userId: req.user!.id,
        entityType: 'CUSTOMER_CHEQUE',
        entityId: updated.id,
        action: 'UPDATE_STATUS',
        beforeState: existing,
        afterState: updated,
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        message: `Cheque status updated to ${status}.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// DELETE /api/v1/cheques/:id - Remove cheque record (Admin / Rental Lead)
// ---------------------------------------------------------------------------
router.delete(
  '/:id',
  authorizeRoles('ADMIN', 'RENTAL_LEAD'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

      const existing = await prisma.customerCheque.findFirst({
        where: { id, companyId: req.user!.companyId },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Cheque record not found' });
        return;
      }

      await prisma.customerCheque.delete({
        where: { id: existing.id },
      });

      await recordAuditLog({
        companyId: req.user!.companyId,
        userId: req.user!.id,
        entityType: 'CUSTOMER_CHEQUE',
        entityId: existing.id,
        action: 'DELETE',
        beforeState: existing,
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        message: `Cheque ${existing.chequeNumber} removed from safe custody register.`,
      });
    } catch (error) {
      next(error);
    }
  }
);

export { router as chequesRouter };
