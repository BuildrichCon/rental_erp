import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export const SEED_USERS = [
  {
    role: Role.ADMIN,
    department: 'Executive & Administration',
    name: 'Rajesh Sharma (Admin)',
    email: 'admin@buildrich.in',
    phone: '9822001122',
    defaultPassword: 'Buildrich@2026',
    description: 'Full master access across all ERP modules, settings, approvals & companies',
  },
  {
    role: Role.RENTAL_LEAD,
    department: 'Sales & Rental Leads',
    name: 'Amit Kadam (Rental Lead)',
    email: 'lead@buildrich.in',
    phone: '9970346944',
    defaultPassword: 'Buildrich@2026',
    description: 'Manages incoming leads, rate quotations, client commercial deals & customer KYC',
  },
  {
    role: Role.STORE,
    department: 'Store & Yard Operations',
    name: 'Somnath Storekeeper (Store)',
    email: 'store@buildrich.in',
    phone: '9579580089',
    defaultPassword: 'Buildrich@2026',
    description: 'Controls physical yard inventory, Rule B supplier materials, delivery challans & inward returns',
  },
  {
    role: Role.ACCOUNTS,
    department: 'Finance & Accounts',
    name: 'Pooja Accounts (Accounts)',
    email: 'accounts@buildrich.in',
    phone: '9123456789',
    defaultPassword: 'Buildrich@2026',
    description: 'Reviews advance security deposits, generates progressive monthly GST invoices & posts payments',
  },
];

async function seedUsers() {
  console.log('------------------------------------------------------------');
  console.log('Seeding Buildrich Scaffolding: Admin & Department Employees');
  console.log('------------------------------------------------------------');

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('Buildrich@2026', salt);

  // Fetch or create default company
  const defaultCompany = await prisma.company.upsert({
    where: { code: 'BS' },
    update: {},
    create: {
      code: 'BS',
      legalName: 'Buildrich Scaffolding',
      tradeName: 'Buildrich Scaffolding Rentals',
      gstin: '27BXXPS0749B1Z0',
      addressLine1: 'Sr No. 31/5/1, Besides Akemi Business School, Marunji Road',
      addressLine2: 'Marunji (Wakad), Tal. Mulshi',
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
    },
  });

  const companies = await prisma.company.findMany();

  for (const emp of SEED_USERS) {
    const user = await prisma.user.upsert({
      where: { email: emp.email },
      update: {
        name: emp.name,
        phone: emp.phone,
        passwordHash, // ensures password is reset to known credential
        isActive: true,
      },
      create: {
        email: emp.email,
        name: emp.name,
        phone: emp.phone,
        passwordHash,
        isActive: true,
      },
    });

    // Ensure company memberships for each company
    for (const comp of companies) {
      await prisma.companyMembership.upsert({
        where: {
          userId_companyId: {
            userId: user.id,
            companyId: comp.id,
          },
        },
        update: {
          role: emp.role,
        },
        create: {
          userId: user.id,
          companyId: comp.id,
          role: emp.role,
          isDefault: comp.id === defaultCompany.id,
        },
      });
    }

    console.log(`✓ [${emp.role}] ${emp.department}`);
    console.log(`    Name:     ${emp.name}`);
    console.log(`    Email:    ${emp.email}`);
    console.log(`    Password: ${emp.defaultPassword}`);
    console.log(`    Phone:    ${emp.phone}`);
    console.log('');
  }

  console.log('------------------------------------------------------------');
  console.log('All department users seeded successfully!');
  console.log('------------------------------------------------------------');
}

seedUsers()
  .catch((e) => {
    console.error('Error seeding department users:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
