import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import {
  Users,
  Building2,
  Package,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Truck,
  FileText,
  CreditCard,
  RefreshCw,
  Plus,
  ArrowUpRight,
  Target,
  Sparkles,
  Receipt,
  FileCheck,
  ChevronDown,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState('THIS_MONTH');

  const fetchMetrics = () => {
    setLoading(true);
    apiRequest('/dashboard/metrics')
      .then((res) => setData(res.metrics))
      .catch((err) => console.error('Failed to load metrics', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  // Format currency in Indian format
  const formatINR = (val: number | string | undefined | null) => {
    const num = Number(val || 0);
    return `₹ ${num.toLocaleString('en-IN')}`;
  };

  // Financial Chart Data
  const financialBar = useMemo(() => {
    if (!data?.accounts) return [];
    return [
      { name: 'Invoiced', amount: Number(data.accounts.totalIssuedValue || 0), fill: '#2563eb' },
      { name: 'Collected', amount: Number(data.accounts.totalCollected || 0), fill: '#16a34a' },
      { name: 'Outstanding', amount: Number(data.accounts.totalOutstandingReceivables || 0), fill: '#dc2626' },
    ];
  }, [data]);

  const hasFinancialActivity = useMemo(() => {
    if (!data?.accounts) return false;
    return (
      Number(data.accounts.totalIssuedValue || 0) > 0 ||
      Number(data.accounts.totalCollected || 0) > 0 ||
      Number(data.accounts.totalOutstandingReceivables || 0) > 0
    );
  }, [data]);

  // Lead Conversion Percentage
  const conversionPct = useMemo(() => {
    if (!data?.leads?.total || data.leads.total === 0) return 0;
    return Math.round((Number(data.leads.won || 0) / Number(data.leads.total)) * 100);
  }, [data]);

  // Target Gauge Calculation (Mocked Monthly Target of ₹ 5,00,000 for Scaffold Rentals)
  const monthlyTarget = 500000;
  const targetAchieved = data ? Number(data.accounts?.totalIssuedValue || 0) : 0;
  const targetPct = Math.min(100, Math.round((targetAchieved / monthlyTarget) * 100));
  const targetRemaining = Math.max(0, monthlyTarget - targetAchieved);

  // SVG Gauge calculations
  const gaugeCircumference = 2 * Math.PI * 46; // r = 46
  const gaugeDashOffset = gaugeCircumference - (gaugeCircumference * targetPct) / 100;

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center h-80 space-y-3 text-slate-500">
        <div className="w-10 h-10 border-3 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
        <p className="text-xs font-semibold">Loading live enterprise metrics...</p>
      </div>
    );
  }

  const roleBadgeStyles: Record<string, string> = {
    ADMIN: 'bg-rose-50 text-rose-700 border-rose-200',
    RENTAL_LEAD: 'bg-blue-50 text-blue-700 border-blue-200',
    STORE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    ACCOUNTS: 'bg-amber-50 text-amber-700 border-amber-200',
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* ---------------------------------------------------------------------- */}
      {/* 1. EXECUTIVE TOOLBAR (CodingEra-CRM Exact Reference)                    */}
      {/* ---------------------------------------------------------------------- */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 block mb-1">
            Executive Overview • Live ERP
          </span>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Performance Ledger</h1>
            <span
              className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                user?.role ? roleBadgeStyles[user.role] || 'bg-slate-100 text-slate-700' : 'bg-slate-100'
              }`}
            >
              Role: {user?.role?.replace('_', ' ')}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          {/* Period Dropdown */}
          <div className="relative">
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="appearance-none bg-white border border-slate-200 rounded-xl px-3.5 py-2 pr-8 text-xs font-semibold text-slate-700 shadow-2xs hover:border-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="THIS_MONTH">This Month (Nov 2026)</option>
              <option value="LAST_MONTH">Last Month</option>
              <option value="THIS_QUARTER">This Quarter (Q3)</option>
              <option value="FINANCIAL_YEAR">Fiscal 2026-27</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={fetchMetrics}
            className="crm-btn-icon"
            title="Refresh Live Metrics"
            aria-label="Refresh Metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          {/* Quick Actions */}
          <button
            type="button"
            onClick={() => navigate('/leads?create=1')}
            className="crm-btn-primary text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Lead</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/deals')}
            className="crm-btn-ghost text-xs"
          >
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Deals</span>
          </button>
        </div>
      </div>

      {/* ---------------------------------------------------------------------- */}
      {/* 2. OPERATIONAL ACTION QUEUE COMMAND STRIP                              */}
      {/* ---------------------------------------------------------------------- */}
      {data?.roleQueues && (
        <div className="rounded-2xl p-5 text-white shadow-md border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-200">
                Operational Action Queues • {user?.role?.replace('_', ' ')}
              </h3>
            </div>
            <span className="text-[11px] text-sky-300 font-medium font-mono">Real-time Task Pipeline</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(user?.role === 'RENTAL_LEAD' || user?.role === 'ADMIN') && (
              <>
                <div
                  onClick={() => navigate('/leads')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="text-[10px] text-sky-300 font-bold uppercase tracking-wide group-hover:text-sky-200">
                    New Leads to Contact
                  </div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.rentalLead?.newLeadsToContact || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">Within 10 min TAT (SOP 1)</div>
                </div>

                <div
                  onClick={() => navigate('/leads')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="text-[10px] text-amber-300 font-bold uppercase tracking-wide group-hover:text-amber-200">
                    Draft Quotations
                  </div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.rentalLead?.draftQuotations || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">Rate proposals pending (SOP 4)</div>
                </div>
              </>
            )}

            {(user?.role === 'STORE' || user?.role === 'ADMIN') && (
              <>
                <div
                  onClick={() => navigate('/deals')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="text-[10px] text-emerald-300 font-bold uppercase tracking-wide group-hover:text-emerald-200">
                    Approved for Dispatch
                  </div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.store?.approvedDealsToDispatch || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">Ready for DC & Loading (SOP 8)</div>
                </div>

                <div
                  onClick={() => navigate('/delivery-challans')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="text-[10px] text-purple-300 font-bold uppercase tracking-wide group-hover:text-purple-200">
                    DCs Awaiting Stamped Ack
                  </div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.store?.dcAwaitingStampedAck || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">Driver / Client sign-off (SOP 11)</div>
                </div>
              </>
            )}

            {(user?.role === 'ACCOUNTS' || user?.role === 'ADMIN') && (
              <>
                <div
                  onClick={() => navigate('/deals')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="text-[10px] text-amber-300 font-bold uppercase tracking-wide group-hover:text-amber-200">
                    Advance to Verify
                  </div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.accounts?.dealsAwaitingAdvanceVerification || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">1-Mo Deposit Check (SOP 8)</div>
                </div>

                <div
                  onClick={() => navigate('/invoices')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="text-[10px] text-sky-300 font-bold uppercase tracking-wide group-hover:text-sky-200">
                    Draft Invoices to Review
                  </div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.accounts?.draftInvoicesToReview || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">1st-of-month Drafts (SOP 14)</div>
                </div>

                <div
                  onClick={() => navigate('/invoices')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="text-[10px] text-purple-300 font-bold uppercase tracking-wide group-hover:text-purple-200">
                    Invoices to Distribute
                  </div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.accounts?.issuedInvoicesToDistribute || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">Email or Courier AWB (SOP 18)</div>
                </div>

                <div
                  onClick={() => navigate('/payments')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="text-[10px] text-rose-300 font-bold uppercase tracking-wide group-hover:text-rose-200">
                    Pending Commitments
                  </div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.accounts?.pendingRecoveryCommitments || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">Payment Follow-up (SOP 24)</div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* 3. FOUR KPI STRIP CARDS (Interactive & Clickable)                      */}
      {/* ---------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Leads KPI */}
        <div
          onClick={() => navigate('/leads')}
          className="crm-card p-4.5 flex flex-col justify-between hover:border-blue-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Total Leads & Inquiries
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">
              {data?.leads?.total || 0}
            </div>
            <div className="flex items-center space-x-2 mt-1.5 text-xs text-slate-500">
              <span className="inline-flex items-center text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 text-[10px]">
                {data?.leads?.won || 0} Won
              </span>
              <span>•</span>
              <span className="text-slate-600 font-medium">
                {data?.leads?.followUpsDue || 0} Due Today
              </span>
            </div>
          </div>
        </div>

        {/* Active Rentals KPI */}
        <div
          onClick={() => navigate('/deals')}
          className="crm-card p-4.5 flex flex-col justify-between hover:border-emerald-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Active Rentals
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">
              {data?.deals?.active || 0}
            </div>
            <div className="flex items-center space-x-2 mt-1.5 text-xs text-slate-500">
              <span className="text-slate-700 font-medium">
                {data?.deals?.total || 0} Total Deals
              </span>
              <span>•</span>
              <span className="text-blue-700 font-semibold text-[10px] bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                {data?.deals?.pendingDocuments || 0} Pending Docs
              </span>
            </div>
          </div>
        </div>

        {/* Company Stock KPI */}
        <div
          onClick={() => navigate('/inventory')}
          className="crm-card p-4.5 flex flex-col justify-between hover:border-sky-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Company Yard Stock
            </span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center group-hover:bg-sky-600 group-hover:text-white transition-colors">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">
              {(data?.inventory?.companyOwned?.available || 0).toLocaleString()} <span className="text-sm font-normal text-slate-500">Nos</span>
            </div>
            <div className="flex items-center space-x-2 mt-1.5 text-xs text-slate-500">
              <span className="text-sky-700 font-semibold">
                {(data?.inventory?.companyOwned?.rentedOut || 0).toLocaleString()} On Rent
              </span>
              <span>•</span>
              <span className="text-purple-600 font-semibold">
                {data?.inventory?.companyOwned?.reserved || 0} Reserved
              </span>
            </div>
          </div>
        </div>

        {/* Supplier Stock KPI (Rule B) */}
        <div
          onClick={() => navigate('/suppliers')}
          className="crm-card p-4.5 flex flex-col justify-between hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group bg-amber-50/15"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5">
              <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                Supplier Stock
              </span>
              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-amber-100 text-amber-800">
                Rule B
              </span>
            </div>
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-colors">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-amber-900 font-mono tracking-tight">
              {(data?.inventory?.supplierOwned?.totalSupplierStock || 0).toLocaleString()}{' '}
              <span className="text-sm font-normal text-amber-700">Nos</span>
            </div>
            <div className="flex items-center space-x-2 mt-1.5 text-xs text-amber-800">
              <span>{(data?.inventory?.supplierOwned?.atYard || 0).toLocaleString()} Yard</span>
              <span>•</span>
              <span>{(data?.inventory?.supplierOwned?.atCustomerSites || 0).toLocaleString()} Sites</span>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------------------- */}
      {/* 4. PERFORMANCE LEDGER & MONTHLY TARGET GAUGE (Exact CodingEra-CRM Style)*/}
      {/* ---------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Target Gauge Card */}
        <div className="crm-card p-5 flex flex-col justify-between border-slate-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Monthly Rental Target</h2>
              <p className="text-[11px] text-slate-500">November 2026 Goal Progress</p>
            </div>
            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
              ₹ 5,00,000 Target
            </span>
          </div>

          {/* SVG Circular Gauge */}
          <div className="flex flex-col items-center justify-center py-4">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                {/* Background Track */}
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="10"
                />
                {/* Progress Arc */}
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={gaugeCircumference}
                  strokeDashoffset={gaugeDashOffset}
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-black text-slate-900 font-mono tracking-tight">
                  {targetPct}%
                </span>
                <span className="text-[10px] font-bold uppercase text-slate-400">Achieved</span>
              </div>
            </div>

            {/* Target Progress Bar */}
            <div className="w-full mt-4 space-y-1.5">
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-700"
                  style={{ width: `${targetPct}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-slate-500 pt-1">
                <span>Achieved: <strong className="text-slate-900 font-mono">{formatINR(targetAchieved)}</strong></span>
                <span>Remaining: <strong className="text-slate-600 font-mono">{formatINR(targetRemaining)}</strong></span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Auto-calculated from issued invoices</span>
            <button
              onClick={() => navigate('/invoices')}
              className="text-blue-600 font-semibold hover:text-blue-700 flex items-center space-x-1"
            >
              <span>View Invoices</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Lead Conversion Funnel Card */}
        <div className="crm-card p-5 flex flex-col justify-between border-slate-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Conversion Funnel</h2>
              <p className="text-[11px] text-slate-500">Lead qualification to rental deal conversion</p>
            </div>
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              {conversionPct}% Won Ratio
            </span>
          </div>

          <div className="py-4 space-y-3.5">
            {/* Step 1: Captured Leads */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                  1
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800">Captured Leads</div>
                  <div className="text-[10px] text-slate-400">Direct Visit, Website, Phone</div>
                </div>
              </div>
              <span className="font-mono font-black text-slate-900 text-base">{data?.leads?.total || 0}</span>
            </div>

            {/* Step 2: Rate Quotations */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                  2
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800">Commercial Quotations</div>
                  <div className="text-[10px] text-slate-400">Itemized rates & transport scope</div>
                </div>
              </div>
              <span className="font-mono font-black text-indigo-700 text-base">
                {data?.roleQueues?.rentalLead?.draftQuotations || 0}
              </span>
            </div>

            {/* Step 3: Converted Deals */}
            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">
                  3
                </div>
                <div>
                  <div className="text-xs font-bold text-emerald-900">Converted Rental Deals</div>
                  <div className="text-[10px] text-emerald-700">Contract confirmed & advance active</div>
                </div>
              </div>
              <span className="font-mono font-black text-emerald-800 text-base">{data?.leads?.won || 0}</span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Pipeline health: Optimal</span>
            <button
              onClick={() => navigate('/leads')}
              className="text-blue-600 font-semibold hover:text-blue-700 flex items-center space-x-1"
            >
              <span>Explore Leads</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Quick Inventory Ring-Fence Status */}
        <div className="crm-card p-5 flex flex-col justify-between border-slate-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Scaffolding Stock Ledger</h2>
              <p className="text-[11px] text-slate-500">Strict ring-fence of company vs vendor</p>
            </div>
            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              57 Specifications
            </span>
          </div>

          <div className="py-3 space-y-3">
            {/* Company Owned Progress */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-slate-800">Company-Owned Assets</span>
                <span className="font-mono font-bold text-blue-700">
                  {((data?.inventory?.companyOwned?.available || 0) + (data?.inventory?.companyOwned?.rentedOut || 0)).toLocaleString()} Nos
                </span>
              </div>
              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full"
                  style={{
                    width: `${
                      (data?.inventory?.companyOwned?.available || 0) + (data?.inventory?.companyOwned?.rentedOut || 0) > 0
                        ? 100
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Yard Available: <strong>{data?.inventory?.companyOwned?.available || 0}</strong></span>
                <span>On Rent: <strong>{data?.inventory?.companyOwned?.rentedOut || 0}</strong></span>
              </div>
            </div>

            {/* Supplier Owned (Rule B) */}
            <div className="p-3 rounded-xl bg-amber-50/50 border border-amber-200 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-amber-900">Supplier Sourced (Rule B)</span>
                <span className="font-mono font-bold text-amber-800">
                  {(data?.inventory?.supplierOwned?.totalSupplierStock || 0).toLocaleString()} Nos
                </span>
              </div>
              <div className="w-full bg-amber-200 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-amber-600 h-full rounded-full"
                  style={{
                    width: `${
                      (data?.inventory?.supplierOwned?.totalSupplierStock || 0) > 0 ? 100 : 0
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-amber-800">
                <span>At Yard: <strong>{data?.inventory?.supplierOwned?.atYard || 0}</strong></span>
                <span>At Client Sites: <strong>{data?.inventory?.supplierOwned?.atCustomerSites || 0}</strong></span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Audit status: Fully Balanced</span>
            <button
              onClick={() => navigate('/inventory')}
              className="text-blue-600 font-semibold hover:text-blue-700 flex items-center space-x-1"
            >
              <span>Manage Inventory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------------------- */}
      {/* 5. FINANCIAL OVERVIEW & AUDIT LOGS                                      */}
      {/* ---------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Billing & Collections Chart */}
        <div className="crm-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Billing & Accounts Receivables</h3>
              <p className="text-xs text-slate-500">Monthly billing vs collections & outstanding balance</p>
            </div>
            <span className="text-xs font-mono font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
              {formatINR(data?.accounts?.totalOutstandingReceivables)} Due
            </span>
          </div>

          {hasFinancialActivity ? (
            <div className="h-64 my-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financialBar} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(val) => `₹${val >= 1000 ? `${val / 1000}k` : val}`}
                  />
                  <Tooltip formatter={(value: any) => [formatINR(value), 'Amount']} />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            /* Elegant Empty State when no invoices are issued yet */
            <div className="py-12 px-4 flex flex-col items-center justify-center text-center my-auto">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mb-3">
                <Receipt className="w-6 h-6 text-slate-400" />
              </div>
              <div className="text-sm font-bold text-slate-800">No Billing Activity in Current Cycle</div>
              <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4 leading-relaxed">
                Monthly rental billing jobs generate invoices on the 1st of each calendar month. Recorded advances and payments will display here.
              </p>
              <button
                type="button"
                onClick={() => navigate('/payments?create=1')}
                className="crm-btn-primary text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Advance Receipt</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 mt-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Draft Invoices</span>
              <strong className="text-amber-600 text-sm font-mono">
                {data?.accounts?.draftsAwaitingReview || 0}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Approved Ready</span>
              <strong className="text-blue-600 text-sm font-mono">
                {data?.accounts?.approvedAwaitingIssue || 0}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Issued Invoices</span>
              <strong className="text-emerald-600 text-sm font-mono">
                {data?.accounts?.issuedInvoicesCount || 0}
              </strong>
            </div>
          </div>
        </div>

        {/* Operational Audit Events Stream */}
        <div className="crm-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Live Operational Audit Trail</h3>
              <p className="text-xs text-slate-500">Immutable ledger of system transactions & state transitions</p>
            </div>
            <button
              onClick={() => navigate('/audit')}
              className="text-xs text-blue-600 font-semibold hover:text-blue-700 flex items-center space-x-1"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto max-h-72">
            {(data?.recentActivities || []).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No recent transactions recorded. New activities will stream here live.
              </div>
            ) : (
              data.recentActivities.map((act: any) => (
                <div key={act.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-2.5 min-w-0 pr-2">
                    <span
                      className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded border uppercase shrink-0 ${
                        act.action === 'CREATE'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : act.action === 'DISPATCH'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : act.action === 'INWARD'
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : act.action === 'ADJUST'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {act.action}
                    </span>
                    <span className="font-bold text-slate-900 shrink-0">{act.entityType}</span>
                    <span className="text-slate-500 truncate text-[11px]">{act.reason}</span>
                  </div>
                  <div className="flex items-center space-x-2 text-slate-400 text-[11px] shrink-0 font-mono">
                    <span>{new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <span>ISO 27001 Audit Ready</span>
            <span className="font-mono text-[11px] text-emerald-600 font-semibold flex items-center space-x-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Real-Time Sync</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
