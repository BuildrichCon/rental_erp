import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function clearData() {
  console.log('--- Starting Clean Data Reset for Buildrich Scaffolding ---');

  try {
    const results = await prisma.$transaction([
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
    ]);

    console.log('Successfully cleared all operational & transactional records:');
    console.log(`- Cleared Payments & Allocations`);
    console.log(`- Cleared Invoices & Items`);
    console.log(`- Cleared Challans (Delivery & Inward) & Inspections`);
    console.log(`- Cleared Deals & Items`);
    console.log(`- Cleared Stock Balances & Movements`);
    console.log(`- Cleared Quotations`);
    console.log(`- Cleared Leads & Activities`);
    console.log(`- Cleared Test Customers & Documents`);
    console.log(`- Cleared Test Suppliers & Allocations`);
    console.log(`- Cleared Cheques, Recoveries & Audit Logs`);

    // Verify system infrastructure is intact
    const userCount = await prisma.user.count();
    const companyCount = await prisma.company.count();
    const locationCount = await prisma.inventoryLocation.count();
    const materialCount = await prisma.material.count();

    console.log('\n--- System Infrastructure Preserved ---');
    console.log(`- Active Companies: ${companyCount}`);
    console.log(`- Core User Accounts: ${userCount}`);
    console.log(`- Storage / Yard Locations: ${locationCount}`);
    console.log(`- Materials Catalog: ${materialCount}`);
    console.log('\nClean slate ready! You can now add real data from scratch.');
  } catch (err) {
    console.error('Error during data clearing:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

clearData();
