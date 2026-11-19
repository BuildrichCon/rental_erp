import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const deal = await prisma.rentalDeal.findFirst({
    where: { dealNumber: 'DEAL/001/26-27' },
    include: { items: { include: { material: true } }, customer: true }
  });
  console.log('Deal:', deal?.dealNumber, 'Status:', deal?.status);
  console.log('Customer:', deal?.customer.legalName);
  for (const item of deal?.items || []) {
    console.log(' - Item:', item.material.name, 'requestedQty:', item.requestedQty, 'approvedQty:', item.approvedQty, 'dispatchedQty:', item.dispatchedQty);
  }
  await prisma.$disconnect();
}

main();

