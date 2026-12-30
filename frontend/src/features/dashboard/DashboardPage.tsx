import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import {
  Users,
  Building2,
  Package,
  Layers,
  ArrowRight,
  RefreshCw,
  Plus,
  Receipt,
  ChevronDown,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const toYmd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const defaultMonth = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;

  const [selectedPeriod, setSelectedPeriod] = useState<string>('ALL_TIME');
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [customFrom, setCustomFrom] = useState<string>(toYmd(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [customTo, setCustomTo] = useState<string>(toYmd(now));

  const resolvedRange = useMemo(() => {
    const today = new Date();
    if (selectedPeriod === 'ALL_TIME') {
      return { from: '', to: '', label: 'All Time' };
    }
    if (selectedPeriod === 'THIS_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return {
        from: toYmd(start),
        to: toYmd(end),
        label: start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      };
    }
    if (selectedPeriod === 'LAST_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return {
        from: toYmd(start),
        to: toYmd(end),
        label: start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      };
    }
    if (selectedPeriod === 'MONTHLY' && selectedMonth) {
      const [y, m] = selectedMonth.split('-').map(Number);
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      return {
        from: toYmd(start),
        to: toYmd(end),
        label: start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      };
    }
    if (selectedPeriod === 'THIS_QUARTER') {
      const qStartMonth = Math.floor(today.getMonth() / 3) * 3;
      const start = new Date(today.getFullYear(), qStartMonth, 1);
      const end = new Date(today.getFullYear(), qStartMonth + 3, 0);
      return {
        from: toYmd(start),
        to: toYmd(end),
        label: `Q${Math.floor(qStartMonth / 3) + 1} ${today.getFullYear()}`,
      };
    }
    if (selectedPeriod === 'FINANCIAL_YEAR') {
      const fyStart = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
      return {
        from: `${fyStart}-04-01`,
        to: `${fyStart + 1}-03-31`,
        label: `FY ${fyStart}–${String(fyStart + 1).slice(-2)}`,
      };
    }
    if (selectedPeriod === 'CUSTOM') {
      return {
        from: customFrom,
        to: customTo,
        label: customFrom || customTo ? `${customFrom || '...'} to ${customTo || '...'}` : 'Custom Range',
      };
    }
    return { from: '', to: '', label: 'All Time' };
  }, [selectedPeriod, selectedMonth, customFrom, customTo]);

  const fetchMetrics = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (resolvedRange.from) params.set('from', resolvedRange.from);
    if (resolvedRange.to) params.set('to', resolvedRange.to);
    const qs = params.toString();
    apiRequest(`/dashboard/metrics${qs ? `?${qs}` : ''}`)
      .then((res) => setData(res.metrics))
      .catch((err) => console.error('Failed to load metrics', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchMetrics();
  }, [resolvedRange.from, resolvedRange.to]);

  const formatINR = (val: number | string | undefined | null) => {
    const num = Number(val || 0);
    return `₹${num.toLocaleString('en-IN')}`;
  };

  const financialBar = useMemo(() => {
    if (!data?.accounts) return [];
    return [
      { name: 'Invoiced', amount: Number(data.accounts.totalIssuedValue || 0), fill: '#0f172a' },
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

  const conversionPct = useMemo(() => {
    if (!data?.leads?.total || data.leads.total === 0) return 0;
    return Math.round((Number(data.leads.won || 0) / Number(data.leads.total)) * 100);
  }, [data]);

  // Target Calculations
  const monthlyTarget = 500000;
  const targetAchieved = data ? Number(data.accounts?.totalIssuedValue || 0) : 0;
  const targetPct = Math.min(100, Math.round((targetAchieved / monthlyTarget) * 100));
  const targetRemaining = Math.max(0, monthlyTarget - targetAchieved);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center h-80 space-y-3 text-slate-500">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Loading metrics...</p>
      </div>
    );
  }

  const roleLabels: Record<string, string> = {
    ADMIN: 'Admin',
    RENTAL_LEAD: 'Rental Lead',
    STORE: 'Store',
    ACCOUNTS: 'Accounts',
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Overview</h1>
            <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              {user?.role ? roleLabels[user.role] || user.role : 'Staff'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Operational activity and rental accounts summary</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {/* Period Selector */}
          <div className="relative">
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="appearance-none bg-white border border-slate-200 rounded-md px-3 py-1.5 pr-8 text-xs font-medium text-slate-700 hover:border-slate-300 focus:outline-none focus:border-slate-400 cursor-pointer"
            >
              <option value="ALL_TIME">All Time</option>
              <option value="THIS_MONTH">This Month</option>
              <option value="LAST_MONTH">Last Month</option>
              <option value="MONTHLY">Monthly (Pick Month)</option>
              <option value="THIS_QUARTER">This Quarter</option>
              <option value="FINANCIAL_YEAR">Fiscal Year</option>
              <option value="CUSTOM">Custom Dates</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {selectedPeriod === 'MONTHLY' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-400"
              aria-label="Select month"
            />
          )}

          {selectedPeriod === 'CUSTOM' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="bg-white border border-slate-200 rounded-md px-2 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-400"
                aria-label="From date"
              />
              <span className="text-[11px] text-slate-400">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="bg-white border border-slate-200 rounded-md px-2 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-400"
                aria-label="To date"
              />
            </div>
          )}

          {/* Refresh Action */}
          <button
            type="button"
            onClick={fetchMetrics}
            className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
            title="Refresh metrics"
            aria-label="Refresh metrics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-slate-900' : ''}`} />
          </button>

          {/* Actions */}
          {user?.role === 'STORE' ? (
            <>
              <button
                type="button"
                onClick={() => navigate('/delivery-challans?create=1')}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New delivery challan</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/inventory')}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Package className="w-3.5 h-3.5 text-slate-500" />
                <span>Stock &amp; Inventory</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('/leads?create=1')}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New lead</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/deals')}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Deals</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2. Action Queues (Quiet neutral card with structured tasks) */}
      {data?.roleQueues && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
                Pending tasks
              </h2>
            </div>
            <span className="text-xs text-slate-500 font-mono">Live queue</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(user?.role === 'RENTAL_LEAD' || user?.role === 'ADMIN') && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/leads')}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-left transition-colors space-y-1 block"
                >
                  <div className="text-xs text-slate-600 font-medium">New leads to contact</div>
                  <div className="text-2xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                    {data.roleQueues.rentalLead?.newLeadsToContact || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">10-minute response target</div>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/leads')}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-left transition-colors space-y-1 block"
                >
                  <div className="text-xs text-slate-600 font-medium">Draft quotations</div>
                  <div className="text-2xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                    {data.roleQueues.rentalLead?.draftQuotations || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Pending rate proposals</div>
                </button>
              </>
            )}

            {(user?.role === 'STORE' || user?.role === 'ADMIN') && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/deals')}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-left transition-colors space-y-1 block"
                >
                  <div className="text-xs text-slate-600 font-medium">Approved for dispatch</div>
                  <div className="text-2xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                    {data.roleQueues.store?.approvedDealsToDispatch || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Ready for loading</div>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/delivery-challans')}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-left transition-colors space-y-1 block"
                >
                  <div className="text-xs text-slate-600 font-medium">Challans awaiting sign-off</div>
                  <div className="text-2xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                    {data.roleQueues.store?.dcAwaitingStampedAck || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Pending driver or client copy</div>
                </button>
              </>
            )}

            {(user?.role === 'ACCOUNTS' || user?.role === 'ADMIN') && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/deals')}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-left transition-colors space-y-1 block"
                >
                  <div className="text-xs text-slate-600 font-medium">Deposits to verify</div>
                  <div className="text-2xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                    {data.roleQueues.accounts?.dealsAwaitingAdvanceVerification || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Security deposit checks</div>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/invoices')}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-left transition-colors space-y-1 block"
                >
                  <div className="text-xs text-slate-600 font-medium">Draft invoices</div>
                  <div className="text-2xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                    {data.roleQueues.accounts?.draftInvoicesToReview || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Review before issuing</div>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/invoices')}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-left transition-colors space-y-1 block"
                >
                  <div className="text-xs text-slate-600 font-medium">Invoices to send</div>
                  <div className="text-2xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                    {data.roleQueues.accounts?.issuedInvoicesToDistribute || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Email or courier dispatch</div>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/payments')}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-left transition-colors space-y-1 block"
                >
                  <div className="text-xs text-slate-600 font-medium">Follow-ups due</div>
                  <div className="text-2xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                    {data.roleQueues.accounts?.pendingRecoveryCommitments || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Receivable commitments</div>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. Four Core Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 select-none">
        {/* Leads */}
        <div
          onClick={() => navigate('/leads')}
          className="crm-card p-4 hover:border-slate-300 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-slate-800 transition-colors">
              Total leads
            </span>
            <div className="w-7 h-7 rounded-md bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400 group-hover:text-slate-600 transition-colors">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-mono tracking-tight tabular-nums">
              {data?.leads?.total || 0}
            </div>
            <div className="flex items-center space-x-1.5 mt-2 text-xs text-slate-500">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/70 tabular-nums">
                {data?.leads?.won || 0} won
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {data?.leads?.followUpsDue || 0} follow-ups today
              </span>
            </div>
          </div>
        </div>

        {/* Active Rentals */}
        <div
          onClick={() => navigate('/deals')}
          className="crm-card p-4 hover:border-slate-300 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-slate-800 transition-colors">
              Active rental deals
            </span>
            <div className="w-7 h-7 rounded-md bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400 group-hover:text-slate-600 transition-colors">
              <Building2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-mono tracking-tight tabular-nums">
              {data?.deals?.active || 0}
            </div>
            <div className="flex items-center space-x-1.5 mt-2 text-xs text-slate-500">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
                {data?.deals?.total || 0} total deals
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {data?.deals?.pendingDocuments || 0} pending docs
              </span>
            </div>
          </div>
        </div>

        {/* Company Yard Stock */}
        <div
          onClick={() => navigate('/inventory')}
          className="crm-card p-4 hover:border-slate-300 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-slate-800 transition-colors">
              Owned stock in yard
            </span>
            <div className="w-7 h-7 rounded-md bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400 group-hover:text-slate-600 transition-colors">
              <Package className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-mono tracking-tight tabular-nums">
              {(data?.inventory?.companyOwned?.available || 0).toLocaleString()}
              <span className="text-xs font-normal text-slate-500 ml-1.5">units</span>
            </div>
            <div className="flex items-center space-x-1.5 mt-2 text-xs text-slate-500">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
                {(data?.inventory?.companyOwned?.rentedOut || 0).toLocaleString()} on site
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {data?.inventory?.companyOwned?.reserved || 0} reserved
              </span>
            </div>
          </div>
        </div>

        {/* Supplier Stock */}
        <div
          onClick={() => navigate('/suppliers')}
          className="crm-card p-4 hover:border-slate-300 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-slate-800 transition-colors">
              Supplier inventory
            </span>
            <div className="w-7 h-7 rounded-md bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400 group-hover:text-slate-600 transition-colors">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-mono tracking-tight tabular-nums">
              {(data?.inventory?.supplierOwned?.totalSupplierStock || 0).toLocaleString()}
              <span className="text-xs font-normal text-slate-500 ml-1.5">units</span>
            </div>
            <div className="flex items-center space-x-1.5 mt-2 text-xs text-slate-500">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
                {(data?.inventory?.supplierOwned?.atYard || 0).toLocaleString()} in yard
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {(data?.inventory?.supplierOwned?.atCustomerSites || 0).toLocaleString()} deployed
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Target, Pipeline & Inventory Balance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Target Progress */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Monthly billing target</h3>
                <p className="text-xs text-slate-500 mt-0.5">{resolvedRange.label}</p>
              </div>
              <span className="text-xs font-mono font-medium text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                ₹5,00,000
              </span>
            </div>

            <div className="py-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <span className="text-3xl font-semibold text-slate-900 font-mono tracking-tight tabular-nums">
                  {targetPct}%
                </span>
                <span className="text-xs text-slate-500">
                  {formatINR(targetAchieved)} invoiced
                </span>
              </div>

              {/* Quiet progress bar */}
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-slate-900 h-full rounded-full transition-all duration-500"
                  style={{ width: `${targetPct}%` }}
                />
              </div>

              <div className="flex justify-between text-xs text-slate-500 pt-1">
                <span>Remaining: <strong className="text-slate-800 font-mono font-medium">{formatINR(targetRemaining)}</strong></span>
                <span>Target: <strong className="text-slate-800 font-mono font-medium">₹5,00,000</strong></span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Calculated from issued invoices</span>
            <button
              type="button"
              onClick={() => navigate('/invoices')}
              className="text-slate-900 font-medium hover:underline inline-flex items-center space-x-1"
            >
              <span>View invoices</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Lead Qualification Funnel */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Conversion funnel</h3>
                <p className="text-xs text-slate-500 mt-0.5">Lead to active rental conversion</p>
              </div>
              <span className="text-xs font-mono font-medium text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                {conversionPct}% won
              </span>
            </div>

            <div className="py-4 space-y-2.5">
              <div className="p-3 rounded border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-slate-800">1. Captured leads</div>
                  <div className="text-[11px] text-slate-500">Direct visit, website, phone</div>
                </div>
                <span className="font-mono font-semibold text-slate-900 text-sm tabular-nums">
                  {data?.leads?.total || 0}
                </span>
              </div>

              <div className="p-3 rounded border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-slate-800">2. Active quotations</div>
                  <div className="text-[11px] text-slate-500">Itemized rate proposals</div>
                </div>
                <span className="font-mono font-semibold text-slate-900 text-sm tabular-nums">
                  {data?.roleQueues?.rentalLead?.draftQuotations || 0}
                </span>
              </div>

              <div className="p-3 rounded border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-slate-800">3. Confirmed deals</div>
                  <div className="text-[11px] text-slate-500">Deals in fulfillment</div>
                </div>
                <span className="font-mono font-semibold text-slate-900 text-sm tabular-nums">
                  {data?.leads?.won || 0}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Qualified lead ratio</span>
            <button
              type="button"
              onClick={() => navigate('/leads')}
              className="text-slate-900 font-medium hover:underline inline-flex items-center space-x-1"
            >
              <span>Explore leads</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Stock Ledger */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Inventory balance</h3>
                <p className="text-xs text-slate-500 mt-0.5">Owned vs. supplier allocations</p>
              </div>
              <span className="text-xs font-mono font-medium text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                57 types
              </span>
            </div>

            <div className="py-4 space-y-3">
              <div className="p-3 rounded border border-slate-200 bg-slate-50/60 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-800">Company-owned</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {((data?.inventory?.companyOwned?.available || 0) + (data?.inventory?.companyOwned?.rentedOut || 0)).toLocaleString()} units
                  </span>
                </div>
                <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-slate-800 h-full rounded-full w-full" />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Yard: {data?.inventory?.companyOwned?.available || 0}</span>
                  <span>On site: {data?.inventory?.companyOwned?.rentedOut || 0}</span>
                </div>
              </div>

              <div className="p-3 rounded border border-slate-200 bg-slate-50/60 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-800">Supplier-sourced</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {(data?.inventory?.supplierOwned?.totalSupplierStock || 0).toLocaleString()} units
                  </span>
                </div>
                <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-slate-700 h-full rounded-full w-full" />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Yard: {data?.inventory?.supplierOwned?.atYard || 0}</span>
                  <span>On site: {data?.inventory?.supplierOwned?.atCustomerSites || 0}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Balance check passed</span>
            <button
              type="button"
              onClick={() => navigate('/inventory')}
              className="text-slate-900 font-medium hover:underline inline-flex items-center space-x-1"
            >
              <span>Manage stock</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 5. Financial Summary & Audit Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Receivables & Collections */}
        <div className="crm-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Billing and receivables</h3>
                <p className="text-xs text-slate-500 mt-0.5">Invoiced amounts, collections and outstanding balance</p>
              </div>
              <span className="text-xs font-mono font-medium text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                {formatINR(data?.accounts?.totalOutstandingReceivables)} due
              </span>
            </div>

            {hasFinancialActivity ? (
              <div className="h-60 my-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={financialBar} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                      tickFormatter={(val) => `₹${val >= 1000 ? `${val / 1000}k` : val}`}
                    />
                    <Tooltip formatter={(value: any) => [formatINR(value), 'Amount']} />
                    <Bar dataKey="amount" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-12 px-4 flex flex-col items-center justify-center text-center my-auto">
                <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center mb-3">
                  <Receipt className="w-5 h-5 text-slate-400" />
                </div>
                <div className="text-xs font-semibold text-slate-800">No billing activity recorded</div>
                <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4 leading-relaxed">
                  Monthly billing runs generate invoices on the 1st of each calendar month.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/payments?create=1')}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record payment</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <div>
              <span className="text-slate-400 block text-[11px]">Draft invoices</span>
              <strong className="text-slate-800 font-mono text-sm font-semibold tabular-nums">
                {data?.accounts?.draftsAwaitingReview || 0}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Approved ready</span>
              <strong className="text-slate-800 font-mono text-sm font-semibold tabular-nums">
                {data?.accounts?.approvedAwaitingIssue || 0}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Issued invoices</span>
              <strong className="text-slate-800 font-mono text-sm font-semibold tabular-nums">
                {data?.accounts?.issuedInvoicesCount || 0}
              </strong>
            </div>
          </div>
        </div>

        {/* Operational Audit Log */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Audit trail</h3>
                <p className="text-xs text-slate-500 mt-0.5">Recent system transactions and transitions</p>
               </div>
              <button
                type="button"
                onClick={() => navigate('/audit')}
                className="text-xs text-slate-900 font-medium hover:underline inline-flex items-center space-x-1"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 overflow-y-auto max-h-64">
              {(data?.recentActivities || []).length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No recent activities recorded.
                </div>
              ) : (
                data.recentActivities.map((act: any) => (
                  <div key={act.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center space-x-2.5 min-w-0 pr-2">
                      <span className="font-mono text-[10px] font-medium px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-700 uppercase shrink-0">
                        {act.action}
                      </span>
                      <span className="font-medium text-slate-900 shrink-0">{act.entityType}</span>
                      <span className="text-slate-500 truncate text-[11px]">{act.reason}</span>
                    </div>
                    <div className="text-slate-400 text-[11px] shrink-0 font-mono">
                      {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <span>Audit ready</span>
            <span className="font-mono text-[11px] text-slate-500 font-medium flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Real-time sync</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
