import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, DocumentVerificationStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';
import { evaluateCustomerCompliance } from '../../common/compliance.js';
import { saveUploadIfDataUrl, deleteLocalUploadIfExists } from '../../common/upload-storage.js';

export const documentsRouter = Router();

// Allowed MIME types: PDF and standard image formats
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];

// POST /api/v1/documents/upload
const uploadDocSchema = z.object({
  customerId: z.string().uuid(),
  documentType: z.string().min(2),
  originalName: z.string().min(1),
  mimeType: z.string().refine((val) => ALLOWED_MIME_TYPES.includes(val.toLowerCase()), {
    message: 'Only PDF documents and Images (.pdf, .jpg, .jpeg, .png, .webp) are allowed',
  }),
  fileSize: z.number().int().positive().max(10 * 1024 * 1024, 'File size must not exceed 10MB'),
  fileKey: z.string().min(1),
  expiresAt: z.string().datetime().optional(),
});

documentsRouter.post('/upload', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const data = uploadDocSchema.parse(req.body);

    const customer = await prisma.customer.findFirst({
      where: { id: data.customerId, companyId: req.user!.companyId },
    });
    if (!customer) throw new AppError('Customer not found', 404);

    const existingDoc = await prisma.customerDocument.findFirst({
      where: { customerId: data.customerId, documentType: data.documentType },
      orderBy: { createdAt: 'desc' },
    });

    const storedFileKey = saveUploadIfDataUrl(
      data.fileKey,
      'kyc-documents',
      `${customer.customerCode}_${data.documentType}_${data.originalName}`
    ) || data.fileKey;

    let doc;
    if (existingDoc) {
      if (existingDoc.fileKey && existingDoc.fileKey !== storedFileKey) {
        deleteLocalUploadIfExists(existingDoc.fileKey);
      }
      doc = await prisma.customerDocument.update({
        where: { id: existingDoc.id },
        data: {
          originalName: data.originalName,
          mimeType: data.mimeType,
          fileSize: data.fileSize,
          fileKey: storedFileKey,
          verificationStatus: DocumentVerificationStatus.PENDING,
          verifiedByUserId: null,
          verifiedAt: null,
          rejectionReason: null,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        },
      });
    } else {
      doc = await prisma.customerDocument.create({
        data: {
          customerId: data.customerId,
          documentType: data.documentType,
          originalName: data.originalName,
          mimeType: data.mimeType,
          fileSize: data.fileSize,
          fileKey: storedFileKey,
          verificationStatus: DocumentVerificationStatus.PENDING,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        },
      });
    }

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DOCUMENT',
      entityId: doc.id,
      action: 'UPLOAD',
      afterState: doc,
      reason: `Uploaded ${data.documentType} for ${customer.legalName}`,
    });

    return res.status(201).json({ success: true, document: doc });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/documents/:id/verify
documentsRouter.post('/:id/verify', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const doc = await prisma.customerDocument.findUnique({
      where: { id },
      include: { customer: true },
    });

    if (!doc || doc.customer.companyId !== req.user!.companyId) {
      throw new AppError('Document not found', 404);
    }

    const updated = await prisma.customerDocument.update({
      where: { id: doc.id },
      data: {
        verificationStatus: DocumentVerificationStatus.VERIFIED,
        verifiedByUserId: req.user!.id,
        verifiedAt: new Date(),
        rejectionReason: null,
      },
    });

    const customerDocs = await prisma.customerDocument.findMany({
      where: { customerId: doc.customerId },
    });

    const compliance = evaluateCustomerCompliance(doc.customer.customerType, customerDocs);
    const allMandatoryVerified = compliance.isComplianceComplete;

    if (allMandatoryVerified) {
      await prisma.customer.update({
        where: { id: doc.customerId },
        data: { isVerified: true },
      });
    }

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DOCUMENT',
      entityId: doc.id,
      action: 'VERIFY',
      afterState: updated,
      reason: 'Document verified',
    });

    return res.json({ success: true, document: updated, allMandatoryVerified });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/documents/:id/reject
const rejectSchema = z.object({
  reason: z.string().min(3),
});

documentsRouter.post('/:id/reject', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { reason } = rejectSchema.parse(req.body);

    const doc = await prisma.customerDocument.findUnique({
      where: { id },
      include: { customer: true },
    });

    if (!doc || doc.customer.companyId !== req.user!.companyId) {
      throw new AppError('Document not found', 404);
    }

    const updated = await prisma.customerDocument.update({
      where: { id: doc.id },
      data: {
        verificationStatus: DocumentVerificationStatus.REJECTED,
        verifiedByUserId: req.user!.id,
        verifiedAt: new Date(),
        rejectionReason: reason,
      },
    });

    const customerDocs = await prisma.customerDocument.findMany({
      where: { customerId: doc.customerId },
    });

    const compliance = evaluateCustomerCompliance(doc.customer.customerType, customerDocs);

    await prisma.customer.update({
      where: { id: doc.customerId },
      data: { isVerified: compliance.isComplianceComplete },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'DOCUMENT',
      entityId: doc.id,
      action: 'REJECT',
      afterState: updated,
      reason: `Document rejected: ${reason}`,
    });

    return res.json({ success: true, document: updated });
  } catch (error) {
    next(error);
  }
});
