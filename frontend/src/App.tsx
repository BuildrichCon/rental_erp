import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { LoginPage } from './features/auth/LoginPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { LeadsPage } from './features/leads/LeadsPage';
import { QuotationsPage } from './features/quotations/QuotationsPage';
import { CustomersPage } from './features/customers/CustomersPage';
import { CompanyAccountsPage } from './features/accounts/CompanyAccountsPage';
import { DealsPage } from './features/deals/DealsPage';
import { InventoryPage } from './features/inventory/InventoryPage';
import { SuppliersPage } from './features/suppliers/SuppliersPage';
import { DeliveryChallansPage } from './features/challans/DeliveryChallansPage';
import { InwardChallansPage } from './features/returns/InwardChallansPage';
import { ShortfallPage } from './features/shortfall/ShortfallPage';
import { InvoicesPage } from './features/invoices/InvoicesPage';
import { PaymentsPage } from './features/payments/PaymentsPage';
import { CaLedgerPage } from './features/payments/CaLedgerPage';
import { AuditLogsPage } from './features/audit/AuditLogsPage';
import { PublicChallanViewPage } from './features/challans/PublicChallanViewPage';
import { PublicQuotationViewPage } from './features/quotations/PublicQuotationViewPage';
import { PublicInvoiceViewPage } from './features/invoices/PublicInvoiceViewPage';
import { UsersPage } from './features/admin/UsersPage';
import { TermsAndConditionsPage } from './features/admin/TermsAndConditionsPage';
import { TemplateSettingsPage } from './features/settings/TemplateSettingsPage';
import { DocumentSequencesPage } from './features/settings/DocumentSequencesPage';
import { HomePage } from './features/home/HomePage';
import { ProjectsPage } from './features/home/ProjectsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen text-slate-500 text-sm">
        Authenticating session...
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
              <Route index element={<DashboardPage />} />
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
                    <LeadsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="quotations"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD']}>
                    <QuotationsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="customers"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD']}>
                    <CustomersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="company-accounts"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS']}>
                    <CompanyAccountsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="deals"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS']}>
                    <DealsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="inventory"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'STORE', 'RENTAL_LEAD']}>
                    <InventoryPage />
                  </RoleRoute>
                }
              />
              <Route
                path="suppliers"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'STORE']}>
                    <SuppliersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="delivery-challans"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'STORE']}>
                    <DeliveryChallansPage />
                  </RoleRoute>
                }
              />
              <Route
                path="inward-challans"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'STORE']}>
                    <InwardChallansPage />
                  </RoleRoute>
                }
              />
              <Route
                path="shortfall"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS', 'STORE', 'RENTAL_LEAD']}>
                    <ShortfallPage />
                  </RoleRoute>
                }
              />
              <Route
                path="invoices"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS']}>
                    <InvoicesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="payments"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS']}>
                    <PaymentsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="ca-ledger"
                element={
                  <RoleRoute allowedRoles={['ADMIN', 'ACCOUNTS']}>
                    <CaLedgerPage />
                  </RoleRoute>
                }
              />
              <Route
                path="users"
                element={
                  <RoleRoute allowedRoles={['ADMIN']}>
                    <UsersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="terms-conditions"
                element={
                  <RoleRoute allowedRoles={['ADMIN']}>
                    <TermsAndConditionsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="template-settings"
                element={
                  <RoleRoute allowedRoles={['ADMIN']}>
                    <TemplateSettingsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="document-sequences"
                element={
                  <RoleRoute allowedRoles={['ADMIN']}>
                    <DocumentSequencesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="audit"
                element={
                  <RoleRoute allowedRoles={['ADMIN']}>
                    <AuditLogsPage />
                  </RoleRoute>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

