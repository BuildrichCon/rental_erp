import { PrismaClient, MaterialOwnership } from '@prisma/client';

const prisma = new PrismaClient();

export const MATERIALS_CATALOG = [
  { sr: 1, name: 'H Frame (2 Mtr. x 1 Mtr.)', cat: 'FRAME', size: '2.0m x 1.0m', mRate: 150, dRate: 6, stockInHand: 0 },
  { sr: 2, name: 'H Frame (2 Mtr x 2Mtr)', cat: 'FRAME', size: '2.0m x 2.0m', mRate: 180, dRate: 7, stockInHand: 32 },
  { sr: 3, name: 'H Frame (1Mtr x 1Mtr)', cat: 'FRAME', size: '1.0m x 1.0m', mRate: 100, dRate: 4, stockInHand: 8 },
  { sr: 4, name: 'Cross Bracing (2.50 Mtr.)', cat: 'BRACING', size: '2.50m', mRate: 75, dRate: 3, stockInHand: 424 },
  { sr: 5, name: 'Platform (0.3 Mtr. x 2.50 Mtr.)', cat: 'PLATFORM', size: '0.3m x 2.5m', mRate: 150, dRate: 6, stockInHand: 0 },
  { sr: 6, name: 'Swivel Coupler', cat: 'COUPLER', size: 'Standard', mRate: 25, dRate: 1, stockInHand: 845 },
  { sr: 7, name: 'Right Angle Coupler', cat: 'COUPLER', size: 'Standard', mRate: 25, dRate: 1, stockInHand: 367 },
  { sr: 8, name: 'Pipe (3.00 Mtr.)', cat: 'PIPE', size: '3.00m', mRate: 60, dRate: 2.5, stockInHand: 189 },
  { sr: 9, name: 'Pipe (6.00 Mtr.)', cat: 'PIPE', size: '6.00m', mRate: 120, dRate: 5, stockInHand: 120 },
  { sr: 10, name: 'Spigot Pin', cat: 'PIN', size: 'Standard', mRate: 15, dRate: 0.6, stockInHand: 402 },
  { sr: 11, name: 'Joint Pin (Expanded)', cat: 'PIN', size: 'Expanded', mRate: 20, dRate: 0.8, stockInHand: 0 },
  { sr: 12, name: 'Cuplock Vertical (0.50 Mtr.)', cat: 'CUPLOCK', size: '0.50m', mRate: 35, dRate: 1.5, stockInHand: 190 },
  { sr: 13, name: 'Cuplock Vertical (1.00 Mtr.)', cat: 'CUPLOCK', size: '1.00m', mRate: 55, dRate: 2.2, stockInHand: 1105 },
  { sr: 14, name: 'Cuplock Vertical (1.50 Mtr.)', cat: 'CUPLOCK', size: '1.50m', mRate: 75, dRate: 3.0, stockInHand: 201 },
  { sr: 15, name: 'Cuplock Vertical (2.00 Mtr.)', cat: 'CUPLOCK', size: '2.00m', mRate: 95, dRate: 3.8, stockInHand: 406 },
  { sr: 16, name: 'Cuplock Vertical (2.50 Mtr.)', cat: 'CUPLOCK', size: '2.50m', mRate: 115, dRate: 4.6, stockInHand: 411 },
  { sr: 17, name: 'Cuplock Vertical (3.00 Mtr.)', cat: 'CUPLOCK', size: '3.00m', mRate: 140, dRate: 5.5, stockInHand: 1445 },
  { sr: 18, name: 'Cuplock Horizontal (0.60 Mtr.)', cat: 'CUPLOCK', size: '0.60m', mRate: 30, dRate: 1.2, stockInHand: 1566 },
  { sr: 19, name: 'Cuplock Horizontal (0.90 Mtr.)', cat: 'CUPLOCK', size: '0.90m', mRate: 40, dRate: 1.6, stockInHand: 0 },
  { sr: 20, name: 'Cuplock Horizontal (1.00 Mtr.)', cat: 'CUPLOCK', size: '1.00m', mRate: 45, dRate: 1.8, stockInHand: 2529 },
  { sr: 21, name: 'Cuplock Horizontal (1.20 Mtr.)', cat: 'CUPLOCK', size: '1.20m', mRate: 50, dRate: 2.0, stockInHand: 6721 },
  { sr: 22, name: 'Cuplock Horizontal (1.50 Mtr.)', cat: 'CUPLOCK', size: '1.50m', mRate: 60, dRate: 2.4, stockInHand: 2283 },
  { sr: 23, name: 'Cuplock Horizontal (2.00 Mtr.)', cat: 'CUPLOCK', size: '2.00m', mRate: 80, dRate: 3.2, stockInHand: 115 },
  { sr: 24, name: 'Cuplock Horizontal (2.50 Mtr.)', cat: 'CUPLOCK', size: '2.50m', mRate: 100, dRate: 4.0, stockInHand: 4 },
  { sr: 25, name: 'Adj. Base jack (600 mm)', cat: 'JACK', size: '600mm', mRate: 45, dRate: 1.8, stockInHand: 1119 },
  { sr: 26, name: 'Adj. U Jack (600 mm)', cat: 'JACK', size: '600mm', mRate: 50, dRate: 2.0, stockInHand: 1554 },
  { sr: 27, name: 'Props 2 Mtr x 2 Mtr', cat: 'PROP', size: '2m x 2m', mRate: 70, dRate: 2.8, stockInHand: 4 },
  { sr: 28, name: 'Props 2 Mtr x 2.5 Mtr', cat: 'PROP', size: '2m x 2.5m', mRate: 80, dRate: 3.2, stockInHand: 0 },
  { sr: 29, name: 'Props 2 Mtr x 3 Mtr', cat: 'PROP', size: '2m x 3m', mRate: 90, dRate: 3.6, stockInHand: 0 },
  { sr: 30, name: 'Inner Pipe', cat: 'PIPE', size: 'Inner', mRate: 40, dRate: 1.5, stockInHand: 0 },
  { sr: 31, name: 'Centring Plates', cat: 'ACCESSORY', size: '900 x 600', mRate: 35, dRate: 1.4, stockInHand: 0 },
  { sr: 32, name: 'Castor Wheel with Break', cat: 'ACCESSORY', size: 'Swivel with Break', mRate: 120, dRate: 4.8, stockInHand: 17 },
  { sr: 33, name: 'Castor Wheel without Break', cat: 'ACCESSORY', size: 'Swivel without Break', mRate: 90, dRate: 3.6, stockInHand: 2 },
  { sr: 34, name: 'Span (2 Mtr. X 2 Mtr.)', cat: 'ACCESSORY', size: '2m x 2m', mRate: 65, dRate: 2.6, stockInHand: 50 },
  { sr: 35, name: 'Span (2.3 Mtr. X 2.3 Mtr.)', cat: 'ACCESSORY', size: '2.3m x 2.3m', mRate: 75, dRate: 3.0, stockInHand: 0 },
  { sr: 36, name: 'Aluminum Trolley (Set) 4m WH', cat: 'TROLLEY', size: '4m WH', mRate: 800, dRate: 35, stockInHand: 0 },
  { sr: 37, name: 'Aluminum Trolley (Set) 6m WH', cat: 'TROLLEY', size: '6m WH', mRate: 1200, dRate: 50, stockInHand: 0 },
  { sr: 38, name: 'Aluminum Trolley (Set) 8m WH', cat: 'TROLLEY', size: '8m WH', mRate: 1600, dRate: 65, stockInHand: 0 },
  { sr: 39, name: 'Aluminum Trolley (Set) 10m WH', cat: 'TROLLEY', size: '10m WH', mRate: 2000, dRate: 80, stockInHand: 0 },
  { sr: 40, name: 'Aluminum Trolley (Set) 12m WH', cat: 'TROLLEY', size: '12m WH', mRate: 2500, dRate: 100, stockInHand: 0 },
  { sr: 41, name: 'Mini Lift', cat: 'ACCESSORY', size: 'Standard', mRate: 1500, dRate: 60, stockInHand: 0 },
  { sr: 42, name: 'I Beam (1.5mtr)', cat: 'BEAM', size: '1.5m', mRate: 110, dRate: 4.5, stockInHand: 0 },
  { sr: 43, name: 'I Beam (1.0mtr)', cat: 'BEAM', size: '1.0m', mRate: 80, dRate: 3.2, stockInHand: 0 },
  { sr: 44, name: 'Forge Couplock', cat: 'CUPLOCK', size: 'Forged', mRate: 45, dRate: 1.8, stockInHand: 105 },
  { sr: 45, name: 'H Frame With Ladder', cat: 'FRAME', size: '2.0m with ladder', mRate: 190, dRate: 7.5, stockInHand: 1 },
  { sr: 46, name: 'C CHANNEL (100*50) 6 MTR', cat: 'CHANNEL', size: '100x50 6m', mRate: 200, dRate: 8.0, stockInHand: 0 },
  { sr: 47, name: 'MS Pipe 1.5mtr', cat: 'PIPE', size: '1.5m', mRate: 35, dRate: 1.4, stockInHand: 96 },
  { sr: 48, name: 'MS Staircase (2 MTR)', cat: 'ACCESSORY', size: '2m', mRate: 350, dRate: 14, stockInHand: 0 },
  { sr: 49, name: 'MS Staircase (2.3 *0.800)MTR', cat: 'ACCESSORY', size: '2.3m x 0.8m', mRate: 400, dRate: 16, stockInHand: 0 },
  { sr: 50, name: 'GANDOLA', cat: 'ACCESSORY', size: 'Standard', mRate: 3000, dRate: 120, stockInHand: 1 },
  { sr: 51, name: 'PLATFORM(1.930*0.450)MTR', cat: 'PLATFORM', size: '1.93m x 0.45m', mRate: 130, dRate: 5.2, stockInHand: 6 },
  { sr: 52, name: 'Horizontal (1.8 Mtr)', cat: 'CUPLOCK', size: '1.8m', mRate: 70, dRate: 2.8, stockInHand: 32 },
  { sr: 53, name: 'MS ROUND COLUMN FARMA', cat: 'ACCESSORY', size: 'Round Column', mRate: 500, dRate: 20, stockInHand: 2 },
  { sr: 54, name: 'Cuplock Horizontal (0.50 Mtr.)', cat: 'CUPLOCK', size: '0.50m', mRate: 25, dRate: 1.0, stockInHand: 0 },
  { sr: 55, name: 'C CHANNEL (100*50) 3 MTR', cat: 'CHANNEL', size: '100x50 3m', mRate: 110, dRate: 4.5, stockInHand: 17 },
  { sr: 56, name: 'C CHANNEL (100*50) 2 MTR', cat: 'CHANNEL', size: '100x50 2m', mRate: 80, dRate: 3.2, stockInHand: 49 },
  { sr: 57, name: 'C CHANNEL (100*50) 4 MTR', cat: 'CHANNEL', size: '100x50 4m', mRate: 150, dRate: 6.0, stockInHand: 1 },
];

async function seedMaterials() {
  console.log('------------------------------------------------------------');
  console.log('Seeding Buildrich Scaffolding: 57-Item Materials Catalog');
  console.log('------------------------------------------------------------');

  const companies = await prisma.company.findMany();
  if (companies.length === 0) {
    throw new Error('No companies found. Run npm run prisma:seed-users first.');
  }

  for (const company of companies) {
    console.log(`\nSeeding materials for company: ${company.legalName} (${company.code})...`);

    // Ensure a default Main Yard location exists for this company
    let yard = await prisma.inventoryLocation.findFirst({
      where: { companyId: company.id },
    });
    if (!yard) {
      yard = await prisma.inventoryLocation.create({
        data: {
          companyId: company.id,
          code: 'MAIN-YARD',
          name: `${company.code} Main Yard`,
        },
      });
    }

    for (const m of MATERIALS_CATALOG) {
      const code = `MAT-${m.sr.toString().padStart(3, '0')}`;
      const material = await prisma.material.upsert({
        where: { companyId_code: { companyId: company.id, code } },
        update: {
          name: m.name,
          category: m.cat,
          size: m.size,
          defaultMonthlyRate: m.mRate,
          defaultDailyRate: m.dRate,
        },
        create: {
          companyId: company.id,
          code,
          name: m.name,
          category: m.cat,
          size: m.size,
          uom: 'Nos',
          hsnCode: '995457',
          defaultMonthlyRate: m.mRate,
          defaultDailyRate: m.dRate,
          replacementCost: m.mRate * 8,
        },
      });

      if (m.stockInHand > 0) {
        const existingStock = await prisma.stockBalance.findFirst({
          where: {
            companyId: company.id,
            materialId: material.id,
            locationId: yard.id,
            ownership: MaterialOwnership.OWNED,
            supplierId: null,
          },
        });
        if (!existingStock) {
          await prisma.stockBalance.create({
            data: {
              companyId: company.id,
              materialId: material.id,
              locationId: yard.id,
              ownership: MaterialOwnership.OWNED,
              supplierId: null,
              availableQty: m.stockInHand,
              reservedQty: 0,
              dispatchedQty: 0,
              damagedQty: 0,
            },
          });
        }
      }
    }
    console.log(`✓ Seeded ${MATERIALS_CATALOG.length} materials for ${company.code}`);
  }

  console.log('\n------------------------------------------------------------');
  console.log('All materials seeded successfully!');
  console.log('------------------------------------------------------------');
}

seedMaterials()
  .catch((e) => {
    console.error('Error seeding materials:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
