import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

// Seeds the fixtures the integration tests rely on (supplier RNP, CUST-001/002, stock) when missing.
export default async function () {
  const prisma = new PrismaClient();
  try {
    const seeded = await prisma.supplier.findFirst({ where: { code: 'RNP' }, select: { id: true } });
    // seed.ts resets seeded stock quantities, so only run it on a database that was never seeded
    if (!seeded) execSync('npx tsx prisma/seed.ts', { stdio: 'inherit' });
  } finally {
    await prisma.$disconnect();
  }
}
