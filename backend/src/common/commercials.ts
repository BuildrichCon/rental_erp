import { prisma } from './prisma.js';

/**
 * Batch lookup of the latest COMMERCIALS_CONFIRMED audit entry for many deals.
 * Replaces one auditLog.findFirst per deal (N+1) with a single indexed query.
 * Returns a map of dealId -> createdAt of the most recent confirmation.
 */
export async function getCommercialsReviewMap(companyId: string, dealIds: string[]): Promise<Map<string, Date>> {
  const map = new Map<string, Date>();
  if (dealIds.length === 0) return map;

  const logs = await prisma.auditLog.findMany({
    where: {
      companyId,
      entityType: 'DEAL',
      entityId: { in: dealIds },
      action: 'COMMERCIALS_CONFIRMED',
    },
    select: { entityId: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });

  for (const log of logs) {
    if (!map.has(log.entityId)) map.set(log.entityId, log.createdAt);
  }
  return map;
}

/**
 * Batch lookup of OWNED stock availability per material.
 * Mirrors the previous per-item `stockBalance.findFirst({ materialId, ownership: OWNED })`
 * (first matching balance row wins) using one query for all materials.
 */
export async function getOwnedAvailabilityMap(companyId: string, materialIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const unique = [...new Set(materialIds)];
  if (unique.length === 0) return map;

  const balances = await prisma.stockBalance.findMany({
    where: { companyId, materialId: { in: unique }, ownership: 'OWNED' },
    select: { materialId: true, availableQty: true },
  });

  for (const b of balances) {
    if (!map.has(b.materialId)) map.set(b.materialId, b.availableQty);
  }
  return map;
}
