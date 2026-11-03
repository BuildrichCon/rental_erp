import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role } from '@prisma/client';
import { recordAuditLog } from '../../common/audit.js';

export const companiesRouter = Router();

// GET /api/v1/companies
companiesRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const userMemberships = await prisma.companyMembership.findMany({
      where: { userId: req.user!.id },
      include: { company: true },
    });

    return res.json({
      success: true,
      companies: userMemberships.map((m) => ({
        ...m.company,
        userRole: m.role,
        isDefault: m.isDefault,
      })),
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/companies/current
companiesRouter.get('/current', authenticate, async (req, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.user!.companyId },
    });
    return res.json({ success: true, company });
  } catch (error) {
    next(error);
  }
});

// PUT /api/v1/companies/current
const updateCompanySchema = z.object({
  legalName: z.string().optional(),
  tradeName: z.string().optional(),
  gstin: z.string().optional(),
  addressLine1: z.string().optional(),
  addressLine2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  stateCode: z.string().optional(),
  pincode: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  website: z.string().optional(),
  invoicePrefix: z.string().optional(),
  dcPrefix: z.string().optional(),
  inPrefix: z.string().optional(),
  termsAndConditions: z.string().optional(),
});

companiesRouter.put('/current', authenticate, authorizeRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = updateCompanySchema.parse(req.body);
    const before = await prisma.company.findUnique({ where: { id: req.user!.companyId } });

    const company = await prisma.company.update({
      where: { id: req.user!.companyId },
      data,
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'COMPANY',
      entityId: company.id,
      action: 'UPDATE',
      beforeState: before,
      afterState: company,
      reason: 'Company settings updated by admin',
    });

    return res.json({ success: true, company });
  } catch (error) {
    next(error);
  }
});

