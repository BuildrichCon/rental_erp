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
    if (company && (company as any).templateSettings === undefined) {
      const rows = await prisma.$queryRaw<Array<{ templateSettings: any }>>`
        SELECT "templateSettings" FROM "Company" WHERE "id" = ${req.user!.companyId} LIMIT 1
      `;
      (company as any).templateSettings = rows[0]?.templateSettings ?? null;
    }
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
  logoUrl: z.string().nullable().optional(),
  iconUrl: z.string().nullable().optional(),
  themeColor: z.string().optional(),
  templateSettings: z.any().optional().nullable(),
  termsAndConditions: z.string().optional(),
  bankName: z.string().optional(),
  bankBranch: z.string().optional(),
  bankAccountName: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  bankIfscCode: z.string().optional(),
  bankUpiId: z.string().optional(),
});

companiesRouter.put('/current', authenticate, authorizeRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = updateCompanySchema.parse(req.body);
    const { templateSettings, ...restData } = data;
    const before = await prisma.company.findUnique({ where: { id: req.user!.companyId } });

    let company =
      Object.keys(restData).length > 0
        ? await prisma.company.update({
            where: { id: req.user!.companyId },
            data: restData,
          })
        : before!;

    if (templateSettings !== undefined) {
      if (templateSettings === null) {
        await prisma.$executeRaw`
          UPDATE "Company" SET "templateSettings" = NULL, "updatedAt" = NOW() WHERE "id" = ${req.user!.companyId}
        `;
      } else {
        const jsonStr = JSON.stringify(templateSettings);
        await prisma.$executeRaw`
          UPDATE "Company" SET "templateSettings" = ${jsonStr}::jsonb, "updatedAt" = NOW() WHERE "id" = ${req.user!.companyId}
        `;
      }
      (company as any).templateSettings = templateSettings;
    }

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

// ---------------------------------------------------------------------------
// POST /api/v1/companies - Create a new company and initialize its workspace, inventory & admin access
// ---------------------------------------------------------------------------
const createCompanySchema = z.object({
  legalName: z.string().min(2, 'Legal name must be at least 2 characters'),
  code: z.string().min(2, 'Company code must be at least 2 characters').toUpperCase(),
  tradeName: z.string().optional(),
  gstin: z.string().optional(),
  addressLine1: z.string().min(2, 'Address is required'),
  addressLine2: z.string().optional(),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  stateCode: z.string().default('27'),
  pincode: z.string().default('411057'),
  phone: z.string().min(5, 'Phone number is required'),
  email: z.string().email('Valid email is required'),
  website: z.string().optional(),
  invoicePrefix: z.string().default('BS'),
  dcPrefix: z.string().default('DC'),
  inPrefix: z.string().default('IN'),
  termsAndConditions: z.string().optional(),
  copyCatalog: z.boolean().default(true),
});

const MASTER_MATERIALS_CATALOG = [
  { sr: 1, name: 'H Frame (2 Mtr. x 1 Mtr.)', cat: 'FRAME', size: '2.0m x 1.0m', mRate: 150, dRate: 6 },
  { sr: 2, name: 'H Frame (2 Mtr x 2Mtr)', cat: 'FRAME', size: '2.0m x 2.0m', mRate: 180, dRate: 7 },
  { sr: 3, name: 'H Frame (1Mtr x 1Mtr)', cat: 'FRAME', size: '1.0m x 1.0m', mRate: 100, dRate: 4 },
  { sr: 4, name: 'Cross Bracing (2.50 Mtr.)', cat: 'BRACING', size: '2.50m', mRate: 75, dRate: 3 },
  { sr: 5, name: 'Platform (0.3 Mtr. x 2.50 Mtr.)', cat: 'PLATFORM', size: '0.3m x 2.5m', mRate: 150, dRate: 6 },
  { sr: 6, name: 'Swivel Coupler', cat: 'COUPLER', size: 'Standard', mRate: 25, dRate: 1 },
  { sr: 7, name: 'Right Angle Coupler', cat: 'COUPLER', size: 'Standard', mRate: 25, dRate: 1 },
  { sr: 8, name: 'Pipe (3.00 Mtr.)', cat: 'PIPE', size: '3.00m', mRate: 60, dRate: 2.5 },
  { sr: 9, name: 'Pipe (6.00 Mtr.)', cat: 'PIPE', size: '6.00m', mRate: 120, dRate: 5 },
  { sr: 10, name: 'Spigot Pin', cat: 'PIN', size: 'Standard', mRate: 15, dRate: 0.6 },
  { sr: 11, name: 'Joint Pin (Expanded)', cat: 'PIN', size: 'Expanded', mRate: 20, dRate: 0.8 },
  { sr: 12, name: 'Cuplock Vertical (0.50 Mtr.)', cat: 'CUPLOCK', size: '0.50m', mRate: 35, dRate: 1.5 },
  { sr: 13, name: 'Cuplock Vertical (1.00 Mtr.)', cat: 'CUPLOCK', size: '1.00m', mRate: 55, dRate: 2.2 },
  { sr: 14, name: 'Cuplock Vertical (1.50 Mtr.)', cat: 'CUPLOCK', size: '1.50m', mRate: 75, dRate: 3.0 },
  { sr: 15, name: 'Cuplock Vertical (2.00 Mtr.)', cat: 'CUPLOCK', size: '2.00m', mRate: 95, dRate: 3.8 },
  { sr: 16, name: 'Cuplock Vertical (2.50 Mtr.)', cat: 'CUPLOCK', size: '2.50m', mRate: 115, dRate: 4.6 },
  { sr: 17, name: 'Cuplock Vertical (3.00 Mtr.)', cat: 'CUPLOCK', size: '3.00m', mRate: 140, dRate: 5.5 },
  { sr: 18, name: 'Cuplock Horizontal (0.60 Mtr.)', cat: 'CUPLOCK', size: '0.60m', mRate: 30, dRate: 1.2 },
  { sr: 19, name: 'Cuplock Horizontal (0.90 Mtr.)', cat: 'CUPLOCK', size: '0.90m', mRate: 40, dRate: 1.6 },
  { sr: 20, name: 'Cuplock Horizontal (1.00 Mtr.)', cat: 'CUPLOCK', size: '1.00m', mRate: 45, dRate: 1.8 },
  { sr: 21, name: 'Cuplock Horizontal (1.20 Mtr.)', cat: 'CUPLOCK', size: '1.20m', mRate: 50, dRate: 2.0 },
  { sr: 22, name: 'Cuplock Horizontal (1.50 Mtr.)', cat: 'CUPLOCK', size: '1.50m', mRate: 60, dRate: 2.4 },
  { sr: 23, name: 'Cuplock Horizontal (2.00 Mtr.)', cat: 'CUPLOCK', size: '2.00m', mRate: 80, dRate: 3.2 },
  { sr: 24, name: 'Adj. Base jack (600 mm)', cat: 'JACK', size: '600mm', mRate: 45, dRate: 1.8 },
  { sr: 25, name: 'Adj. U Jack (600 mm)', cat: 'JACK', size: '600mm', mRate: 50, dRate: 2.0 },
  { sr: 26, name: 'Props 2 Mtr x 2 Mtr', cat: 'PROP', size: '2m x 2m', mRate: 70, dRate: 2.8 },
  { sr: 27, name: 'Props 2 Mtr x 3 Mtr', cat: 'PROP', size: '2m x 3m', mRate: 90, dRate: 3.6 },
];

companiesRouter.post('/', authenticate, authorizeRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = createCompanySchema.parse(req.body);

    const existing = await prisma.company.findUnique({
      where: { code: data.code },
    });

    if (existing) {
      res.status(409).json({
        success: false,
        message: `Company with code '${data.code}' already exists. Please pick a distinct code.`,
      });
      return;
    }

    // 1. Create company record
    const company = await prisma.company.create({
      data: {
        code: data.code,
        legalName: data.legalName,
        tradeName: data.tradeName || data.legalName,
        gstin: data.gstin || '27AABCB0000A1Z5',
        addressLine1: data.addressLine1,
        addressLine2: data.addressLine2,
        city: data.city,
        state: data.state,
        stateCode: data.stateCode,
        pincode: data.pincode,
        phone: data.phone,
        email: data.email,
        website: data.website,
        invoicePrefix: data.invoicePrefix,
        dcPrefix: data.dcPrefix,
        inPrefix: data.inPrefix,
        termsAndConditions:
          data.termsAndConditions ||
          '1. If any scaffolding material found damaged/scrap/lost then you have to pay charges of new material.\n2. Material should not be shifted from one site to another site without our permission.\n3. Transportation (Both side), Loading, Unloading, Installation, Removing in Client scope.',
      },
    });

    // 2. Grant current Admin user ADMIN membership in the new company
    await prisma.companyMembership.create({
      data: {
        userId: req.user!.id,
        companyId: company.id,
        role: Role.ADMIN,
        isDefault: false,
      },
    });

    // 3. Create default primary yard for inventory
    const yard = await prisma.inventoryLocation.create({
      data: {
        companyId: company.id,
        code: `YARD-${company.code}`,
        name: `${company.tradeName || company.legalName} Main Yard`,
        address: `${data.addressLine1}, ${data.city}`,
      },
    });

    // 4. Initialize Standard Customer Document Policies
    const docTypes = ['PAN', 'GST_CERTIFICATE', 'INCORPORATION_CERTIFICATE', 'ADDRESS_PROOF', 'AUTHORIZED_SIGNATORY'];
    for (const doc of docTypes) {
      await prisma.customerDocumentPolicy.create({
        data: {
          companyId: company.id,
          customerType: 'PRIVATE_LIMITED',
          documentType: doc,
          isMandatory: doc === 'PAN' || doc === 'GST_CERTIFICATE',
        },
      });
    }

    // 5. Populate standard scaffolding inventory catalog if requested
    if (data.copyCatalog) {
      for (const m of MASTER_MATERIALS_CATALOG) {
        const code = `MAT-${m.sr.toString().padStart(3, '0')}`;
        const mat = await prisma.material.create({
          data: {
            companyId: company.id,
            code,
            name: m.name,
            category: m.cat,
            size: m.size,
            uom: 'Nos',
            defaultMonthlyRate: m.mRate,
            defaultDailyRate: m.dRate,
          },
        });

        // Initialize zero stock balance entry in the main yard
        await prisma.stockBalance.create({
          data: {
            companyId: company.id,
            locationId: yard.id,
            materialId: mat.id,
            ownership: 'OWNED',
            availableQty: 0,
            rentedOutQty: 0,
            reservedQty: 0,
            damagedQty: 0,
            missingQty: 0,
          },
        });
      }
    }

    await recordAuditLog({
      companyId: company.id,
      userId: req.user!.id,
      entityType: 'COMPANY',
      entityId: company.id,
      action: 'CREATE',
      afterState: company,
      reason: `Company '${company.legalName}' (${company.code}) created by Admin with initialized yard & catalog.`,
    });

    res.status(201).json({
      success: true,
      message: `Company '${company.legalName}' created successfully with dedicated yard and stock inventory.`,
      company,
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// GET /api/v1/companies/sequences - View current document serial counters (Admin)
// ---------------------------------------------------------------------------
companiesRouter.get('/sequences', authenticate, authorizeRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const companyId = req.user!.companyId;
    const [company, seqRows, dcCount, inCount, invCount, quoCount] = await Promise.all([
      prisma.company.findUnique({
        where: { id: companyId },
        select: { dcPrefix: true, inPrefix: true, invoicePrefix: true },
      }),
      prisma.$queryRaw<Array<{ key: string; value: number; updatedAt: Date }>>`
        SELECT "key", "value", "updatedAt" FROM "DocumentSequence" WHERE "companyId" = ${companyId}
      `,
      prisma.deliveryChallan.count({ where: { companyId } }),
      prisma.inwardChallan.count({ where: { companyId } }),
      prisma.invoice.count({ where: { companyId } }),
      prisma.quotation.count({ where: { companyId } }),
    ]);

    const seqMap = new Map(seqRows.map((r) => [r.key, Number(r.value)]));

    const dcLast = seqMap.has('DELIVERY_CHALLAN') ? seqMap.get('DELIVERY_CHALLAN')! : dcCount;
    const inLast = seqMap.has('INWARD_CHALLAN') ? seqMap.get('INWARD_CHALLAN')! : inCount;
    const invLast = seqMap.has('INVOICE') ? seqMap.get('INVOICE')! : invCount;
    const quoLast = seqMap.has('QUOTATION') ? seqMap.get('QUOTATION')! : quoCount;

    return res.json({
      success: true,
      prefixes: {
        dcPrefix: company?.dcPrefix || 'DC',
        inPrefix: company?.inPrefix || 'IN',
        invoicePrefix: company?.invoicePrefix || 'BS',
      },
      sequences: {
        DELIVERY_CHALLAN: { lastValue: dcLast, nextNumber: dcLast + 1 },
        INWARD_CHALLAN: { lastValue: inLast, nextNumber: inLast + 1 },
        INVOICE: { lastValue: invLast, nextNumber: invLast + 1 },
        QUOTATION: { lastValue: quoLast, nextNumber: quoLast + 1 },
      },
    });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// PUT /api/v1/companies/sequences - Set starting serial numbers (Admin)
// ---------------------------------------------------------------------------
const updateSequencesSchema = z.object({
  DELIVERY_CHALLAN: z.number().int().min(1).optional(),
  INWARD_CHALLAN: z.number().int().min(1).optional(),
  INVOICE: z.number().int().min(1).optional(),
  QUOTATION: z.number().int().min(1).optional(),
});

companiesRouter.put('/sequences', authenticate, authorizeRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = updateSequencesSchema.parse(req.body);
    const companyId = req.user!.companyId;

    const entries: Array<[string, number]> = [];
    if (data.DELIVERY_CHALLAN !== undefined) entries.push(['DELIVERY_CHALLAN', data.DELIVERY_CHALLAN - 1]);
    if (data.INWARD_CHALLAN !== undefined) entries.push(['INWARD_CHALLAN', data.INWARD_CHALLAN - 1]);
    if (data.INVOICE !== undefined) entries.push(['INVOICE', data.INVOICE - 1]);
    if (data.QUOTATION !== undefined) entries.push(['QUOTATION', data.QUOTATION - 1]);

    for (const [key, val] of entries) {
      await prisma.$executeRaw`
        INSERT INTO "DocumentSequence" ("id", "companyId", "key", "value", "updatedAt")
        VALUES (gen_random_uuid()::text, ${companyId}, ${key}, ${val}, NOW())
        ON CONFLICT ("companyId", "key")
        DO UPDATE SET "value" = ${val}, "updatedAt" = NOW()
      `;
    }

    await recordAuditLog({
      companyId,
      userId: req.user!.id,
      entityType: 'DOCUMENT_SEQUENCE',
      entityId: companyId,
      action: 'UPDATE',
      afterState: data,
      reason: 'Document serial starting numbers updated by Admin',
    });

    return res.json({
      success: true,
      message: 'Document serial numbers updated! New documents will continue serially from these numbers.',
    });
  } catch (error) {
    next(error);
  }
});
