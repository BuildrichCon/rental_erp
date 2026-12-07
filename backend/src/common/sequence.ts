import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from './prisma.js';

type Db = PrismaClient | Prisma.TransactionClient;

export interface NextNumberOptions {
  companyId: string;
  /** Counter name, e.g. 'INVOICE', 'DEAL', 'CUSTOMER'. One counter per company per key. */
  key: string;
  /** Current number of records. Used ONLY the first time a counter is created, so
   *  numbering continues exactly where the old count-based scheme left off. */
  seed: () => Promise<number>;
  /** Builds the document number from the sequence value (keep the existing format). */
  format: (n: number) => string;
  /** Returns true when that number is already taken (legacy gaps / deleted rows). */
  exists: (candidate: string) => Promise<boolean>;
}

/** Atomically increments and returns the counter, creating it on first use. */
async function increment(db: Db, companyId: string, key: string, seed: () => Promise<number>): Promise<number> {
  const updated = await db.$queryRaw<Array<{ value: number }>>`
    UPDATE "DocumentSequence"
       SET "value" = "value" + 1, "updatedAt" = NOW()
     WHERE "companyId" = ${companyId} AND "key" = ${key}
 RETURNING "value"`;
  if (updated.length > 0) return Number(updated[0].value);

  // First use for this company/key: start after the existing record count.
  const start = (await seed()) + 1;
  const inserted = await db.$queryRaw<Array<{ value: number }>>`
    INSERT INTO "DocumentSequence" ("id", "companyId", "key", "value", "updatedAt")
    VALUES (gen_random_uuid()::text, ${companyId}, ${key}, ${start}, NOW())
    ON CONFLICT ("companyId", "key")
    DO UPDATE SET "value" = "DocumentSequence"."value" + 1, "updatedAt" = NOW()
    RETURNING "value"`;
  return Number(inserted[0].value);
}

/**
 * Race-free document numbering.
 *
 * Replaces the old `count() + 1` pattern, which gave two simultaneous requests the
 * same number (unique-constraint error) and re-used numbers after deletions.
 *
 * Pass the transaction client (`tx`) when the record is created inside
 * `prisma.$transaction`: the counter row stays locked until commit, and a rollback
 * also rolls the counter back, so no numbers are skipped.
 */
export async function nextDocumentNumber(opts: NextNumberOptions, db: Db = prisma): Promise<string> {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const n = await increment(db, opts.companyId, opts.key, opts.seed);
    const candidate = opts.format(n);
    if (!(await opts.exists(candidate))) return candidate;
  }
  throw new Error(`Unable to allocate a free ${opts.key} number`);
}

const pad = (n: number, width: number) => n.toString().padStart(width, '0');

/**
 * Per-document helpers. Formats are IDENTICAL to the previous count-based ones,
 * so existing numbers continue in sequence with no visible change.
 */
export const DocumentNumbers = {
  customerCode: (companyId: string, db: Db = prisma) =>
    nextDocumentNumber(
      {
        companyId,
        key: 'CUSTOMER',
        seed: () => db.customer.count({ where: { companyId } }),
        format: (n) => `CUST-${pad(n, 3)}`,
        exists: async (c) => !!(await db.customer.findFirst({ where: { companyId, customerCode: c }, select: { id: true } })),
      },
      db
    ),

  leadNumber: (companyId: string, db: Db = prisma) =>
    nextDocumentNumber(
      {
        companyId,
        key: 'LEAD',
        seed: () => db.lead.count({ where: { companyId } }),
        format: (n) => `LEAD-${pad(n, 4)}`,
        exists: async (c) => !!(await db.lead.findFirst({ where: { companyId, leadNumber: c }, select: { id: true } })),
      },
      db
    ),

  /** All deal formats share one counter, exactly like the shared rentalDeal.count() did before. */
  dealNumber: (companyId: string, format: (n: number) => string, db: Db = prisma) =>
    nextDocumentNumber(
      {
        companyId,
        key: 'DEAL',
        seed: () => db.rentalDeal.count({ where: { companyId } }),
        format,
        exists: async (c) => !!(await db.rentalDeal.findFirst({ where: { companyId, dealNumber: c }, select: { id: true } })),
      },
      db
    ),

  quotationNumber: (companyId: string, db: Db = prisma) =>
    nextDocumentNumber(
      {
        companyId,
        key: 'QUOTATION',
        seed: () => db.quotation.count({ where: { companyId } }),
        format: (n) => `QUO-26-27-${pad(n, 4)}`,
        exists: async (c) => !!(await db.quotation.findFirst({ where: { companyId, quotationNumber: c }, select: { id: true } })),
      },
      db
    ),

  paymentNumber: (companyId: string, db: Db = prisma) =>
    nextDocumentNumber(
      {
        companyId,
        key: 'PAYMENT',
        seed: () => db.payment.count({ where: { companyId } }),
        format: (n) => `RCPT-${pad(n, 4)}`,
        exists: async (c) => !!(await db.payment.findFirst({ where: { companyId, paymentNumber: c }, select: { id: true } })),
      },
      db
    ),

  invoiceNumber: (companyId: string, prefix: string, db: Db = prisma) =>
    nextDocumentNumber(
      {
        companyId,
        key: 'INVOICE',
        seed: () => db.invoice.count({ where: { companyId } }),
        format: (n) => `${prefix}/26-27/${pad(n, 4)}`,
        exists: async (c) => !!(await db.invoice.findFirst({ where: { companyId, invoiceNumber: c }, select: { id: true } })),
      },
      db
    ),

  deliveryChallanNumber: (companyId: string, prefix: string, db: Db = prisma) =>
    nextDocumentNumber(
      {
        companyId,
        key: 'DELIVERY_CHALLAN',
        seed: () => db.deliveryChallan.count({ where: { companyId } }),
        format: (n) => `${prefix}/${pad(n, 3)}/2026-27`,
        exists: async (c) => !!(await db.deliveryChallan.findFirst({ where: { companyId, challanNumber: c }, select: { id: true } })),
      },
      db
    ),

  inwardChallanNumber: (companyId: string, prefix: string, db: Db = prisma) =>
    nextDocumentNumber(
      {
        companyId,
        key: 'INWARD_CHALLAN',
        seed: () => db.inwardChallan.count({ where: { companyId } }),
        format: (n) => `${prefix}/${pad(n, 3)}/2026-27`,
        exists: async (c) => !!(await db.inwardChallan.findFirst({ where: { companyId, challanNumber: c }, select: { id: true } })),
      },
      db
    ),
};
