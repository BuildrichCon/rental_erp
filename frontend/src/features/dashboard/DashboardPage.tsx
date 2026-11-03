import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import {
  Users,
  Building2,
  Package,
  Layers,
  Clock,
  TrendingUp,
  FileCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Truck,
  FileText,
  CreditCard,
  PhoneCall,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/dashboard/metrics')
      .then((res) => setData(res.metrics))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-400 text-sm">
        Loading real-time enterprise metrics...
      </div>
    );
  }

  const inventoryPie = [
    { name: 'Company Available', value: data.inventory.companyOwned.available, color: '#0284c7' },
    { name: 'Company Rented Out', value: data.inventory.companyOwned.rentedOut, color: '#0369a1' },
    { name: 'Company Reserved', value: data.inventory.companyOwned.reserved, color: '#38bdf8' },
    { name: 'Supplier Stock (Yard)', value: data.inventory.supplierOwned.atYard, color: '#f59e0b' },
    { name: 'Supplier Stock (Sites)', value: data.inventory.supplierOwned.atCustomerSites, color: '#d97706' },
  ];

  const financialBar = [
    { name: 'Total Invoiced', amount: data.accounts.totalIssuedValue },
    { name: 'Collected', amount: data.accounts.totalCollected },
    { name: 'Outstanding', amount: data.accounts.totalOutstandingReceivables },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Executive Dashboard</h2>
          <p className="text-xs text-slate-500">Live operational, inventory ledger & financial status</p>
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-slate-900 text-white">
            Role: {user?.role || 'ADMIN'}
          </span>
        </div>
      </div>

      {/* Role-Specific Priority Action Queues (SOP Task Flow) */}
      {data.roleQueues && (
        <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 rounded-2xl p-5 text-white shadow-md border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h3 className="font-bold text-sm tracking-wide">
                Role Priority Action Queues • {user?.role?.replace('_', ' ')}
              </h3>
            </div>
            <span className="text-[11px] text-sky-300 font-medium">Real-time Task Pipeline</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(user?.role === 'RENTAL_LEAD' || user?.role === 'ADMIN') && (
              <>
                <div
                  onClick={() => navigate('/leads')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1"
                >
                  <div className="text-[10px] text-sky-300 font-bold uppercase">New Leads to Contact</div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.rentalLead.newLeadsToContact}
                  </div>
                  <div className="text-[10px] text-slate-400">Within 10 min TAT (SOP 1)</div>
                </div>

                <div
                  onClick={() => navigate('/leads')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1"
                >
                  <div className="text-[10px] text-amber-300 font-bold uppercase">Draft Quotations</div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.rentalLead.draftQuotations}
                  </div>
                  <div className="text-[10px] text-slate-400">Rate proposals pending (SOP 4)</div>
                </div>
              </>
            )}

            {(user?.role === 'STORE' || user?.role === 'ADMIN') && (
              <>
                <div
                  onClick={() => navigate('/deals')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1"
                >
                  <div className="text-[10px] text-emerald-300 font-bold uppercase">Approved for Dispatch</div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.store.approvedDealsToDispatch}
                  </div>
                  <div className="text-[10px] text-slate-400">Ready for DC & Loading (SOP 8)</div>
                </div>

                <div
                  onClick={() => navigate('/delivery-challans')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1"
                >
                  <div className="text-[10px] text-purple-300 font-bold uppercase">DCs Awaiting Stamped Ack</div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.store.dcAwaitingStampedAck}
                  </div>
                  <div className="text-[10px] text-slate-400">Driver / Client sign-off (SOP 11)</div>
                </div>
              </>
            )}

            {(user?.role === 'ACCOUNTS' || user?.role === 'ADMIN') && (
              <>
                <div
                  onClick={() => navigate('/deals')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1"
                >
                  <div className="text-[10px] text-amber-300 font-bold uppercase">Advance to Verify</div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.accounts.dealsAwaitingAdvanceVerification}
                  </div>
                  <div className="text-[10px] text-slate-400">1-Mo Deposit Confirmation (SOP 8)</div>
                </div>

                <div
                  onClick={() => navigate('/invoices')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1"
                >
                  <div className="text-[10px] text-sky-300 font-bold uppercase">Draft Invoices to Review</div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.accounts.draftInvoicesToReview}
                  </div>
                  <div className="text-[10px] text-slate-400">1st-of-month Draft Run (SOP 14)</div>
                </div>

                <div
                  onClick={() => navigate('/invoices')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1"
                >
                  <div className="text-[10px] text-purple-300 font-bold uppercase">Invoices to Distribute</div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.accounts.issuedInvoicesToDistribute}
                  </div>
                  <div className="text-[10px] text-slate-400">Email or Courier AWB (SOP 18-23)</div>
                </div>

                <div
                  onClick={() => navigate('/payments')}
                  className="bg-white/10 hover:bg-white/15 p-3 rounded-xl border border-white/10 cursor-pointer transition-all space-y-1"
                >
                  <div className="text-[10px] text-red-300 font-bold uppercase">Pending Commitments</div>
                  <div className="text-xl font-black font-mono">
                    {data.roleQueues.accounts.pendingRecoveryCommitments}
                  </div>
                  <div className="text-[10px] text-slate-400">Payment Follow-up (SOP 24)</div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Leads Card */}
        <div className="crm-card p-4 flex flex-col justify-between hover:border-blue-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Leads & Enquiries</span>
            <span className="p-2 bg-blue-50 text-blue-600 rounded-xl"><Users className="w-4 h-4" /></span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 font-mono">{data.leads.total}</div>
            <div className="flex items-center space-x-2 mt-1 text-xs text-slate-500">
              <span className="text-emerald-600 font-semibold">{data.leads.won} Won</span>
              <span>•</span>
              <span className="text-amber-600 font-semibold">{data.leads.followUpsDue} Due Today</span>
            </div>
          </div>
        </div>

        {/* Active Rentals Card */}
        <div className="crm-card p-4 flex flex-col justify-between hover:border-emerald-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Rentals</span>
            <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl"><Building2 className="w-4 h-4" /></span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 font-mono">{data.deals.active}</div>
            <div className="flex items-center space-x-2 mt-1 text-xs text-slate-500">
              <span>{data.deals.total} Total Deals</span>
              <span>•</span>
              <span className="text-blue-600 font-semibold">{data.deals.pendingDocuments} Pending Docs</span>
            </div>
          </div>
        </div>

        {/* Company Owned Stock Card */}
        <div className="crm-card p-4 flex flex-col justify-between hover:border-sky-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Company Stock (Nos)</span>
            <span className="p-2 bg-sky-50 text-sky-600 rounded-xl"><Package className="w-4 h-4" /></span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 font-mono">{data.inventory.companyOwned.available.toLocaleString()}</div>
            <div className="flex items-center space-x-2 mt-1 text-xs text-slate-500">
              <span className="text-sky-700 font-semibold">{data.inventory.companyOwned.rentedOut.toLocaleString()} On Rent</span>
              <span>•</span>
              <span className="text-purple-600 font-semibold">{data.inventory.companyOwned.reserved} Reserved</span>
            </div>
          </div>
        </div>

        {/* Supplier Stock Card (Rule B Isolation) */}
        <div className="crm-card p-4 flex flex-col justify-between bg-amber-50/20 border-amber-200 hover:border-amber-400 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider">Supplier Stock (Rule B)</span>
            <span className="p-2 bg-amber-100 text-amber-700 rounded-xl"><Layers className="w-4 h-4" /></span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-amber-900 font-mono">
              {data.inventory.supplierOwned.totalSupplierStock.toLocaleString()}
            </div>
            <div className="flex items-center space-x-2 mt-1 text-xs text-amber-700">
              <span>{data.inventory.supplierOwned.atYard} at Yard</span>
              <span>•</span>
              <span>{data.inventory.supplierOwned.atCustomerSites} at Sites</span>
            </div>
          </div>
        </div>
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Inventory Distribution Chart */}
        <div className="crm-card p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-1">Inventory Ownership & State Breakdown</h3>
          <p className="text-xs text-slate-500 mb-4">Strict isolation of Company-Owned vs Supplier-Owned stock</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={inventoryPie}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={85}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {inventoryPie.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: any) => [`${value} Nos`, 'Quantity']} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100 text-xs">
            {inventoryPie.map((item) => (
              <div key={item.name} className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="text-slate-600 truncate">{item.name}:</span>
                <span className="font-bold text-slate-800">{item.value.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Financial Overview Chart */}
        <div className="crm-card p-5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-sm font-bold text-slate-800">Billing & Accounts Receivables</h3>
            <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono font-bold">
              ₹ {data.accounts.totalOutstandingReceivables.toLocaleString()} Due
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-4">Issued invoices vs collections and outstanding balance</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={financialBar} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(val) => `₹${val / 1000}k`} />
                <Tooltip formatter={(value: any) => [`₹ ${Number(value).toLocaleString()}`, 'Amount']} />
                <Bar dataKey="amount" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-between mt-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
            <div>Drafts Awaiting Review: <strong className="text-amber-600">{data.accounts.draftsAwaitingReview}</strong></div>
            <div>Approved Awaiting Issue: <strong className="text-blue-600">{data.accounts.approvedAwaitingIssue}</strong></div>
            <div>Issued Invoices: <strong className="text-emerald-600">{data.accounts.issuedInvoicesCount}</strong></div>
          </div>
        </div>
      </div>

      {/* Recent Activity Audit Table */}
      <div className="crm-card p-5">
        <h3 className="text-sm font-bold text-slate-800 mb-3">Recent Operational Audit Events</h3>
        <div className="divide-y divide-slate-100">
          {data.recentActivities.map((act: any) => (
            <div key={act.id} className="py-2.5 flex items-center justify-between text-xs">
              <div className="flex items-center space-x-3">
                <span className="font-mono text-[10px] bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-bold border border-slate-200">
                  {act.action}
                </span>
                <span className="font-semibold text-slate-800">{act.entityType}</span>
                <span className="text-slate-500">{act.reason}</span>
              </div>
              <div className="flex items-center space-x-4 text-slate-400 text-[11px]">
                <span>By: {act.userName}</span>
                <span>{new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

