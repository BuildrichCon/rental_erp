import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../common/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { authorizeRoles } from '../../middleware/rbac.js';
import { Role, CustomerType, DocumentVerificationStatus } from '@prisma/client';
import { AppError } from '../../common/errors.js';
import { recordAuditLog } from '../../common/audit.js';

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

    const [customers, policies] = await Promise.all([
      prisma.customer.findMany({
        where,
        include: {
          documents: true,
          _count: { select: { deals: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.customerDocumentPolicy.findMany({
        where: { companyId: req.user!.companyId, isMandatory: true },
      }),
    ]);

    const policyCountByType: Record<string, number> = {};
    for (const p of policies) {
      policyCountByType[p.customerType] = (policyCountByType[p.customerType] || 0) + 1;
    }

    const results = customers.map((c) => {
      const verifiedDocs = c.documents.filter((d) => d.verificationStatus === DocumentVerificationStatus.VERIFIED).length;
      const totalDocs = policyCountByType[c.customerType] || (STATUTORY_POLICIES[c.customerType]?.length ?? 3);
      return {
        ...c,
        totalDocs,
        verifiedDocs,
      };
    });

    return res.json({ success: true, customers: results });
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
          take: 5,
        },
      },
    });

    if (!customer) throw new AppError('Customer not found', 404);

    let mandatoryPolicies = await prisma.customerDocumentPolicy.findMany({
      where: {
        companyId: req.user!.companyId,
        customerType: customer.customerType,
        isMandatory: true,
      },
    });

    // If policies don't exist yet for this company, populate from standard statutory templates
    if (mandatoryPolicies.length === 0) {
      const defaults = STATUTORY_POLICIES[customer.customerType] || [];
      if (defaults.length > 0) {
        await prisma.customerDocumentPolicy.createMany({
          data: defaults.map((d) => ({
            companyId: req.user!.companyId,
            customerType: customer.customerType,
            documentType: d.type,
            isMandatory: true,
            description: d.description,
          })),
          skipDuplicates: true,
        });

        mandatoryPolicies = await prisma.customerDocumentPolicy.findMany({
          where: {
            companyId: req.user!.companyId,
            customerType: customer.customerType,
            isMandatory: true,
          },
        });
      }
    }

    const checklist = mandatoryPolicies.map((p) => {
      const uploadedDoc = customer.documents.find((d) => d.documentType === p.documentType);
      const titleInfo = DOC_TITLES[p.documentType] || {
        name: p.documentType.replace(/_/g, ' '),
        desc: p.description || 'Mandatory compliance document under Rule D',
      };

      return {
        documentType: p.documentType,
        name: titleInfo.name,
        description: p.description || titleInfo.desc,
        isMandatory: true,
        isUploaded: !!uploadedDoc,
        status: uploadedDoc ? uploadedDoc.verificationStatus : 'MISSING',
        docId: uploadedDoc ? uploadedDoc.id : null,
        uploadedDoc: uploadedDoc
          ? {
              id: uploadedDoc.id,
              originalName: uploadedDoc.originalName,
              mimeType: uploadedDoc.mimeType,
              fileSize: uploadedDoc.fileSize,
              fileKey: uploadedDoc.fileKey,
              verificationStatus: uploadedDoc.verificationStatus,
              rejectionReason: uploadedDoc.rejectionReason,
              verifiedAt: uploadedDoc.verifiedAt,
              createdAt: uploadedDoc.createdAt,
            }
          : null,
      };
    });

    const isComplianceComplete =
      checklist.length > 0 && checklist.every((item) => item.status === DocumentVerificationStatus.VERIFIED);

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
});

customersRouter.post('/', authenticate, authorizeRoles(Role.ADMIN, Role.RENTAL_LEAD), async (req, res, next) => {
  try {
    const data = createCustomerSchema.parse(req.body);

    const count = await prisma.customer.count({ where: { companyId: req.user!.companyId } });
    const customerCode = `CUST-${(count + 1).toString().padStart(3, '0')}`;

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
