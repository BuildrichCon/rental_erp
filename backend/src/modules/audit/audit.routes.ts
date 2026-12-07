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

    // Clamp pagination so a bad/huge ?limit= cannot dump the whole table
    const take = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const pageNum = Math.max(Number(page) || 1, 1);
    const skip = (pageNum - 1) * take;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        // Never return passwordHash: only expose safe user fields
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return res.json({
      success: true,
      logs,
      pagination: {
        page: pageNum,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    next(error);
  }
});

