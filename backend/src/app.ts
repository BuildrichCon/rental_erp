import express from 'express';
import fs from 'fs';
import cors from 'cors';
import { UPLOADS_DIR } from './common/upload-storage.js';
import { errorHandler } from './common/errors.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { companiesRouter } from './modules/companies/companies.routes.js';
import { customersRouter } from './modules/customers/customers.routes.js';
import { documentsRouter } from './modules/documents/documents.routes.js';
import { leadsRouter } from './modules/leads/leads.routes.js';
import { materialsRouter } from './modules/materials/materials.routes.js';
import { inventoryRouter } from './modules/inventory/inventory.routes.js';
import { suppliersRouter } from './modules/suppliers/suppliers.routes.js';
import { dealsRouter } from './modules/deals/deals.routes.js';
import { deliveryChallansRouter } from './modules/delivery-challans/delivery-challans.routes.js';
import { returnsRouter } from './modules/returns/returns.routes.js';
import { billingRouter } from './modules/billing/billing.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { quotationsRouter } from './modules/quotations/quotations.routes.js';
import { chequesRouter } from './modules/cheques/cheques.routes.js';
import { recoveryRouter } from './modules/recovery/recovery.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { exportsRouter } from './modules/exports/exports.routes.js';

import { config } from './config/index.js';

export const app = express();

// Browser origins allowed to call the API with credentials.
const allowedOrigins = new Set([
  'https://rental.buildrich.in',
  'http://rental.buildrich.in',
  'http://localhost:3000',
  'http://localhost:5173',
  ...config.corsOrigins.filter((o) => o !== '*'),
]);
const allowAllOrigins = config.corsOrigins.includes('*'); // explicit opt-in only
const buildrichSubdomain = /^https?:\/\/([a-z0-9-]+\.)*buildrich\.in$/i;
const localDevOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export function isOriginAllowed(origin: string | undefined): boolean {
  // No Origin header: server-to-server calls, curl, mobile apps, same-origin navigation
  if (!origin) return true;
  return (
    allowAllOrigins ||
    allowedOrigins.has(origin) ||
    buildrichSubdomain.test(origin) ||
    localDevOrigin.test(origin)
  );
}

app.disable('x-powered-by');

app.use(
  cors({
    origin: (origin, callback) => {
      // Unknown origins get no CORS headers (the browser blocks the response) instead of an error
      callback(null, isOriginAllowed(origin));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Ensure uploads directory exists and serve uploaded documents
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/api/v1/uploads', express.static(UPLOADS_DIR));

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'buildrich-scaffolding-api',
  });
});

app.get('/api/v1/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'buildrich-scaffolding-api',
    version: '1.0.0',
  });
});

// Mount modular REST APIs
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/companies', companiesRouter);
app.use('/api/v1/customers', customersRouter);
app.use('/api/v1/documents', documentsRouter);
app.use('/api/v1/leads', leadsRouter);
app.use('/api/v1/materials', materialsRouter);
app.use('/api/v1/inventory', inventoryRouter);
app.use('/api/v1/suppliers', suppliersRouter);
app.use('/api/v1/deals', dealsRouter);
app.use('/api/v1/delivery-challans', deliveryChallansRouter);
app.use('/api/v1/returns', returnsRouter);
app.use('/api/v1/billing', billingRouter);
app.use('/api/v1/invoices', billingRouter);
app.use('/api/v1/quotations', quotationsRouter);
app.use('/api/v1/cheques', chequesRouter);
app.use('/api/v1/recovery', recoveryRouter);
app.use('/api/v1/payments', paymentsRouter);
app.use('/api/v1/dashboard', dashboardRouter);
app.use('/api/v1/audit-logs', auditRouter);
app.use('/api/v1/users', usersRouter);
app.use('/api/v1/exports', exportsRouter);

// Global Error Handler
app.use(errorHandler);

