import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { resolveTemplateSettings } from '../../lib/templateSettings';
import { useToast } from '../../context/ToastContext';
import { ShareQuotationModal } from './ShareQuotationModal';
import { PaginationBar } from '../../components/PaginationBar';
import { useClientPagination } from '../../hooks/useClientPagination';
import {
  FileText,
  Plus,
  CheckCircle2,
  Trash2,
  Printer,
  Search,
  RefreshCw,
  Building2,
  Calendar,
  Share2,
  Send,
  Eye,
  ArrowRight,
  ShieldCheck,
  Check,
  X,
  Phone,
  Mail,
  MapPin,
  Clock,
  Sparkles,
  MessageCircle,
} from 'lucide-react';

interface QuotationItem {
  id?: string;
  materialId: string;
  quantity: number;
  proposedMonthlyRate: number;
  proposedDailyRate: number;
  remarks?: string;
  material?: {
    code: string;
    name: string;
    category: string;
    uom: string;
    size?: string;
    hsnCode?: string;
  };
}

interface Quotation {
  id: string;
  quotationNumber: string;
  revisionNumber: number;
  quotationDate: string;
  validUntilDate: string;
  status: string;
  subtotal: number;
  estimatedTransport: number;
  advanceDepositRequired: number;
  gstPercentage: number;
  totalEstimatedAmount: number;
  siteAddress?: string;
  tenureDurationDays?: number;
  notes?: string;
  termsAndConditions?: string;
  dealId?: string;
  company?: any;
  lead?: {
    leadNumber: string;
    customerName: string;
    contactPhone: string;
    siteAddress: string;
  };
  customer?: {
    customerCode: string;
    legalName: string;
    billingAddress: string;
    contactPerson?: string;
    contactPhone?: string;
  };
  items: QuotationItem[];
}

export const QuotationsPage: React.FC = () => {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'LIST' | 'CREATE' | 'PREVIEW'>('LIST');
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [shareModalQuotation, setShareModalQuotation] = useState<Quotation | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // New Quotation Form State
  const [customerId, setCustomerId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [clientNameInput, setClientNameInput] = useState('');
  const [showClientSuggestions, setShowClientSuggestions] = useState(false);
  const [siteAddress, setSiteAddress] = useState('');
  const [tenureDays, setTenureDays] = useState('30');
  const [validDays, setValidDays] = useState('15');
  const [estimatedTransport, setEstimatedTransport] = useState('0');
  const [advanceDeposit, setAdvanceDeposit] = useState('0');
  const DEFAULT_QUOTATION_TERMS = [
    'Material will be dispatched solely upon receipt of 1-Month advance payment and verified KYC documents.',
    'Loading, unloading, and site-to-site transportation is under the client scope unless arranged separately.',
    'Scaffolding materials remain the exclusive property of Buildrich Scaffolding Pvt Ltd and are NOT for sale.',
    'Damaged, scrap, or missing items will be assessed upon return at standard replacement valuation.',
  ].join('\n');

  const [notes, setNotes] = useState(DEFAULT_QUOTATION_TERMS);
  const [quoteItems, setQuoteItems] = useState<
    { materialId: string; quantity: number; proposedMonthlyRate: number; proposedDailyRate: number }[]
  >([]);

  // Item inputs
  const [selectedMatId, setSelectedMatId] = useState('');
  const [inputQty, setInputQty] = useState('');
  const [inputRate, setInputRate] = useState('');

  // Fetch Quotations
  const { data: quotationsData, isLoading, refetch } = useQuery({
    queryKey: ['quotations', statusFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      return api.get(`/quotations?${params.toString()}`);
    },
  });

  const { data: customersData } = useQuery({
    queryKey: ['customers-list'],
    queryFn: () => api.get('/customers'),
  });

  const { data: leadsData } = useQuery({
    queryKey: ['leads-list'],
    queryFn: () => api.get('/leads'),
  });

  const { data: materialsData } = useQuery({
    queryKey: ['materials-list'],
    queryFn: () => api.get('/materials?limit=100'),
  });

  const quotations: Quotation[] = quotationsData?.data || [];
  const customers = customersData?.customers || [];
  const leads = leadsData?.leads || [];
  const materials = materialsData?.materials || [];

  useEffect(() => {
    const createParam = searchParams.get('create');
    const custParam = searchParams.get('customerId');
    if (createParam === '1') {
      setActiveTab('CREATE');
      if (custParam && customers.length > 0) {
        const cust = customers.find((c: any) => c.id === custParam);
        if (cust) {
          setCustomerId(cust.id);
          setLeadId('');
          setClientNameInput(`${cust.legalName} (${cust.customerCode})`);
          setSiteAddress(cust.shippingAddress || cust.billingAddress || '');
        }
      }
      if (!custParam || customers.length > 0) {
        searchParams.delete('create');
        searchParams.delete('customerId');
        setSearchParams(searchParams, { replace: true });
      }
    }
  }, [searchParams, setSearchParams, customers]);

  // Create Quotation Mutation
  const createMutation = useMutation({
    mutationFn: (payload: any) => api.post('/quotations', payload),
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Quotation generated successfully!');
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
      resetForm();
      setActiveTab('LIST');
      if (res?.data) {
        setSelectedQuotation(res.data);
        setActiveTab('PREVIEW');
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to create quotation');
    },
  });

  // Accept Quotation Mutation (Creates Rental Deal)
  const acceptMutation = useMutation({
    mutationFn: (id: string) => api.post(`/quotations/${id}/accept`, {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Quotation accepted & converted to Rental Deal!');
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      refetch();
      if (selectedQuotation) {
        setSelectedQuotation({ ...selectedQuotation, status: 'ACCEPTED' });
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to accept quotation');
    },
  });

  // Status Change Mutation
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/quotations/${id}/status`, { status }),
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Quotation status updated');
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
      refetch();
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to update status');
    },
  });

  const resetForm = () => {
    setCustomerId('');
    setLeadId('');
    setClientNameInput('');
    setShowClientSuggestions(false);
    setSiteAddress('');
    setTenureDays('30');
    setValidDays('15');
    setEstimatedTransport('0');
    setAdvanceDeposit('0');
    setQuoteItems([]);
    setSelectedMatId('');
    setInputQty('');
    setInputRate('');
  };

  const handleAddItem = () => {
    if (!selectedMatId) {
      toast.warning('Please select a material');
      return;
    }
    const qty = parseInt(inputQty, 10);
    const rate = parseFloat(inputRate);
    if (isNaN(qty) || qty <= 0) {
      toast.warning('Please enter a valid positive quantity');
      return;
    }
    if (isNaN(rate) || rate < 0) {
      toast.warning('Please enter a valid rate');
      return;
    }

    setQuoteItems((prev) => [
      ...prev,
      {
        materialId: selectedMatId,
        quantity: qty,
        proposedMonthlyRate: rate,
        proposedDailyRate: +(rate / 30).toFixed(2),
      },
    ]);
    setSelectedMatId('');
    setInputQty('');
    setInputRate('');
  };

  const handleRemoveItem = (index: number) => {
    setQuoteItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Calculations
  const calculatedSubtotal = quoteItems.reduce((acc, curr) => acc + curr.quantity * curr.proposedMonthlyRate, 0);
  const gstAmount = ((calculatedSubtotal + (parseFloat(estimatedTransport) || 0)) * 18) / 100;
  const grandTotal = calculatedSubtotal + (parseFloat(estimatedTransport) || 0) + gstAmount;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId && !leadId) {
      toast.warning('Please select either a Registered Customer or an Inbound Lead for the quotation.');
      return;
    }
    if (quoteItems.length === 0) {
      toast.warning('At least one scaffolding item must be added to quotation');
      return;
    }

    const payload = {
      customerId: customerId ? customerId.trim() : null,
      leadId: leadId ? leadId.trim() : null,
      siteAddress: siteAddress ? siteAddress.trim() : null,
      tenureDurationDays: parseInt(tenureDays, 10) || 30,
      validUntilDays: parseInt(validDays, 10) || 15,
      estimatedTransport: parseFloat(estimatedTransport) || 0,
      advanceDepositRequired: parseFloat(advanceDeposit) || calculatedSubtotal,
      notes: notes ? notes.trim() : null,
      items: quoteItems.map((item) => ({
        materialId: item.materialId,
        quantity: Number(item.quantity),
        proposedMonthlyRate: Number(item.proposedMonthlyRate),
        proposedDailyRate: Number(item.proposedDailyRate || (item.proposedMonthlyRate / 30).toFixed(2)),
      })),
    };

    createMutation.mutate(payload);
  };

  const filteredQuotations = quotations.filter((q) => {
    const s = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !s ||
      q.quotationNumber?.toLowerCase().includes(s) ||
      q.customer?.legalName?.toLowerCase().includes(s) ||
      q.lead?.customerName?.toLowerCase().includes(s) ||
      q.siteAddress?.toLowerCase().includes(s);

    const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const quotationsPagination = useClientPagination(filteredQuotations, 10);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 no-print">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Quotations & Rate Proposals</h1>
            <span className="text-xs font-mono font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              Commercials
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Prepare, share, and track commercial rental quotations with auto-conversion to Rental Deals upon client acceptance
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {activeTab !== 'LIST' && (
            <button
              onClick={() => setActiveTab('LIST')}
              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span>Back to list</span>
            </button>
          )}

          {activeTab === 'LIST' && (
            <button
              onClick={() => {
                resetForm();
                setActiveTab('CREATE');
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create quotation</span>
            </button>
          )}

          {activeTab === 'PREVIEW' && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Download PDF</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: LIST VIEW */}
      {activeTab === 'LIST' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="crm-card p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search quotation no, customer, site..."
                style={{ paddingLeft: '2.25rem' }}
                className="w-full bg-slate-50 border border-slate-200 rounded-md !pl-9 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
              />
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-xs text-slate-500 font-medium">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white border border-slate-200 rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer focus:outline-none focus:border-slate-400"
              >
                <option value="ALL">All statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="SHARED">Shared with client</option>
                <option value="ACCEPTED">Accepted (Deal created)</option>
                <option value="REJECTED">Rejected</option>
              </select>

              <button
                onClick={() => refetch()}
                className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
                title="Refresh quotations"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-slate-900' : ''}`} />
              </button>
            </div>
          </div>

          {/* Quotations Table */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="py-2.5 px-4">Quotation No</th>
                    <th className="py-2.5 px-4">Date & Validity</th>
                    <th className="py-2.5 px-4">Client / Lead</th>
                    <th className="py-2.5 px-4">Site Location</th>
                    <th className="py-2.5 px-4 text-right">Est. Monthly Total</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white text-slate-700">
                  {isLoading ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-900" />
                        Loading commercial quotations...
                      </td>
                    </tr>
                  ) : filteredQuotations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <FileText className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                        <div className="font-semibold text-slate-700 text-xs">No rental quotations found</div>
                        <p className="text-xs text-slate-400 mt-1">
                          Click "Create quotation" above to prepare your first itemized rental rate proposal.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    quotationsPagination.paginatedItems.map((q) => {
                      const isAccepted = q.status === 'ACCEPTED';
                      return (
                        <tr key={q.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 font-mono font-medium text-slate-900">
                            {q.quotationNumber}
                          </td>

                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">
                              {new Date(q.quotationDate).toLocaleDateString('en-GB')}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              Valid: {new Date(q.validUntilDate).toLocaleDateString('en-GB')}
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">
                              {q.customer?.legalName || q.lead?.customerName || 'Direct Client'}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {q.customer?.customerCode || (q.lead ? `Lead: ${q.lead.leadNumber}` : '')}
                            </div>
                          </td>

                          <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                            {q.siteAddress || 'Yard scope'}
                          </td>

                          <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                            ₹{Number(q.totalEstimatedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
                                q.status === 'ACCEPTED'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : q.status === 'SHARED'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : q.status === 'REJECTED'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {q.status === 'ACCEPTED'
                                ? 'Accepted'
                                : q.status === 'SHARED'
                                ? 'Shared'
                                : q.status === 'REJECTED'
                                ? 'Rejected'
                                : 'Draft'}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              onClick={() => {
                                setSelectedQuotation(q);
                                setActiveTab('PREVIEW');
                              }}
                              className="inline-flex items-center space-x-1 py-1 px-2.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded transition-colors cursor-pointer"
                              title="View and print official quotation"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                              <span>View</span>
                            </button>

                            <button
                              onClick={() => setShareModalQuotation(q)}
                              className="inline-flex items-center space-x-1 py-1 px-2.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors cursor-pointer"
                              title="Share via WhatsApp or Email"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span>WhatsApp</span>
                            </button>

                            {!isAccepted && (
                              <button
                                onClick={() => acceptMutation.mutate(q.id)}
                                disabled={acceptMutation.isPending}
                                className="inline-flex items-center space-x-1 py-1 px-2.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded transition-colors cursor-pointer"
                                title="Client Accepted: Automatically convert this quotation into an active Rental Deal"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Accept</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <PaginationBar
            page={quotationsPagination.page}
            limit={quotationsPagination.limit}
            total={quotationsPagination.total}
            totalPages={quotationsPagination.totalPages}
            onPageChange={quotationsPagination.setPage}
            onLimitChange={quotationsPagination.setLimit}
          />
          <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/40 flex items-center justify-end text-[11px] text-slate-400">
            Rule: Accepted quotations automatically instantiate draft Rental Deals with preserved itemized rates.
          </div>
        </div>
      )}

      {/* TAB 2: CREATE QUOTATION FORM */}
      {activeTab === 'CREATE' && (
        <div className="crm-card p-6 max-w-4xl mx-auto shadow-sm">
          <div className="flex items-center space-x-3 pb-4 border-b border-slate-200 mb-5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center font-bold">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Prepare new rental quotation</h2>
              <p className="text-xs text-slate-500 mt-0.5">Configure itemized rates, duration, and advance deposit requirements</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Unified Client / Customer Autocomplete + Site Address */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="relative">
                <label className="crm-label font-medium text-slate-700 flex items-center justify-between mb-1">
                  <span>Client / Customer <span className="text-rose-500">*</span></span>
                  {customerId ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Registered Customer
                    </span>
                  ) : leadId ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      Existing Lead
                    </span>
                  ) : clientNameInput.trim() ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                      Direct / New Client
                    </span>
                  ) : null}
                </label>
                <input
                  type="text"
                  value={clientNameInput}
                  onFocus={() => setShowClientSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowClientSuggestions(false), 180)}
                  onChange={(e) => {
                    setClientNameInput(e.target.value);
                    setCustomerId('');
                    setLeadId('');
                    setShowClientSuggestions(true);
                  }}
                  placeholder="Type client name or select existing customer / lead..."
                  className="crm-control text-xs bg-white"
                  required={!customerId && !leadId && !clientNameInput.trim()}
                />

                {showClientSuggestions && (
                  <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                    {(() => {
                      const q = clientNameInput.toLowerCase().trim();
                      const matchedCustomers = customers
                        .filter(
                          (c: any) =>
                            !q ||
                            c.legalName?.toLowerCase().includes(q) ||
                            c.customerCode?.toLowerCase().includes(q) ||
                            c.contactPhone?.includes(q)
                        )
                        .slice(0, 6);
                      const matchedLeads = leads
                        .filter(
                          (l: any) =>
                            !q ||
                            l.customerName?.toLowerCase().includes(q) ||
                            l.leadNumber?.toLowerCase().includes(q) ||
                            l.contactPhone?.includes(q)
                        )
                        .slice(0, 6);

                      if (matchedCustomers.length === 0 && matchedLeads.length === 0) {
                        return (
                          <div className="p-2.5 text-[11px] text-slate-500">
                            No existing match — will create quotation for{' '}
                            <strong className="text-slate-900">"{clientNameInput || 'New Client'}"</strong>
                          </div>
                        );
                      }

                      return (
                        <>
                          {matchedCustomers.map((c: any) => (
                            <button
                              key={`cust-${c.id}`}
                              type="button"
                              onMouseDown={() => {
                                setCustomerId(c.id);
                                setLeadId('');
                                setClientNameInput(`${c.legalName} (${c.customerCode})`);
                                if (!siteAddress) {
                                  setSiteAddress(c.shippingAddress || c.billingAddress || '');
                                }
                                setShowClientSuggestions(false);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-semibold text-slate-900">{c.legalName}</div>
                                <div className="text-[10px] text-slate-500">
                                  {c.customerCode} {c.contactPhone ? `• ${c.contactPhone}` : ''}
                                </div>
                              </div>
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Customer
                              </span>
                            </button>
                          ))}
                          {matchedLeads.map((l: any) => (
                            <button
                              key={`lead-${l.id}`}
                              type="button"
                              onMouseDown={() => {
                                setLeadId(l.id);
                                setCustomerId('');
                                setClientNameInput(`${l.customerName} (${l.leadNumber})`);
                                if (!siteAddress) {
                                  setSiteAddress(l.siteAddress || '');
                                }
                                setShowClientSuggestions(false);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-semibold text-slate-900">{l.customerName}</div>
                                <div className="text-[10px] text-slate-500">
                                  {l.leadNumber} {l.contactPhone ? `• ${l.contactPhone}` : ''}
                                </div>
                              </div>
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                Lead
                              </span>
                            </button>
                          ))}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Site Address */}
              <div>
                <label className="crm-label font-medium text-slate-700 mb-1 block">Site / delivery address</label>
                <input
                  type="text"
                  value={siteAddress}
                  onChange={(e) => setSiteAddress(e.target.value)}
                  placeholder="e.g. Phase 2, Near Metro Station, Wakad, Pune"
                  className="crm-control text-xs bg-white"
                />
              </div>
            </div>

            {/* Tenure & Terms */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200/80">
              <div>
                <label className="text-[11px] font-medium text-slate-600 block mb-1">Tenure (days)</label>
                <input
                  type="number"
                  min="1"
                  value={tenureDays}
                  onChange={(e) => setTenureDays(e.target.value)}
                  className="crm-control text-xs font-mono bg-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 block mb-1">Validity (days)</label>
                <input
                  type="number"
                  min="1"
                  value={validDays}
                  onChange={(e) => setValidDays(e.target.value)}
                  className="crm-control text-xs font-mono bg-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 block mb-1">Est. transport (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={estimatedTransport}
                  onChange={(e) => setEstimatedTransport(e.target.value)}
                  className="crm-control text-xs font-mono bg-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 block mb-1">Advance deposit (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={advanceDeposit}
                  onChange={(e) => setAdvanceDeposit(e.target.value)}
                  placeholder="Defaults to 1-Mo"
                  className="crm-control text-xs font-mono bg-white"
                />
              </div>
            </div>

            {/* Add Items Section */}
            <div className="border border-slate-200 rounded-lg p-4 bg-white space-y-3">
              <h3 className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
                <Plus className="w-3.5 h-3.5 text-slate-500" />
                <span>Add scaffolding materials & rates</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div className="sm:col-span-2">
                  <select
                    value={selectedMatId}
                    onChange={(e) => {
                      setSelectedMatId(e.target.value);
                      const m = materials.find((mat) => mat.id === e.target.value);
                      if (m && m.defaultMonthlyRate) {
                        setInputRate(String(m.defaultMonthlyRate));
                      }
                    }}
                    className="crm-control text-xs bg-white"
                  >
                    <option value="">-- Choose Scaffolding Item --</option>
                    {materials.map((m) => {
                      const avail = Number(m.ownedAvailable ?? 0);
                      return (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.size ? `(${m.size})` : ''} [{m.code}] — {avail > 0 ? `${avail} in stock` : 'Out of stock'}
                        </option>
                      );
                    })}
                  </select>
                  {selectedMatId && (() => {
                    const selMat = materials.find((m) => m.id === selectedMatId);
                    const avail = Number(selMat?.ownedAvailable ?? 0);
                    const reqQty = parseInt(inputQty, 10) || 0;
                    const isOut = avail <= 0;
                    const isLow = reqQty > 0 && reqQty > avail;
                    return (
                      <div className="mt-1.5 flex items-center space-x-2 text-[11px]">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded font-medium border ${
                            isOut
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : isLow
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isOut
                            ? 'Out of Stock (0 Nos available)'
                            : isLow
                            ? `Low Stock: ${avail} Nos available (Need ${reqQty})`
                            : `In Stock: ${avail} Nos available`}
                        </span>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <input
                    type="number"
                    min="1"
                    placeholder="Qty (Nos)"
                    value={inputQty}
                    onChange={(e) => setInputQty(e.target.value)}
                    className="crm-control text-xs font-mono bg-white"
                  />
                </div>

                <div className="flex space-x-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Rate/Mo (₹)"
                    value={inputRate}
                    onChange={(e) => setInputRate(e.target.value)}
                    className="crm-control text-xs font-mono bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddItem}
                    style={{ backgroundColor: 'var(--theme-accent, #0f172a)' }}
                    className="px-3.5 text-white rounded-md text-xs font-medium cursor-pointer transition-opacity hover:opacity-90 shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Items Table */}
              {quoteItems.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden mt-3">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">Material</th>
                        <th className="p-2.5 text-center">Qty</th>
                        <th className="p-2.5 text-right">Rate / mo (₹)</th>
                        <th className="p-2.5 text-right">Subtotal (₹)</th>
                        <th className="p-2.5 text-center w-12">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {quoteItems.map((item, index) => {
                        const mat = materials.find((m) => m.id === item.materialId);
                        return (
                          <tr key={index} className="hover:bg-slate-50/70 transition-colors">
                            <td className="p-2.5 font-medium text-slate-900">
                              <div>{mat?.name} {mat?.size ? `(${mat.size})` : ''}</div>
                              <div className="mt-0.5">
                                {Number(mat?.ownedAvailable ?? 0) >= item.quantity ? (
                                  <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                    In Stock ({mat?.ownedAvailable ?? 0} avail)
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-medium text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                                    {Number(mat?.ownedAvailable ?? 0) > 0
                                      ? `Shortage (${mat?.ownedAvailable} avail)`
                                      : 'Out of Stock'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-2.5 text-center font-mono font-medium tabular-nums">{item.quantity} Nos</td>
                            <td className="p-2.5 text-right font-mono tabular-nums">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.proposedMonthlyRate}
                                onChange={(e) => {
                                  const newRate = Math.max(0, parseFloat(e.target.value) || 0);
                                  setQuoteItems((prev) =>
                                    prev.map((it, idx) =>
                                      idx === index
                                        ? { ...it, proposedMonthlyRate: newRate, proposedDailyRate: Number((newRate / 30).toFixed(2)) }
                                        : it
                                    )
                                  );
                                }}
                                className="w-24 text-right font-mono text-xs border border-slate-300 rounded px-2 py-1 bg-white focus:outline-none focus:border-slate-900"
                              />
                            </td>
                            <td className="p-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                              ₹ {(item.quantity * item.proposedMonthlyRate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(index)}
                                className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200 text-xs">
                      <tr>
                        <td colSpan={3} className="p-2.5 text-right text-slate-600 font-medium">Rental subtotal:</td>
                        <td className="p-2.5 text-right font-mono text-slate-900 font-semibold tabular-nums">
                          ₹ {calculatedSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td></td>
                      </tr>
                      <tr>
                        <td colSpan={3} className="p-2.5 text-right text-slate-600 font-medium">GST (18%):</td>
                        <td className="p-2.5 text-right font-mono text-slate-900 font-semibold tabular-nums">
                          ₹ {gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td></td>
                      </tr>
                      <tr className="bg-slate-100/70 border-t border-slate-200">
                        <td colSpan={3} className="p-2.5 text-right font-bold text-slate-900">Estimated monthly total:</td>
                        <td className="p-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                          ₹ {grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {/* Terms & Conditions (Pre-filled with existing terms, editable per customer) */}
            <div>
              <label className="crm-label font-medium text-slate-700 mb-1 block">
                Commercial Terms & Conditions <span className="text-[10px] text-slate-400 font-normal">(Edit or add terms for this customer only — one per line)</span>
              </label>
              <textarea
                rows={5}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="crm-control text-xs bg-white leading-relaxed"
                placeholder="Enter terms and conditions (one per line)..."
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTab('LIST')}
                className="crm-btn-ghost text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="crm-btn-primary text-xs flex items-center space-x-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{createMutation.isPending ? 'Generating Proposal...' : 'Generate Quotation'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: OFFICIAL PRINT & PREVIEW VIEW */}
      {activeTab === 'PREVIEW' && selectedQuotation && (
        <div className="crm-card p-3 sm:p-6 lg:p-8 max-w-4xl mx-auto shadow-sm print:border-none print:shadow-none print:p-0">
          {/* Action Bar on Preview */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 sm:mb-6 border-b border-slate-200 no-print">
            <span className="text-xs font-bold text-slate-500 uppercase">
              Preview Mode: {selectedQuotation.quotationNumber}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {selectedQuotation.status !== 'ACCEPTED' && (
                <button
                  onClick={() => acceptMutation.mutate(selectedQuotation.id)}
                  disabled={acceptMutation.isPending}
                  className="crm-btn-primary bg-emerald-600 hover:bg-emerald-700 flex items-center space-x-1.5 text-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Convert to Deal</span>
                </button>
              )}
              <button
                onClick={() => setShareModalQuotation(selectedQuotation)}
                className="crm-btn-primary bg-emerald-600 hover:bg-emerald-700 flex items-center space-x-1.5 text-xs text-white"
                title="Send quotation via WhatsApp or copy link"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Share WhatsApp</span>
              </button>
              <button
                onClick={() => window.print()}
                className="crm-btn-primary flex items-center space-x-1.5 text-xs bg-slate-900"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                onClick={() => setActiveTab('LIST')}
                className="crm-btn-ghost text-xs"
              >
                Close
              </button>
            </div>
          </div>

          <div className="block sm:hidden text-[11px] text-slate-500 mb-2 italic no-print text-center">
            Swipe left/right on document to view full sheet
          </div>

          {/* Printable Proposal Document */}
          {(() => {
            const tpl = resolveTemplateSettings(selectedQuotation.company?.templateSettings, 'QUOTATION');
            return (
              <div className="printable-sheet-container">
                <div
                  className="printable-sheet border-2 border-slate-900 text-slate-800 bg-white"
                  style={{
                    fontSize: `${tpl.baseFontSizePx}px`,
                    padding: `${tpl.sheetPaddingPx}px`,
                  }}
                >
                {/* Header */}
                <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                  <div
                    className={`flex ${
                      tpl.logoPlacement === 'top'
                        ? 'flex-col items-start space-y-2'
                        : tpl.logoPlacement === 'right'
                        ? 'flex-row-reverse items-center gap-3'
                        : 'items-center space-x-3'
                    }`}
                  >
                    {tpl.logoPlacement !== 'hidden' && (
                      selectedQuotation.company?.logoUrl || selectedQuotation.company?.iconUrl ? (
                        <img
                          src={selectedQuotation.company.logoUrl || selectedQuotation.company.iconUrl}
                          alt="Company Logo"
                          style={{ height: `${tpl.logoSizePx}px`, maxWidth: `${Math.round(tpl.logoSizePx * 2.5)}px` }}
                          className="object-contain rounded border border-slate-300 p-1 bg-white"
                        />
                      ) : (
                        <div
                          style={{ width: `${tpl.logoSizePx}px`, height: `${tpl.logoSizePx}px` }}
                          className="bg-slate-900 text-white flex items-center justify-center font-black text-xl rounded"
                        >
                          {selectedQuotation.company?.code?.substring(0, 2).toUpperCase() || 'BS'}
                        </div>
                      )
                    )}
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-2xl font-black uppercase tracking-tight text-slate-900">
                      {selectedQuotation.company?.legalName || 'BUILDRICH SCAFFOLDING'}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 border border-slate-900 rounded">
                      ERP
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 max-w-md mt-1">
                    {[selectedQuotation.company?.addressLine1, selectedQuotation.company?.addressLine2, selectedQuotation.company?.city, selectedQuotation.company?.state, selectedQuotation.company?.pincode].filter(Boolean).join(', ') || 'Sr No. 31/5/1, Besides Akemi Business School, Marunji Road, Marunji (Wakad), Tal. Mulshi, Pune - 411057'}
                  </p>
                  <div className="text-xs font-mono font-bold mt-1 text-slate-700">
                    GSTIN: {selectedQuotation.company?.gstin || '27BXXPS0749R1Z0'} • Mob: {selectedQuotation.company?.phone || '9284924724'} • Email: {selectedQuotation.company?.email || 'rental@buildrich.in'}
                  </div>
                </div>
              </div>

              <div className="text-right border border-slate-300 rounded p-2.5 bg-slate-50 text-xs">
                <div className="font-black text-sm text-blue-900 font-mono">{selectedQuotation.quotationNumber}</div>
                <div className="text-slate-500 text-[11px] mt-0.5">
                  Date: {new Date(selectedQuotation.quotationDate).toLocaleDateString('en-GB')}
                </div>
                <div className="text-rose-600 font-semibold text-[10px]">
                  Valid Until: {new Date(selectedQuotation.validUntilDate).toLocaleDateString('en-GB')}
                </div>
              </div>
            </div>

            {/* Document Title */}
            <div
              className="py-2.5 my-3 bg-slate-100 border border-slate-300 font-black tracking-widest uppercase"
              style={{ fontSize: `${tpl.titleFontSizePx}px`, textAlign: tpl.titleAlignment }}
            >
              COMMERCIAL RENTAL RATE QUOTATION
            </div>

            {/* Party & Site Info */}
            <div className="grid grid-cols-2 gap-6 text-xs mb-6">
              <div className="border border-slate-300 rounded-lg p-3 space-y-1">
                <span className="font-bold text-slate-500 uppercase text-[10px] block">M/S. CLIENT / PROPONENT</span>
                <div className="font-black text-slate-900 text-sm">
                  {selectedQuotation.customer?.legalName || selectedQuotation.lead?.customerName}
                </div>
                {selectedQuotation.customer?.billingAddress && (
                  <div className="text-slate-600 text-[11px]">{selectedQuotation.customer.billingAddress}</div>
                )}
                {selectedQuotation.customer?.contactPhone && (
                  <div className="text-slate-600 text-[11px]">Contact: {selectedQuotation.customer.contactPhone}</div>
                )}
              </div>

              <div className="border border-slate-300 rounded-lg p-3 space-y-1">
                <span className="font-bold text-slate-500 uppercase text-[10px] block">PROJECT SITE & LOGISTICS</span>
                <div className="font-bold text-slate-800">{selectedQuotation.siteAddress || 'Site Delivery Scope'}</div>
                <div className="text-slate-600 text-[11px]">Proposed Rental Tenure: {selectedQuotation.tenureDurationDays || 30} Days</div>
                <div className="text-slate-600 text-[11px]">Advance Security Deposit: ₹ {Number(selectedQuotation.advanceDepositRequired).toLocaleString('en-IN')}</div>
              </div>
            </div>

            {/* Itemized Rate Table */}
            <div className="mb-6">
              <table className="w-full text-left text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                    <th className="p-2 border-r border-slate-300 w-12 text-center">Sr</th>
                    <th className="p-2 border-r border-slate-300">Material Description</th>
                    <th className="p-2 border-r border-slate-300 text-center w-20">HSN</th>
                    <th className="p-2 border-r border-slate-300 text-center w-24">Qty</th>
                    <th className="p-2 border-r border-slate-300 text-right w-28">Rate / Mo (₹)</th>
                    <th className="p-2 border-r border-slate-300 text-right w-28">Rate / Day (₹)</th>
                    <th className="p-2 text-right w-32">Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {selectedQuotation.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="p-2 border-r border-slate-300 text-center text-slate-500">{idx + 1}</td>
                      <td className="p-2 border-r border-slate-300 font-bold text-slate-900">
                        {it.material?.name} {it.material?.size ? `(${it.material?.size})` : ''}
                      </td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono text-slate-600">
                        {it.material?.hsnCode || '995457'}
                      </td>
                      <td className="p-2 border-r border-slate-300 text-center font-bold font-mono">
                        {it.quantity} Nos
                      </td>
                      <td className="p-2 border-r border-slate-300 text-right font-mono font-semibold">
                        ₹ {Number(it.proposedMonthlyRate).toFixed(2)}
                      </td>
                      <td className="p-2 border-r border-slate-300 text-right font-mono text-slate-600">
                        ₹ {Number(it.proposedDailyRate).toFixed(2)}
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900">
                        ₹ {(it.quantity * it.proposedMonthlyRate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-900 font-bold bg-slate-50">
                  <tr>
                    <td colSpan={6} className="p-2 text-right border-r border-slate-300">Rental Subtotal:</td>
                    <td className="p-2 text-right font-mono">
                      ₹ {Number(selectedQuotation.subtotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="p-2 text-right border-r border-slate-300">Estimated Transport Charges:</td>
                    <td className="p-2 text-right font-mono">
                      ₹ {Number(selectedQuotation.estimatedTransport).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="p-2 text-right border-r border-slate-300">GST (18%):</td>
                    <td className="p-2 text-right font-mono">
                      ₹ {(((Number(selectedQuotation.subtotal) + Number(selectedQuotation.estimatedTransport)) * 18) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr className="bg-slate-100 text-sm border-t border-slate-900">
                    <td colSpan={6} className="p-2 text-right font-black uppercase">Estimated Total Payable:</td>
                    <td className="p-2 text-right font-mono font-black text-blue-900">
                      ₹ {Number(selectedQuotation.totalEstimatedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Standard Terms & Signatures */}
            <div className="border-t border-slate-300 pt-3 text-[11px] text-slate-600 space-y-2">
              <div className="font-bold text-slate-900">Commercial Terms & Conditions:</div>
              <ol className="list-decimal pl-4 space-y-0.5 text-[10px]">
                {(selectedQuotation.notes
                  ? String(selectedQuotation.notes)
                      .split('\n')
                      .map((line: string) => line.replace(/^\d+\.\s*/, '').trim())
                      .filter(Boolean)
                  : [
                      'Material will be dispatched solely upon receipt of 1-Month advance payment and verified KYC documents.',
                      'Loading, unloading, and site-to-site transportation is under the client scope unless arranged separately.',
                      'Scaffolding materials remain the exclusive property of Buildrich Scaffolding Pvt Ltd and are NOT for sale.',
                      'Damaged, scrap, or missing items will be assessed upon return at standard replacement valuation.',
                    ]
                ).map((term: string, idx: number) => (
                  <li key={idx}>{term}</li>
                ))}
              </ol>

              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
                <div className="pt-6 border-t border-dashed border-slate-400">
                  <span className="font-bold text-slate-900 block">FOR BUILDRICH SCAFFOLDING</span>
                  <span className="text-[10px] text-slate-500">Authorized Sales / Rental Officer</span>
                </div>
                <div className="pt-6 border-t border-dashed border-slate-400">
                  <span className="font-bold text-slate-900 block">CLIENT ACCEPTANCE & STAMP</span>
                  <span className="text-[10px] text-slate-500">Authorized Signatory</span>
                </div>
              </div>
            </div>
          </div>
        </div>
              );
            })()}
      </div>
      )}

      {/* Share / WhatsApp Modal */}
      <ShareQuotationModal
        isOpen={Boolean(shareModalQuotation)}
        onClose={() => setShareModalQuotation(null)}
        quotation={shareModalQuotation}
        onPrint={() => {
          if (shareModalQuotation) {
            setSelectedQuotation(shareModalQuotation);
            setActiveTab('PREVIEW');
            setShareModalQuotation(null);
            setTimeout(() => window.print(), 350);
          }
        }}
      />
    </div>
  );
};
