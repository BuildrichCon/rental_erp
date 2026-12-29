import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { DocumentNumbers } from '../../common/sequence.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, LeadSource, LeadStatus, TransportResponsibility, CustomerType, MaterialOwnership, DealStatus, MovementType, InventoryStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';
import { evaluateCustomerCompliance } from '../../common/compliance.js';
import { parsePagination, buildPaginationMeta } from '../../common/pagination.js';

export const leadsRouter = Router();

interface ParsedDealItem {
  materialId: string;
  ownership: MaterialOwnership;
  requestedQty: number;
  approvedQty: number;
  agreedMonthlyRate: number;
  agreedDailyRate: number;
  hsnCode: string;
}

/** Parses Lead requestedMaterialsJson and resolves company Material records into RentalDealItem payloads. */
async function buildDealItemsFromRequirements(
  companyId: string,
  requestedMaterialsJson?: string | null
): Promise<ParsedDealItem[] | null> {
  if (!requestedMaterialsJson) return null;
  try {
    const reqs = JSON.parse(requestedMaterialsJson);
    if (!Array.isArray(reqs)) return null;

    const materialIds = reqs
      .map((r: any) => r?.materialId)
      .filter((id: any): id is string => typeof id === 'string' && id.length > 0);
    const mats = materialIds.length
      ? await prisma.material.findMany({
          where: { id: { in: materialIds }, companyId },
        })
      : [];
    const matById = new Map(mats.map((m) => [m.id, m]));

    const items: ParsedDealItem[] = [];
    for (const r of reqs) {
      const mat = matById.get(r?.materialId);
      if (!mat) continue;
      const monthlyRate =
        r.monthlyRate !== undefined && r.monthlyRate !== null && !isNaN(Number(r.monthlyRate))
          ? Number(r.monthlyRate)
          : Number(mat.defaultMonthlyRate || 150);
      const dailyRate =
        r.dailyRate !== undefined && r.dailyRate !== null && !isNaN(Number(r.dailyRate))
          ? Number(r.dailyRate)
          : Number((monthlyRate / 30).toFixed(2));
      const qty = Number(r.requestedQty) || 1;

      items.push({
        materialId: mat.id,
        ownership: MaterialOwnership.OWNED,
        requestedQty: qty,
        approvedQty: qty,
        agreedMonthlyRate: monthlyRate,
        agreedDailyRate: dailyRate,
        hsnCode: mat.hsnCode || '995457',
      });
    }
    return items;
  } catch {
    return null;
  }
}

/** Syncs Lead requestedMaterialsJson into a linked RentalDeal's items (create, update qty/rate, delete removed). */
async function syncRequirementsToDeal(
  companyId: string,
  linkedDeal: { id: string; items: Array<{ id: string; materialId: string; dispatchedQty: number; returnedQty?: number }> },
  requestedMaterialsJson?: string | null
) {
  const parsedItems = await buildDealItemsFromRequirements(companyId, requestedMaterialsJson);
  if (!parsedItems) return;

  const requestedMaterialIds = new Set(parsedItems.map((item) => item.materialId));
  const itemsToDelete = linkedDeal.items.filter(
    (di) => !requestedMaterialIds.has(di.materialId) && (di.returnedQty ?? 0) === 0
  );
  if (itemsToDelete.length > 0) {
    await prisma.rentalDealItem.deleteMany({
      where: { id: { in: itemsToDelete.map((d) => d.id) } },
    });
  }

  for (const item of parsedItems) {
    const existingItem = linkedDeal.items.find((di) => di.materialId === item.materialId);
    if (existingItem) {
      await prisma.rentalDealItem.update({
        where: { id: existingItem.id },
        data: {
          agreedMonthlyRate: item.agreedMonthlyRate,
          agreedDailyRate: item.agreedDailyRate,
          requestedQty: item.requestedQty,
          approvedQty: item.approvedQty,
        },
      });
    } else {
      await prisma.rentalDealItem.create({
        data: {
          dealId: linkedDeal.id,
          ...item,
        },
      });
    }
  }
}

/**
 * Syncs Lead edits (items, site address, PO info) into ALL linked Delivery Challans on the deal.
 * For any DC where inventoryDeducted === true, atomically adjusts StockBalance and logs a
 * StockMovement (ADJUSTMENT) for the exact per-material quantity delta.
 */
async function syncAllChallansFromLead(
  companyId: string,
  userId: string,
  dealId: string,
  options: {
    siteAddress?: string;
    poNumber?: string | null;
    poDate?: Date | null;
    requestedMaterialsJson?: string | null;
  }
) {
  const challans = await prisma.deliveryChallan.findMany({
    where: {
      companyId,
      dealId,
    },
    include: { items: true },
  });
  if (challans.length === 0) return;

  const parsedItems =
    options.requestedMaterialsJson !== undefined
      ? await buildDealItemsFromRequirements(companyId, options.requestedMaterialsJson)
      : null;

  const mats =
    parsedItems && parsedItems.length > 0
      ? await prisma.material.findMany({
          where: { id: { in: parsedItems.map((p) => p.materialId) }, companyId },
          select: { id: true, uom: true, code: true, name: true },
        })
      : [];
  const uomByMat = new Map(mats.map((m) => [m.id, m.uom || 'Nos']));
  const labelByMat = new Map(mats.map((m) => [m.id, `${m.code} (${m.name})`]));

  await prisma.$transaction(async (tx) => {
    let defaultLocation = await tx.inventoryLocation.findFirst({ where: { companyId } });
    if (!defaultLocation) {
      defaultLocation = await tx.inventoryLocation.create({
        data: { companyId, name: 'Main Yard', code: 'MAIN_YARD' },
      });
    }

    for (const dc of challans) {
      if (options.siteAddress || options.poNumber !== undefined || options.poDate !== undefined) {
        await tx.deliveryChallan.update({
          where: { id: dc.id },
          data: {
            ...(options.siteAddress ? { siteAddress: options.siteAddress } : {}),
            ...(options.poNumber !== undefined ? { poNumber: options.poNumber } : {}),
            ...(options.poDate !== undefined ? { poDate: options.poDate } : {}),
          },
        });
      }

      if (parsedItems && parsedItems.length > 0) {
        const existingRemarksByMat = new Map(dc.items.map((it) => [it.materialId, it.remarks]));
        const existingMetaByMat = new Map(
          dc.items.map((it) => [it.materialId, { ownership: it.ownership, supplierId: it.supplierId }])
        );

        if (dc.inventoryDeducted) {
          const oldQtyByMat = new Map<string, number>();
          for (const it of dc.items) {
            oldQtyByMat.set(it.materialId, (oldQtyByMat.get(it.materialId) || 0) + it.quantity);
          }

          const newQtyByMat = new Map<string, number>();
          for (const p of parsedItems) {
            newQtyByMat.set(p.materialId, (newQtyByMat.get(p.materialId) || 0) + p.requestedQty);
          }

          const allMatIds = new Set<string>([...oldQtyByMat.keys(), ...newQtyByMat.keys()]);
          for (const matId of allMatIds) {
            const oldQty = oldQtyByMat.get(matId) || 0;
            const newQty = newQtyByMat.get(matId) || 0;
            const deltaQty = newQty - oldQty;
            if (deltaQty === 0) continue;

            const meta = existingMetaByMat.get(matId);
            const ownership = meta?.ownership || MaterialOwnership.OWNED;
            const supplierId = ownership === MaterialOwnership.SUPPLIER_OWNED ? (meta?.supplierId ?? null) : null;

            const balance = await tx.stockBalance.findFirst({
              where: {
                companyId,
                materialId: matId,
                ownership,
                supplierId,
              },
            });

            if (deltaQty > 0) {
              const available = balance?.availableQty ?? 0;
              if (balance && available < deltaQty) {
                const matLabel = labelByMat.get(matId) || matId;
                throw new AppError(
                  `Insufficient yard stock to increase ${matLabel} on ${dc.challanNumber} by ${deltaQty} (available: ${available}).`,
                  400
                );
              }
              if (balance) {
                await tx.stockBalance.update({
                  where: { id: balance.id },
                  data: {
                    availableQty: { decrement: deltaQty },
                    rentedOutQty: { increment: deltaQty },
                  },
                });
              } else {
                await tx.stockBalance.create({
                  data: {
                    companyId,
                    locationId: defaultLocation.id,
                    materialId: matId,
                    ownership,
                    supplierId,
                    availableQty: 0,
                    reservedQty: 0,
                    rentedOutQty: deltaQty,
                  },
                });
              }
            } else {
              const returnDelta = Math.abs(deltaQty);
              if (balance) {
                const nextRented = Math.max(0, balance.rentedOutQty - returnDelta);
                await tx.stockBalance.update({
                  where: { id: balance.id },
                  data: {
                    availableQty: { increment: returnDelta },
                    rentedOutQty: nextRented,
                  },
                });
              } else {
                await tx.stockBalance.create({
                  data: {
                    companyId,
                    locationId: defaultLocation.id,
                    materialId: matId,
                    ownership,
                    supplierId,
                    availableQty: returnDelta,
                    reservedQty: 0,
                    rentedOutQty: 0,
                  },
                });
              }
            }

            await tx.stockMovement.create({
              data: {
                companyId,
                locationId: balance?.locationId || defaultLocation.id,
                materialId: matId,
                ownership,
                supplierId,
                movementType: MovementType.ADJUSTMENT,
                quantity: Math.abs(deltaQty),
                fromStatus: deltaQty > 0 ? InventoryStatus.AVAILABLE : InventoryStatus.RENTED_OUT,
                toStatus: deltaQty > 0 ? InventoryStatus.RENTED_OUT : InventoryStatus.AVAILABLE,
                referenceType: 'DELIVERY_CHALLAN',
                referenceId: dc.id,
                notes: `Lead edit auto-sync for DC ${dc.challanNumber} (${oldQty} -> ${newQty})`,
                performedByUserId: userId,
              },
            });
          }
        }

        await tx.deliveryChallanItem.deleteMany({ where: { deliveryChallanId: dc.id } });
        await tx.deliveryChallanItem.createMany({
          data: parsedItems.map((p) => {
            const meta = existingMetaByMat.get(p.materialId);
            return {
              deliveryChallanId: dc.id,
              materialId: p.materialId,
              ownership: meta?.ownership || p.ownership,
              supplierId: meta?.ownership === MaterialOwnership.SUPPLIER_OWNED ? meta.supplierId : null,
              quantity: p.requestedQty,
              uom: uomByMat.get(p.materialId) || 'Nos',
              remarks: existingRemarksByMat.get(p.materialId) || null,
            };
          }),
        });
      }
    }

    // Re-sync RentalDealItem.dispatchedQty from all deducted DCs on this deal
    if (parsedItems && parsedItems.length > 0) {
      const updatedDeductedDcs = await tx.deliveryChallan.findMany({
        where: { companyId, dealId, inventoryDeducted: true },
        include: { items: true },
      });
      const dispatchedByMat = new Map<string, number>();
      for (const d of updatedDeductedDcs) {
        for (const it of d.items) {
          dispatchedByMat.set(it.materialId, (dispatchedByMat.get(it.materialId) || 0) + it.quantity);
        }
      }
      const dealItems = await tx.rentalDealItem.findMany({ where: { dealId } });
      for (const di of dealItems) {
        const nextDispatched = dispatchedByMat.get(di.materialId) || 0;
        if (di.dispatchedQty !== nextDispatched) {
          await tx.rentalDealItem.update({
            where: { id: di.id },
            data: { dispatchedQty: nextDispatched },
          });
        }
      }
    }
  });
}

// GET /api/v1/leads
leadsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { status, source } = req.query;
    const pagination = parsePagination(req.query, 20, 500);
    const where: any = { companyId: req.user!.companyId };

    if (status) where.status = status as LeadStatus;
    if (source) where.source = source as LeadSource;

    const [leads, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        include: {
          activities: { orderBy: { createdAt: 'desc' }, take: 3 },
          customer: {
            include: {
              documents: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
      }),
      pagination.enabled ? prisma.lead.count({ where }) : Promise.resolve(0),
    ]);

    const enrichedLeads = leads.map((lead) => {
      let isDocsVerified = false;
      let missingDocs: string[] = [];

      if (lead.customer) {
        const compliance = evaluateCustomerCompliance(
          lead.customer.customerType,
          lead.customer.documents || []
        );
        isDocsVerified = compliance.isComplianceComplete;
        missingDocs = compliance.missingDocs;
      }

      return {
        ...lead,
        isDocsVerified,
        missingDocs,
        isDealLocked: false,
      };
    });

    return res.json({
      success: true,
      leads: enrichedLeads,
      ...(pagination.enabled ? { pagination: buildPaginationMeta(total, pagination.page, pagination.limit) } : {}),
    });
  } catch (error) {
    next(error);
  }
});

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

function isValidIndianPhone(val: string): boolean {
  const digits = val.replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(ten) || /^\d{10}$/.test(ten);
}

// POST /api/v1/leads
const createLeadSchema = z.object({
  customerName: z.string().min(2, 'Customer name must be at least 2 characters'),
  customerType: z.nativeEnum(CustomerType).default(CustomerType.PROPRIETORSHIP),
  gstin: z
    .string()
    .optional()
    .or(z.literal(''))
    .nullable()
    .refine((v) => !v || !v.trim() || GSTIN_REGEX.test(v.trim().toUpperCase()), 'Invalid 15-character GSTIN format (e.g. 27ABCDE1234F1Z5)'),
  pan: z
    .string()
    .optional()
    .or(z.literal(''))
    .nullable()
    .refine((v) => !v || !v.trim() || PAN_REGEX.test(v.trim().toUpperCase()), 'Invalid 10-character PAN format (e.g. ABCDE1234F)'),
  poNumber: z.string().optional().or(z.literal('')).nullable(),
  poDate: z.string().optional().or(z.literal('')).nullable(),
  contactPerson: z.string().min(2, 'Contact person must be at least 2 characters'),
  contactPhone: z
    .string()
    .min(10, 'Contact mobile must be at least 10 digits')
    .refine((v) => isValidIndianPhone(v), 'Please enter a valid 10-digit Indian mobile number'),
  contactEmail: z.string().email('Invalid email address').optional().or(z.literal('')).nullable(),
  siteAddress: z.string().min(1, 'Site address is required'),
  billingAddress: z.string().optional().or(z.literal('')).nullable(),
  siteCity: z.string().default('Pune'),
  siteState: z.string().default('Maharashtra'),
  siteStateCode: z.string().default('27'),
  source: z.nativeEnum(LeadSource).default(LeadSource.DIRECT_VISIT),
  expectedStartDate: z.string().optional().or(z.literal('')).nullable(),
  expectedDurationDays: z.number().int().optional(),
  requestedMaterialsJson: z.string().optional(),
  transportResponsibility: z.nativeEnum(TransportResponsibility).default(TransportResponsibility.CUSTOMER_ARRANGED),
  transportMode: z.string().optional(),
  estimatedTransportCharge: z.number().default(0),
  followUpDate: z.string().optional().or(z.literal('')).nullable(),
  notes: z.string().optional(),
}).refine((d) => d.customerType !== 'REGISTERED' || (d.gstin && d.gstin.trim().length > 0), {
  message: 'GSTIN is required when Constitution Type is Registered',
  path: ['gstin'],
}).refine((d) => d.customerType !== 'UNREGISTERED' || (d.pan && d.pan.trim().length > 0), {
  message: 'PAN Card No. is required when Constitution Type is Unregistered',
  path: ['pan'],
});

leadsRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const data = createLeadSchema.parse(req.body);

    const leadNumber = await DocumentNumbers.leadNumber(req.user!.companyId);

    // Automatically check or create Customer Master Account so the client's information,
    // rentals, collected documents, and invoices are instantly centralized from the first touchpoint.
    let customer = await prisma.customer.findFirst({
      where: {
        companyId: req.user!.companyId,
        contactPhone: data.contactPhone,
      },
    });

    if (!customer) {
      const customerCode = await DocumentNumbers.customerCode(req.user!.companyId);
      customer = await prisma.customer.create({
        data: {
          companyId: req.user!.companyId,
          customerCode,
          customerType: data.customerType,
          legalName: data.customerName,
          gstin: data.gstin?.trim() || null,
          pan: data.pan?.trim().toUpperCase() || null,
          contactPerson: data.contactPerson,
          contactPhone: data.contactPhone,
          contactEmail: data.contactEmail || null,
          billingAddress: data.billingAddress?.trim() || data.siteAddress,
          billingCity: data.siteCity || 'Pune',
          billingState: data.siteState || 'Maharashtra',
          billingStateCode: data.siteStateCode || '27',
          billingPincode: '411001',
          shippingAddress: data.siteAddress,
          shippingCity: data.siteCity || 'Pune',
          shippingState: data.siteState || 'Maharashtra',
          shippingStateCode: data.siteStateCode || '27',
          shippingPincode: '411001',
          creditPeriodDays: 30,
        },
      });
    }

    const { billingAddress: _billingAddress, pan: _pan, ...leadCreateData } = data;
    const lead = await prisma.lead.create({
      data: {
        ...leadCreateData,
        gstin: data.gstin?.trim() || null,
        poNumber: data.poNumber?.trim() || null,
        poDate: data.poDate ? new Date(data.poDate) : null,
        contactEmail: data.contactEmail || null,
        companyId: req.user!.companyId,
        leadNumber,
        expectedStartDate: data.expectedStartDate ? new Date(data.expectedStartDate) : null,
        followUpDate: data.followUpDate ? new Date(data.followUpDate) : null,
        assignedUserId: req.user!.id,
        convertedCustomerId: customer.id,
      },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'LEAD',
      entityId: lead.id,
      action: 'CREATE',
      afterState: lead,
      reason: `Lead ${leadNumber} created for ${data.customerName}`,
    });

    return res.status(201).json({ success: true, lead });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/leads/:id
leadsRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const lead = await prisma.lead.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        activities: { orderBy: { createdAt: 'desc' } },
        customer: true,
      },
    });

    if (!lead) throw new AppError('Lead not found', 404);

    return res.json({ success: true, lead });
  } catch (error) {
    next(error);
  }
});

// PUT /api/v1/leads/:id
const updateLeadSchema = z
  .object({
    customerName: z.string().min(2).optional(),
    customerType: z.nativeEnum(CustomerType).optional(),
    gstin: z
      .string()
      .optional()
      .or(z.literal(''))
      .nullable()
      .refine((v) => !v || !v.trim() || GSTIN_REGEX.test(v.trim().toUpperCase()), 'Invalid 15-character GSTIN format (e.g. 27ABCDE1234F1Z5)'),
    pan: z
      .string()
      .optional()
      .or(z.literal(''))
      .nullable()
      .refine((v) => !v || !v.trim() || PAN_REGEX.test(v.trim().toUpperCase()), 'Invalid 10-character PAN format (e.g. ABCDE1234F)'),
    poNumber: z.string().optional().or(z.literal('')).nullable(),
    poDate: z.string().optional().or(z.literal('')).nullable(),
    contactPerson: z.string().min(2).optional(),
    contactPhone: z
      .string()
      .min(10, 'Contact mobile must be at least 10 digits')
      .refine((v) => isValidIndianPhone(v), 'Please enter a valid 10-digit Indian mobile number')
      .optional(),
    contactEmail: z.string().email().optional().or(z.literal('')).nullable(),
    billingAddress: z.string().optional().or(z.literal('')).nullable(),
    siteAddress: z.string().min(1).optional(),
    siteCity: z.string().optional(),
    siteState: z.string().optional(),
    siteStateCode: z.string().optional(),
    source: z.nativeEnum(LeadSource).optional(),
    expectedStartDate: z.string().optional().or(z.literal('')).nullable(),
    expectedDurationDays: z.number().int().optional(),
    requestedMaterialsJson: z.string().optional().nullable(),
    transportResponsibility: z.nativeEnum(TransportResponsibility).optional(),
    transportMode: z.string().optional(),
    estimatedTransportCharge: z.number().optional(),
    followUpDate: z.string().optional().or(z.literal('')).nullable(),
    notes: z.string().optional(),
    status: z.nativeEnum(LeadStatus).optional(),
  })
  .refine((d) => d.customerType !== 'REGISTERED' || (d.gstin && d.gstin.trim().length > 0), {
    message: 'GSTIN is required when Constitution Type is Registered',
    path: ['gstin'],
  });

leadsRouter.put('/:id', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = updateLeadSchema.parse(req.body);

    const lead = await prisma.lead.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!lead) throw new AppError('Lead not found', 404);

    const { billingAddress, pan: _pan, ...leadUpdateData } = data;

    const updated = await prisma.lead.update({
      where: { id: lead.id },
      data: {
        ...leadUpdateData,
        gstin: data.gstin !== undefined ? (data.gstin?.trim() || null) : lead.gstin,
        poNumber: data.poNumber !== undefined ? (data.poNumber?.trim() || null) : lead.poNumber,
        poDate: data.poDate !== undefined ? (data.poDate ? new Date(data.poDate) : null) : lead.poDate,
        contactEmail: data.contactEmail !== undefined ? (data.contactEmail || null) : lead.contactEmail,
        expectedStartDate: data.expectedStartDate ? new Date(data.expectedStartDate) : lead.expectedStartDate,
        followUpDate: data.followUpDate ? new Date(data.followUpDate) : lead.followUpDate,
      },
    });

    // Keep linked Customer record in sync when Lead details are edited
    if (lead.convertedCustomerId) {
      await prisma.customer.updateMany({
        where: { id: lead.convertedCustomerId, companyId: req.user!.companyId },
        data: {
          ...(data.customerName ? { legalName: data.customerName } : {}),
          ...(data.customerType ? { customerType: data.customerType } : {}),
          ...(data.gstin !== undefined ? { gstin: data.gstin?.trim() || null } : {}),
          ...(data.pan !== undefined ? { pan: data.pan?.trim().toUpperCase() || null } : {}),
          ...(data.contactPerson ? { contactPerson: data.contactPerson } : {}),
          ...(data.contactPhone ? { contactPhone: data.contactPhone } : {}),
          ...(data.contactEmail !== undefined ? { contactEmail: data.contactEmail || null } : {}),
          ...(billingAddress?.trim() ? { billingAddress: billingAddress.trim() } : {}),
          ...(data.siteAddress ? { shippingAddress: data.siteAddress } : {}),
          ...(data.siteCity ? { shippingCity: data.siteCity } : {}),
        },
      });
    }

    // Always sync linked Deal & any un-deducted PENDING_ACK Delivery Challans when Lead details or materials are edited
    const linkedDeal = lead.convertedDealId
      ? await prisma.rentalDeal.findFirst({
          where: { id: lead.convertedDealId, companyId: req.user!.companyId },
          include: { items: true },
        })
      : lead.convertedCustomerId
      ? await prisma.rentalDeal.findFirst({
          where: {
            companyId: req.user!.companyId,
            customerId: lead.convertedCustomerId,
            siteAddress: lead.siteAddress,
          },
          include: { items: true },
          orderBy: { createdAt: 'desc' },
        })
      : null;

    if (linkedDeal) {
      const poNumberVal = data.poNumber !== undefined ? (data.poNumber?.trim() || null) : undefined;
      const poDateVal = data.poDate !== undefined ? (data.poDate ? new Date(data.poDate) : null) : undefined;

      if (data.siteAddress || data.siteCity || poNumberVal !== undefined || poDateVal !== undefined) {
        await prisma.rentalDeal.update({
          where: { id: linkedDeal.id },
          data: {
            ...(data.siteAddress ? { siteAddress: data.siteAddress } : {}),
            ...(data.siteCity ? { siteCity: data.siteCity } : {}),
            ...(poNumberVal !== undefined ? { poNumber: poNumberVal } : {}),
            ...(poDateVal !== undefined ? { poDate: poDateVal } : {}),
          },
        });
      }

      if (data.requestedMaterialsJson !== undefined) {
        await syncRequirementsToDeal(req.user!.companyId, linkedDeal, data.requestedMaterialsJson);
      }

      await syncAllChallansFromLead(req.user!.companyId, req.user!.id, linkedDeal.id, {
        siteAddress: data.siteAddress,
        poNumber: poNumberVal,
        poDate: poDateVal,
        requestedMaterialsJson: data.requestedMaterialsJson,
      });
    }

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'LEAD',
      entityId: lead.id,
      action: 'UPDATE',
      afterState: updated,
      reason: `Lead ${lead.leadNumber} details updated`,
    });

    return res.json({ success: true, lead: updated });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/leads/:id/activity
const activitySchema = z.object({
  activityType: z.string().default('CALL'),
  details: z.string().min(2),
  nextFollowUpAt: z.string().optional(),
  status: z.nativeEnum(LeadStatus).optional(),
});

leadsRouter.post('/:id/activity', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = activitySchema.parse(req.body);

    const lead = await prisma.lead.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!lead) throw new AppError('Lead not found', 404);

    const activity = await prisma.leadActivity.create({
      data: {
        leadId: lead.id,
        userId: req.user!.id,
        activityType: data.activityType,
        details: data.details,
        nextFollowUpAt: data.nextFollowUpAt ? new Date(data.nextFollowUpAt) : null,
      },
    });

    const updateData: any = {};
    if (data.status) updateData.status = data.status;
    if (data.nextFollowUpAt) updateData.followUpDate = new Date(data.nextFollowUpAt);

    if (Object.keys(updateData).length > 0) {
      await prisma.lead.update({
        where: { id: lead.id },
        data: updateData,
      });
    }

    return res.json({ success: true, activity });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/leads/:id/convert (Convert Lead to Customer & Deal)
const convertSchema = z.object({
  customerType: z.nativeEnum(CustomerType).default(CustomerType.PROPRIETORSHIP),
  gstin: z.string().optional(),
  pan: z.string().optional(),
});

leadsRouter.post('/:id/convert', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = convertSchema.parse(req.body);

    const lead = await prisma.lead.findFirst({
      where: { id, companyId: req.user!.companyId },
    });
    if (!lead) throw new AppError('Lead not found', 404);

    if (lead.status === LeadStatus.WON) {
      throw new AppError('Lead has already been converted', 400);
    }

    // Check if customer already exists by convertedCustomerId or phone
    let customer = lead.convertedCustomerId
      ? await prisma.customer.findFirst({
          where: { id: lead.convertedCustomerId, companyId: req.user!.companyId },
        })
      : null;

    if (!customer) {
      customer = await prisma.customer.findFirst({
        where: { companyId: req.user!.companyId, contactPhone: lead.contactPhone },
      });
    }

    if (!customer) {
      const customerCode = await DocumentNumbers.customerCode(req.user!.companyId);

      customer = await prisma.customer.create({
        data: {
          companyId: req.user!.companyId,
          customerCode,
          customerType: data.customerType || lead.customerType || CustomerType.PROPRIETORSHIP,
          legalName: lead.customerName,
          gstin: data.gstin || lead.gstin || null,
          pan: data.pan,
          billingAddress: lead.siteAddress,
          billingCity: lead.siteCity,
          billingState: lead.siteState,
          billingStateCode: lead.siteStateCode,
          billingPincode: '411057',
          shippingAddress: lead.siteAddress,
          shippingCity: lead.siteCity,
          shippingState: lead.siteState,
          shippingStateCode: lead.siteStateCode,
          shippingPincode: '411057',
          contactPerson: lead.contactPerson,
          contactPhone: lead.contactPhone,
          contactEmail: lead.contactEmail,
        },
      });
    }

    // Check if a Deal already exists for this lead
    let deal = await prisma.rentalDeal.findFirst({
      where: { companyId: req.user!.companyId, customerId: customer.id, siteAddress: lead.siteAddress },
      include: { items: true },
    });

    if (!deal) {
      const currentYear = new Date().getFullYear();
      const nextYearShort = (currentYear + 1).toString().slice(-2);
      const yearPrefix = `${currentYear.toString().slice(-2)}-${nextYearShort}`;
      const dealNumber = await DocumentNumbers.dealNumber(
        req.user!.companyId,
        (n) => `DEAL/${n.toString().padStart(3, '0')}/${yearPrefix}`
      );

      // Parse material requirements from lead if present
      const itemsToCreate = (await buildDealItemsFromRequirements(req.user!.companyId, lead.requestedMaterialsJson)) ?? [];

      deal = await prisma.rentalDeal.create({
        data: {
          companyId: req.user!.companyId,
          customerId: customer.id,
          dealNumber,
          poNumber: lead.poNumber || null,
          poDate: lead.poDate || null,
          status: DealStatus.DRAFT,
          siteAddress: lead.siteAddress,
          siteCity: lead.siteCity || 'Pune',
          siteState: lead.siteState || 'Maharashtra',
          siteStateCode: lead.siteStateCode || '27',
          rentalStartDate: lead.expectedStartDate || new Date(),
          transportResponsibility: lead.transportResponsibility || TransportResponsibility.CUSTOMER_ARRANGED,
          transportMode: lead.transportMode || 'Customer Vehicle',
          agreedTransportCharge: lead.estimatedTransportCharge || 0,
          remarks: `Auto-generated deal from lead ${lead.leadNumber}`,
          items: itemsToCreate.length > 0 ? { create: itemsToCreate } : undefined,
        },
        include: { items: true },
      });

      await recordAuditLog({
        companyId: req.user!.companyId,
        userId: req.user!.id,
        entityType: 'DEAL',
        entityId: deal.id,
        action: 'CREATE',
        afterState: deal,
        reason: `Draft Deal ${deal.dealNumber} automatically generated from Lead ${lead.leadNumber}`,
      });
    } else if (lead.requestedMaterialsJson && !deal.isSentToAccounts && deal.items.every((i) => i.dispatchedQty === 0)) {
      await syncRequirementsToDeal(req.user!.companyId, deal, lead.requestedMaterialsJson);
    }

    await prisma.lead.update({
      where: { id: lead.id },
      data: {
        status: LeadStatus.WON,
        convertedCustomerId: customer.id,
        convertedDealId: deal.id,
      },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'LEAD',
      entityId: lead.id,
      action: 'CONVERT',
      reason: `Lead ${lead.leadNumber} converted to customer ${customer.customerCode} and created deal ${deal.dealNumber}`,
    });

    return res.json({ success: true, customer, deal });
  } catch (error) {
    next(error);
  }
});
