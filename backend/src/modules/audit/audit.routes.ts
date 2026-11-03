import { Router } from 'express';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role } from '@prisma/client';

export const auditRouter = Router();

// GET /api/v1/audit-logs
auditRouter.get('/', authenticate, authorizeRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const { entityType, action, limit = 50, page = 1 } = req.query;
    const where: any = { companyId: req.user!.companyId };

    if (entityType) where.entityType = String(entityType);
    if (action) where.action = String(action);

    const skip = (Number(page) - 1) * Number(limit);

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: true },
        orderBy: { createdAt: 'desc' },
        take: Number(limit),
        skip,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return res.json({
      success: true,
      logs,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

