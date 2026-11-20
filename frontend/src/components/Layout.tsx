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

  const navItems = [
    { label: 'Dashboard', to: '/', icon: LayoutDashboard, roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'] },
    { label: 'Leads', to: '/leads', icon: Users, roles: ['ADMIN', 'RENTAL_LEAD'] },
    { label: 'Quotations', to: '/quotations', icon: FileText, roles: ['ADMIN', 'RENTAL_LEAD'] },
    { label: 'Customers & Docs', to: '/customers', icon: FileCheck, roles: ['ADMIN', 'RENTAL_LEAD'] },
    { label: 'Deals', to: '/deals', icon: Building2, roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'] },
    { label: 'Inventory & Stock', to: '/inventory', icon: Package, roles: ['ADMIN', 'STORE', 'RENTAL_LEAD'] },
    { label: 'Suppliers & Stock', to: '/suppliers', icon: Layers, roles: ['ADMIN', 'STORE'] },
    { label: 'Delivery Challans', to: '/delivery-challans', icon: Truck, roles: ['ADMIN', 'STORE'] },
    { label: 'Inward Challans', to: '/inward-challans', icon: ArrowDownLeft, roles: ['ADMIN', 'STORE'] },
    { label: 'Billing & Invoices', to: '/invoices', icon: FileText, roles: ['ADMIN', 'ACCOUNTS'] },
    { label: 'Payments', to: '/payments', icon: CreditCard, roles: ['ADMIN', 'ACCOUNTS'] },
    { label: 'CA Ledger Statement', to: '/ca-ledger', icon: BookOpen, roles: ['ADMIN', 'ACCOUNTS'] },
    { label: 'Team & Users', to: '/users', icon: UserCog, roles: ['ADMIN'] },
    { label: 'Terms & Conditions', to: '/terms-conditions', icon: FileSignature, roles: ['ADMIN'] },
    { label: 'Audit Trail', to: '/audit', icon: History, roles: ['ADMIN'] },
  ];

  const filteredNav = navItems.filter((item) =>
    user?.role ? item.roles.includes(user.role) : true
  );

  const roleBadgeStyles: Record<string, string> = {
    ADMIN: 'bg-rose-50 text-rose-700 border-rose-200',
    RENTAL_LEAD: 'bg-blue-50 text-blue-700 border-blue-200',
    STORE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    ACCOUNTS: 'bg-amber-50 text-amber-700 border-amber-200',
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
      {/* Sidebar Rail (Exact CodingEra-CRM Sidebar Style) */}
      <aside className="crm-sidebar no-print">
        {/* Brand Header */}
        <div className="sidebar__brand">
          {user?.currentCompany?.iconUrl || user?.currentCompany?.logoUrl ? (
            <img
              src={user.currentCompany.iconUrl || user.currentCompany.logoUrl!}
              alt="Logo"
              className="w-8 h-8 rounded-xl object-contain bg-white border border-slate-200 shadow-sm p-0.5"
              onError={(e) => {
                // If image fails to load or is invalid URL, fallback gracefully
                (e.currentTarget as HTMLElement).style.display = 'none';
                const fallback = (e.currentTarget.nextElementSibling as HTMLElement);
                if (fallback) fallback.style.display = 'flex';
              }}
            />
          ) : null}
          <div
            className={`w-8 h-8 rounded-xl bg-blue-600 text-white font-extrabold items-center justify-center text-sm shadow-sm ${
              user?.currentCompany?.iconUrl || user?.currentCompany?.logoUrl ? 'hidden' : 'flex'
            }`}
          >
            {user?.currentCompany?.code?.substring(0, 2).toUpperCase() || 'BS'}
          </div>
          <span className="sidebar__logo truncate max-w-[125px]" title={user?.currentCompany?.legalName || 'BUILDRICH'}>
            {user?.currentCompany?.code ? user.currentCompany.code : (user?.currentCompany?.legalName?.split(' ')[0] || 'BUILDRICH')}
          </span>
          <span className="sidebar__tag">ERP</span>
        </div>

        {/* Create Action Button (Exact .sidebar__create from reference CRM) */}
        <div className="sidebar__create-wrap">
          <button
            type="button"
            onClick={() => setCreatePickerOpen(true)}
            className="sidebar__create"
            aria-label="Create new record"
          >
            <Plus className="w-4 h-4" />
            <span>Create New</span>
          </button>
        </div>

        {/* Company Switcher */}
        <div className="px-3 pb-2">
          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400 mb-1 tracking-wider">
              <span>Active Company</span>
              {user?.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={() => setCreateCompanyModalOpen(true)}
                  className="text-blue-600 hover:text-blue-800 font-bold hover:underline flex items-center space-x-0.5 text-[10px]"
                  title="Create a new company workspace"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>New</span>
                </button>
              )}
            </div>
            <select
              value={user?.currentCompany?.id || ''}
              onChange={(e) => switchCompany(e.target.value)}
              className="w-full bg-white text-slate-800 text-xs font-semibold py-1 px-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              {user?.companies?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.legalName} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sidebar Nav Items (Exact .nav-item styling) */}
        <nav className="sidebar__nav" aria-label="Main">
          {filteredNav.map((item) => {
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
        </nav>

        {/* Sidebar Footer User Info & Sign Out */}
        <div className="sidebar__footer-nav">
          <div
            onClick={() => setProfileModalOpen(true)}
            className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-blue-300 cursor-pointer transition-all group"
            title="Click to view & edit your profile, password, or photo"
          >
            <div className="navbar__avatar shrink-0 overflow-hidden ring-1 ring-slate-200 group-hover:ring-blue-400">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover rounded-full" />
              ) : (
                initials
              )}
            </div>
            <div className="truncate flex-1 min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                {user?.name}
              </div>
              <div className="text-[10px] text-slate-500 truncate">{user?.email}</div>
            </div>
            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 shrink-0">
              Edit
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center space-x-1.5 py-1.5 mt-1.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-200 transition-colors font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Navbar (Exact CodingEra-CRM Navbar Style) */}
        <header className="crm-navbar no-print">
          <div className="flex items-center space-x-3">
            <span className="navbar__brand-text">
              {user?.currentCompany?.legalName || 'Buildrich Scaffolding'}
            </span>
            <span className="text-slate-300">/</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live ERP &bull; Asia/Kolkata
            </span>
          </div>

          <div className="navbar__right">
            {/* Role Badge */}
            <span
              className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${
                user?.role ? roleBadgeStyles[user.role] || 'bg-slate-100 text-slate-700' : 'bg-slate-100'
              }`}
            >
              Role: {user?.role?.replace('_', ' ')}
            </span>

            {/* Dynamic Notifications Popover */}
            <NotificationsPopover />

            {/* User Avatar Circle */}
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="navbar__avatar overflow-hidden cursor-pointer hover:ring-2 hover:ring-blue-500/50 hover:scale-105 transition-all p-0 border-0"
              title={`${user?.name || 'User Profile'} - Click to edit profile, password & photo`}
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
