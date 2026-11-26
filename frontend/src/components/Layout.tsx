import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { CreatePickerModal } from './CreatePickerModal';
import { NotificationsPopover } from './NotificationsPopover';
import { UserProfileModal } from './UserProfileModal';
import { CreateCompanyModal } from './CreateCompanyModal';
import {
  LayoutDashboard,
  Users,
  FileCheck,
  Building2,
  Package,
  Truck,
  FileText,
  CreditCard,
  History,
  LogOut,
  Layers,
  ArrowDownLeft,
  Plus,
  Bell,
  ChevronDown,
  Building,
  UserCog,
  FileSignature,
  BookOpen,
  Palette,
} from 'lucide-react';

export const Layout: React.FC = () => {
  const { user, logout, switchCompany } = useAuth();
  const navigate = useNavigate();
  const [createPickerOpen, setCreatePickerOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [createCompanyModalOpen, setCreateCompanyModalOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navGroups = [
    {
      group: 'Overview',
      items: [
        { label: 'Dashboard', to: '/', icon: LayoutDashboard, roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'] },
      ],
    },
    {
      group: 'Operations',
      items: [
        { label: 'Leads & Inquiries', to: '/leads', icon: Users, roles: ['ADMIN', 'RENTAL_LEAD'] },
        { label: 'Rate Quotations', to: '/quotations', icon: FileText, roles: ['ADMIN', 'RENTAL_LEAD'] },
        { label: 'Customers & KYC', to: '/customers', icon: FileCheck, roles: ['ADMIN', 'RENTAL_LEAD'] },
        { label: 'Rental Deals', to: '/deals', icon: Building2, roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'] },
      ],
    },
    {
      group: 'Logistics & Yard',
      items: [
        { label: 'Stock & Inventory', to: '/inventory', icon: Package, roles: ['ADMIN', 'STORE', 'RENTAL_LEAD'] },
        { label: 'Suppliers (Rule B)', to: '/suppliers', icon: Layers, roles: ['ADMIN', 'STORE'] },
        { label: 'Delivery Challans', to: '/delivery-challans', icon: Truck, roles: ['ADMIN', 'STORE'] },
        { label: 'Inward Challans', to: '/inward-challans', icon: ArrowDownLeft, roles: ['ADMIN', 'STORE'] },
      ],
    },
    {
      group: 'Financials & Admin',
      items: [
        { label: 'Billing & Invoices', to: '/invoices', icon: FileText, roles: ['ADMIN', 'ACCOUNTS'] },
        { label: 'Payment Receipts', to: '/payments', icon: CreditCard, roles: ['ADMIN', 'ACCOUNTS'] },
        { label: 'CA Ledger Book', to: '/ca-ledger', icon: BookOpen, roles: ['ADMIN', 'ACCOUNTS'] },
        { label: 'Users & Roles', to: '/users', icon: UserCog, roles: ['ADMIN'] },
        { label: 'Terms & Conditions', to: '/terms-conditions', icon: FileSignature, roles: ['ADMIN'] },
        { label: 'System Audit Trail', to: '/audit', icon: History, roles: ['ADMIN'] },
      ],
    },
  ];

  const roleBadgeStyles: Record<string, string> = {
    ADMIN: 'bg-slate-100 text-slate-800 border-slate-200',
    RENTAL_LEAD: 'bg-slate-100 text-slate-800 border-slate-200',
    STORE: 'bg-slate-100 text-slate-800 border-slate-200',
    ACCOUNTS: 'bg-slate-100 text-slate-800 border-slate-200',
  };

  const roleLabels: Record<string, string> = {
    ADMIN: 'Admin',
    RENTAL_LEAD: 'Rental Lead',
    STORE: 'Store',
    ACCOUNTS: 'Accounts',
  };

  // User initials for avatar
  const initials = (user?.name || user?.email || 'Admin')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <div className="crm-shell">
      {/* Sidebar Rail */}
      <aside className="crm-sidebar no-print flex flex-col justify-between">
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Header */}
          <div className="sidebar__brand">
            {user?.currentCompany?.iconUrl || user?.currentCompany?.logoUrl ? (
              <img
                src={user.currentCompany.iconUrl || user.currentCompany.logoUrl!}
                alt="Logo"
                className="w-8 h-8 rounded-lg object-contain bg-white border border-slate-200 shadow-2xs p-0.5"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = 'none';
                  const fallback = (e.currentTarget.nextElementSibling as HTMLElement);
                  if (fallback) fallback.style.display = 'flex';
                }}
              />
            ) : null}
            <div
              className={`w-8 h-8 rounded-lg crm-theme-badge font-semibold items-center justify-center text-xs shadow-2xs ${
                user?.currentCompany?.iconUrl || user?.currentCompany?.logoUrl ? 'hidden' : 'flex'
              }`}
            >
              {user?.currentCompany?.code?.substring(0, 2).toUpperCase() || 'BS'}
            </div>
            <div className="flex items-baseline space-x-1.5 min-w-0">
              <span className="sidebar__logo truncate max-w-[130px]" title={user?.currentCompany?.legalName || 'Buildrich'}>
                {user?.currentCompany?.code ? user.currentCompany.code : (user?.currentCompany?.legalName?.split(' ')[0] || 'Buildrich')}
              </span>
              <span className="sidebar__tag">ERP</span>
            </div>
          </div>

          {/* Quick Create Action */}
          <div className="sidebar__create-wrap">
            <button
              type="button"
              onClick={() => setCreatePickerOpen(true)}
              className="sidebar__create"
              aria-label="Create new record"
            >
              <Plus className="w-4 h-4" />
              <span>Create new</span>
            </button>
          </div>

          {/* Workspace Switcher */}
          <div className="px-3 pb-3">
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/90">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 mb-1">
                <span>Active company</span>
                {user?.role === 'ADMIN' && (
                  <button
                    type="button"
                    onClick={() => setCreateCompanyModalOpen(true)}
                    className="text-slate-900 hover:underline font-medium flex items-center space-x-0.5 text-[11px]"
                    title="Add company workspace"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                )}
              </div>
              <div className="relative">
                <select
                  value={user?.currentCompany?.id || ''}
                  onChange={(e) => switchCompany(e.target.value)}
                  className="w-full appearance-none bg-white text-slate-800 text-xs font-medium py-1.5 px-2 pr-7 rounded-md border border-slate-200 focus:outline-none focus:border-slate-400 cursor-pointer"
                >
                  {user?.companies?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.legalName} ({c.code})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Grouped Navigation Links */}
          <nav className="sidebar__nav" aria-label="Main navigation">
            {navGroups.map((group) => {
              const visibleItems = group.items.filter((item) =>
                user?.role ? item.roles.includes(user.role) : true
              );
              if (visibleItems.length === 0) return null;

              return (
                <div key={group.group} className="sidebar__group">
                  <div className="sidebar__group-label">{group.group}</div>
                  <div className="space-y-0.5">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.to === '/'}
                          className={({ isActive }) =>
                            `nav-item ${isActive ? 'is-active' : ''}`
                          }
                        >
                          <span className="nav-item__icon" aria-hidden="true">
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="sidebar__footer-nav">
          <div
            onClick={() => setProfileModalOpen(true)}
            className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 cursor-pointer transition-colors group"
            title="View & edit profile"
          >
            <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-semibold flex items-center justify-center text-xs shrink-0 overflow-hidden">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <div className="truncate flex-1 min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user?.name}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
            </div>
            <span className="text-[11px] font-medium text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
              Edit
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center space-x-1.5 py-1.5 mt-2 text-xs text-slate-600 hover:text-rose-600 hover:bg-rose-50/60 rounded-md border border-slate-200 hover:border-rose-200 transition-colors font-medium cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Navbar */}
        <header className="crm-navbar no-print">
          <div className="flex items-center space-x-3">
            <span className="navbar__brand-text">
              {user?.currentCompany?.legalName || 'Buildrich Scaffolding'}
            </span>
            <span className="text-slate-300">/</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-slate-50 px-2.5 py-0.5 rounded-full border border-slate-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Asia/Kolkata
            </span>
          </div>

          <div className="navbar__right">
            {/* Admin Theme Quick Shortcut */}
            {user?.role === 'ADMIN' && (
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="hidden sm:inline-flex items-center space-x-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md border border-slate-200 transition-colors cursor-pointer"
                title="Centralized Theme Color (Admin Only)"
              >
                <Palette className="w-3.5 h-3.5 text-slate-600" />
                <span>Theme</span>
              </button>
            )}

            {/* Role Badge */}
            <span className="text-xs font-medium text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
              {user?.role ? roleLabels[user.role] || user.role : 'Staff'}
            </span>

            {/* Notifications Popover */}
            <NotificationsPopover />

            {/* User Profile Avatar */}
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="w-8 h-8 rounded-full bg-slate-900 text-white font-semibold flex items-center justify-center text-xs overflow-hidden cursor-pointer hover:ring-2 hover:ring-slate-400 transition-all p-0 border-0"
              title={`${user?.name || 'User Profile'} - Edit settings`}
            >
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user?.name || 'Avatar'} className="w-full h-full object-cover rounded-full" />
              ) : (
                initials
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Content Body */}
        <main className="flex-1 overflow-y-auto p-6 bg-[#f1f5f9]">
          <div className="crm-page">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Global Create Picker Modal */}
      <CreatePickerModal
        isOpen={createPickerOpen}
        onClose={() => setCreatePickerOpen(false)}
      />

      {/* User Profile & Account Settings Modal */}
      <UserProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />

      {/* Create New Company Modal */}
      <CreateCompanyModal
        isOpen={createCompanyModalOpen}
        onClose={() => setCreateCompanyModalOpen(false)}
      />
    </div>
  );
};
