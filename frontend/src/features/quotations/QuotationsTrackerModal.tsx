import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  FileText,
  Plus,
  CheckCircle2,
  Trash2,
  Printer,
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
  };
  items: QuotationItem[];
}

export const QuotationsTrackerModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'LIST' | 'CREATE' | 'PREVIEW'>('LIST');
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);

  // New Quotation Form State
  const [customerId, setCustomerId] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [tenureDays, setTenureDays] = useState('30');
  const [validDays, setValidDays] = useState('15');
  const [estimatedTransport, setEstimatedTransport] = useState('0');
  const [advanceDeposit, setAdvanceDeposit] = useState('0');
  const [notes, setNotes] = useState('Prices exclusive of GST. Returnable material rental.');
  const [quoteItems, setQuoteItems] = useState<
    { materialId: string; quantity: number; proposedMonthlyRate: number; proposedDailyRate: number }[]
  >([]);

  // Selected item inputs
  const [selectedMatId, setSelectedMatId] = useState('');
  const [inputQty, setInputQty] = useState('');
  const [inputRate, setInputRate] = useState('');

  const { data: quotationsData, isLoading } = useQuery({
    queryKey: ['quotations'],
    queryFn: () => api.get('/quotations'),
    enabled: isOpen,
  });

  const { data: customersData } = useQuery({
    queryKey: ['customers-list'],
    queryFn: () => api.get('/customers'),
    enabled: isOpen,
  });

  const { data: materialsData } = useQuery({
    queryKey: ['materials-list'],
    queryFn: () => api.get('/materials'),
    enabled: isOpen,
  });

  const quotations: Quotation[] = quotationsData?.data || [];
  const customers = customersData?.customers || [];
  const materials = materialsData?.materials || [];

  const createQuotationMutation = useMutation({
    mutationFn: (payload: any) => api.post('/quotations', payload),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
      toast.success(res.message || 'Quotation created successfully!');
      setActiveTab('LIST');
      setQuoteItems([]);
      setCustomerId('');
      setSiteAddress('');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to create quotation.'),
  });

  const acceptMutation = useMutation({
    mutationFn: (id: string) => api.post(`/quotations/${id}/accept`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      toast.success('Quotation accepted! Deal is now ready for order processing.');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to accept quotation.');
    },
  });

  const handleAddItem = () => {
    if (!selectedMatId || !inputQty || Number(inputQty) <= 0) return;
    const mat = materials.find((m: any) => m.id === selectedMatId);
    const monthlyRate = inputRate ? Number(inputRate) : Number(mat?.defaultMonthlyRate || 0);
    const dailyRate = Number((monthlyRate / 30).toFixed(2));

    setQuoteItems([
      ...quoteItems,
      {
        materialId: selectedMatId,
        quantity: Number(inputQty),
        proposedMonthlyRate: monthlyRate,
        proposedDailyRate: dailyRate,
      },
    ]);

    setSelectedMatId('');
    setInputQty('');
    setInputRate('');
  };

  const removeItem = (idx: number) => {
    setQuoteItems(quoteItems.filter((_, i) => i !== idx));
  };

  const calculatedSubtotal = quoteItems.reduce(
    (sum, item) => sum + item.quantity * item.proposedMonthlyRate,
    0
  );
  const calculatedTransport = Number(estimatedTransport) || 0;
  const taxableSum = calculatedSubtotal + calculatedTransport;
  const calculatedTotalWithGst = taxableSum + (taxableSum * 18) / 100;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between no-print">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-sky-100 border border-sky-300 flex items-center justify-center text-sky-700">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Quotation & Commercial Rate Proposals</h3>
              <p className="text-xs text-slate-500">
                SOP Step 4–5 • Commercial proposals, rate cards, and deal conversion
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                onClick={() => setActiveTab('LIST')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  activeTab === 'LIST' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Quotations ({quotations.length})
              </button>
              <button
                onClick={() => setActiveTab('CREATE')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  activeTab === 'CREATE' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                + New Quotation
              </button>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 text-xl font-bold p-1 leading-none ml-2"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'CREATE' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Client / Customer *</label>
                  <select
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      const cust = customers.find((c: any) => c.id === e.target.value);
                      if (cust) setSiteAddress(cust.billingAddress || '');
                    }}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select Customer</option>
                    {customers.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.legalName} ({c.customerCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Site Location Address</label>
                  <input
                    type="text"
                    value={siteAddress}
                    onChange={(e) => setSiteAddress(e.target.value)}
                    placeholder="e.g. Hinjewadi Phase 3, Pune"
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Tenure (Days)</label>
                  <input
                    type="number"
                    value={tenureDays}
                    onChange={(e) => setTenureDays(e.target.value)}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Add Material Rows */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                  Material Requirements & Agreed Monthly Rates
                </div>
                <div className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-6">
                    <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                      Scaffolding Item (57 Materials Master)
                    </label>
                    <select
                      value={selectedMatId}
                      onChange={(e) => {
                        setSelectedMatId(e.target.value);
                        const m = materials.find((mat: any) => mat.id === e.target.value);
                        if (m) setInputRate(String(m.defaultMonthlyRate || ''));
                      }}
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">-- Choose Scaffolding Item --</option>
                      {materials.map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {m.code} - {m.name} {m.size ? `(${m.size})` : ''} [Default: ₹{m.defaultMonthlyRate}/mo]
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-2">
                    <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                      Quantity (Nos)
                    </label>
                    <input
                      type="number"
                      value={inputQty}
                      onChange={(e) => setInputQty(e.target.value)}
                      placeholder="e.g. 50"
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                      Agreed Rate (₹/Mo)
                    </label>
                    <input
                      type="number"
                      value={inputRate}
                      onChange={(e) => setInputRate(e.target.value)}
                      placeholder="e.g. 45"
                      className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="col-span-2">
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="w-full py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-lg transition-colors"
                    >
                      + Add Item
                    </button>
                  </div>
                </div>

                {quoteItems.length > 0 && (
                  <table className="w-full text-xs text-left border-collapse bg-white rounded-lg overflow-hidden border border-slate-200 mt-2">
                    <thead className="bg-slate-100 text-slate-700 font-semibold">
                      <tr>
                        <th className="p-2">Material</th>
                        <th className="p-2 text-center">Qty</th>
                        <th className="p-2 text-right">Agreed Rate/Mo</th>
                        <th className="p-2 text-right">Estimated Line Total</th>
                        <th className="p-2 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {quoteItems.map((item, idx) => {
                        const mat = materials.find((m: any) => m.id === item.materialId);
                        return (
                          <tr key={idx}>
                            <td className="p-2 font-medium text-slate-900">
                              {mat?.code} - {mat?.name}
                            </td>
                            <td className="p-2 text-center font-bold">{item.quantity} Nos</td>
                            <td className="p-2 text-right font-mono">₹{item.proposedMonthlyRate}</td>
                            <td className="p-2 text-right font-mono font-bold text-slate-900">
                              ₹{(item.quantity * item.proposedMonthlyRate).toLocaleString('en-IN')}
                            </td>
                            <td className="p-2 text-center">
                              <button
                                onClick={() => removeItem(idx)}
                                className="text-red-500 hover:text-red-700"
                              >
                                <Trash2 className="w-3.5 h-3.5 mx-auto" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Commercial Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Estimated Transport (₹)</label>
                  <input
                    type="number"
                    value={estimatedTransport}
                    onChange={(e) => setEstimatedTransport(e.target.value)}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Mandatory 1-Mo Advance Deposit (₹)
                  </label>
                  <input
                    type="number"
                    value={advanceDeposit || calculatedSubtotal}
                    onChange={(e) => setAdvanceDeposit(e.target.value)}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex flex-col justify-center">
                  <span className="text-[10px] text-sky-700 uppercase font-bold">Total Estimated With 18% GST</span>
                  <span className="text-lg font-black text-sky-950 font-mono">
                    ₹{calculatedTotalWithGst.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setActiveTab('LIST')}
                  className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    createQuotationMutation.mutate({
                      customerId: customerId || undefined,
                      siteAddress,
                      tenureDurationDays: Number(tenureDays) || 30,
                      validUntilDays: Number(validDays) || 15,
                      estimatedTransport: Number(estimatedTransport) || 0,
                      advanceDepositRequired: Number(advanceDeposit) || calculatedSubtotal,
                      notes,
                      items: quoteItems,
                    })
                  }
                  disabled={createQuotationMutation.isPending || quoteItems.length === 0}
                  className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-lg shadow-sm"
                >
                  {createQuotationMutation.isPending ? 'Generating...' : 'Save & Issue Quotation'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'LIST' && (
            <div>
              {isLoading ? (
                <div className="py-12 text-center text-sm text-slate-500">Loading quotations...</div>
              ) : quotations.length === 0 ? (
                <div className="py-12 text-center text-slate-500">
                  <FileText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  <div className="text-sm font-semibold">No quotations found</div>
                  <p className="text-xs text-slate-400 mt-1">
                    Click "+ New Quotation" above to prepare rate proposals for clients.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {quotations.map((q) => (
                    <div
                      key={q.id}
                      className="p-4 border border-slate-200 rounded-xl hover:border-sky-300 bg-white shadow-sm transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                            {q.quotationNumber}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              q.status === 'ACCEPTED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {q.status}
                          </span>
                          <span className="text-xs text-slate-400">
                            Valid Until: {new Date(q.validUntilDate).toLocaleDateString('en-IN')}
                          </span>
                        </div>

                        <h4 className="font-bold text-sm text-slate-900">
                          {q.customer?.legalName || q.lead?.customerName || 'Prospect'}
                        </h4>
                        <p className="text-xs text-slate-500">
                          Site: {q.siteAddress || q.customer?.billingAddress || 'Pune Yard'}
                        </p>

                        <div className="flex items-center space-x-4 pt-1 text-xs text-slate-600">
                          <div>
                            Items: <span className="font-semibold">{q.items.length} materials</span>
                          </div>
                          <div>•</div>
                          <div>
                            Monthly Rent:{' '}
                            <span className="font-semibold text-slate-900">
                              ₹{Number(q.subtotal).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div>•</div>
                          <div>
                            Total (With GST):{' '}
                            <span className="font-bold text-sky-700">
                              ₹{Number(q.totalEstimatedAmount).toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => {
                            setSelectedQuotation(q);
                            setActiveTab('PREVIEW');
                          }}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg transition-colors flex items-center space-x-1"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Rate Sheet Preview</span>
                        </button>

                        {q.status !== 'ACCEPTED' && (
                          <button
                            onClick={() => acceptMutation.mutate(q.id)}
                            disabled={acceptMutation.isPending}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-colors flex items-center space-x-1 shadow-sm"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Client Accepted</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'PREVIEW' && selectedQuotation && (
            <div className="space-y-4">
              <div className="flex justify-between items-center no-print pb-2 border-b">
                <button
                  onClick={() => setActiveTab('LIST')}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  &larr; Back to Quotations List
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg flex items-center space-x-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Quotation Rate Sheet</span>
                </button>
              </div>

              {/* Printable Quotation Layout */}
              <div className="border border-slate-300 p-8 rounded-xl bg-white shadow-sm font-sans text-xs space-y-6">
                <div className="flex justify-between items-start border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="text-xl font-black text-slate-900 tracking-tight">
                      BUILDRICH SCAFFOLDING
                    </h2>
                    <p className="text-slate-600">Rental & Material Handling Services</p>
                    <p className="text-slate-500 text-[11px]">Pune, Maharashtra | GSTIN: 27AABCU9603R1ZM</p>
                  </div>
                  <div className="text-right space-y-1">
                    <span className="text-base font-mono font-bold text-sky-700">
                      {selectedQuotation.quotationNumber}
                    </span>
                    <div className="text-slate-500">
                      Date: {new Date(selectedQuotation.quotationDate).toLocaleDateString('en-IN')}
                    </div>
                    <div className="text-slate-500">
                      Valid Until: {new Date(selectedQuotation.validUntilDate).toLocaleDateString('en-IN')}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Client Details:</span>
                    <div className="font-bold text-sm text-slate-900 mt-0.5">
                      {selectedQuotation.customer?.legalName || selectedQuotation.lead?.customerName}
                    </div>
                    <div className="text-slate-600">{selectedQuotation.siteAddress}</div>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Rental Terms:</span>
                    <div>Tenure: <span className="font-semibold">{selectedQuotation.tenureDurationDays || 30} Days</span></div>
                    <div>Advance Deposit: <span className="font-semibold">₹{Number(selectedQuotation.advanceDepositRequired).toLocaleString('en-IN')}</span></div>
                    <div>Transportation: <span className="font-semibold">₹{Number(selectedQuotation.estimatedTransport).toLocaleString('en-IN')}</span></div>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-slate-900 mb-2 uppercase text-[11px]">Itemized Rate Sheet</h4>
                  <table className="w-full text-left border-collapse border border-slate-200">
                    <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="p-2 border-r">Sr</th>
                        <th className="p-2 border-r">Material Description</th>
                        <th className="p-2 border-r text-center">HSN</th>
                        <th className="p-2 border-r text-center">Qty</th>
                        <th className="p-2 border-r text-right">Rate / Month (₹)</th>
                        <th className="p-2 border-r text-right">Rate / Day (₹)</th>
                        <th className="p-2 text-right">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedQuotation.items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="p-2 border-r text-slate-500">{idx + 1}</td>
                          <td className="p-2 border-r font-medium text-slate-900">
                            {it.material?.name || 'Scaffolding Material'} {it.material?.size ? `(${it.material?.size})` : ''}
                          </td>
                          <td className="p-2 border-r text-center font-mono">{it.material?.hsnCode || '995457'}</td>
                          <td className="p-2 border-r text-center font-bold">{it.quantity} Nos</td>
                          <td className="p-2 border-r text-right font-mono">₹{Number(it.proposedMonthlyRate).toFixed(2)}</td>
                          <td className="p-2 border-r text-right font-mono">₹{Number(it.proposedDailyRate).toFixed(2)}</td>
                          <td className="p-2 text-right font-mono font-bold">
                            ₹{(it.quantity * it.proposedMonthlyRate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-300 font-bold">
                      <tr>
                        <td colSpan={6} className="p-2 text-right">Rental Subtotal:</td>
                        <td className="p-2 text-right font-mono">₹{Number(selectedQuotation.subtotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      </tr>
                      <tr>
                        <td colSpan={6} className="p-2 text-right">Transport Charges:</td>
                        <td className="p-2 text-right font-mono">₹{Number(selectedQuotation.estimatedTransport).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      </tr>
                      <tr>
                        <td colSpan={6} className="p-2 text-right">GST (18%):</td>
                        <td className="p-2 text-right font-mono">
                          ₹{(((Number(selectedQuotation.subtotal) + Number(selectedQuotation.estimatedTransport)) * 18) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                      <tr className="bg-slate-50 text-sm">
                        <td colSpan={6} className="p-2 text-right font-black">Estimated Total Payable:</td>
                        <td className="p-2 text-right font-black text-sky-800 font-mono">
                          ₹{Number(selectedQuotation.totalEstimatedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div className="border-t border-slate-200 pt-3 space-y-1 text-[11px] text-slate-500">
                  <div className="font-bold text-slate-700">Bank Account for Advance Deposit:</div>
                  <div>Account Name: Buildrich Scaffolding Pvt Ltd | Bank: HDFC Bank | A/C: 50200088921832 | IFSC: HDFC0001824</div>
                  <div className="italic pt-1">* Rule: Materials will be dispatched after receipt of 1-Month advance payment and verified KYC documents.</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end no-print">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
