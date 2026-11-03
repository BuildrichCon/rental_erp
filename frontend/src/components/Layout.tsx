import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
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
} from 'lucide-react';

export const Layout: React.FC = () => {
  const { user, logout, switchCompany } = useAuth();
  const navigate = useNavigate();
  const [createMenuOpen, setCreateMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { label: 'Dashboard', to: '/', icon: LayoutDashboard, roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'] },
    { label: 'Leads', to: '/leads', icon: Users, roles: ['ADMIN', 'RENTAL_LEAD'] },
    { label: 'Customers & Docs', to: '/customers', icon: FileCheck, roles: ['ADMIN', 'RENTAL_LEAD'] },
    { label: 'Deals', to: '/deals', icon: Building2, roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'] },
    { label: 'Inventory & Stock', to: '/inventory', icon: Package, roles: ['ADMIN', 'STORE', 'RENTAL_LEAD'] },
    { label: 'Suppliers & Stock', to: '/suppliers', icon: Layers, roles: ['ADMIN', 'STORE'] },
    { label: 'Delivery Challans', to: '/delivery-challans', icon: Truck, roles: ['ADMIN', 'STORE'] },
    { label: 'Inward Challans', to: '/inward-challans', icon: ArrowDownLeft, roles: ['ADMIN', 'STORE'] },
    { label: 'Billing & Invoices', to: '/invoices', icon: FileText, roles: ['ADMIN', 'ACCOUNTS'] },
    { label: 'Payments', to: '/payments', icon: CreditCard, roles: ['ADMIN', 'ACCOUNTS'] },
    { label: 'Team & Users', to: '/users', icon: UserCog, roles: ['ADMIN'] },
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
          <div className="w-8 h-8 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center text-sm shadow-sm">
            BS
          </div>
          <span className="sidebar__logo">BUILDRICH</span>
          <span className="sidebar__tag">ERP</span>
        </div>

        {/* Create Action Button (Exact .sidebar__create from reference CRM) */}
        <div className="sidebar__create-wrap relative">
          <button
            type="button"
            onClick={() => setCreateMenuOpen(!createMenuOpen)}
            className="sidebar__create"
            aria-label="Create new record"
          >
            <Plus className="w-4 h-4" />
            <span>+ Create New</span>
          </button>

          {/* Quick Create Dropdown Menu */}
          {createMenuOpen && (
            <div
              className="absolute left-3 right-3 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-30 animate-in fade-in zoom-in-95 duration-100"
              onClick={() => setCreateMenuOpen(false)}
            >
              {(user?.role === 'ADMIN' || user?.role === 'RENTAL_LEAD') && (
                <button
                  onClick={() => navigate('/leads')}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 flex items-center gap-2"
                >
                  <Users className="w-3.5 h-3.5 text-blue-500" />
                  <span>New Customer Lead</span>
                </button>
              )}
              {(user?.role === 'ADMIN' || user?.role === 'STORE') && (
                <button
                  onClick={() => navigate('/delivery-challans')}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 flex items-center gap-2"
                >
                  <Truck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Outward Delivery Challan</span>
                </button>
              )}
              {(user?.role === 'ADMIN' || user?.role === 'STORE') && (
                <button
                  onClick={() => navigate('/inward-challans')}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 flex items-center gap-2"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5 text-purple-500" />
                  <span>Inward Return Gate-In</span>
                </button>
              )}
              {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
                <button
                  onClick={() => navigate('/payments')}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 flex items-center gap-2"
                >
                  <CreditCard className="w-3.5 h-3.5 text-amber-500" />
                  <span>Record Payment Receipt</span>
                </button>
              )}
              {user?.role === 'ADMIN' && (
                <button
                  onClick={() => navigate('/users')}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 flex items-center gap-2"
                >
                  <UserCog className="w-3.5 h-3.5 text-rose-500" />
                  <span>Onboard Team Member</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Company Switcher */}
        <div className="px-3 pb-2">
          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400 mb-1 tracking-wider">
              <span>Active Company</span>
              <Building className="w-3 h-3 text-slate-400" />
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
          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
            <div className="navbar__avatar shrink-0">
              {initials}
            </div>
            <div className="truncate flex-1 min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{user?.name}</div>
              <div className="text-[10px] text-slate-500 truncate">{user?.email}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center space-x-1.5 py-1.5 mt-1.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-200 transition-colors font-semibold"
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

            {/* Notification Bell */}
            <button
              type="button"
              className="navbar__icon-btn"
              aria-label="Notifications"
              title="Recent System Alerts"
            >
              <Bell className="w-4 h-4" />
              <span className="navbar__badge">3</span>
            </button>

            {/* User Avatar Circle */}
            <div className="navbar__avatar" title={user?.name || 'User Profile'}>
              {initials}
            </div>
          </div>
        </header>

        {/* Scrollable Content Body */}
        <main className="flex-1 overflow-y-auto p-6 bg-[#f1f5f9]">
          <div className="crm-page">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
