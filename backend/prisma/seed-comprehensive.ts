import {
  PrismaClient,
  CustomerType,
  DocumentVerificationStatus,
  LeadSource,
  LeadStatus,
  DealStatus,
  MaterialOwnership,
  InventoryStatus,
  MovementType,
  TransportResponsibility,
  TransportBillingTreatment,
  InvoiceStatus,
  PaymentMethod,
  SettlementStatus,
  Role,
} from '@prisma/client';
import { calculateGst, numberToIndianWords } from '../src/common/gst.js';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// UTC date helpers (prevents IST +1 day drift on billing periods & notes)
// ---------------------------------------------------------------------------
function utcStart(year: number, month1Based: number, day: number): Date {
  return new Date(Date.UTC(year, month1Based - 1, day, 0, 0, 0, 0));
}

function utcEnd(year: number, month1Based: number, day: number): Date {
  return new Date(Date.UTC(year, month1Based - 1, day, 23, 59, 59, 999));
}

function fmtUtc(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ---------------------------------------------------------------------------
// In-memory exact stock ledger tracker
// ---------------------------------------------------------------------------
interface LedgerKey {
  materialId: string;
  materialCode: string;
  materialName: string;
  ownership: MaterialOwnership;
  supplierId: string | null;
}

interface LedgerRow extends LedgerKey {
  openingQty: number;
  availableQty: number;
  reservedQty: number;
  dispatchedQty: number;
  rentedOutQty: number;
  returnInspectionQty: number;
  damagedQty: number;
  missingQty: number;
  underRepairQty: number;
}

function makeKey(materialId: string, ownership: MaterialOwnership, supplierId: string | null): string {
  return `${materialId}|${ownership}|${supplierId ?? 'NONE'}`;
}

async function clearTransactionalData() {
  await prisma.$transaction([
    prisma.documentFollowUp.deleteMany(),
    prisma.stockReconciliationLog.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.customerSettlement.deleteMany(),
    prisma.paymentAllocation.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.invoiceItem.deleteMany(),
    prisma.invoice.deleteMany(),
    prisma.rentalBillingPeriod.deleteMany(),
    prisma.customerCheque.deleteMany(),
    prisma.recoveryActivity.deleteMany(),
    prisma.damageAssessment.deleteMany(),
    prisma.inwardChallanItem.deleteMany(),
    prisma.inwardChallan.deleteMany(),
    prisma.deliveryChallanItem.deleteMany(),
    prisma.deliveryChallan.deleteMany(),
    prisma.stockReservation.deleteMany(),
    prisma.stockMovement.deleteMany(),
    prisma.stockBalance.deleteMany(),
    prisma.supplierAllocation.deleteMany(),
    prisma.rentalDealItem.deleteMany(),
    prisma.rentalDeal.deleteMany(),
    prisma.quotationItem.deleteMany(),
    prisma.quotation.deleteMany(),
    prisma.leadActivity.deleteMany(),
    prisma.lead.deleteMany(),
    prisma.customerDocument.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.supplier.deleteMany(),
    prisma.documentSequence.deleteMany(),
  ]);
}

async function main() {
  console.log('========================================================================');
  console.log('  BUILDRICH SCAFFOLDING ERP — COMPREHENSIVE SEED SCRIPT');
  console.log('========================================================================');

  // 1. Clear all transactional / dummy data safely
  await clearTransactionalData();
  console.log('✓ Cleared all transactional & dummy tables.');

  // 2. Locate primary company (BS), yard location, users, materials
  const company =
    (await prisma.company.findUnique({ where: { code: 'BS' } })) ??
    (await prisma.company.findFirst({ where: { isActive: true } }));
  if (!company) {
    throw new Error('No active company found. Run `npx tsx prisma/seed-users.ts` first.');
  }

  let yard = await prisma.inventoryLocation.findFirst({
    where: { companyId: company.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!yard) {
    yard = await prisma.inventoryLocation.create({
      data: {
        companyId: company.id,
        code: 'MAIN-YARD',
        name: `${company.code} Main Yard`,
        address: 'Marunji Road, Wakad, Pune',
      },
    });
  }

  const memberships = await prisma.companyMembership.findMany({
    where: { companyId: company.id },
    include: { user: true },
  });
  const byRole = (role: Role) => memberships.find((m) => m.role === role)?.user;
  const adminUser = byRole(Role.ADMIN) ?? memberships[0]?.user;
  const leadUser = byRole(Role.RENTAL_LEAD) ?? adminUser;
  const storeUser = byRole(Role.STORE) ?? adminUser;
  const accountsUser = byRole(Role.ACCOUNTS) ?? adminUser;

  if (!adminUser) {
    throw new Error('No users found for company. Run `npx tsx prisma/seed-users.ts` first.');
  }

  const materials = await prisma.material.findMany({
    where: { companyId: company.id, isActive: true },
    orderBy: { code: 'asc' },
  });
  if (materials.length < 15) {
    throw new Error(`Expected materials catalog to be seeded, found only ${materials.length}. Run \`npx tsx prisma/seed-materials.ts\` first.`);
  }

  const matByCode = new Map(materials.map((m) => [m.code, m]));
  const getMat = (code: string) => {
    const m = matByCode.get(code);
    if (!m) throw new Error(`Material ${code} not found in company ${company.code}`);
    return m;
  };

  // Commonly used scaffolding items
  const M_HFRAME_2X1 = getMat('MAT-001'); // H Frame (2 Mtr. x 1 Mtr.)
  const M_HFRAME_2X2 = getMat('MAT-002'); // H Frame (2 Mtr x 2Mtr)
  const M_BRACE = getMat('MAT-004');      // Cross Bracing (2.50 Mtr.)
  const M_PLATFORM = getMat('MAT-005');   // Platform (0.3 Mtr. x 2.50 Mtr.)
  const M_SWIVEL = getMat('MAT-006');     // Swivel Coupler
  const M_RIGHT_C = getMat('MAT-007');    // Right Angle Coupler
  const M_PIPE_3M = getMat('MAT-008');    // Pipe (3.00 Mtr.)
  const M_PIPE_6M = getMat('MAT-009');    // Pipe (6.00 Mtr.)
  const M_SPIGOT = getMat('MAT-010');     // Spigot Pin
  const M_VERT_2M = getMat('MAT-015');    // Cuplock Vertical (2.00 Mtr.)
  const M_VERT_3M = getMat('MAT-017');    // Cuplock Vertical (3.00 Mtr.)
  const M_HORZ_1_2 = getMat('MAT-021');   // Cuplock Horizontal (1.20 Mtr.)
  const M_HORZ_1_5 = getMat('MAT-022');   // Cuplock Horizontal (1.50 Mtr.)
  const M_BASE_JACK = getMat('MAT-025');  // Adj. Base jack (600 mm)
  const M_U_JACK = getMat('MAT-026');     // Adj. U Jack (600 mm)
  const M_SPAN = getMat('MAT-034');       // Span (2 Mtr. X 2 Mtr.)

  console.log(`✓ Company: ${company.legalName} (${company.code}, StateCode: ${company.stateCode})`);
  console.log(`✓ Yard: ${yard.name} (${yard.code})`);
  console.log(`✓ Materials available: ${materials.length}`);

  // -------------------------------------------------------------------------
  // 3. Suppliers (Rule B)
  // -------------------------------------------------------------------------
  const sup1 = await prisma.supplier.create({
    data: {
      companyId: company.id,
      code: 'SUP-001',
      name: 'Maharashtra Scaffolding Suppliers',
      gstin: '27AABCM4567K1Z2',
      phone: '9822112233',
      email: 'dispatch@mhscaff.in',
      address: 'Bhosari MIDC, Sector 7, Pune 411026',
      paymentTerms: '30 days from monthly bill',
    },
  });

  const sup2 = await prisma.supplier.create({
    data: {
      companyId: company.id,
      code: 'SUP-002',
      name: 'Pune Steel Hire Co.',
      gstin: '27AAACP8899R1Z6',
      phone: '9850445566',
      email: 'hire@punesteel.in',
      address: 'Chakan Industrial Area, Phase II, Pune 410501',
      paymentTerms: '45 days net',
    },
  });

  // -------------------------------------------------------------------------
  // 4. Stock Ledger Initialization (Opening Balances)
  // -------------------------------------------------------------------------
  const ledger = new Map<string, LedgerRow>();

  async function initStock(
    material: { id: string; code: string; name: string },
    qty: number,
    ownership: MaterialOwnership = MaterialOwnership.OWNED,
    supplierId: string | null = null,
    note?: string
  ) {
    const key = makeKey(material.id, ownership, supplierId);
    ledger.set(key, {
      materialId: material.id,
      materialCode: material.code,
      materialName: material.name,
      ownership,
      supplierId,
      openingQty: qty,
      availableQty: qty,
      reservedQty: 0,
      dispatchedQty: 0,
      rentedOutQty: 0,
      returnInspectionQty: 0,
      damagedQty: 0,
      missingQty: 0,
      underRepairQty: 0,
    });

    await prisma.stockMovement.create({
      data: {
        companyId: company.id,
        locationId: yard!.id,
        materialId: material.id,
        ownership,
        supplierId,
        movementType: ownership === MaterialOwnership.OWNED ? MovementType.OPENING_BALANCE : MovementType.RECEIPT,
        quantity: qty,
        fromStatus: null,
        toStatus: InventoryStatus.AVAILABLE,
        referenceType: ownership === MaterialOwnership.OWNED ? 'IMPORT' : 'SUPPLIER_RECEIPT',
        referenceId: supplierId ?? yard!.id,
        notes: note ?? (ownership === MaterialOwnership.OWNED ? 'Opening owned yard balance' : 'Sub-rental supplier opening stock'),
        performedByUserId: storeUser.id,
        createdAt: utcStart(2026, 4, 1),
      },
    });
  }

  // Opening OWNED yard stock (generous realistic numbers to cover every DC cleanly)
  const openingOwned: Array<[typeof M_HFRAME_2X1, number]> = [
    [M_HFRAME_2X1, 500],
    [M_HFRAME_2X2, 250],
    [M_BRACE, 900],
    [M_PLATFORM, 300],
    [M_SWIVEL, 1500],
    [M_RIGHT_C, 900],
    [M_PIPE_3M, 600],
    [M_PIPE_6M, 400],
    [M_SPIGOT, 800],
    [M_VERT_2M, 800],
    [M_VERT_3M, 1800],
    [M_HORZ_1_2, 7000],
    [M_HORZ_1_5, 2500],
    [M_BASE_JACK, 1500],
    [M_U_JACK, 1800],
    [M_SPAN, 200],
  ];
  for (const [mat, qty] of openingOwned) {
    await initStock(mat, qty, MaterialOwnership.OWNED, null);
  }

  // Opening SUPPLIER_OWNED (Rule B) stock
  await initStock(M_VERT_3M, 250, MaterialOwnership.SUPPLIER_OWNED, sup1.id, 'Rule B sub-rental stock from Maharashtra Scaffolding Suppliers');
  await initStock(M_HORZ_1_2, 400, MaterialOwnership.SUPPLIER_OWNED, sup1.id, 'Rule B sub-rental stock from Maharashtra Scaffolding Suppliers');
  await initStock(M_PIPE_6M, 150, MaterialOwnership.SUPPLIER_OWNED, sup2.id, 'Rule B sub-rental stock from Pune Steel Hire Co.');

  // Helper to apply DC dispatch to ledger + StockMovement
  async function recordDispatchMovement(
    dcId: string,
    dcNumber: string,
    dcDate: Date,
    materialId: string,
    qty: number,
    ownership: MaterialOwnership = MaterialOwnership.OWNED,
    supplierId: string | null = null
  ) {
    const key = makeKey(materialId, ownership, supplierId);
    const row = ledger.get(key);
    if (!row) throw new Error(`No stock ledger row for ${key}`);
    if (row.availableQty < qty) {
      throw new Error(`Insufficient stock for ${row.materialCode} (${ownership}): need ${qty}, have ${row.availableQty}`);
    }
    row.availableQty -= qty;
    row.rentedOutQty += qty;

    await prisma.stockMovement.create({
      data: {
        companyId: company.id,
        locationId: yard!.id,
        materialId,
        ownership,
        supplierId,
        movementType: ownership === MaterialOwnership.SUPPLIER_OWNED ? MovementType.SUPPLIER_DIRECT_DISPATCH : MovementType.DISPATCH,
        quantity: qty,
        fromStatus: InventoryStatus.AVAILABLE,
        toStatus: InventoryStatus.RENTED_OUT,
        referenceType: 'DELIVERY_CHALLAN',
        referenceId: dcId,
        notes: `Dispatched via ${dcNumber}`,
        performedByUserId: storeUser.id,
        createdAt: dcDate,
      },
    });
  }

  // Helper to apply Inward Challan return to ledger + StockMovement
  async function recordReturnMovement(
    icId: string,
    icNumber: string,
    returnDate: Date,
    materialId: string,
    receivedQty: number,
    acceptedQty: number,
    damagedQty: number,
    missingQty: number,
    ownership: MaterialOwnership = MaterialOwnership.OWNED,
    supplierId: string | null = null
  ) {
    if (acceptedQty + damagedQty + missingQty !== receivedQty) {
      throw new Error(`Return math mismatch on ${icNumber}: ${acceptedQty} + ${damagedQty} + ${missingQty} != ${receivedQty}`);
    }
    const key = makeKey(materialId, ownership, supplierId);
    const row = ledger.get(key);
    if (!row) throw new Error(`No stock ledger row for ${key}`);
    if (row.rentedOutQty < receivedQty) {
      throw new Error(`Cannot return ${receivedQty} of ${row.materialCode}; only ${row.rentedOutQty} rented out`);
    }
    row.rentedOutQty -= receivedQty;
    row.availableQty += acceptedQty;
    row.damagedQty += damagedQty;
    row.missingQty += missingQty;

    if (acceptedQty > 0) {
      await prisma.stockMovement.create({
        data: {
          companyId: company.id,
          locationId: yard!.id,
          materialId,
          ownership,
          supplierId,
          movementType: MovementType.RETURN_RECEIVED,
          quantity: acceptedQty,
          fromStatus: InventoryStatus.RENTED_OUT,
          toStatus: InventoryStatus.AVAILABLE,
          referenceType: 'INWARD_CHALLAN',
          referenceId: icId,
          notes: `Returned via ${icNumber}: Accepted ${acceptedQty}, Damaged ${damagedQty}, Missing ${missingQty}`,
          performedByUserId: storeUser.id,
          createdAt: returnDate,
        },
      });
    }

    if (damagedQty > 0) {
      await prisma.stockMovement.create({
        data: {
          companyId: company.id,
          locationId: yard!.id,
          materialId,
          ownership,
          supplierId,
          movementType: MovementType.INSPECTION_DAMAGED,
          quantity: damagedQty,
          fromStatus: InventoryStatus.RENTED_OUT,
          toStatus: InventoryStatus.DAMAGED,
          referenceType: 'INWARD_CHALLAN',
          referenceId: icId,
          notes: `Damaged stock inspected on ${icNumber}`,
          performedByUserId: storeUser.id,
          createdAt: returnDate,
        },
      });
    }

    if (missingQty > 0) {
      await prisma.stockMovement.create({
        data: {
          companyId: company.id,
          locationId: yard!.id,
          materialId,
          ownership,
          supplierId,
          movementType: MovementType.INSPECTION_MISSING,
          quantity: missingQty,
          fromStatus: InventoryStatus.RENTED_OUT,
          toStatus: InventoryStatus.MISSING,
          referenceType: 'INWARD_CHALLAN',
          referenceId: icId,
          notes: `Shortfall / missing stock recorded on ${icNumber}`,
          performedByUserId: storeUser.id,
          createdAt: returnDate,
        },
      });
    }
  }

  // -------------------------------------------------------------------------
  // 5. Customers (6 diverse companies + KYC docs)
  // -------------------------------------------------------------------------
  const custSuresh = await prisma.customer.create({
    data: {
      companyId: company.id,
      customerCode: 'CUST-001',
      customerType: CustomerType.REGISTERED,
      legalName: 'SURESH ENTERPRISES',
      tradeName: 'Suresh Enterprises Infra',
      gstin: '27CDYPR8997L1ZT',
      pan: 'CDYPR8997L',
      billingAddress: 'Shop 14, Sai Residency, Baner Road',
      billingCity: 'Pune',
      billingState: 'Maharashtra',
      billingStateCode: '27',
      billingPincode: '411045',
      shippingAddress: 'Balewadi High Street Site, Plot 12',
      shippingCity: 'Pune',
      shippingState: 'Maharashtra',
      shippingStateCode: '27',
      shippingPincode: '411045',
      contactPerson: 'Suresh Patil',
      contactPhone: '9822334455',
      contactEmail: 'suresh@sureshenterprises.in',
      creditPeriodDays: 30,
      isVerified: true,
    },
  });

  const custApex = await prisma.customer.create({
    data: {
      companyId: company.id,
      customerCode: 'CUST-002',
      customerType: CustomerType.REGISTERED,
      legalName: 'Apex Heights Infrastructure Pvt Ltd',
      tradeName: 'Apex Heights',
      gstin: '27AAACA9999P1Z3',
      pan: 'AAACA9999P',
      billingAddress: 'Level 5, Trade Tower, Senapati Bapat Road',
      billingCity: 'Pune',
      billingState: 'Maharashtra',
      billingStateCode: '27',
      billingPincode: '411016',
      shippingAddress: 'Hinjewadi Phase 3, Plot IT-07',
      shippingCity: 'Pune',
      shippingState: 'Maharashtra',
      shippingStateCode: '27',
      shippingPincode: '411057',
      contactPerson: 'Vikram Deshmukh',
      contactPhone: '9823009911',
      contactEmail: 'procurement@apexheights.in',
      creditPeriodDays: 30,
      isVerified: true,
    },
  });

  const custGanesh = await prisma.customer.create({
    data: {
      companyId: company.id,
      customerCode: 'CUST-003',
      customerType: CustomerType.UNREGISTERED,
      legalName: 'Shree Ganesh Builders',
      tradeName: 'Ganesh Builders & Contractors',
      gstin: null,
      pan: 'ABCDE1234F',
      billingAddress: 'Survey 42, Katraj-Kondhwa Road',
      billingCity: 'Pune',
      billingState: 'Maharashtra',
      billingStateCode: '27',
      billingPincode: '411046',
      shippingAddress: 'Undri Commercial Complex, Plot 8',
      shippingCity: 'Pune',
      shippingState: 'Maharashtra',
      shippingStateCode: '27',
      shippingPincode: '411060',
      contactPerson: 'Ganesh Shinde',
      contactPhone: '9765432109',
      contactEmail: 'ganesh.builders@gmail.com',
      creditPeriodDays: 15,
      isVerified: true,
    },
  });

  const custKaveri = await prisma.customer.create({
    data: {
      companyId: company.id,
      customerCode: 'CUST-004',
      customerType: CustomerType.REGISTERED,
      legalName: 'Kaveri Metro Corp',
      tradeName: 'Kaveri Metro Rail Works',
      gstin: '29AABCK1234F1Z5',
      pan: 'AABCK1234F',
      billingAddress: '18, MG Road, Indiranagar',
      billingCity: 'Bengaluru',
      billingState: 'Karnataka',
      billingStateCode: '29',
      billingPincode: '560038',
      shippingAddress: 'Whitefield Metro Depot Yard, Gate 3',
      shippingCity: 'Bengaluru',
      shippingState: 'Karnataka',
      shippingStateCode: '29',
      shippingPincode: '560066',
      contactPerson: 'Raghavendra Rao',
      contactPhone: '9845012345',
      contactEmail: 'accounts@kaverimetro.in',
      creditPeriodDays: 45,
      isVerified: true,
    },
  });

  const custDeccan = await prisma.customer.create({
    data: {
      companyId: company.id,
      customerCode: 'CUST-005',
      customerType: CustomerType.REGISTERED,
      legalName: 'Deccan Infra Developers',
      tradeName: 'Deccan Infra',
      gstin: '27AABCD5678G1Z9',
      pan: 'AABCD5678G',
      billingAddress: 'Plot 91, Prabhat Road, Deccan Gymkhana',
      billingCity: 'Pune',
      billingState: 'Maharashtra',
      billingStateCode: '27',
      billingPincode: '411004',
      shippingAddress: 'Sus-Pashan Link Road, Site B',
      shippingCity: 'Pune',
      shippingState: 'Maharashtra',
      shippingStateCode: '27',
      shippingPincode: '411021',
      contactPerson: 'Milind Kulkarni',
      contactPhone: '9922887766',
      contactEmail: 'milind@deccaninfra.in',
      creditPeriodDays: 30,
      isVerified: false, // Pending KYC
    },
  });

  const custSahyadri = await prisma.customer.create({
    data: {
      companyId: company.id,
      customerCode: 'CUST-006',
      customerType: CustomerType.REGISTERED,
      legalName: 'Sahyadri Constructions',
      tradeName: 'Sahyadri Civil Works',
      gstin: '27AABCS4321H1Z1',
      pan: 'AABCS4321H',
      billingAddress: 'Office 302, Pride Silicon Plaza, SB Road',
      billingCity: 'Pune',
      billingState: 'Maharashtra',
      billingStateCode: '27',
      billingPincode: '411016',
      shippingAddress: 'Wakad-Tathawade Highway Site',
      shippingCity: 'Pune',
      shippingState: 'Maharashtra',
      shippingStateCode: '27',
      shippingPincode: '411033',
      contactPerson: 'Nitin Joshi',
      contactPhone: '9822990011',
      contactEmail: 'nitin@sahyadriconstructions.in',
      creditPeriodDays: 30,
      isVerified: true,
    },
  });

  // KYC Documents
  const verifiedDocs: Array<{ customerId: string; type: string; file: string }> = [
    { customerId: custSuresh.id, type: 'GST_CERTIFICATE', file: 'suresh_gst.pdf' },
    { customerId: custSuresh.id, type: 'PAN', file: 'suresh_pan.pdf' },
    { customerId: custApex.id, type: 'GST_CERTIFICATE', file: 'apex_gst.pdf' },
    { customerId: custApex.id, type: 'INCORPORATION_CERTIFICATE', file: 'apex_coi.pdf' },
    { customerId: custApex.id, type: 'PAN', file: 'apex_pan.pdf' },
    { customerId: custGanesh.id, type: 'PAN', file: 'ganesh_pan.pdf' },
    { customerId: custGanesh.id, type: 'AADHAAR', file: 'ganesh_aadhaar.pdf' },
    { customerId: custKaveri.id, type: 'GST_CERTIFICATE', file: 'kaveri_gst_ka.pdf' },
    { customerId: custKaveri.id, type: 'PAN', file: 'kaveri_pan.pdf' },
    { customerId: custSahyadri.id, type: 'GST_CERTIFICATE', file: 'sahyadri_gst.pdf' },
    { customerId: custSahyadri.id, type: 'PAN', file: 'sahyadri_pan.pdf' },
  ];
  for (const d of verifiedDocs) {
    await prisma.customerDocument.create({
      data: {
        customerId: d.customerId,
        documentType: d.type,
        fileKey: `seed/kyc/${d.file}`,
        originalName: d.file,
        mimeType: 'application/pdf',
        fileSize: 245760,
        verificationStatus: DocumentVerificationStatus.VERIFIED,
        verifiedByUserId: adminUser.id,
        verifiedAt: utcStart(2026, 9, 15),
      },
    });
  }
  // Pending KYC doc for Deccan Infra Developers
  await prisma.customerDocument.create({
    data: {
      customerId: custDeccan.id,
      documentType: 'PAN',
      fileKey: 'seed/kyc/deccan_pan_pending.pdf',
      originalName: 'deccan_pan_pending.pdf',
      mimeType: 'application/pdf',
      fileSize: 184320,
      verificationStatus: DocumentVerificationStatus.PENDING,
    },
  });

  // Document Follow-Up for Deccan Infra Developers
  await prisma.documentFollowUp.create({
    data: {
      companyId: company.id,
      customerId: custDeccan.id,
      documentType: 'GST_CERTIFICATE',
      documentLabel: 'GST Registration Certificate (Maharashtra)',
      followUpDate: utcStart(2026, 12, 30),
      notes: 'Called Milind Kulkarni; promised to email latest GST certificate + signed address proof before dispatch.',
      isCompleted: false,
      createdByUserId: leadUser.id,
    },
  });

  // Security Cheques Register
  await prisma.customerCheque.createMany({
    data: [
      {
        companyId: company.id,
        customerId: custSuresh.id,
        chequeNumber: '458901',
        bankName: 'HDFC Bank',
        branchName: 'Baner, Pune',
        chequeType: 'SECURITY_BLANK',
        receivedDate: utcStart(2026, 10, 1),
        accountHolderName: 'SURESH ENTERPRISES',
        isStampedAndSigned: true,
        status: 'IN_SAFE',
        notes: 'Blank security cheque held in office safe against Balewadi & Kumar Pinnacle sites.',
        receivedByUserId: accountsUser.id,
      },
      {
        companyId: company.id,
        customerId: custKaveri.id,
        chequeNumber: '782314',
        bankName: 'ICICI Bank',
        branchName: 'Indiranagar, Bengaluru',
        chequeType: 'PDC',
        chequeDate: utcStart(2027, 1, 15),
        amount: 150000,
        receivedDate: utcStart(2026, 10, 10),
        accountHolderName: 'Kaveri Metro Corp',
        isStampedAndSigned: true,
        status: 'IN_SAFE',
        notes: 'Post-dated security cheque for Whitefield Metro Depot Yard.',
        receivedByUserId: accountsUser.id,
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 6. Leads (5 leads across NEW, QUALIFIED, PROPOSAL_SENT, WON)
  // -------------------------------------------------------------------------
  const lead1 = await prisma.lead.create({
    data: {
      companyId: company.id,
      leadNumber: 'LEAD-001',
      source: LeadSource.REFERRAL,
      customerName: 'Narmada Skyscrapers LLP',
      customerType: CustomerType.REGISTERED,
      gstin: '27AAACN1122K1Z4',
      contactPerson: 'Prakash Nair',
      contactPhone: '9822441100',
      contactEmail: 'prakash@narmadaskies.in',
      siteAddress: 'Kharadi EON Free Zone, Plot 15',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      expectedStartDate: utcStart(2027, 1, 5),
      expectedDurationDays: 120,
      transportResponsibility: TransportResponsibility.COMPANY_ARRANGED,
      estimatedTransportCharge: 12000,
      assignedUserId: leadUser.id,
      status: LeadStatus.NEW,
      followUpDate: utcStart(2026, 12, 29),
      notes: 'High-rise facade H-frame enquiry. Needs quote for 150 sets.',
    },
  });

  const lead2 = await prisma.lead.create({
    data: {
      companyId: company.id,
      leadNumber: 'LEAD-002',
      source: LeadSource.PHONE_CALL,
      customerName: 'Shree Sai Civil Works',
      customerType: CustomerType.UNREGISTERED,
      gstin: null,
      contactPerson: 'Santosh Pawar',
      contactPhone: '9860123456',
      contactEmail: 'saisiwil@gmail.com',
      siteAddress: 'Pimpri-Chinchwad, Sector 24 Site',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      expectedStartDate: utcStart(2027, 1, 10),
      expectedDurationDays: 60,
      transportResponsibility: TransportResponsibility.CUSTOMER_ARRANGED,
      assignedUserId: leadUser.id,
      status: LeadStatus.QUALIFIED,
      followUpDate: utcStart(2026, 12, 31),
      notes: 'UNREGISTERED contractor — PAN Card No: ABCPW5544L. Billing Address: Shop 4, Nigdi Pradhikaran, Pune 411044 (different from Site Address).',
    },
  });

  const lead3 = await prisma.lead.create({
    data: {
      companyId: company.id,
      leadNumber: 'LEAD-003',
      source: LeadSource.WEBSITE,
      customerName: 'Orion Industrial Logistics',
      customerType: CustomerType.REGISTERED,
      gstin: '27AAACO7788M1Z2',
      contactPerson: 'Deepak Mehta',
      contactPhone: '9822778899',
      contactEmail: 'deepak@orionlogistics.in',
      siteAddress: 'Talegaon MIDC, Warehouse Bay 4',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      expectedStartDate: utcStart(2027, 1, 2),
      expectedDurationDays: 90,
      transportResponsibility: TransportResponsibility.COMPANY_ARRANGED,
      estimatedTransportCharge: 18000,
      assignedUserId: leadUser.id,
      status: LeadStatus.PROPOSAL_SENT,
      followUpDate: utcStart(2026, 12, 30),
      notes: 'Quotation sent for cuplock staging around overhead crane bays.',
    },
  });

  const lead4 = await prisma.lead.create({
    data: {
      companyId: company.id,
      leadNumber: 'LEAD-004',
      source: LeadSource.DIRECT_VISIT,
      customerName: 'SURESH ENTERPRISES',
      customerType: CustomerType.REGISTERED,
      gstin: custSuresh.gstin,
      poNumber: 'SE/PO/2026/088',
      poDate: utcStart(2026, 10, 1),
      contactPerson: custSuresh.contactPerson,
      contactPhone: custSuresh.contactPhone,
      contactEmail: custSuresh.contactEmail,
      siteAddress: 'Balewadi High Street Site, Plot 12',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      expectedStartDate: utcStart(2026, 10, 5),
      expectedDurationDays: 180,
      assignedUserId: leadUser.id,
      status: LeadStatus.WON,
      convertedCustomerId: custSuresh.id,
      notes: 'Converted to multi-site rental account.',
    },
  });

  const lead5 = await prisma.lead.create({
    data: {
      companyId: company.id,
      leadNumber: 'LEAD-005',
      source: LeadSource.REFERRAL,
      customerName: 'Apex Heights Infrastructure Pvt Ltd',
      customerType: CustomerType.REGISTERED,
      gstin: custApex.gstin,
      poNumber: 'APEX/WO/2026/402',
      poDate: utcStart(2026, 10, 12),
      contactPerson: custApex.contactPerson,
      contactPhone: custApex.contactPhone,
      contactEmail: custApex.contactEmail,
      siteAddress: 'Tata Projects Ltd Campus, Hinjewadi Phase 3',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      expectedStartDate: utcStart(2026, 10, 15),
      expectedDurationDays: 150,
      assignedUserId: leadUser.id,
      status: LeadStatus.WON,
      convertedCustomerId: custApex.id,
      notes: 'Third-party Ship-To consignee order for Tata Projects Ltd.',
    },
  });

  await prisma.leadActivity.createMany({
    data: [
      {
        leadId: lead1.id,
        userId: leadUser.id,
        activityType: 'CALL',
        details: 'Initial requirement gathering for 150 H-Frame sets at Kharadi.',
        nextFollowUpAt: utcStart(2026, 12, 29),
      },
      {
        leadId: lead2.id,
        userId: leadUser.id,
        activityType: 'FOLLOW_UP',
        details: 'Confirmed unregistered contractor PAN ABCPW5544L and separate billing address.',
        nextFollowUpAt: utcStart(2026, 12, 31),
      },
      {
        leadId: lead3.id,
        userId: leadUser.id,
        activityType: 'STATUS_CHANGE',
        details: 'Sent Quotation QTN/002/2026-27 via email; awaiting PO approval.',
        nextFollowUpAt: utcStart(2026, 12, 30),
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 7. Rental Deals (11 comprehensive scenarios)
  // -------------------------------------------------------------------------

  // DEAL-001: SURESH ENTERPRISES — Balewadi Site (2 DCs: DC/30/2026-27, DC/31/2026-27)
  const deal001 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custSuresh.id,
      dealNumber: 'DEAL-001',
      poNumber: 'SE/PO/2026/088',
      poDate: utcStart(2026, 10, 1),
      status: DealStatus.ACTIVE_RENTAL,
      siteAddress: 'Balewadi Site — Plot 12, High Street',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2026, 10, 1),
      expectedEndDate: utcStart(2027, 3, 31),
      securityDeposit: 50000,
      depositPaymentMethod: 'NEFT',
      depositUtrNumber: 'HDFCN2610019944',
      depositBankName: 'HDFC Bank',
      depositPaymentDate: utcStart(2026, 10, 1),
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 10, 1),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 10, 1),
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 5),
      transportResponsibility: TransportResponsibility.COMPANY_ARRANGED,
      transportMode: 'Tempo 407',
      agreedTransportCharge: 6000,
      transportBillingTreatment: TransportBillingTreatment.SEPARATELY_BILLED,
      paymentTerms: 'Net 30 days',
      remarks: 'SURESH ENTERPRISES — Balewadi Site (multi-DC combined billing client)',
      items: {
        create: [
          { materialId: M_VERT_3M.id, requestedQty: 200, approvedQty: 200, dispatchedQty: 200, agreedMonthlyRate: 140, agreedDailyRate: 5.5 },
          { materialId: M_HORZ_1_2.id, requestedQty: 400, approvedQty: 400, dispatchedQty: 400, agreedMonthlyRate: 50, agreedDailyRate: 2.0 },
          { materialId: M_BASE_JACK.id, requestedQty: 120, approvedQty: 120, dispatchedQty: 120, agreedMonthlyRate: 45, agreedDailyRate: 1.8 },
        ],
      },
    },
  });

  // Update lead4 conversion link
  await prisma.lead.update({ where: { id: lead4.id }, data: { convertedDealId: deal001.id } });

  const dc30 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal001.id,
      challanNumber: 'DC/30/2026-27',
      challanDate: utcStart(2026, 10, 1),
      vehicleNumber: 'MH14JK3011',
      driverName: 'Ramesh Mane',
      driverPhone: '9822003011',
      transporter: 'Buildrich Logistics',
      transportMode: 'Tempo 407',
      transportResponsibility: TransportResponsibility.COMPANY_ARRANGED,
      siteAddress: deal001.siteAddress,
      poNumber: deal001.poNumber,
      poDate: deal001.poDate,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 2),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 10, 1),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_VERT_3M.id, quantity: 120 },
          { materialId: M_HORZ_1_2.id, quantity: 240 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc30.id, dc30.challanNumber, dc30.challanDate, M_VERT_3M.id, 120);
  await recordDispatchMovement(dc30.id, dc30.challanNumber, dc30.challanDate, M_HORZ_1_2.id, 240);

  const dc31 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal001.id,
      challanNumber: 'DC/31/2026-27',
      challanDate: utcStart(2026, 10, 4),
      vehicleNumber: 'MH14JK3122',
      driverName: 'Suresh Jadhav',
      driverPhone: '9822003122',
      transporter: 'Buildrich Logistics',
      transportMode: 'Eicher 14ft',
      transportResponsibility: TransportResponsibility.COMPANY_ARRANGED,
      siteAddress: deal001.siteAddress,
      poNumber: deal001.poNumber,
      poDate: deal001.poDate,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 5),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 10, 4),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_VERT_3M.id, quantity: 80 },
          { materialId: M_HORZ_1_2.id, quantity: 160 },
          { materialId: M_BASE_JACK.id, quantity: 120 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc31.id, dc31.challanNumber, dc31.challanDate, M_VERT_3M.id, 80);
  await recordDispatchMovement(dc31.id, dc31.challanNumber, dc31.challanDate, M_HORZ_1_2.id, 160);
  await recordDispatchMovement(dc31.id, dc31.challanNumber, dc31.challanDate, M_BASE_JACK.id, 120);

  // DEAL-002: SURESH ENTERPRISES — Kumar Pinnacle - Tadiwala (3 DCs: DC/32, DC/33, DC/34)
  // Includes Rule B Supplier-Owned allocation from sup1!
  const deal002 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custSuresh.id,
      dealNumber: 'DEAL-002',
      poNumber: 'SE/PO/2026/099',
      poDate: utcStart(2026, 10, 10),
      status: DealStatus.ACTIVE_RENTAL,
      siteAddress: 'Kumar Pinnacle - Tadiwala Road Site',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2026, 10, 10),
      expectedEndDate: utcStart(2027, 4, 10),
      securityDeposit: 75000,
      depositPaymentMethod: 'RTGS',
      depositUtrNumber: 'HDFCR2610105566',
      depositBankName: 'HDFC Bank',
      depositPaymentDate: utcStart(2026, 10, 10),
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 10, 10),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 10, 10),
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 15),
      transportResponsibility: TransportResponsibility.CUSTOMER_ARRANGED,
      paymentTerms: 'Net 30 days',
      remarks: 'SURESH ENTERPRISES — Kumar Pinnacle Site (3 DCs including Rule B supplier-owned batch)',
      items: {
        create: [
          { materialId: M_VERT_2M.id, requestedQty: 150, approvedQty: 150, dispatchedQty: 150, agreedMonthlyRate: 95, agreedDailyRate: 3.8 },
          { materialId: M_HORZ_1_5.id, requestedQty: 300, approvedQty: 300, dispatchedQty: 300, agreedMonthlyRate: 60, agreedDailyRate: 2.4 },
          { materialId: M_U_JACK.id, requestedQty: 150, approvedQty: 150, dispatchedQty: 150, agreedMonthlyRate: 50, agreedDailyRate: 2.0 },
          {
            materialId: M_VERT_3M.id,
            ownership: MaterialOwnership.SUPPLIER_OWNED,
            supplierId: sup1.id,
            requestedQty: 100,
            approvedQty: 100,
            dispatchedQty: 100,
            agreedMonthlyRate: 145,
            agreedDailyRate: 5.8,
          },
        ],
      },
    },
  });

  await prisma.supplierAllocation.create({
    data: {
      companyId: company.id,
      dealId: deal002.id,
      supplierId: sup1.id,
      materialId: M_VERT_3M.id,
      allocatedQty: 100,
      deliveredDirectQty: 100,
    },
  });

  const dc32 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal002.id,
      challanNumber: 'DC/32/2026-27',
      challanDate: utcStart(2026, 10, 11),
      vehicleNumber: 'MH12TR3201',
      driverName: 'Mahesh Koli',
      driverPhone: '9822003201',
      transporter: 'Client Arranged',
      siteAddress: deal002.siteAddress,
      poNumber: deal002.poNumber,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 12),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 10, 11),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_VERT_2M.id, quantity: 150 },
          { materialId: M_U_JACK.id, quantity: 150 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc32.id, dc32.challanNumber, dc32.challanDate, M_VERT_2M.id, 150);
  await recordDispatchMovement(dc32.id, dc32.challanNumber, dc32.challanDate, M_U_JACK.id, 150);

  const dc33 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal002.id,
      challanNumber: 'DC/33/2026-27',
      challanDate: utcStart(2026, 10, 13),
      vehicleNumber: 'MH12TR3302',
      driverName: 'Vijay Bhosale',
      driverPhone: '9822003302',
      transporter: 'Client Arranged',
      siteAddress: deal002.siteAddress,
      poNumber: deal002.poNumber,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 14),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 10, 13),
      createdByUserId: storeUser.id,
      items: {
        create: [{ materialId: M_HORZ_1_5.id, quantity: 300 }],
      },
    },
  });
  await recordDispatchMovement(dc33.id, dc33.challanNumber, dc33.challanDate, M_HORZ_1_5.id, 300);

  const dc34 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal002.id,
      challanNumber: 'DC/34/2026-27',
      challanDate: utcStart(2026, 10, 15),
      vehicleNumber: 'MH14SP3403',
      driverName: 'Ganpat More',
      driverPhone: '9822003403',
      transporter: 'Maharashtra Scaffolding Suppliers',
      siteAddress: deal002.siteAddress,
      poNumber: deal002.poNumber,
      ackStatus: 'SIGNED_BY_DRIVER',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 15),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 10, 15),
      notes: 'Rule B direct supplier dispatch from SUP-001',
      createdByUserId: storeUser.id,
      items: {
        create: [
          {
            materialId: M_VERT_3M.id,
            ownership: MaterialOwnership.SUPPLIER_OWNED,
            supplierId: sup1.id,
            quantity: 100,
          },
        ],
      },
    },
  });
  await recordDispatchMovement(dc34.id, dc34.challanNumber, dc34.challanDate, M_VERT_3M.id, 100, MaterialOwnership.SUPPLIER_OWNED, sup1.id);

  // DEAL-003: Apex Heights — Third-party Consignee (Ship to: Tata Projects Ltd)
  const deal003 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custApex.id,
      dealNumber: 'DEAL-003',
      poNumber: 'APEX/WO/2026/402',
      poDate: utcStart(2026, 10, 12),
      status: DealStatus.ACTIVE_RENTAL,
      siteAddress: 'Hinjewadi Phase 3, Tower B Campus',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      consigneeName: 'Tata Projects Ltd',
      consigneeGstin: '27AAACT2727Q1ZW',
      consigneeAddress: 'Plot IT-07, Rajiv Gandhi Infotech Park, Hinjewadi Phase 3',
      consigneeCity: 'Pune',
      consigneeState: 'Maharashtra',
      consigneeStateCode: '27',
      consigneeContactPerson: 'Anil Kapoor (Site Engineer)',
      consigneeContactPhone: '9820011223',
      consigneeEmail: 'anil.kapoor@tataprojects.example',
      rentalStartDate: utcStart(2026, 10, 15),
      expectedEndDate: utcStart(2027, 4, 15),
      securityDeposit: 60000,
      depositPaymentMethod: 'UPI',
      depositUtrNumber: 'UPI261015009912',
      depositBankName: 'ICICI Bank',
      depositPaymentDate: utcStart(2026, 10, 14),
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 10, 14),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 10, 14),
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 16),
      remarks: 'Third-party Ship-To consignee scenario (Billed to Apex Heights, Shipped to Tata Projects Ltd)',
      items: {
        create: [
          { materialId: M_HFRAME_2X1.id, requestedQty: 120, approvedQty: 120, dispatchedQty: 120, agreedMonthlyRate: 150, agreedDailyRate: 6.0 },
          { materialId: M_BRACE.id, requestedQty: 240, approvedQty: 240, dispatchedQty: 240, agreedMonthlyRate: 75, agreedDailyRate: 3.0 },
          { materialId: M_PLATFORM.id, requestedQty: 80, approvedQty: 80, dispatchedQty: 80, agreedMonthlyRate: 150, agreedDailyRate: 6.0 },
        ],
      },
    },
  });
  await prisma.lead.update({ where: { id: lead5.id }, data: { convertedDealId: deal003.id } });

  const dc35 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal003.id,
      challanNumber: 'DC/35/2026-27',
      challanDate: utcStart(2026, 10, 15),
      vehicleNumber: 'MH14AP3501',
      driverName: 'Santosh Kale',
      driverPhone: '9822003501',
      transporter: 'Buildrich Logistics',
      siteAddress: 'Plot IT-07, Rajiv Gandhi Infotech Park, Hinjewadi Phase 3 (Tata Projects Ltd)',
      poNumber: deal003.poNumber,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 16),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 10, 15),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_HFRAME_2X1.id, quantity: 120 },
          { materialId: M_BRACE.id, quantity: 240 },
          { materialId: M_PLATFORM.id, quantity: 80 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc35.id, dc35.challanNumber, dc35.challanDate, M_HFRAME_2X1.id, 120);
  await recordDispatchMovement(dc35.id, dc35.challanNumber, dc35.challanDate, M_BRACE.id, 240);
  await recordDispatchMovement(dc35.id, dc35.challanNumber, dc35.challanDate, M_PLATFORM.id, 80);

  // DEAL-004: Shree Ganesh Builders (Unregistered, PAN) — ACTIVE_RENTAL with NO Inward Challan
  // MUST NOT appear in /shortfall!
  const deal004 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custGanesh.id,
      dealNumber: 'DEAL-004',
      poNumber: 'SGB/2026/19',
      poDate: utcStart(2026, 11, 1),
      status: DealStatus.ACTIVE_RENTAL,
      siteAddress: 'Undri Commercial Complex, Plot 8',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2026, 11, 1),
      expectedEndDate: utcStart(2027, 2, 28),
      securityDeposit: 25000,
      depositPaymentMethod: 'CASH',
      depositPaymentDate: utcStart(2026, 11, 1),
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 11, 1),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 11, 1),
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 11, 2),
      remarks: 'Active rental with NO inward challan — MUST be excluded from /shortfall.',
      items: {
        create: [
          { materialId: M_HFRAME_2X2.id, requestedQty: 40, approvedQty: 40, dispatchedQty: 40, agreedMonthlyRate: 180, agreedDailyRate: 7.0 },
          { materialId: M_SWIVEL.id, requestedQty: 150, approvedQty: 150, dispatchedQty: 150, agreedMonthlyRate: 25, agreedDailyRate: 1.0 },
        ],
      },
    },
  });

  const dc36 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal004.id,
      challanNumber: 'DC/36/2026-27',
      challanDate: utcStart(2026, 11, 1),
      vehicleNumber: 'MH12SG3601',
      driverName: 'Dilip Chavan',
      driverPhone: '9822003601',
      transporter: 'Client Arranged',
      siteAddress: deal004.siteAddress,
      ackStatus: 'SIGNED_BY_DRIVER',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 11, 2),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 11, 1),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_HFRAME_2X2.id, quantity: 40 },
          { materialId: M_SWIVEL.id, quantity: 150 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc36.id, dc36.challanNumber, dc36.challanDate, M_HFRAME_2X2.id, 40);
  await recordDispatchMovement(dc36.id, dc36.challanNumber, dc36.challanDate, M_SWIVEL.id, 150);

  // DEAL-005: Kaveri Metro Corp (Inter-state Karnataka 29) — IGST 18%
  const deal005 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custKaveri.id,
      dealNumber: 'DEAL-005',
      poNumber: 'KMC/BLR/2026/77',
      poDate: utcStart(2026, 10, 1),
      status: DealStatus.ACTIVE_RENTAL,
      siteAddress: 'Whitefield Metro Depot Yard, Gate 3',
      siteCity: 'Bengaluru',
      siteState: 'Karnataka',
      siteStateCode: '29',
      rentalStartDate: utcStart(2026, 10, 1),
      expectedEndDate: utcStart(2027, 6, 30),
      securityDeposit: 120000,
      depositPaymentMethod: 'RTGS',
      depositUtrNumber: 'ICICR2610018877',
      depositBankName: 'ICICI Bank',
      depositPaymentDate: utcStart(2026, 10, 1),
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 10, 1),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 10, 1),
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 3),
      transportResponsibility: TransportResponsibility.COMPANY_ARRANGED,
      agreedTransportCharge: 25000,
      transportBillingTreatment: TransportBillingTreatment.SEPARATELY_BILLED,
      remarks: 'Inter-state Karnataka rental (stateCode 29) — IGST 18% applicable.',
      items: {
        create: [
          { materialId: M_PIPE_6M.id, requestedQty: 150, approvedQty: 150, dispatchedQty: 150, agreedMonthlyRate: 120, agreedDailyRate: 5.0 },
          { materialId: M_RIGHT_C.id, requestedQty: 300, approvedQty: 300, dispatchedQty: 300, agreedMonthlyRate: 25, agreedDailyRate: 1.0 },
          { materialId: M_SPAN.id, requestedQty: 60, approvedQty: 60, dispatchedQty: 60, agreedMonthlyRate: 65, agreedDailyRate: 2.6 },
        ],
      },
    },
  });

  const dc37 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal005.id,
      challanNumber: 'DC/37/2026-27',
      challanDate: utcStart(2026, 10, 1),
      vehicleNumber: 'KA01AG3701',
      driverName: 'Manjunath N',
      driverPhone: '9845003701',
      transporter: 'VRL Logistics',
      siteAddress: deal005.siteAddress,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 10, 3),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 10, 1),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_PIPE_6M.id, quantity: 150 },
          { materialId: M_RIGHT_C.id, quantity: 300 },
          { materialId: M_SPAN.id, quantity: 60 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc37.id, dc37.challanNumber, dc37.challanDate, M_PIPE_6M.id, 150);
  await recordDispatchMovement(dc37.id, dc37.challanNumber, dc37.challanDate, M_RIGHT_C.id, 300);
  await recordDispatchMovement(dc37.id, dc37.challanNumber, dc37.challanDate, M_SPAN.id, 60);

  // DEAL-006: Sahyadri Constructions — Partial Return with Inward Challan (damaged + missing > 0)
  // MUST appear in /shortfall as PENDING_BALANCE (Unbilled)!
  const deal006 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custSahyadri.id,
      dealNumber: 'DEAL-006',
      poNumber: 'SC/PO/2026/21',
      poDate: utcStart(2026, 9, 1),
      status: DealStatus.PARTIALLY_RETURNED,
      siteAddress: 'Wakad-Tathawade Highway Site, Phase 1',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2026, 9, 1),
      expectedEndDate: utcStart(2026, 12, 31),
      securityDeposit: 40000,
      depositPaymentMethod: 'NEFT',
      depositUtrNumber: 'SBIM2609014411',
      depositPaymentDate: utcStart(2026, 9, 1),
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 9, 1),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 9, 1),
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 9, 2),
      remarks: 'Partial return with damaged & missing qty — appears in /shortfall as Pending / Unbilled.',
      items: {
        create: [
          { materialId: M_PIPE_3M.id, requestedQty: 200, approvedQty: 200, dispatchedQty: 200, returnedQty: 120, agreedMonthlyRate: 60, agreedDailyRate: 2.5 },
          { materialId: M_SPIGOT.id, requestedQty: 100, approvedQty: 100, dispatchedQty: 100, returnedQty: 60, agreedMonthlyRate: 15, agreedDailyRate: 0.6 },
        ],
      },
    },
  });

  const dc38 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal006.id,
      challanNumber: 'DC/38/2026-27',
      challanDate: utcStart(2026, 9, 1),
      vehicleNumber: 'MH14SC3801',
      driverName: 'Balaji Pawar',
      driverPhone: '9822003801',
      transporter: 'Buildrich Logistics',
      siteAddress: deal006.siteAddress,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 9, 2),
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 9, 1),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_PIPE_3M.id, quantity: 200 },
          { materialId: M_SPIGOT.id, quantity: 100 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc38.id, dc38.challanNumber, dc38.challanDate, M_PIPE_3M.id, 200);
  await recordDispatchMovement(dc38.id, dc38.challanNumber, dc38.challanDate, M_SPIGOT.id, 100);

  const ic10 = await prisma.inwardChallan.create({
    data: {
      companyId: company.id,
      dealId: deal006.id,
      challanNumber: 'IN/10/2026-27',
      returnDate: utcStart(2026, 12, 10),
      vehicleNumber: 'MH14SC3802',
      driverName: 'Balaji Pawar',
      driverPhone: '9822003801',
      transporter: 'Buildrich Logistics',
      customerRepresentative: 'Nitin Joshi',
      isInspected: true,
      notes: 'Partial return lot 1: 6 pipes damaged (bent), 8 pipes & 10 spigot pins missing at site.',
      receivedByUserId: storeUser.id,
      items: {
        create: [
          {
            materialId: M_PIPE_3M.id,
            qtyAsPerDc: 200,
            receivedQty: 120,
            acceptedQty: 106,
            damagedQty: 6,
            missingQty: 8,
            inspectionRemarks: '6 bent pipes, 8 missing from site count',
          },
          {
            materialId: M_SPIGOT.id,
            qtyAsPerDc: 100,
            receivedQty: 60,
            acceptedQty: 50,
            damagedQty: 0,
            missingQty: 10,
            inspectionRemarks: '10 spigot pins unaccounted for',
          },
        ],
      },
    },
  });
  await recordReturnMovement(ic10.id, ic10.challanNumber, ic10.returnDate, M_PIPE_3M.id, 120, 106, 6, 8);
  await recordReturnMovement(ic10.id, ic10.challanNumber, ic10.returnDate, M_SPIGOT.id, 60, 50, 0, 10);

  await prisma.damageAssessment.createMany({
    data: [
      {
        companyId: company.id,
        dealId: deal006.id,
        inwardChallanId: ic10.id,
        materialId: M_PIPE_3M.id,
        quantityDamaged: 6,
        quantityMissing: 8,
        repairChargePerUnit: 120,
        replaceChargePerUnit: 480,
        totalChargeable: 6 * 120 + 8 * 480,
        status: 'PENDING_REVIEW',
        remarks: 'Bent pipe straightening + replacement cost for 8 missing pipes',
        assessedByUserId: storeUser.id,
      },
      {
        companyId: company.id,
        dealId: deal006.id,
        inwardChallanId: ic10.id,
        materialId: M_SPIGOT.id,
        quantityDamaged: 0,
        quantityMissing: 10,
        repairChargePerUnit: 0,
        replaceChargePerUnit: 120,
        totalChargeable: 10 * 120,
        status: 'PENDING_REVIEW',
        remarks: 'Missing spigot pins',
        assessedByUserId: storeUser.id,
      },
    ],
  });

  // DEAL-007: Sahyadri Constructions — Shortfall Proforma Draft
  // MUST appear in /shortfall as PROFORMA!
  const deal007 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custSahyadri.id,
      dealNumber: 'DEAL-007',
      poNumber: 'SC/PO/2026/28',
      poDate: utcStart(2026, 9, 10),
      status: DealStatus.RETURNED_PENDING_SETTLEMENT,
      siteAddress: 'Baner Annex Residential Tower',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2026, 9, 10),
      expectedEndDate: utcStart(2026, 12, 10),
      actualEndDate: utcStart(2026, 12, 15),
      securityDeposit: 30000,
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 9, 10),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 9, 10),
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 9, 11),
      remarks: 'Shortfall Proforma Draft created — awaits client confirmation before finalizing.',
      items: {
        create: [
          { materialId: M_HFRAME_2X1.id, requestedQty: 60, approvedQty: 60, dispatchedQty: 60, returnedQty: 60, agreedMonthlyRate: 150, agreedDailyRate: 6.0 },
          { materialId: M_BRACE.id, requestedQty: 120, approvedQty: 120, dispatchedQty: 120, returnedQty: 120, agreedMonthlyRate: 75, agreedDailyRate: 3.0 },
        ],
      },
    },
  });

  const dc39 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal007.id,
      challanNumber: 'DC/39/2026-27',
      challanDate: utcStart(2026, 9, 10),
      vehicleNumber: 'MH14SC3901',
      driverName: 'Kiran Patil',
      driverPhone: '9822003901',
      transporter: 'Buildrich Logistics',
      siteAddress: deal007.siteAddress,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 9, 10),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_HFRAME_2X1.id, quantity: 60 },
          { materialId: M_BRACE.id, quantity: 120 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc39.id, dc39.challanNumber, dc39.challanDate, M_HFRAME_2X1.id, 60);
  await recordDispatchMovement(dc39.id, dc39.challanNumber, dc39.challanDate, M_BRACE.id, 120);

  const ic11 = await prisma.inwardChallan.create({
    data: {
      companyId: company.id,
      dealId: deal007.id,
      challanNumber: 'IN/11/2026-27',
      returnDate: utcStart(2026, 12, 15),
      vehicleNumber: 'MH14SC3902',
      driverName: 'Kiran Patil',
      driverPhone: '9822003901',
      transporter: 'Buildrich Logistics',
      customerRepresentative: 'Nitin Joshi',
      isInspected: true,
      notes: 'Return closed with 4 H-Frames & 6 Cross Bracings missing.',
      receivedByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_HFRAME_2X1.id, qtyAsPerDc: 60, receivedQty: 60, acceptedQty: 56, damagedQty: 0, missingQty: 4, inspectionRemarks: '4 frames missing' },
          { materialId: M_BRACE.id, qtyAsPerDc: 120, receivedQty: 120, acceptedQty: 114, damagedQty: 0, missingQty: 6, inspectionRemarks: '6 bracings missing' },
        ],
      },
    },
  });
  await recordReturnMovement(ic11.id, ic11.challanNumber, ic11.returnDate, M_HFRAME_2X1.id, 60, 56, 0, 4);
  await recordReturnMovement(ic11.id, ic11.challanNumber, ic11.returnDate, M_BRACE.id, 120, 114, 0, 6);

  // DEAL-008: Sahyadri Constructions — Shortfall Finalized & Settled
  // MUST appear in /shortfall as FINALIZED / PAID!
  const deal008 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custSahyadri.id,
      dealNumber: 'DEAL-008',
      poNumber: 'SC/PO/2026/05',
      poDate: utcStart(2026, 8, 1),
      status: DealStatus.SETTLED,
      siteAddress: 'Pashan Lakeview Residency',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2026, 8, 1),
      expectedEndDate: utcStart(2026, 11, 15),
      actualEndDate: utcStart(2026, 11, 15),
      securityDeposit: 20000,
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 8, 1),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 8, 1),
      isSentToAccounts: true,
      sentToAccountsByUserId: storeUser.id,
      sentToAccountsAt: utcStart(2026, 8, 2),
      remarks: 'Shortfall finalized, tax invoice issued and paid, deal settled.',
      items: {
        create: [
          { materialId: M_BASE_JACK.id, requestedQty: 80, approvedQty: 80, dispatchedQty: 80, returnedQty: 80, agreedMonthlyRate: 45, agreedDailyRate: 1.8 },
          { materialId: M_U_JACK.id, requestedQty: 80, approvedQty: 80, dispatchedQty: 80, returnedQty: 80, agreedMonthlyRate: 50, agreedDailyRate: 2.0 },
        ],
      },
    },
  });

  const dc40 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal008.id,
      challanNumber: 'DC/40/2026-27',
      challanDate: utcStart(2026, 8, 1),
      vehicleNumber: 'MH14SC4001',
      driverName: 'Prakash Dighe',
      driverPhone: '9822004001',
      transporter: 'Buildrich Logistics',
      siteAddress: deal008.siteAddress,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 8, 1),
      createdByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_BASE_JACK.id, quantity: 80 },
          { materialId: M_U_JACK.id, quantity: 80 },
        ],
      },
    },
  });
  await recordDispatchMovement(dc40.id, dc40.challanNumber, dc40.challanDate, M_BASE_JACK.id, 80);
  await recordDispatchMovement(dc40.id, dc40.challanNumber, dc40.challanDate, M_U_JACK.id, 80);

  const ic12 = await prisma.inwardChallan.create({
    data: {
      companyId: company.id,
      dealId: deal008.id,
      challanNumber: 'IN/12/2026-27',
      returnDate: utcStart(2026, 11, 15),
      vehicleNumber: 'MH14SC4002',
      driverName: 'Prakash Dighe',
      driverPhone: '9822004001',
      transporter: 'Buildrich Logistics',
      customerRepresentative: 'Nitin Joshi',
      isInspected: true,
      notes: 'Shortfall settled: 5 Base Jacks & 3 U Jacks missing.',
      receivedByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_BASE_JACK.id, qtyAsPerDc: 80, receivedQty: 80, acceptedQty: 75, damagedQty: 0, missingQty: 5, inspectionRemarks: '5 base jacks missing — billed & paid' },
          { materialId: M_U_JACK.id, qtyAsPerDc: 80, receivedQty: 80, acceptedQty: 77, damagedQty: 0, missingQty: 3, inspectionRemarks: '3 U jacks missing — billed & paid' },
        ],
      },
    },
  });
  await recordReturnMovement(ic12.id, ic12.challanNumber, ic12.returnDate, M_BASE_JACK.id, 80, 75, 0, 5);
  await recordReturnMovement(ic12.id, ic12.challanNumber, ic12.returnDate, M_U_JACK.id, 80, 77, 0, 3);

  await prisma.damageAssessment.create({
    data: {
      companyId: company.id,
      dealId: deal008.id,
      inwardChallanId: ic12.id,
      materialId: M_BASE_JACK.id,
      quantityDamaged: 0,
      quantityMissing: 5,
      repairChargePerUnit: 0,
      replaceChargePerUnit: 360,
      totalChargeable: 5 * 360,
      status: 'BILLED',
      remarks: 'Billed on shortfall final invoice BS/SF/001/2026-27',
      assessedByUserId: storeUser.id,
      approvedByUserId: adminUser.id,
    },
  });

  // DEAL-009: Sahyadri Constructions — Fully Returned ZERO Balance
  // MUST NOT appear in /shortfall!
  const deal009 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custSahyadri.id,
      dealNumber: 'DEAL-009',
      poNumber: 'SC/PO/2026/02',
      poDate: utcStart(2026, 7, 1),
      status: DealStatus.RETURNED_PENDING_SETTLEMENT,
      siteAddress: 'Aundh IT Park Maintenance Wing',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2026, 7, 1),
      expectedEndDate: utcStart(2026, 9, 30),
      actualEndDate: utcStart(2026, 9, 30),
      securityDeposit: 15000,
      isAdvanceVerified: true,
      advanceVerifiedByUserId: accountsUser.id,
      advanceVerifiedAt: utcStart(2026, 7, 1),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 7, 1),
      isSentToAccounts: true,
      remarks: '100% fully returned with zero damaged and zero missing — MUST NOT appear in /shortfall.',
      items: {
        create: [
          { materialId: M_SWIVEL.id, requestedQty: 100, approvedQty: 100, dispatchedQty: 100, returnedQty: 100, agreedMonthlyRate: 25, agreedDailyRate: 1.0 },
        ],
      },
    },
  });

  const dc41 = await prisma.deliveryChallan.create({
    data: {
      companyId: company.id,
      dealId: deal009.id,
      challanNumber: 'DC/41/2026-27',
      challanDate: utcStart(2026, 7, 1),
      vehicleNumber: 'MH14SC4101',
      driverName: 'Prakash Dighe',
      driverPhone: '9822004001',
      transporter: 'Buildrich Logistics',
      siteAddress: deal009.siteAddress,
      ackStatus: 'STAMPED_COPY_RECEIVED',
      isFinalized: true,
      isSentToAccounts: true,
      inventoryDeducted: true,
      inventoryDeductedAt: utcStart(2026, 7, 1),
      createdByUserId: storeUser.id,
      items: {
        create: [{ materialId: M_SWIVEL.id, quantity: 100 }],
      },
    },
  });
  await recordDispatchMovement(dc41.id, dc41.challanNumber, dc41.challanDate, M_SWIVEL.id, 100);

  const ic13 = await prisma.inwardChallan.create({
    data: {
      companyId: company.id,
      dealId: deal009.id,
      challanNumber: 'IN/13/2026-27',
      returnDate: utcStart(2026, 9, 30),
      vehicleNumber: 'MH14SC4102',
      driverName: 'Prakash Dighe',
      driverPhone: '9822004001',
      transporter: 'Buildrich Logistics',
      customerRepresentative: 'Nitin Joshi',
      isInspected: true,
      notes: 'All 100 swivel couplers returned in good condition. Zero balance.',
      receivedByUserId: storeUser.id,
      items: {
        create: [
          { materialId: M_SWIVEL.id, qtyAsPerDc: 100, receivedQty: 100, acceptedQty: 100, damagedQty: 0, missingQty: 0, inspectionRemarks: 'All OK' },
        ],
      },
    },
  });
  await recordReturnMovement(ic13.id, ic13.challanNumber, ic13.returnDate, M_SWIVEL.id, 100, 100, 0, 0);

  // DEAL-010: Deccan Infra Developers — DRAFT (Pending KYC)
  const deal010 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custDeccan.id,
      dealNumber: 'DEAL-010',
      status: DealStatus.DRAFT,
      siteAddress: 'Sus-Pashan Link Road, Site B',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2027, 1, 5),
      expectedEndDate: utcStart(2027, 4, 5),
      securityDeposit: 50000,
      remarks: 'Blocked awaiting pending GST certificate KYC verification.',
      items: {
        create: [
          { materialId: M_VERT_3M.id, requestedQty: 80, approvedQty: 80, dispatchedQty: 0, agreedMonthlyRate: 140, agreedDailyRate: 5.5 },
          { materialId: M_HORZ_1_2.id, requestedQty: 160, approvedQty: 160, dispatchedQty: 0, agreedMonthlyRate: 50, agreedDailyRate: 2.0 },
        ],
      },
    },
  });

  // DEAL-011: Apex Heights — APPROVED (zero deposit + workOrderKey, ready for Store dispatch)
  const deal011 = await prisma.rentalDeal.create({
    data: {
      companyId: company.id,
      customerId: custApex.id,
      dealNumber: 'DEAL-011',
      poNumber: 'APEX/WO/2026/511',
      poDate: utcStart(2026, 12, 20),
      status: DealStatus.APPROVED,
      siteAddress: 'Kharadi Riverfront Tower C',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      rentalStartDate: utcStart(2026, 12, 29),
      expectedEndDate: utcStart(2027, 5, 31),
      securityDeposit: 0,
      workOrderKey: 'seed/wo/apex_wo_511.pdf',
      isAdvanceVerified: true,
      advanceVerifiedByUserId: adminUser.id,
      advanceVerifiedAt: utcStart(2026, 12, 22),
      approvedByUserId: adminUser.id,
      approvedAt: utcStart(2026, 12, 22),
      remarks: 'Zero-deposit approved deal with signed Work Order attached — ready for Store dispatch.',
      items: {
        create: [
          { materialId: M_PLATFORM.id, requestedQty: 50, approvedQty: 50, dispatchedQty: 0, agreedMonthlyRate: 150, agreedDailyRate: 6.0 },
          { materialId: M_HFRAME_2X2.id, requestedQty: 30, approvedQty: 30, dispatchedQty: 0, agreedMonthlyRate: 180, agreedDailyRate: 7.0 },
        ],
      },
    },
  });

  // -------------------------------------------------------------------------
  // 8. Quotations (4 across DRAFT, SHARED/SENT, ACCEPTED, REJECTED)
  // -------------------------------------------------------------------------
  await prisma.quotation.create({
    data: {
      companyId: company.id,
      quotationNumber: 'QTN/001/2026-27',
      quotationDate: utcStart(2026, 12, 20),
      validUntilDate: utcStart(2027, 1, 20),
      leadId: lead1.id,
      status: 'DRAFT',
      siteAddress: lead1.siteAddress,
      tenureDurationDays: 120,
      subtotal: 37500,
      estimatedTransport: 12000,
      advanceDepositRequired: 50000,
      gstPercentage: 18,
      totalEstimatedAmount: 58410,
      preparedByUserId: leadUser.id,
      notes: 'Draft quotation awaiting management rate check.',
      items: {
        create: [
          { materialId: M_HFRAME_2X1.id, quantity: 150, proposedMonthlyRate: 150, proposedDailyRate: 6 },
          { materialId: M_BRACE.id, quantity: 200, proposedMonthlyRate: 75, proposedDailyRate: 3 },
        ],
      },
    },
  });

  await prisma.quotation.create({
    data: {
      companyId: company.id,
      quotationNumber: 'QTN/002/2026-27',
      quotationDate: utcStart(2026, 12, 18),
      validUntilDate: utcStart(2027, 1, 18),
      leadId: lead3.id,
      status: 'SHARED',
      siteAddress: lead3.siteAddress,
      tenureDurationDays: 90,
      subtotal: 29000,
      estimatedTransport: 18000,
      advanceDepositRequired: 40000,
      gstPercentage: 18,
      totalEstimatedAmount: 55460,
      preparedByUserId: leadUser.id,
      notes: 'Shared with Orion Industrial Logistics over email.',
      items: {
        create: [
          { materialId: M_VERT_3M.id, quantity: 100, proposedMonthlyRate: 140, proposedDailyRate: 5.5 },
          { materialId: M_HORZ_1_2.id, quantity: 300, proposedMonthlyRate: 50, proposedDailyRate: 2.0 },
        ],
      },
    },
  });

  await prisma.quotation.create({
    data: {
      companyId: company.id,
      quotationNumber: 'QTN/003/2026-27',
      quotationDate: utcStart(2026, 10, 10),
      validUntilDate: utcStart(2026, 11, 10),
      leadId: lead5.id,
      customerId: custApex.id,
      dealId: deal003.id,
      status: 'ACCEPTED',
      siteAddress: deal003.siteAddress,
      tenureDurationDays: 150,
      subtotal: 48000,
      estimatedTransport: 8000,
      advanceDepositRequired: 60000,
      gstPercentage: 18,
      totalEstimatedAmount: 66080,
      preparedByUserId: leadUser.id,
      notes: 'Accepted and converted to DEAL-003 (Tata Projects Ltd consignee).',
      items: {
        create: [
          { materialId: M_HFRAME_2X1.id, quantity: 120, proposedMonthlyRate: 150, proposedDailyRate: 6 },
          { materialId: M_BRACE.id, quantity: 240, proposedMonthlyRate: 75, proposedDailyRate: 3 },
          { materialId: M_PLATFORM.id, quantity: 80, proposedMonthlyRate: 150, proposedDailyRate: 6 },
        ],
      },
    },
  });

  await prisma.quotation.create({
    data: {
      companyId: company.id,
      quotationNumber: 'QTN/004/2026-27',
      quotationDate: utcStart(2026, 11, 5),
      validUntilDate: utcStart(2026, 11, 20),
      leadId: lead2.id,
      status: 'REJECTED',
      siteAddress: lead2.siteAddress,
      tenureDurationDays: 60,
      subtotal: 19500,
      estimatedTransport: 4000,
      advanceDepositRequired: 25000,
      gstPercentage: 18,
      totalEstimatedAmount: 27730,
      preparedByUserId: leadUser.id,
      notes: 'Client requested lower rates; revising quote.',
      items: {
        create: [
          { materialId: M_PIPE_6M.id, quantity: 100, proposedMonthlyRate: 120, proposedDailyRate: 5 },
          { materialId: M_RIGHT_C.id, quantity: 300, proposedMonthlyRate: 25, proposedDailyRate: 1 },
        ],
      },
    },
  });

  // -------------------------------------------------------------------------
  // 9. Invoices (DRAFT, ISSUED, PARTIALLY_PAID, PAID + IGST + Shortfall)
  // -------------------------------------------------------------------------
  const billingPeriodNov = await prisma.rentalBillingPeriod.create({
    data: {
      companyId: company.id,
      periodName: 'November 2026',
      startDate: utcStart(2026, 11, 1),
      endDate: utcEnd(2026, 11, 30),
      executionStatus: 'COMPLETED',
      executedAt: utcStart(2026, 12, 1),
    },
  });

  async function createExactInvoice(opts: {
    invoiceNumber: string;
    customer: { id: string; billingStateCode: string };
    dealId: string;
    billingPeriodId?: string | null;
    invoiceDate: Date;
    dueDate: Date;
    periodStart: Date;
    periodEnd: Date;
    rentalDays: number;
    status: InvoiceStatus;
    transportCharges?: number;
    customerNotes?: string;
    lines: Array<{
      materialId?: string | null;
      description: string;
      hsnCode?: string;
      quantity: number;
      uom?: string;
      rate: number;
      perUnit?: string;
      taxableAmount: number;
      rentalPeriodNotes: string;
    }>;
  }) {
    const subtotal = round2(opts.lines.reduce((s, l) => s + l.taxableAmount, 0));
    const transport = round2(opts.transportCharges ?? 0);
    const taxable = round2(subtotal + transport);
    const gst = calculateGst(taxable, company!.stateCode, opts.customer.billingStateCode);

    const inv = await prisma.invoice.create({
      data: {
        companyId: company!.id,
        customerId: opts.customer.id,
        dealId: opts.dealId,
        billingPeriodId: opts.billingPeriodId ?? null,
        invoiceNumber: opts.invoiceNumber,
        invoiceDate: opts.invoiceDate,
        dueDate: opts.dueDate,
        billingPeriodStart: opts.periodStart,
        billingPeriodEnd: opts.periodEnd,
        rentalDays: opts.rentalDays,
        status: opts.status,
        subtotal,
        transportCharges: transport,
        damageCharges: 0,
        discountAmount: 0,
        taxableAmount: gst.taxableAmount,
        cgstRate: gst.cgstRate,
        cgstAmount: gst.cgstAmount,
        sgstRate: gst.sgstRate,
        sgstAmount: gst.sgstAmount,
        igstRate: gst.igstRate,
        igstAmount: gst.igstAmount,
        totalTaxAmount: gst.totalTaxAmount,
        roundOff: gst.roundOff,
        totalAmount: gst.totalAmount,
        paidAmount: 0,
        outstandingAmount: gst.totalAmount,
        amountInWords: numberToIndianWords(gst.totalAmount),
        customerNotes: opts.customerNotes,
        approvedByUserId: opts.status !== InvoiceStatus.DRAFT ? adminUser.id : null,
        approvedAt: opts.status !== InvoiceStatus.DRAFT ? opts.invoiceDate : null,
        issuedByUserId: opts.status !== InvoiceStatus.DRAFT ? accountsUser.id : null,
        issuedAt: opts.status !== InvoiceStatus.DRAFT ? opts.invoiceDate : null,
        items: {
          create: opts.lines.map((l) => {
            const lineCgst = round2((l.taxableAmount * gst.cgstRate) / 100);
            const lineSgst = round2((l.taxableAmount * gst.sgstRate) / 100);
            const lineIgst = round2((l.taxableAmount * gst.igstRate) / 100);
            return {
              materialId: l.materialId ?? null,
              description: l.description,
              hsnCode: l.hsnCode ?? '995457',
              quantity: l.quantity,
              uom: l.uom ?? 'Nos',
              rate: l.rate,
              perUnit: l.perUnit ?? 'Month',
              taxableAmount: l.taxableAmount,
              cgstRate: gst.cgstRate,
              cgstAmount: lineCgst,
              sgstRate: gst.sgstRate,
              sgstAmount: lineSgst,
              igstRate: gst.igstRate,
              igstAmount: lineIgst,
              totalAmount: round2(l.taxableAmount + lineCgst + lineSgst + lineIgst),
              rentalPeriodNotes: l.rentalPeriodNotes,
            };
          }),
        },
      },
    });
    return { inv, total: gst.totalAmount };
  }

  const novStart = utcStart(2026, 11, 1);
  const novEnd = utcEnd(2026, 11, 30);
  const novNote = `Rent From ${fmtUtc(novStart)} to ${fmtUtc(novEnd)} (30 Days — Full Month)`;

  // INV 1: SURESH ENTERPRISES — Balewadi Site (Intra-state CGST+SGST, PARTIALLY_PAID)
  const { inv: invSuresh1, total: totSuresh1 } = await createExactInvoice({
    invoiceNumber: 'BS/2026-27/001',
    customer: custSuresh,
    dealId: deal001.id,
    billingPeriodId: billingPeriodNov.id,
    invoiceDate: utcStart(2026, 12, 1),
    dueDate: utcStart(2026, 12, 31),
    periodStart: novStart,
    periodEnd: novEnd,
    rentalDays: 30,
    status: InvoiceStatus.ISSUED,
    transportCharges: 6000,
    customerNotes: 'Balewadi Site — DCs: DC/30/2026-27, DC/31/2026-27',
    lines: [
      { materialId: M_VERT_3M.id, description: M_VERT_3M.name, quantity: 200, rate: 140, taxableAmount: 28000, rentalPeriodNotes: novNote },
      { materialId: M_HORZ_1_2.id, description: M_HORZ_1_2.name, quantity: 400, rate: 50, taxableAmount: 20000, rentalPeriodNotes: novNote },
      { materialId: M_BASE_JACK.id, description: M_BASE_JACK.name, quantity: 120, rate: 45, taxableAmount: 5400, rentalPeriodNotes: novNote },
    ],
  });

  // INV 2: SURESH ENTERPRISES — Kumar Pinnacle Site (Intra-state CGST+SGST, ISSUED unpaid)
  await createExactInvoice({
    invoiceNumber: 'BS/2026-27/002',
    customer: custSuresh,
    dealId: deal002.id,
    billingPeriodId: billingPeriodNov.id,
    invoiceDate: utcStart(2026, 12, 1),
    dueDate: utcStart(2026, 12, 31),
    periodStart: novStart,
    periodEnd: novEnd,
    rentalDays: 30,
    status: InvoiceStatus.ISSUED,
    customerNotes: 'Kumar Pinnacle - Tadiwala Site — DCs: DC/32, DC/33, DC/34 (incl. Rule B)',
    lines: [
      { materialId: M_VERT_2M.id, description: M_VERT_2M.name, quantity: 150, rate: 95, taxableAmount: 14250, rentalPeriodNotes: novNote },
      { materialId: M_HORZ_1_5.id, description: M_HORZ_1_5.name, quantity: 300, rate: 60, taxableAmount: 18000, rentalPeriodNotes: novNote },
      { materialId: M_U_JACK.id, description: M_U_JACK.name, quantity: 150, rate: 50, taxableAmount: 7500, rentalPeriodNotes: novNote },
      { materialId: M_VERT_3M.id, description: `${M_VERT_3M.name} (Rule B)`, quantity: 100, rate: 145, taxableAmount: 14500, rentalPeriodNotes: novNote },
    ],
  });

  // INV 3: Apex Heights (Tata Projects Consignee) — PAID
  const { inv: invApex, total: totApex } = await createExactInvoice({
    invoiceNumber: 'BS/2026-27/003',
    customer: custApex,
    dealId: deal003.id,
    billingPeriodId: billingPeriodNov.id,
    invoiceDate: utcStart(2026, 12, 1),
    dueDate: utcStart(2026, 12, 31),
    periodStart: novStart,
    periodEnd: novEnd,
    rentalDays: 30,
    status: InvoiceStatus.ISSUED,
    customerNotes: 'Ship-To Consignee: Tata Projects Ltd (GSTIN: 27AAACT2727Q1ZW), Hinjewadi Phase 3',
    lines: [
      { materialId: M_HFRAME_2X1.id, description: M_HFRAME_2X1.name, quantity: 120, rate: 150, taxableAmount: 18000, rentalPeriodNotes: novNote },
      { materialId: M_BRACE.id, description: M_BRACE.name, quantity: 240, rate: 75, taxableAmount: 18000, rentalPeriodNotes: novNote },
      { materialId: M_PLATFORM.id, description: M_PLATFORM.name, quantity: 80, rate: 150, taxableAmount: 12000, rentalPeriodNotes: novNote },
    ],
  });

  // INV 4: Kaveri Metro Corp (Inter-state Karnataka 29) — IGST 18%, PARTIALLY_PAID
  const { inv: invKaveri } = await createExactInvoice({
    invoiceNumber: 'BS/2026-27/004',
    customer: custKaveri,
    dealId: deal005.id,
    billingPeriodId: billingPeriodNov.id,
    invoiceDate: utcStart(2026, 12, 1),
    dueDate: utcStart(2027, 1, 15),
    periodStart: novStart,
    periodEnd: novEnd,
    rentalDays: 30,
    status: InvoiceStatus.ISSUED,
    transportCharges: 25000,
    customerNotes: 'Inter-state Karnataka supply (Place of Supply: 29-Karnataka) — IGST 18%',
    lines: [
      { materialId: M_PIPE_6M.id, description: M_PIPE_6M.name, quantity: 150, rate: 120, taxableAmount: 18000, rentalPeriodNotes: novNote },
      { materialId: M_RIGHT_C.id, description: M_RIGHT_C.name, quantity: 300, rate: 25, taxableAmount: 7500, rentalPeriodNotes: novNote },
      { materialId: M_SPAN.id, description: M_SPAN.name, quantity: 60, rate: 65, taxableAmount: 3900, rentalPeriodNotes: novNote },
    ],
  });

  // INV 5: Shree Ganesh Builders (Unregistered, PAN) — DRAFT monthly bill
  await createExactInvoice({
    invoiceNumber: 'BS/2026-27/005',
    customer: custGanesh,
    dealId: deal004.id,
    billingPeriodId: billingPeriodNov.id,
    invoiceDate: utcStart(2026, 12, 1),
    dueDate: utcStart(2026, 12, 16),
    periodStart: novStart,
    periodEnd: novEnd,
    rentalDays: 30,
    status: InvoiceStatus.DRAFT,
    customerNotes: 'Draft invoice awaiting final Accounts review. Unregistered customer PAN: ABCDE1234F.',
    lines: [
      { materialId: M_HFRAME_2X2.id, description: M_HFRAME_2X2.name, quantity: 40, rate: 180, taxableAmount: 7200, rentalPeriodNotes: novNote },
      { materialId: M_SWIVEL.id, description: M_SWIVEL.name, quantity: 150, rate: 25, taxableAmount: 3750, rentalPeriodNotes: novNote },
    ],
  });

  // INV 6: Shortfall PROFORMA Draft for DEAL-007 (Sahyadri Constructions)
  await createExactInvoice({
    invoiceNumber: 'PI/SF/001/2026-27',
    customer: custSahyadri,
    dealId: deal007.id,
    invoiceDate: utcStart(2026, 12, 16),
    dueDate: utcStart(2026, 12, 31),
    periodStart: utcStart(2026, 12, 15),
    periodEnd: utcEnd(2026, 12, 15),
    rentalDays: 1,
    status: InvoiceStatus.DRAFT,
    customerNotes: '[SHORTFALL_PROFORMA] Generated against Inward Challan IN/11/2026-27 (DC/39/2026-27). Client Discussion Notes: Shared for verification before final tax invoice.',
    lines: [
      {
        materialId: M_HFRAME_2X1.id,
        description: `${M_HFRAME_2X1.name} — Shortfall / Balance`,
        quantity: 4,
        rate: Number(M_HFRAME_2X1.replacementCost),
        perUnit: 'Nos',
        taxableAmount: 4 * Number(M_HFRAME_2X1.replacementCost),
        rentalPeriodNotes: 'Deal: DEAL-007 | DC: DC/39/2026-27 | IC: IN/11/2026-27',
      },
      {
        materialId: M_BRACE.id,
        description: `${M_BRACE.name} — Shortfall / Balance`,
        quantity: 6,
        rate: Number(M_BRACE.replacementCost),
        perUnit: 'Nos',
        taxableAmount: 6 * Number(M_BRACE.replacementCost),
        rentalPeriodNotes: 'Deal: DEAL-007 | DC: DC/39/2026-27 | IC: IN/11/2026-27',
      },
    ],
  });

  // INV 7: Shortfall FINALIZED & PAID Tax Invoice for DEAL-008 (Sahyadri Constructions)
  const { inv: invShortfallFinal, total: totShortfallFinal } = await createExactInvoice({
    invoiceNumber: 'BS/SF/001/2026-27',
    customer: custSahyadri,
    dealId: deal008.id,
    invoiceDate: utcStart(2026, 11, 16),
    dueDate: utcStart(2026, 11, 30),
    periodStart: utcStart(2026, 11, 15),
    periodEnd: utcEnd(2026, 11, 15),
    rentalDays: 1,
    status: InvoiceStatus.ISSUED,
    customerNotes: '[SHORTFALL_FINAL] Final shortfall tax invoice converted from Inward Challan IN/12/2026-27 (DC/40/2026-27).',
    lines: [
      {
        materialId: M_BASE_JACK.id,
        description: `${M_BASE_JACK.name} — Shortfall / Missing Replacement`,
        quantity: 5,
        rate: Number(M_BASE_JACK.replacementCost),
        perUnit: 'Nos',
        taxableAmount: 5 * Number(M_BASE_JACK.replacementCost),
        rentalPeriodNotes: 'Deal: DEAL-008 | DC: DC/40/2026-27 | IC: IN/12/2026-27',
      },
      {
        materialId: M_U_JACK.id,
        description: `${M_U_JACK.name} — Shortfall / Missing Replacement`,
        quantity: 3,
        rate: Number(M_U_JACK.replacementCost),
        perUnit: 'Nos',
        taxableAmount: 3 * Number(M_U_JACK.replacementCost),
        rentalPeriodNotes: 'Deal: DEAL-008 | DC: DC/40/2026-27 | IC: IN/12/2026-27',
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 10. Payments & PaymentAllocations (NEFT, RTGS, UPI, CHEQUE)
  // -------------------------------------------------------------------------
  async function recordPayment(opts: {
    paymentNumber: string;
    customerId: string;
    invoiceId: string;
    invoiceTotal: number;
    amount: number;
    method: PaymentMethod;
    ref: string;
    bankName: string;
    date: Date;
    notes: string;
  }) {
    const pmt = await prisma.payment.create({
      data: {
        companyId: company!.id,
        customerId: opts.customerId,
        paymentNumber: opts.paymentNumber,
        paymentDate: opts.date,
        amount: opts.amount,
        paymentMethod: opts.method,
        referenceNumber: opts.ref,
        bankName: opts.bankName,
        status: 'CLEARED',
        notes: opts.notes,
        receivedByUserId: accountsUser.id,
        allocations: {
          create: {
            invoiceId: opts.invoiceId,
            amountAllocated: opts.amount,
          },
        },
      },
    });
    const outstanding = round2(Math.max(0, opts.invoiceTotal - opts.amount));
    await prisma.invoice.update({
      where: { id: opts.invoiceId },
      data: {
        paidAmount: opts.amount,
        outstandingAmount: outstanding,
        status: outstanding <= 0.01 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID,
      },
    });
    return pmt;
  }

  // NEFT partial payment against Suresh Balewadi invoice
  await recordPayment({
    paymentNumber: 'PMT-001',
    customerId: custSuresh.id,
    invoiceId: invSuresh1.id,
    invoiceTotal: totSuresh1,
    amount: 40000,
    method: PaymentMethod.NEFT,
    ref: 'HDFCN2612051122',
    bankName: 'HDFC Bank',
    date: utcStart(2026, 12, 5),
    notes: 'Part payment via NEFT against Balewadi Site Nov-2026 bill.',
  });

  // RTGS full payment against Apex Heights (Tata Projects consignee)
  await recordPayment({
    paymentNumber: 'PMT-002',
    customerId: custApex.id,
    invoiceId: invApex.id,
    invoiceTotal: totApex,
    amount: totApex,
    method: PaymentMethod.RTGS,
    ref: 'ICICR2612089988',
    bankName: 'ICICI Bank',
    date: utcStart(2026, 12, 8),
    notes: 'Full RTGS settlement for Tata Projects Ltd Hinjewadi site invoice.',
  });

  // UPI partial payment against Kaveri Metro (IGST)
  await recordPayment({
    paymentNumber: 'PMT-003',
    customerId: custKaveri.id,
    invoiceId: invKaveri.id,
    invoiceTotal: Number(invKaveri.totalAmount),
    amount: 35000,
    method: PaymentMethod.UPI,
    ref: 'UPI261212774411',
    bankName: 'Axis Bank',
    date: utcStart(2026, 12, 12),
    notes: 'Part payment via UPI for inter-state IGST invoice.',
  });

  // CHEQUE full payment against Sahyadri Final Shortfall Invoice
  await recordPayment({
    paymentNumber: 'PMT-004',
    customerId: custSahyadri.id,
    invoiceId: invShortfallFinal.id,
    invoiceTotal: totShortfallFinal,
    amount: totShortfallFinal,
    method: PaymentMethod.CHEQUE,
    ref: 'CHQ-559921',
    bankName: 'State Bank of India',
    date: utcStart(2026, 11, 20),
    notes: 'Full cheque clearance for shortfall tax invoice BS/SF/001/2026-27.',
  });

  // CustomerSettlement for SETTLED DEAL-008
  await prisma.customerSettlement.create({
    data: {
      companyId: company.id,
      dealId: deal008.id,
      settlementDate: utcStart(2026, 11, 20),
      totalRentalBilled: 0,
      totalDamageBilled: totShortfallFinal,
      totalTransportBilled: 0,
      totalPaid: totShortfallFinal,
      depositAdjusted: 0,
      finalBalancePayable: 0,
      status: SettlementStatus.CLOSED,
      approvedByUserId: adminUser.id,
      remarks: 'Deal settled cleanly after cheque clearance of BS/SF/001/2026-27.',
    },
  });

  // Recovery Activity for Suresh Kumar Pinnacle unpaid invoice
  await prisma.recoveryActivity.create({
    data: {
      companyId: company.id,
      customerId: custSuresh.id,
      dealId: deal002.id,
      activityType: 'PHONE_CALL',
      contactPerson: custSuresh.contactPerson,
      phone: custSuresh.contactPhone,
      activityDate: utcStart(2026, 12, 22),
      discussedSummary: 'Discussed combined billing payment schedule for Balewadi balance & Kumar Pinnacle bill.',
      commitmentDate: utcStart(2026, 12, 31),
      commitmentAmount: 50000,
      isCommitmentMet: false,
      nextFollowUpDate: utcStart(2026, 12, 30),
      performedByUserId: accountsUser.id,
    },
  });

  // -------------------------------------------------------------------------
  // 11. Persist Exact StockBalance Rows + Verification Table
  // -------------------------------------------------------------------------
  let totalOpeningAll = 0;
  let totalEndingAll = 0;
  let hasNegative = false;
  let hasMismatch = false;

  console.log('\n========================================================================');
  console.log('  STOCK BALANCE MATHEMATICAL VERIFICATION TABLE');
  console.log('========================================================================');
  console.log(
    `${'CODE'.padEnd(8)} ${'OWNER'.padEnd(9)} ${'OPEN'.padStart(6)} | ${'AVAIL'.padStart(6)} ${'RESV'.padStart(5)} ${'RENTED'.padStart(6)} ${'DMG'.padStart(5)} ${'REPR'.padStart(5)} ${'MISS'.padStart(5)} | ${'SUM'.padStart(6)} ${'OK'}`
  );
  console.log('-'.repeat(88));

  for (const row of ledger.values()) {
    await prisma.stockBalance.create({
      data: {
        companyId: company.id,
        locationId: yard.id,
        materialId: row.materialId,
        ownership: row.ownership,
        supplierId: row.supplierId,
        availableQty: row.availableQty,
        reservedQty: row.reservedQty,
        dispatchedQty: row.dispatchedQty,
        rentedOutQty: row.rentedOutQty,
        returnInspectionQty: row.returnInspectionQty,
        damagedQty: row.damagedQty,
        missingQty: row.missingQty,
        underRepairQty: row.underRepairQty,
      },
    });

    const sum =
      row.availableQty +
      row.reservedQty +
      row.rentedOutQty +
      row.damagedQty +
      row.underRepairQty +
      row.missingQty;

    const nonNeg =
      row.availableQty >= 0 &&
      row.reservedQty >= 0 &&
      row.rentedOutQty >= 0 &&
      row.damagedQty >= 0 &&
      row.underRepairQty >= 0 &&
      row.missingQty >= 0;

    const ok = sum === row.openingQty && nonNeg;
    if (!nonNeg) hasNegative = true;
    if (sum !== row.openingQty) hasMismatch = true;
    totalOpeningAll += row.openingQty;
    totalEndingAll += sum;

    console.log(
      `${row.materialCode.padEnd(8)} ${(row.ownership === 'OWNED' ? 'OWNED' : 'SUPP').padEnd(9)} ${String(row.openingQty).padStart(6)} | ${String(row.availableQty).padStart(6)} ${String(row.reservedQty).padStart(5)} ${String(row.rentedOutQty).padStart(6)} ${String(row.damagedQty).padStart(5)} ${String(row.underRepairQty).padStart(5)} ${String(row.missingQty).padStart(5)} | ${String(sum).padStart(6)} ${ok ? '✓' : '✗'}`
    );
  }
  console.log('-'.repeat(88));
  console.log(`TOTAL OPENING: ${totalOpeningAll} | TOTAL ACCOUNTED: ${totalEndingAll} | NEGATIVES: ${hasNegative ? 'YES' : 'NONE'} | MISMATCHES: ${hasMismatch ? 'YES' : 'NONE'}`);

  if (hasNegative || hasMismatch) {
    throw new Error('Stock balance verification failed! Aborting.');
  }

  // Monthly Stock Reconciliation Log
  const totalRentedNow = Array.from(ledger.values()).reduce((s, r) => s + r.rentedOutQty, 0);
  const totalDamagedNow = Array.from(ledger.values()).reduce((s, r) => s + r.damagedQty, 0);
  const totalMissingNow = Array.from(ledger.values()).reduce((s, r) => s + r.missingQty, 0);
  await prisma.stockReconciliationLog.create({
    data: {
      companyId: company.id,
      reconciledMonth: '2026-12',
      totalPhysicalQty: totalEndingAll,
      totalDcDispatchedQty: totalRentedNow + totalDamagedNow + totalMissingNow,
      totalInwardReceivedQty: 460,
      activeOnRentQty: totalRentedNow,
      shortfallQty: totalMissingNow,
      damagedBentQty: totalDamagedNow,
      reconciliationStatus: 'BALANCED',
      remarks: 'Automated verification from comprehensive seed: 100% mathematically balanced.',
      reconciledByUserId: storeUser.id,
    },
  });

  // -------------------------------------------------------------------------
  // 12. Audit Logs & Document Sequence Counters
  // -------------------------------------------------------------------------
  await prisma.auditLog.createMany({
    data: [
      {
        companyId: company.id,
        userId: adminUser.id,
        entityType: 'DEAL',
        entityId: deal001.id,
        action: 'APPROVE',
        reason: 'Approved multi-site deal for SURESH ENTERPRISES (Balewadi)',
      },
      {
        companyId: company.id,
        userId: storeUser.id,
        entityType: 'DELIVERY_CHALLAN',
        entityId: dc35.id,
        action: 'DISPATCH',
        reason: 'Dispatched DC/35/2026-27 to third-party consignee Tata Projects Ltd',
      },
      {
        companyId: company.id,
        userId: storeUser.id,
        entityType: 'INWARD_CHALLAN',
        entityId: ic10.id,
        action: 'RECEIVE_RETURN',
        reason: 'Partial return IN/10/2026-27 with damaged & missing balance recorded',
      },
      {
        companyId: company.id,
        userId: accountsUser.id,
        entityType: 'INVOICE',
        entityId: invShortfallFinal.id,
        action: 'ISSUE',
        reason: 'Finalized shortfall tax invoice BS/SF/001/2026-27',
      },
      {
        companyId: company.id,
        userId: accountsUser.id,
        entityType: 'PAYMENT',
        entityId: custApex.id,
        action: 'CREATE',
        reason: 'Posted full RTGS settlement PMT-002 for Apex Heights',
      },
    ],
  });

  // Seed DocumentSequence counters past our seeded numbers so new UI entries never collide
  const sequences: Array<[string, number]> = [
    ['CUSTOMER', 6],
    ['LEAD', 5],
    ['QUOTATION', 4],
    ['DEAL', 11],
    ['DELIVERY_CHALLAN', 41],
    ['INWARD_CHALLAN', 13],
    ['INVOICE', 5],
    ['PAYMENT', 4],
  ];
  for (const [key, value] of sequences) {
    await prisma.documentSequence.upsert({
      where: { companyId_key: { companyId: company.id, key } },
      update: { value },
      create: { companyId: company.id, key, value },
    });
  }

  // -------------------------------------------------------------------------
  // 13. Final Summary Counts
  // -------------------------------------------------------------------------
  console.log('\n========================================================================');
  console.log('  SEED COMPLETE — FINAL RECORD COUNTS');
  console.log('========================================================================');
  const counts = {
    suppliers: await prisma.supplier.count({ where: { companyId: company.id } }),
    customers: await prisma.customer.count({ where: { companyId: company.id } }),
    customerDocuments: await prisma.customerDocument.count(),
    documentFollowUps: await prisma.documentFollowUp.count({ where: { companyId: company.id } }),
    leads: await prisma.lead.count({ where: { companyId: company.id } }),
    quotations: await prisma.quotation.count({ where: { companyId: company.id } }),
    rentalDeals: await prisma.rentalDeal.count({ where: { companyId: company.id } }),
    deliveryChallans: await prisma.deliveryChallan.count({ where: { companyId: company.id } }),
    inwardChallans: await prisma.inwardChallan.count({ where: { companyId: company.id } }),
    damageAssessments: await prisma.damageAssessment.count({ where: { companyId: company.id } }),
    invoices: await prisma.invoice.count({ where: { companyId: company.id } }),
    payments: await prisma.payment.count({ where: { companyId: company.id } }),
    paymentAllocations: await prisma.paymentAllocation.count(),
    settlements: await prisma.customerSettlement.count({ where: { companyId: company.id } }),
    stockBalances: await prisma.stockBalance.count({ where: { companyId: company.id } }),
    stockMovements: await prisma.stockMovement.count({ where: { companyId: company.id } }),
    auditLogs: await prisma.auditLog.count({ where: { companyId: company.id } }),
  };
  console.table(counts);
  console.log('✓ All scenarios seeded cleanly and verified!');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
