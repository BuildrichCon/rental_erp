import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { DocumentNumbers } from '../../common/sequence.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, CustomerType, DocumentVerificationStatus, DealStatus, MaterialOwnership, Prisma } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';
import { evaluateCustomerCompliance } from '../../common/compliance.js';
import { parsePagination, buildPaginationMeta } from '../../common/pagination.js';

export const customersRouter = Router();

// GET /api/v1/customers/document-policies
customersRouter.get('/document-policies', authenticate, async (req, res, next) => {
  try {
    const policies = await prisma.customerDocumentPolicy.findMany({
      where: { companyId: req.user!.companyId },
      orderBy: [{ customerType: 'asc' }, { documentType: 'asc' }],
    });
    return res.json({ success: true, policies });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/customers/document-policies (Admin configure)
const policySchema = z.object({
  customerType: z.nativeEnum(CustomerType),
  documentType: z.string().min(2),
  isMandatory: z.boolean(),
  description: z.string().optional(),
});

customersRouter.post('/document-policies', authenticate, authorizeRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = policySchema.parse(req.body);
    const policy = await prisma.customerDocumentPolicy.upsert({
      where: {
        companyId_customerType_documentType: {
          companyId: req.user!.companyId,
          customerType: data.customerType,
          documentType: data.documentType,
        },
      },
      update: {
        isMandatory: data.isMandatory,
        description: data.description,
      },
      create: {
        companyId: req.user!.companyId,
        customerType: data.customerType,
        documentType: data.documentType,
        isMandatory: data.isMandatory,
        description: data.description,
      },
    });

    return res.json({ success: true, policy });
  } catch (error) {
    next(error);
  }
});

// Standard statutory document templates by customer constitution
const STATUTORY_POLICIES: Record<string, Array<{ type: string; name: string; description: string }>> = {
  PROPRIETORSHIP: [
    { type: 'PAN', name: 'PAN Card', description: 'PAN card of the proprietor or business entity' },
    { type: 'GST_CERTIFICATE', name: 'GST Certificate', description: 'GST Registration Certificate (Form GST REG-06)' },
    { type: 'UDYAM_OR_SHOP_ACT', name: 'Udyam / Shop Act License', description: 'MSME Udyam registration or Shop & Establishment Act license' },
  ],
  REGISTERED: [
    { type: 'GST_CERTIFICATE', name: 'GST Certificate', description: 'GST Registration Certificate (Form GST REG-06)' },
    { type: 'PAN', name: 'PAN Card', description: 'PAN card of the business entity' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Aadhaar / Address Proof', description: 'Government issued identity and address proof' },
  ],
  UNREGISTERED: [
    { type: 'PAN', name: 'PAN Card', description: 'PAN card of the proprietor or business entity' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Aadhaar / Address Proof', description: 'Government issued identity and permanent address proof' },
  ],
  INDIVIDUAL: [
    { type: 'PAN', name: 'PAN Card', description: 'PAN card of the individual customer' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Aadhaar / Address Proof', description: 'Government issued identity and permanent address proof' },
  ],
  PARTNERSHIP: [
    { type: 'PAN', name: 'Firm PAN Card', description: 'PAN card of partnership firm' },
    { type: 'PARTNERSHIP_DEED', name: 'Partnership Deed', description: 'Registered Partnership Deed' },
    { type: 'GST_CERTIFICATE', name: 'GST Certificate', description: 'GST Registration Certificate' },
    { type: 'AUTHORIZED_SIGNATORY_LETTER', name: 'Authorized Signatory Letter', description: 'Letter of authorization on partnership letterhead' },
  ],
  PRIVATE_LIMITED: [
    { type: 'PAN', name: 'Company PAN Card', description: 'Company PAN card' },
    { type: 'INCORPORATION_CERTIFICATE', name: 'Certificate of Incorporation', description: 'MCA Certificate of Incorporation' },
    { type: 'GST_CERTIFICATE', name: 'GST Certificate', description: 'GST Registration Certificate' },
    { type: 'BOARD_RESOLUTION', name: 'Board Resolution', description: 'Board resolution authorizing scaffolding rental agreement' },
    { type: 'AUTHORIZED_SIGNATORY_ID', name: 'Authorized Signatory ID', description: 'Photo ID and signature proof of authorized director/signatory' },
  ],
  PUBLIC_LIMITED: [
    { type: 'PAN', name: 'Company PAN Card', description: 'Company PAN card' },
    { type: 'INCORPORATION_CERTIFICATE', name: 'Certificate of Incorporation', description: 'MCA Certificate of Incorporation' },
    { type: 'GST_CERTIFICATE', name: 'GST Certificate', description: 'GST Registration Certificate' },
    { type: 'BOARD_RESOLUTION', name: 'Board Resolution', description: 'Board resolution authorizing scaffolding rental agreement' },
    { type: 'AUTHORIZED_SIGNATORY_ID', name: 'Authorized Signatory ID', description: 'Photo ID and signature proof of authorized director/signatory' },
  ],
};

const DOC_TITLES: Record<string, { name: string; desc: string }> = {
  PAN: {
    name: 'PAN Card',
    desc: 'Permanent Account Number of proprietor, firm, or company',
  },
  GST_CERTIFICATE: {
    name: 'GST Registration Certificate',
    desc: 'Form GST REG-06 with principal place of business',
  },
  UDYAM_OR_SHOP_ACT: {
    name: 'Udyam / Shop & Establishment Act',
    desc: 'MSME Udyam registration or municipal Gumasta/Shop Act license',
  },
  AADHAAR_ADDRESS_PROOF: {
    name: 'Aadhaar / Government ID & Address Proof',
    desc: 'UIDAI Aadhaar Card or Passport/Voter ID with permanent address',
  },
  PARTNERSHIP_DEED: {
    name: 'Registered Partnership Deed',
    desc: 'Attested copy of deed defining profit sharing & business power',
  },
  AUTHORIZED_SIGNATORY_LETTER: {
    name: 'Authorized Signatory Authority Letter',
    desc: 'Partnership firm authorization letter on official letterhead',
  },
  INCORPORATION_CERTIFICATE: {
    name: 'Certificate of Incorporation (COI)',
    desc: 'MCA Ministry of Corporate Affairs incorporation certificate',
  },
  BOARD_RESOLUTION: {
    name: 'Board Resolution for Scaffolding Rental',
    desc: 'Signed board resolution approving rental credit and authorized officer',
  },
  AUTHORIZED_SIGNATORY_ID: {
    name: 'Authorized Signatory Photo ID & Signature',
    desc: 'Director / manager government ID with signature proof',
  },
};

// GET /api/v1/customers
customersRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const { search, status } = req.query;
    const pagination = parsePagination(req.query, 20, 500);
    const where: any = { companyId: req.user!.companyId };

    if (search) {
      where.OR = [
        { legalName: { contains: String(search), mode: 'insensitive' } },
        { customerCode: { contains: String(search), mode: 'insensitive' } },
        { gstin: { contains: String(search), mode: 'insensitive' } },
        { contactPhone: { contains: String(search) } },
      ];
    }

    if (status) {
      where.isActive = status === 'active';
    }

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        include: {
          documents: true,
          _count: { select: { deals: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
      }),
      pagination.enabled ? prisma.customer.count({ where }) : Promise.resolve(0),
    ]);

    const results = customers.map((c) => {
      const compliance = evaluateCustomerCompliance(c.customerType, c.documents);
      const verifiedDocs = c.documents.filter((d) => d.verificationStatus === DocumentVerificationStatus.VERIFIED).length;
      const totalDocs = compliance.checklist.length;
      return {
        ...c,
        totalDocs,
        verifiedDocs,
        isVerified: c.isVerified || compliance.isComplianceComplete,
      };
    });

    return res.json({
      success: true,
      customers: results,
      ...(pagination.enabled ? { pagination: buildPaginationMeta(total, pagination.page, pagination.limit) } : {}),
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/customers/:id
customersRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const customer = await prisma.customer.findFirst({
      where: { id, companyId: req.user!.companyId },
      include: {
        documents: {
          orderBy: { createdAt: 'desc' },
        },
        deals: {
          orderBy: { createdAt: 'desc' },
          include: {
            items: {
              include: {
                material: true,
              },
            },
            deliveryChallans: {
              orderBy: { createdAt: 'desc' },
              include: {
                items: {
                  include: {
                    material: true,
                  },
                },
              },
            },
            inwardChallans: {
              orderBy: { createdAt: 'desc' },
              include: {
                items: {
                  include: {
                    material: true,
                  },
                },
              },
            },
          },
        },
        invoices: {
          orderBy: { invoiceDate: 'desc' },
          include: { items: true },
        },
        quotations: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        leads: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        cheques: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!customer) throw new AppError('Customer not found', 404);

    const compliance = evaluateCustomerCompliance(customer.customerType, customer.documents);
    const checklist = compliance.checklist;
    const isComplianceComplete = compliance.isComplianceComplete;

    return res.json({
      success: true,
      customer,
      checklist,
      policyRequirements: checklist.map((item) => ({
        type: item.documentType,
        name: item.name,
        description: item.description,
        isMandatory: item.isMandatory,
        status: item.status,
        docId: item.docId,
      })),
      documents: customer.documents,
      isComplianceComplete,
      missingDocs: compliance.missingDocs,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/customers
const createCustomerSchema = z.object({
  customerType: z.nativeEnum(CustomerType),
  legalName: z.string().min(2),
  tradeName: z.string().optional().or(z.literal('')).nullable(),
  gstin: z.string().optional().or(z.literal('')).nullable(),
  pan: z.string().optional().or(z.literal('')).nullable(),
  billingAddress: z.string().min(5),
  billingCity: z.string().min(2),
  billingState: z.string().min(2),
  billingStateCode: z.string().min(2),
  billingPincode: z.string().min(5),
  shippingAddress: z.string().optional().or(z.literal('')).nullable(),
  shippingCity: z.string().optional().or(z.literal('')).nullable(),
  shippingState: z.string().optional().or(z.literal('')).nullable(),
  shippingStateCode: z.string().optional().or(z.literal('')).nullable(),
  shippingPincode: z.string().optional().or(z.literal('')).nullable(),
  contactPerson: z.string().min(2),
  contactPhone: z.string().min(10),
  contactEmail: z.string().email().optional().or(z.literal('')).nullable(),
  creditPeriodDays: z.number().int().default(30),
}).refine((d) => d.customerType !== 'REGISTERED' || (d.gstin && d.gstin.trim().length > 0), {
  message: 'GSTIN is required when Constitution Type is Registered',
  path: ['gstin'],
});

customersRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const data = createCustomerSchema.parse(req.body);

    const customerCode = await DocumentNumbers.customerCode(req.user!.companyId);

    const customer = await prisma.customer.create({
      data: {
        ...data,
        companyId: req.user!.companyId,
        customerCode,
        shippingAddress: data.shippingAddress || data.billingAddress,
        shippingCity: data.shippingCity || data.billingCity,
        shippingState: data.shippingState || data.billingState,
        shippingStateCode: data.shippingStateCode || data.billingStateCode,
        shippingPincode: data.shippingPincode || data.billingPincode,
      },
    });

    await recordAuditLog({
      companyId: req.user!.companyId,
      userId: req.user!.id,
      entityType: 'CUSTOMER',
      entityId: customer.id,
      action: 'CREATE',
      afterState: customer,
      reason: 'Customer created',
    });

    return res.status(201).json({ success: true, customer });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/customers/import-legacy
// Import an old/existing company account with historical Delivery Challans, Inward Challans & Main Stock sync
const legacyChallanItemSchema = z.object({
  materialId: z.string().uuid(),
  quantity: z.number().int().positive(),
  monthlyRate: z.number().min(0).optional(),
});

const importLegacySchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  // Used when creating a new company account
  legalName: z.string().min(2).optional(),
  customerType: z.nativeEnum(CustomerType).default(CustomerType.PROPRIETORSHIP),
  gstin: z.string().optional().nullable(),
  contactPerson: z.string().optional(),
  contactPhone: z.string().optional(),
  contactEmail: z.string().optional().nullable(),
  billingAddress: z.string().optional(),
  shippingAddress: z.string().optional(),
  siteAddress: z.string().optional(),
  syncMainStock: z.boolean().default(true),
  deliveryChallans: z
    .array(
      z.object({
        challanNumber: z.string().min(1),
        challanDate: z.string().min(1),
        siteAddress: z.string().optional(),
        vehicleNumber: z.string().optional(),
        driverName: z.string().optional(),
        driverPhone: z.string().optional(),
        notes: z.string().optional(),
        items: z.array(legacyChallanItemSchema).min(1),
      })
    )
    .default([]),
  inwardChallans: z
    .array(
      z.object({
        challanNumber: z.string().min(1),
        returnDate: z.string().min(1),
        vehicleNumber: z.string().optional(),
        driverName: z.string().optional(),
        driverPhone: z.string().optional(),
        notes: z.string().optional(),
        items: z.array(legacyChallanItemSchema).min(1),
      })
    )
    .default([]),
}).refine((d) => d.customerId || d.customerType !== 'REGISTERED' || (d.gstin && d.gstin.trim().length > 0), {
  message: 'GSTIN is required when Constitution Type is Registered',
  path: ['gstin'],
});

async function executeLegacyImport(
  tx: Prisma.TransactionClient,
  companyId: string,
  userId: string,
  data: z.infer<typeof importLegacySchema>
) {
  if (!data.customerId && !data.legalName) {
    throw new AppError('Provide either an existing customerId or a company legalName.', 400);
  }

  // 1. Resolve or create Customer (reuse by customerId or case-insensitive legalName)
  let customer = data.customerId
    ? await tx.customer.findFirst({ where: { id: data.customerId, companyId } })
    : await tx.customer.findFirst({
        where: { companyId, legalName: { equals: data.legalName!.trim(), mode: 'insensitive' } },
      });

  if (!customer) {
    const customerCode = await DocumentNumbers.customerCode(companyId, tx);
    const billAddr = data.billingAddress || data.shippingAddress || data.siteAddress || 'Pune';
    const shipAddr = data.shippingAddress || data.siteAddress || billAddr;
    customer = await tx.customer.create({
      data: {
        companyId,
        customerCode,
        customerType: data.customerType,
        legalName: data.legalName!.trim(),
        gstin: data.gstin || null,
        billingAddress: billAddr,
        billingCity: 'Pune',
        billingState: 'Maharashtra',
        billingStateCode: '27',
        billingPincode: '411057',
        shippingAddress: shipAddr,
        shippingCity: 'Pune',
        shippingState: 'Maharashtra',
        shippingStateCode: '27',
        shippingPincode: '411057',
        contactPerson: data.contactPerson || 'Authorized Signatory',
              contactPhone: data.contactPhone || '0000000000',
              contactEmail: data.contactEmail || null,
              isVerified: true,
            },
          });
        }

        // 2. Aggregate total outward and inward quantities per material
        const matStats = new Map<
          string,
          { outward: number; inward: number; monthlyRate?: number }
        >();

        for (const dc of data.deliveryChallans) {
          for (const it of dc.items) {
            const cur = matStats.get(it.materialId) || { outward: 0, inward: 0 };
            cur.outward += it.quantity;
            if (it.monthlyRate !== undefined) cur.monthlyRate = it.monthlyRate;
            matStats.set(it.materialId, cur);
          }
        }
        for (const ic of data.inwardChallans) {
          for (const it of ic.items) {
            const cur = matStats.get(it.materialId) || { outward: 0, inward: 0 };
            cur.inward += it.quantity;
            matStats.set(it.materialId, cur);
          }
        }

        // Fetch material master rates & any existing custom rates for this company account
        const materialIds = Array.from(matStats.keys());
        const materials = await tx.material.findMany({
          where: { id: { in: materialIds }, companyId },
        });
        const matMap = new Map(materials.map((m) => [m.id, m]));

        const existingDealItems = await tx.rentalDealItem.findMany({
          where: {
            materialId: { in: materialIds },
            deal: { customerId: customer.id, companyId },
          },
          orderBy: { createdAt: 'desc' },
          select: { materialId: true, agreedMonthlyRate: true },
        });
        const existingRateMap = new Map<string, number>();
        for (const edi of existingDealItems) {
          if (!existingRateMap.has(edi.materialId)) {
            existingRateMap.set(edi.materialId, Number(edi.agreedMonthlyRate));
          }
        }

        // Determine earliest date as rentalStartDate
        const allDates = [
          ...data.deliveryChallans.map((d) => new Date(d.challanDate).getTime()),
          ...data.inwardChallans.map((i) => new Date(i.returnDate).getTime()),
        ].filter((t) => !isNaN(t));
        const rentalStartDate = allDates.length > 0 ? new Date(Math.min(...allDates)) : new Date();

        // 3. Create Active Rental Deal for this legacy import
        const dealNumber = await DocumentNumbers.dealNumber(companyId, (n) => `DEAL-${String(n).padStart(4, '0')}`, tx);
        const dealSite = data.siteAddress || customer.shippingAddress || customer.billingAddress;

        const deal = await tx.rentalDeal.create({
          data: {
            companyId,
            customerId: customer.id,
            dealNumber,
            status: DealStatus.ACTIVE_RENTAL,
            siteAddress: dealSite,
            siteCity: customer.shippingCity || 'Pune',
            siteState: customer.shippingState || 'Maharashtra',
            siteStateCode: customer.shippingStateCode || '27',
            rentalStartDate,
            isAdvanceVerified: true,
            paymentTerms: 'Legacy / Opening Balance Import',
            items: {
              create: materialIds.map((mId) => {
                const st = matStats.get(mId)!;
                const mat = matMap.get(mId);
                const mRate = st.monthlyRate ?? existingRateMap.get(mId) ?? Number(mat?.defaultMonthlyRate || 0);
                return {
                  materialId: mId,
                  requestedQty: Math.max(st.outward, st.inward),
                  approvedQty: Math.max(st.outward, st.inward),
                  dispatchedQty: st.outward,
                  returnedQty: st.inward,
                  agreedMonthlyRate: mRate,
                  agreedDailyRate: Number((mRate / 30).toFixed(2)),
                  hsnCode: mat?.hsnCode || '995457',
                };
              }),
            },
          },
        });

        // 4. Create historical Delivery Challans
        for (const dc of data.deliveryChallans) {
          const dup = await tx.deliveryChallan.findFirst({
            where: {
              companyId,
              challanNumber: { equals: dc.challanNumber.trim(), mode: 'insensitive' },
            },
          });
          if (dup) {
            throw new AppError(`Delivery Challan number ${dc.challanNumber} already exists.`, 400);
          }

          await tx.deliveryChallan.create({
            data: {
              companyId,
              dealId: deal.id,
              challanNumber: dc.challanNumber.trim(),
              challanDate: new Date(dc.challanDate),
              vehicleNumber: dc.vehicleNumber || 'LEGACY',
              driverName: dc.driverName || 'Historical Entry',
              driverPhone: dc.driverPhone || customer.contactPhone || '0000000000',
              transporter: 'Historical / Legacy Import',
              siteAddress: dc.siteAddress || dealSite,
              ackStatus: 'STAMPED_COPY_RECEIVED',
              isFinalized: true,
              isSentToAccounts: true,
              inventoryDeducted: data.syncMainStock,
              inventoryDeductedAt: data.syncMainStock ? new Date() : null,
              notes: dc.notes || 'Historical DC imported with opening data',
              createdByUserId: userId,
              items: {
                create: dc.items.map((it) => ({
                  materialId: it.materialId,
                  ownership: MaterialOwnership.OWNED,
                  quantity: it.quantity,
                  uom: matMap.get(it.materialId)?.uom || 'Nos',
                })),
              },
            },
          });
        }

        // 5. Create historical Inward Challans
        for (const ic of data.inwardChallans) {
          const dup = await tx.inwardChallan.findFirst({
            where: { companyId, challanNumber: ic.challanNumber.trim() },
          });
          if (dup) {
            throw new AppError(`Inward Challan number ${ic.challanNumber} already exists.`, 400);
          }

          await tx.inwardChallan.create({
            data: {
              companyId,
              dealId: deal.id,
              challanNumber: ic.challanNumber.trim(),
              returnDate: new Date(ic.returnDate),
              vehicleNumber: ic.vehicleNumber || 'LEGACY',
              driverName: ic.driverName || 'Historical Entry',
              driverPhone: ic.driverPhone || customer.contactPhone || '0000000000',
              transporter: 'Historical / Legacy Import',
              isInspected: true,
              notes: ic.notes || 'Historical Inward imported with opening data',
              receivedByUserId: userId,
              items: {
                create: ic.items.map((it) => ({
                  materialId: it.materialId,
                  ownership: MaterialOwnership.OWNED,
                  qtyAsPerDc: it.quantity,
                  receivedQty: it.quantity,
                  acceptedQty: it.quantity,
                  damagedQty: 0,
                  missingQty: 0,
                })),
              },
            },
          });
        }

        // 6. Sync Main Stock (deduct net on-site qty from availableQty -> rentedOutQty)
        if (data.syncMainStock && materialIds.length > 0) {
          let yard = await tx.inventoryLocation.findFirst({ where: { companyId } });
          if (!yard) {
            yard = await tx.inventoryLocation.create({
              data: { companyId, code: 'MAIN-YARD', name: 'Main Yard' },
            });
          }

          for (const mId of materialIds) {
            const st = matStats.get(mId)!;
            const netOnSite = Math.max(0, st.outward - st.inward);
            if (netOnSite <= 0) continue;

            const bal = await tx.stockBalance.findFirst({
              where: {
                companyId,
                materialId: mId,
                locationId: yard.id,
                ownership: MaterialOwnership.OWNED,
                supplierId: null,
              },
            });

            if (bal) {
              await tx.stockBalance.update({
                where: { id: bal.id },
                data: {
                  availableQty: Math.max(0, bal.availableQty - netOnSite),
                  rentedOutQty: bal.rentedOutQty + netOnSite,
                },
              });
            } else {
              await tx.stockBalance.create({
                data: {
                  companyId,
                  materialId: mId,
                  locationId: yard.id,
                  ownership: MaterialOwnership.OWNED,
                  supplierId: null,
                  availableQty: 0,
                  rentedOutQty: netOnSite,
                },
              });
            }

            await tx.stockMovement.create({
              data: {
                companyId,
                materialId: mId,
                locationId: yard.id,
                ownership: MaterialOwnership.OWNED,
                movementType: 'DISPATCH',
                quantity: netOnSite,
                referenceType: 'DEAL',
                referenceId: deal.id,
                notes: `Legacy import dispatch for ${customer.legalName} (${dealNumber})`,
                performedByUserId: userId,
              },
            });
          }
        }

        return { customer, deal };
}

customersRouter.post(
  '/import-legacy',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD, Role.STORE, Role.ACCOUNTS),
  async (req, res, next) => {
    try {
      const data = importLegacySchema.parse(req.body);
      const companyId = req.user!.companyId;
      const result = await prisma.$transaction((tx) => executeLegacyImport(tx, companyId, req.user!.id, data));

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'CUSTOMER',
        entityId: result.customer.id,
        action: 'CREATE',
        afterState: result,
        reason: `Imported legacy company data for ${result.customer.legalName} (${data.deliveryChallans.length} DCs, ${data.inwardChallans.length} Inwards)`,
      });

      return res.status(201).json({
        success: true,
        message: `Saved historical data for ${result.customer.legalName} (${result.deal.dealNumber})`,
        customer: result.customer,
        deal: result.deal,
      });
    } catch (error) {
      next(error);
    }
  }
);

const bulkImportLegacySchema = z.object({
  companies: z.array(importLegacySchema).min(1),
});

customersRouter.post(
  '/bulk-import-legacy',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD, Role.STORE, Role.ACCOUNTS),
  async (req, res, next) => {
    try {
      const { companies } = bulkImportLegacySchema.parse(req.body);
      const companyId = req.user!.companyId;

      const results = await prisma.$transaction(async (tx) => {
        const imported: Array<{ customerId: string; legalName: string; dealNumber: string }> = [];
        for (const entry of companies) {
          const r = await executeLegacyImport(tx, companyId, req.user!.id, entry);
          imported.push({
            customerId: r.customer.id,
            legalName: r.customer.legalName,
            dealNumber: r.deal.dealNumber,
          });
        }
        return imported;
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'CUSTOMER',
        entityId: companyId,
        action: 'BULK_IMPORT',
        afterState: { count: results.length, results },
        reason: `Bulk imported ${results.length} old company account(s) with historical challans`,
      });

      return res.status(201).json({
        success: true,
        message: `Successfully imported ${results.length} company account(s) & historical challans!`,
        imported: results,
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/v1/customers/:id/material-rates
// Set or update agreed rental rates per material for this specific company across all its deals.
// Once saved, both Monthly Billing and Combined Site Billing generate invoices using these rates.
const updateCustomerMaterialRatesSchema = z.object({
  rates: z
    .array(
      z.object({
        materialId: z.string().uuid(),
        agreedMonthlyRate: z.coerce.number().min(0),
        agreedDailyRate: z.coerce.number().min(0).optional(),
      })
    )
    .min(1),
});

customersRouter.patch(
  '/:id/material-rates',
  authenticate,
  authorizeRoles(Role.ADMIN, Role.ACCOUNTS, Role.RENTAL_LEAD),
  async (req, res, next) => {
    try {
      const customerId = String(req.params.id);
      const companyId = req.user!.companyId;
      const { rates } = updateCustomerMaterialRatesSchema.parse(req.body);

      const customer = await prisma.customer.findFirst({
        where: { id: customerId, companyId },
        include: {
          deals: { select: { id: true } },
        },
      });
      if (!customer) throw new AppError('Customer account not found', 404);

      const dealIds = customer.deals.map((d) => d.id);
      if (dealIds.length === 0) {
        return res.json({
          success: true,
          updatedCount: 0,
          message: 'No deals found for this company yet.',
        });
      }

      const updatedCount = await prisma.$transaction(async (tx) => {
        let count = 0;
        for (const r of rates) {
          const monthly = Math.round(Number(r.agreedMonthlyRate) * 100) / 100;
          const daily =
            r.agreedDailyRate !== undefined && !Number.isNaN(Number(r.agreedDailyRate))
              ? Math.round(Number(r.agreedDailyRate) * 100) / 100
              : Math.round((monthly / 30) * 100) / 100;

          const resUpdate = await tx.rentalDealItem.updateMany({
            where: {
              dealId: { in: dealIds },
              materialId: r.materialId,
            },
            data: {
              agreedMonthlyRate: monthly,
              agreedDailyRate: daily,
            },
          });
          count += resUpdate.count;
        }
        return count;
      });

      await recordAuditLog({
        companyId,
        userId: req.user!.id,
        entityType: 'CUSTOMER',
        entityId: customerId,
        action: 'UPDATE_MATERIAL_RATES',
        afterState: { dealCount: dealIds.length, updatedDealItems: updatedCount, rates },
        reason: `Updated company-specific agreed material rates for ${customer.legalName} (${updatedCount} deal item(s) updated)`,
      });

      return res.json({
        success: true,
        updatedCount,
        message: `Saved agreed material rates for ${customer.legalName} (${updatedCount} deal line item(s) updated). Future invoices will use these rates.`,
      });
    } catch (error) {
      next(error);
    }
  }
);
