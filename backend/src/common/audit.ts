import { prisma } from './prisma.js';
import { logger } from './logger.js';

export interface AuditParams {
  companyId?: string;
  userId?: string;
  entityType: string;
  entityId: string;
  action: string;
  beforeState?: any;
  afterState?: any;
  ipAddress?: string;
  reason?: string;
}

export const recordAuditLog = async (params: AuditParams) => {
  try {
    await prisma.auditLog.create({
      data: {
        companyId: params.companyId,
        userId: params.userId,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        beforeStateJson: params.beforeState ? JSON.stringify(params.beforeState) : null,
        afterStateJson: params.afterState ? JSON.stringify(params.afterState) : null,
        ipAddress: params.ipAddress,
        reason: params.reason,
      },
    });
  } catch (error) {
    logger.error({ error, params }, 'Failed to record audit log');
  }
};

