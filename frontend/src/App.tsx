import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { PageSkeleton } from './components/Skeleton';

// Route-level code splitting so users only download the page they open
const LoginPage = lazy(() => import('./features/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const LeadsPage = lazy(() => import('./features/leads/LeadsPage').then((m) => ({ default: m.LeadsPage })));
const QuotationsPage = lazy(() => import('./features/quotations/QuotationsPage').then((m) => ({ default: m.QuotationsPage })));
const CustomersPage = lazy(() => import('./features/customers/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const CompanyAccountsPage = lazy(() => import('./features/accounts/CompanyAccountsPage').then((m) => ({ default: m.CompanyAccountsPage })));
const DealsPage = lazy(() => import('./features/deals/DealsPage').then((m) => ({ default: m.DealsPage })));
const InventoryPage = lazy(() => import('./features/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const SuppliersPage = lazy(() => import('./features/suppliers/SuppliersPage').then((m) => ({ default: m.SuppliersPage })));
const DeliveryChallansPage = lazy(() => import('./features/challans/DeliveryChallansPage').then((m) => ({ default: m.DeliveryChallansPage })));
const InwardChallansPage = lazy(() => import('./features/returns/InwardChallansPage').then((m) => ({ default: m.InwardChallansPage })));
const ShortfallPage = lazy(() => import('./features/shortfall/ShortfallPage').then((m) => ({ default: m.ShortfallPage })));
const InvoicesPage = lazy(() => import('./features/invoices/InvoicesPage').then((m) => ({ default: m.InvoicesPage })));
const PaymentsPage = lazy(() => import('./features/payments/PaymentsPage').then((m) => ({ default: m.PaymentsPage })));
const CaLedgerPage = lazy(() => import('./features/payments/CaLedgerPage').then((m) => ({ default: m.CaLedgerPage })));
const ExportsPage = lazy(() => import('./features/exports/ExportsPage').then((m) => ({ default: m.ExportsPage })));
const AuditLogsPage = lazy(() => import('./features/audit/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })));
const PublicChallanViewPage = lazy(() => import('./features/challans/PublicChallanViewPage').then((m) => ({ default: m.PublicChallanViewPage })));
const PublicQuotationViewPage = lazy(() => import('./features/quotations/PublicQuotationViewPage').then((m) => ({ default: m.PublicQuotationViewPage })));
const PublicInvoiceViewPage = lazy(() => import('./features/invoices/PublicInvoiceViewPage').then((m) => ({ default: m.PublicInvoiceViewPage })));
const UsersPage = lazy(() => import('./features/admin/UsersPage').then((m) => ({ default: m.UsersPage })));
const TermsAndConditionsPage = lazy(() => import('./features/admin/TermsAndConditionsPage').then((m) => ({ default: m.TermsAndConditionsPage })));
const TemplateSettingsPage = lazy(() => import('./features/settings/TemplateSettingsPage').then((m) => ({ default: m.TemplateSettingsPage })));
const DocumentSequencesPage = lazy(() => import('./features/settings/DocumentSequencesPage').then((m) => ({ default: m.DocumentSequencesPage })));
const HomePage = lazy(() => import('./features/home/HomePage').then((m) => ({ default: m.HomePage })));
const ProjectsPage = lazy(() => import('./features/home/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: 1,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f1f5f9] p-6">
        <PageSkeleton />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const RoleRoute: React.FC<{ allowedRoles: string[]; children: React.ReactNode }> = ({
  allowedRoles,
  children,
}) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'ADMIN' || allowedRoles.includes(user.role)) {
    return <>{children}</>;
  }
  return <Navigate to="/" replace />;
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <Suspense fallback={<div className="min-h-screen bg-[#f1f5f9] p-6"><PageSkeleton /></div>}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/home" element={<HomePage />} />
                <Route path="/projects" element={<ProjectsPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/challan-view/:id" element={<PublicChallanViewPage />} />
                <Route path="/quotation-view/:id" element={<PublicQuotationViewPage />} />
                <Route path="/invoice-view/:id" element={<PublicInvoiceViewPage />} />

                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <Layout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Suspense fallback={<PageSkeleton />}><DashboardPage /></Suspense>} />
                </Route>

                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <Layout />
                    </ProtectedRoute>
                  }
                >
                  <Route
                    path="leads"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD']}>
                        <Suspense fallback={<PageSkeleton />}><LeadsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="quotations"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD']}>
                        <Suspense fallback={<PageSkeleton />}><QuotationsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="customers"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD']}>
                        <Suspense fallback={<PageSkeleton />}><CustomersPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="company-accounts"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS']}>
                        <Suspense fallback={<PageSkeleton />}><CompanyAccountsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="deals"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS']}>
                        <Suspense fallback={<PageSkeleton />}><DealsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="inventory"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'STORE', 'RENTAL_LEAD']}>
                        <Suspense fallback={<PageSkeleton />}><InventoryPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="suppliers"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'STORE']}>
                        <Suspense fallback={<PageSkeleton />}><SuppliersPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="delivery-challans"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'STORE']}>
                        <Suspense fallback={<PageSkeleton />}><DeliveryChallansPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="inward-challans"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'STORE']}>
                        <Suspense fallback={<PageSkeleton />}><InwardChallansPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="shortfall"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS', 'STORE', 'RENTAL_LEAD']}>
                        <Suspense fallback={<PageSkeleton />}><ShortfallPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="invoices"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS']}>
                        <Suspense fallback={<PageSkeleton />}><InvoicesPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="payments"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS']}>
                        <Suspense fallback={<PageSkeleton />}><PaymentsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="ca-ledger"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS']}>
                        <Suspense fallback={<PageSkeleton />}><CaLedgerPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="exports"
                    element={
                      <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS', 'RENTAL_LEAD', 'STORE']}>
                        <Suspense fallback={<PageSkeleton />}><ExportsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="users"
                    element={
                      <RoleRoute allowedRoles={['ADMIN']}>
                        <Suspense fallback={<PageSkeleton />}><UsersPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="terms-conditions"
                    element={
                      <RoleRoute allowedRoles={['ADMIN']}>
                        <Suspense fallback={<PageSkeleton />}><TermsAndConditionsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="template-settings"
                    element={
                      <RoleRoute allowedRoles={['ADMIN']}>
                        <Suspense fallback={<PageSkeleton />}><TemplateSettingsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="document-sequences"
                    element={
                      <RoleRoute allowedRoles={['ADMIN']}>
                        <Suspense fallback={<PageSkeleton />}><DocumentSequencesPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="audit"
                    element={
                      <RoleRoute allowedRoles={['ADMIN']}>
                        <Suspense fallback={<PageSkeleton />}><AuditLogsPage /></Suspense>
                      </RoleRoute>
                    }
                  />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
