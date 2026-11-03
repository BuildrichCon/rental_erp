import { PrismaClient, CustomerType, Role, MaterialOwnership } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Buildrich Scaffolding CRM database...');

  // 1. Create Companies
  const buildrich = await prisma.company.upsert({
    where: { code: 'BS' },
    update: {},
    create: {
      code: 'BS',
      legalName: 'Buildrich Scaffolding',
      tradeName: 'Buildrich Scaffolding Rentals',
      gstin: '27BXXPS0749B1Z0',
      addressLine1: 'Sr No. 31/5/1, Besides Akemi Business School',
      addressLine2: 'Marunji Road, Marunji (Wakad), Tal. Mulshi',
      city: 'Pune',
      state: 'Maharashtra',
      stateCode: '27',
      pincode: '411057',
      phone: '9284924724',
      email: 'rental@buildrich.in',
      website: 'www.buildrich.in',
      invoicePrefix: 'BS',
      dcPrefix: 'DC',
      inPrefix: 'IN',
      termsAndConditions:
        '1. If any scaffolding material found damaged/scrap/lost then you have to pay charges of new material.\n2. Material should not be shifted from one site to another site without our permission.\n3. Transportation (Both side), Loading, Unloading, Installation, Removing in Client scope.',
    },
  });

  const bcepl = await prisma.company.upsert({
    where: { code: 'BCEPL' },
    update: {},
    create: {
      code: 'BCEPL',
      legalName: 'Buildrich Civil Engineering Pvt Ltd',
      tradeName: 'BCEPL Infra',
      gstin: '27AABCB1234F1Z1',
      addressLine1: 'Hinjewadi Phase 1',
      city: 'Pune',
      state: 'Maharashtra',
      stateCode: '27',
      pincode: '411057',
      phone: '8788188985',
      email: 'bcepl@buildrich.in',
      website: 'www.buildrich.in',
      invoicePrefix: 'BCEPL',
      dcPrefix: 'BCEPL-DC',
      inPrefix: 'BCEPL-IN',
    },
  });

  const bhs = await prisma.company.upsert({
    where: { code: 'BHS' },
    update: {},
    create: {
      code: 'BHS',
      legalName: 'Buildrich Heavy Structures',
      tradeName: 'BHS Rental Works',
      gstin: '27AABCB9876F1Z8',
      addressLine1: 'Tathawade Road',
      city: 'Pune',
      state: 'Maharashtra',
      stateCode: '27',
      pincode: '411033',
      phone: '7020950460',
      email: 'bhs@buildrich.in',
      website: 'www.buildrich.co.in',
      invoicePrefix: 'BHS',
      dcPrefix: 'BHS-DC',
      inPrefix: 'BHS-IN',
    },
  });

  // 2. Create Default Users (Admin, Rental Lead, Store, Accounts)
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('Buildrich@2026', salt);

  const usersData = [
    { email: 'admin@buildrich.in', name: 'Rajesh Sharma (Admin)', phone: '9822001122', role: Role.ADMIN },
    { email: 'lead@buildrich.in', name: 'Amit Kadam (Rental Lead)', phone: '9970346944', role: Role.RENTAL_LEAD },
    { email: 'store@buildrich.in', name: 'Somnath Storekeeper (Store)', phone: '9579580089', role: Role.STORE },
    { email: 'accounts@buildrich.in', name: 'Pooja Accounts (Accounts)', phone: '9123456789', role: Role.ACCOUNTS },
  ];

  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash,
        name: u.name,
        phone: u.phone,
      },
    });

    // Assign memberships to all 3 companies with appropriate role
    for (const c of [buildrich, bcepl, bhs]) {
      await prisma.companyMembership.upsert({
        where: {
          userId_companyId: {
            userId: user.id,
            companyId: c.id,
          },
        },
        update: { role: u.role },
        create: {
          userId: user.id,
          companyId: c.id,
          role: u.role,
          isDefault: c.id === buildrich.id,
        },
      });
    }
  }

  // 3. Document Policies by Customer Type for Buildrich Scaffolding
  const policies = [
    { type: CustomerType.INDIVIDUAL, doc: 'PAN', mandatory: true },
    { type: CustomerType.INDIVIDUAL, doc: 'AADHAAR_ADDRESS_PROOF', mandatory: true },
    { type: CustomerType.INDIVIDUAL, doc: 'CANCELLED_CHEQUE', mandatory: false },
    { type: CustomerType.PROPRIETORSHIP, doc: 'PAN', mandatory: true },
    { type: CustomerType.PROPRIETORSHIP, doc: 'GST_CERTIFICATE', mandatory: true },
    { type: CustomerType.PROPRIETORSHIP, doc: 'UDYAM_OR_SHOP_ACT', mandatory: true },
    { type: CustomerType.PARTNERSHIP, doc: 'PAN', mandatory: true },
    { type: CustomerType.PARTNERSHIP, doc: 'PARTNERSHIP_DEED', mandatory: true },
    { type: CustomerType.PARTNERSHIP, doc: 'GST_CERTIFICATE', mandatory: true },
    { type: CustomerType.PARTNERSHIP, doc: 'AUTHORIZED_SIGNATORY_LETTER', mandatory: true },
    { type: CustomerType.PRIVATE_LIMITED, doc: 'PAN', mandatory: true },
    { type: CustomerType.PRIVATE_LIMITED, doc: 'INCORPORATION_CERTIFICATE', mandatory: true },
    { type: CustomerType.PRIVATE_LIMITED, doc: 'GST_CERTIFICATE', mandatory: true },
    { type: CustomerType.PRIVATE_LIMITED, doc: 'BOARD_RESOLUTION', mandatory: true },
    { type: CustomerType.PRIVATE_LIMITED, doc: 'AUTHORIZED_SIGNATORY_ID', mandatory: true },
  ];

  for (const p of policies) {
    await prisma.customerDocumentPolicy.upsert({
      where: {
        companyId_customerType_documentType: {
          companyId: buildrich.id,
          customerType: p.type,
          documentType: p.doc,
        },
      },
      update: { isMandatory: p.mandatory },
      create: {
        companyId: buildrich.id,
        customerType: p.type,
        documentType: p.doc,
        isMandatory: p.mandatory,
      },
    });
  }

  // 4. Create Main Inventory Location
  const mainYard = await prisma.inventoryLocation.upsert({
    where: { companyId_code: { companyId: buildrich.id, code: 'YARD-MARUNJI' } },
    update: {},
    create: {
      companyId: buildrich.id,
      code: 'YARD-MARUNJI',
      name: 'Marunji Main Scaffolding Yard',
      address: 'Sr No. 31/5/1, Marunji (Wakad), Mulshi, Pune',
    },
  });

  // 5. Create Suppliers from Stock Sheet
  const suppliers = [
    { code: 'RNP', name: 'RNP Scaffolding Supplies', gstin: '27AALCR1234N1Z5', phone: '9822334455' },
    { code: 'JK', name: 'JK Scaffolding Equipments', gstin: '27AAFCJ5678K1Z3', phone: '9833445566' },
    { code: 'MRH', name: 'M R HUSSAIN Scaffolding', gstin: '27AALPM9988H1Z2', phone: '9844556677' },
    { code: 'SOL', name: 'SOL TECH Solutions', gstin: '27AABCS7766S1Z1', phone: '9855667788' },
  ];

  const supplierMap: Record<string, string> = {};
  for (const s of suppliers) {
    const sup = await prisma.supplier.upsert({
      where: { companyId_code: { companyId: buildrich.id, code: s.code } },
      update: {},
      create: {
        companyId: buildrich.id,
        code: s.code,
        name: s.name,
        gstin: s.gstin,
        phone: s.phone,
      },
    });
    supplierMap[s.code] = sup.id;
  }

  // 6. Master Scaffolding Materials from the 57-item Stock Sheet (image.png)
  const materialsList = [
    { sr: 1, name: 'H Frame (2 Mtr. x 1 Mtr.)', cat: 'FRAME', size: '2.0m x 1.0m', mRate: 150, dRate: 6, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 2, name: 'H Frame (2 Mtr x 2Mtr)', cat: 'FRAME', size: '2.0m x 2.0m', mRate: 180, dRate: 7, stockInHand: 32, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 3, name: 'H Frame (1Mtr x 1Mtr)', cat: 'FRAME', size: '1.0m x 1.0m', mRate: 100, dRate: 4, stockInHand: 8, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 4, name: 'Cross Bracing (2.50 Mtr.)', cat: 'BRACING', size: '2.50m', mRate: 75, dRate: 3, stockInHand: 424, rnp: 32, jk: 0, mrh: 0, sol: 0 },
    { sr: 5, name: 'Platform (0.3 Mtr. x 2.50 Mtr.)', cat: 'PLATFORM', size: '0.3m x 2.5m', mRate: 150, dRate: 6, stockInHand: 0, rnp: 10, jk: 0, mrh: 0, sol: 0 },
    { sr: 6, name: 'Swivel Coupler', cat: 'COUPLER', size: 'Standard', mRate: 25, dRate: 1, stockInHand: 845, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 7, name: 'Right Angle Coupler', cat: 'COUPLER', size: 'Standard', mRate: 25, dRate: 1, stockInHand: 367, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 8, name: 'Pipe (3.00 Mtr.)', cat: 'PIPE', size: '3.00m', mRate: 60, dRate: 2.5, stockInHand: 189, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 9, name: 'Pipe (6.00 Mtr.)', cat: 'PIPE', size: '6.00m', mRate: 120, dRate: 5, stockInHand: 120, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 10, name: 'Spigot Pin', cat: 'PIN', size: 'Standard', mRate: 15, dRate: 0.6, stockInHand: 402, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 11, name: 'Joint Pin (Expanded)', cat: 'PIN', size: 'Expanded', mRate: 20, dRate: 0.8, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 12, name: 'Cuplock Vertical (0.50 Mtr.)', cat: 'CUPLOCK', size: '0.50m', mRate: 35, dRate: 1.5, stockInHand: 190, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 13, name: 'Cuplock Vertical (1.00 Mtr.)', cat: 'CUPLOCK', size: '1.00m', mRate: 55, dRate: 2.2, stockInHand: 1105, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 14, name: 'Cuplock Vertical (1.50 Mtr.)', cat: 'CUPLOCK', size: '1.50m', mRate: 75, dRate: 3.0, stockInHand: 201, rnp: 95, jk: 0, mrh: 0, sol: 0 },
    { sr: 15, name: 'Cuplock Vertical (2.00 Mtr.)', cat: 'CUPLOCK', size: '2.00m', mRate: 95, dRate: 3.8, stockInHand: 406, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 16, name: 'Cuplock Vertical (2.50 Mtr.)', cat: 'CUPLOCK', size: '2.50m', mRate: 115, dRate: 4.6, stockInHand: 411, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 17, name: 'Cuplock Vertical (3.00 Mtr.)', cat: 'CUPLOCK', size: '3.00m', mRate: 140, dRate: 5.5, stockInHand: 1445, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 18, name: 'Cuplock Horizontal (0.60 Mtr.)', cat: 'CUPLOCK', size: '0.60m', mRate: 30, dRate: 1.2, stockInHand: 1566, rnp: 786, jk: 230, mrh: 0, sol: 0 },
    { sr: 19, name: 'Cuplock Horizontal (0.90 Mtr.)', cat: 'CUPLOCK', size: '0.90m', mRate: 40, dRate: 1.6, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 20, name: 'Cuplock Horizontal (1.00 Mtr.)', cat: 'CUPLOCK', size: '1.00m', mRate: 45, dRate: 1.8, stockInHand: 2529, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 21, name: 'Cuplock Horizontal (1.20 Mtr.)', cat: 'CUPLOCK', size: '1.20m', mRate: 50, dRate: 2.0, stockInHand: 6721, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 22, name: 'Cuplock Horizontal (1.50 Mtr.)', cat: 'CUPLOCK', size: '1.50m', mRate: 60, dRate: 2.4, stockInHand: 2283, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 23, name: 'Cuplock Horizontal (2.00 Mtr.)', cat: 'CUPLOCK', size: '2.00m', mRate: 80, dRate: 3.2, stockInHand: 115, rnp: 256, jk: 0, mrh: 0, sol: 0 },
    { sr: 24, name: 'Cuplock Horizontal (2.50 Mtr.)', cat: 'CUPLOCK', size: '2.50m', mRate: 100, dRate: 4.0, stockInHand: 4, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 25, name: 'Adj. Base jack (600 mm)', cat: 'JACK', size: '600mm', mRate: 45, dRate: 1.8, stockInHand: 1119, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 26, name: 'Adj. U Jack (600 mm)', cat: 'JACK', size: '600mm', mRate: 50, dRate: 2.0, stockInHand: 1554, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 27, name: 'Props 2 Mtr x 2 Mtr', cat: 'PROP', size: '2m x 2m', mRate: 70, dRate: 2.8, stockInHand: 4, rnp: 0, jk: 0, mrh: 150, sol: 50 },
    { sr: 28, name: 'Props 2 Mtr x 2.5 Mtr', cat: 'PROP', size: '2m x 2.5m', mRate: 80, dRate: 3.2, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 29, name: 'Props 2 Mtr x 3 Mtr', cat: 'PROP', size: '2m x 3m', mRate: 90, dRate: 3.6, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 2 },
    { sr: 30, name: 'Inner Pipe', cat: 'PIPE', size: 'Inner', mRate: 40, dRate: 1.5, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 31, name: 'Centring Plates', cat: 'ACCESSORY', size: '900 x 600', mRate: 35, dRate: 1.4, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 32, name: 'Castor Wheel with Break', cat: 'ACCESSORY', size: 'Swivel with Break', mRate: 120, dRate: 4.8, stockInHand: 17, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 33, name: 'Castor Wheel without Break', cat: 'ACCESSORY', size: 'Swivel without Break', mRate: 90, dRate: 3.6, stockInHand: 2, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 34, name: 'Span (2 Mtr. X 2 Mtr.)', cat: 'ACCESSORY', size: '2m x 2m', mRate: 65, dRate: 2.6, stockInHand: 50, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 35, name: 'Span (2.3 Mtr. X 2.3 Mtr.)', cat: 'ACCESSORY', size: '2.3m x 2.3m', mRate: 75, dRate: 3.0, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 36, name: 'Aluminum Trolley (Set) 4m WH', cat: 'TROLLEY', size: '4m WH', mRate: 800, dRate: 35, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 37, name: 'Aluminum Trolley (Set) 6m WH', cat: 'TROLLEY', size: '6m WH', mRate: 1200, dRate: 50, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 38, name: 'Aluminum Trolley (Set) 8m WH', cat: 'TROLLEY', size: '8m WH', mRate: 1600, dRate: 65, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 39, name: 'Aluminum Trolley (Set) 10m WH', cat: 'TROLLEY', size: '10m WH', mRate: 2000, dRate: 80, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 40, name: 'Aluminum Trolley (Set) 12m WH', cat: 'TROLLEY', size: '12m WH', mRate: 2500, dRate: 100, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 41, name: 'Mini Lift', cat: 'ACCESSORY', size: 'Standard', mRate: 1500, dRate: 60, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 42, name: 'I Beam (1.5mtr)', cat: 'BEAM', size: '1.5m', mRate: 110, dRate: 4.5, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 43, name: 'I Beam (1.0mtr)', cat: 'BEAM', size: '1.0m', mRate: 80, dRate: 3.2, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 44, name: 'Forge Couplock', cat: 'CUPLOCK', size: 'Forged', mRate: 45, dRate: 1.8, stockInHand: 105, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 45, name: 'H Frame With Ladder', cat: 'FRAME', size: '2.0m with ladder', mRate: 190, dRate: 7.5, stockInHand: 1, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 46, name: 'C CHANNEL (100*50) 6 MTR', cat: 'CHANNEL', size: '100x50 6m', mRate: 200, dRate: 8.0, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 47, name: 'MS Pipe 1.5mtr', cat: 'PIPE', size: '1.5m', mRate: 35, dRate: 1.4, stockInHand: 96, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 48, name: 'MS Staircase (2 MTR)', cat: 'ACCESSORY', size: '2m', mRate: 350, dRate: 14, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 49, name: 'MS Staircase (2.3 *0.800)MTR', cat: 'ACCESSORY', size: '2.3m x 0.8m', mRate: 400, dRate: 16, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 50, name: 'GANDOLA', cat: 'ACCESSORY', size: 'Standard', mRate: 3000, dRate: 120, stockInHand: 1, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 51, name: 'PLATFORM(1.930*0.450)MTR', cat: 'PLATFORM', size: '1.93m x 0.45m', mRate: 130, dRate: 5.2, stockInHand: 6, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 52, name: 'Horizontal (1.8 Mtr)', cat: 'CUPLOCK', size: '1.8m', mRate: 70, dRate: 2.8, stockInHand: 32, rnp: 6, jk: 0, mrh: 0, sol: 0 },
    { sr: 53, name: 'MS ROUND COLUMN FARMA', cat: 'ACCESSORY', size: 'Round Column', mRate: 500, dRate: 20, stockInHand: 2, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 54, name: 'Cuplock Horizontal (0.50 Mtr.)', cat: 'CUPLOCK', size: '0.50m', mRate: 25, dRate: 1.0, stockInHand: 0, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 55, name: 'C CHANNEL (100*50) 3 MTR', cat: 'CHANNEL', size: '100x50 3m', mRate: 110, dRate: 4.5, stockInHand: 17, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 56, name: 'C CHANNEL (100*50) 2 MTR', cat: 'CHANNEL', size: '100x50 2m', mRate: 80, dRate: 3.2, stockInHand: 49, rnp: 0, jk: 0, mrh: 0, sol: 0 },
    { sr: 57, name: 'C CHANNEL (100*50) 4 MTR', cat: 'CHANNEL', size: '100x50 4m', mRate: 150, dRate: 6.0, stockInHand: 1, rnp: 0, jk: 0, mrh: 0, sol: 0 },
  ];

  for (const m of materialsList) {
    const code = `MAT-${m.sr.toString().padStart(3, '0')}`;
    const material = await prisma.material.upsert({
      where: { companyId_code: { companyId: buildrich.id, code } },
      update: {
        name: m.name,
        category: m.cat,
        size: m.size,
        defaultMonthlyRate: m.mRate,
        defaultDailyRate: m.dRate,
      },
      create: {
        companyId: buildrich.id,
        code,
        name: m.name,
        category: m.cat,
        size: m.size,
        uom: 'Nos',
        hsnCode: '995457',
        defaultMonthlyRate: m.mRate,
        defaultDailyRate: m.dRate,
        replacementCost: m.mRate * 8, // Standard scaffold valuation
      },
    });

    // Record Company-Owned opening balance
    if (m.stockInHand > 0) {
      await prisma.stockBalance.upsert({
        where: {
          companyId_locationId_materialId_ownership_supplierId: {
            companyId: buildrich.id,
            locationId: mainYard.id,
            materialId: material.id,
            ownership: MaterialOwnership.OWNED,
            supplierId: '',
          },
        },
        update: { availableQty: m.stockInHand },
        create: {
          companyId: buildrich.id,
          locationId: mainYard.id,
          materialId: material.id,
          ownership: MaterialOwnership.OWNED,
          availableQty: m.stockInHand,
        },
      });
    }

    // Record Supplier Stock (Rule B: STRICTLY SEPARATE, NEVER INCLUDED IN COMPANY OWNED)
    const supplierAllocations = [
      { code: 'RNP', qty: m.rnp },
      { code: 'JK', qty: m.jk },
      { code: 'MRH', qty: m.mrh },
      { code: 'SOL', qty: m.sol },
    ];

    for (const sa of supplierAllocations) {
      if (sa.qty > 0) {
        const supId = supplierMap[sa.code];
        await prisma.stockBalance.upsert({
          where: {
            companyId_locationId_materialId_ownership_supplierId: {
              companyId: buildrich.id,
              locationId: mainYard.id,
              materialId: material.id,
              ownership: MaterialOwnership.SUPPLIER_OWNED,
              supplierId: supId,
            },
          },
          update: { availableQty: sa.qty },
          create: {
            companyId: buildrich.id,
            locationId: mainYard.id,
            materialId: material.id,
            ownership: MaterialOwnership.SUPPLIER_OWNED,
            supplierId: supId,
            availableQty: sa.qty,
          },
        });
      }
    }
  }

  // 7. Create Customers from reference documents
  // Customer 1: Aaraa Infrastructure Private Limited (from Aaraa Infras_Rental_BS_26-27_0458.pdf)
  const aaraa = await prisma.customer.upsert({
    where: { companyId_customerCode: { companyId: buildrich.id, customerCode: 'CUST-001' } },
    update: {},
    create: {
      companyId: buildrich.id,
      customerCode: 'CUST-001',
      customerType: CustomerType.PRIVATE_LIMITED,
      legalName: 'Aaraa Infrastructure Private Limited',
      tradeName: 'Aaraa Infras',
      gstin: '33ABDCA1693G1ZV',
      pan: 'ABDCA1693G',
      billingAddress: '85, Lotus Tower, Mount Road',
      billingCity: 'Chennai',
      billingState: 'Tamil Nadu',
      billingStateCode: '33', // Inter-state! Will trigger IGST 18%
      billingPincode: '600002',
      shippingAddress: 'Plot 44, Rajiv Gandhi Infotech Park, Hinjewadi',
      shippingCity: 'Pune',
      shippingState: 'Maharashtra',
      shippingStateCode: '27',
      shippingPincode: '411057',
      contactPerson: 'Mr. K. Ranganathan',
      contactPhone: '9840012345',
      contactEmail: 'contact@aaraainfras.com',
      isVerified: true,
    },
  });

  // Customer 2: SAIGURU INDUSTRIES (from Delivery Challan DC/283/2026-27)
  const saiguru = await prisma.customer.upsert({
    where: { companyId_customerCode: { companyId: buildrich.id, customerCode: 'CUST-002' } },
    update: {},
    create: {
      companyId: buildrich.id,
      customerCode: 'CUST-002',
      customerType: CustomerType.PROPRIETORSHIP,
      legalName: 'SAIGURU INDUSTRIES',
      billingAddress: 'Marunji, Pune',
      billingCity: 'Pune',
      billingState: 'Maharashtra',
      billingStateCode: '27', // Intra-state! CGST 9% + SGST 9%
      billingPincode: '411057',
      shippingAddress: 'Vinode Wasti, Lakshmi Chowk, Pune',
      shippingCity: 'Pune',
      shippingState: 'Maharashtra',
      shippingStateCode: '27',
      shippingPincode: '411057',
      contactPerson: 'Mr. Akshay Nale',
      contactPhone: '9970346944',
      isVerified: true,
    },
  });

  // Customer 3: Shelar Enterprises (from Inward Challan IN/219/2026-27)
  const shelar = await prisma.customer.upsert({
    where: { companyId_customerCode: { companyId: buildrich.id, customerCode: 'CUST-003' } },
    update: {},
    create: {
      companyId: buildrich.id,
      customerCode: 'CUST-003',
      customerType: CustomerType.PARTNERSHIP,
      legalName: 'Shelar Enterprises',
      gstin: '27BQZPS5375N1ZF',
      billingAddress: 'S.No.41/B, Plot.No.121, H.No.3/367, Jadhav Nagar, Vadgaon Bk',
      billingCity: 'Pune',
      billingState: 'Maharashtra',
      billingStateCode: '27',
      billingPincode: '411041',
      shippingAddress: '41 B, Jadhav Nagar Vadgaon Bk, Pune 41',
      shippingCity: 'Pune',
      shippingState: 'Maharashtra',
      shippingStateCode: '27',
      shippingPincode: '411041',
      contactPerson: 'Mr. Ramdas Shelar',
      contactPhone: '9356238776',
      contactEmail: 'shelar.indrasen@gmail.com',
      isVerified: true,
    },
  });

  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

